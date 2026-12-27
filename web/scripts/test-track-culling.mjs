import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';
import {tightenTrackBounds} from '../src/track-culling.js';
import {installRouteBorder} from '../src/route-border.js';
import {CockpitCamera,OverviewCamera} from '../src/race-camera.js';
import {sceneryMotion} from '../src/scenery-motion.js';
import {installStudio} from '../src/studio-art.js';
import {lightAtlas} from '../src/light-rig.js';
import {addFloorLight} from '../src/floor-light.js';

function volume(camera) {
  camera.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    camera.coordinateSystem,camera.reversedDepth);
}

// Only empty space lies between the two props. A shadow camera looking at
// either one must still see its caster after the race camera skips the batch.
const track = new T.Group();
const part = new T.BoxGeometry(1,1,1);
part.computeBoundingBox();
const pair = new T.InstancedMesh(part, new T.MeshStandardMaterial(), 2);
pair.setMatrixAt(0,new T.Matrix4().makeTranslation(-4,0,0));
pair.setMatrixAt(1,new T.Matrix4().makeTranslation(4,0,0));
pair.position.z = -5;
const live = new T.Group();
live.name = 'LiveNeedle';
const hand = new T.Mesh(part);
live.add(hand);
track.add(pair,live);
tightenTrackBounds(track);
const driver = volume(new T.PerspectiveCamera(40,1,.01,20));
const light = new T.OrthographicCamera(-1,1,1,-1,.01,20);
assert(driver.intersectsObject(pair));
assert(!pair.intersectsFrustum(driver));
for (const x of [-4,4,2.5]) {
  light.position.x = x;
  assert(pair.intersectsFrustum(volume(light)), 'edge or shadow caster at '+x);
}
assert(pair.visible && pair.count === 2);
assert.equal(hand.intersectsFrustum,T.Mesh.prototype.intersectsFrustum);
track.position.x = 4;
track.updateMatrixWorld();
assert(pair.intersectsFrustum(driver), 'moved props must not use stale bounds');

// Freeze only a static set after installation. The animation pivot, its
// children and unrelated moving objects must still follow each new pose.
const room=new T.Scene(), car=new T.Group(), bracket=new T.Group();
bracket.position.x=.5;
bracket.add(live);
track.add(bracket);
room.add(track,car);
room.matrixAutoUpdate=false;
tightenTrackBounds(track,true);
const fixedWorld=pair.matrixWorld.clone();
assert(!track.matrixAutoUpdate && !pair.matrixAutoUpdate);
assert(live.matrixAutoUpdate && hand.matrixAutoUpdate && car.matrixAutoUpdate);
const visits=[];
track.traverse(node=>{
  const update=node.updateMatrixWorld;
  node.updateMatrixWorld=function(force) {
    visits.push(node.id);
    update.call(this,force);
  };
});
live.position.y=2;
hand.position.y=.25;
car.position.z=3;
room.updateMatrixWorld();
assert.deepEqual(visits,[track.id,live.id,hand.id]);
assert(pair.matrixWorld.equals(fixedWorld));
assert.equal(hand.matrixWorld.elements[12],4.5);
assert.equal(hand.matrixWorld.elements[13],2.25);
assert.equal(car.matrixWorld.elements[14],3);

// The pivot remains current inside a hidden cutaway. A zero-time redraw
// after switching to reduced motion must restore its rest pose immediately.
const motion=sceneryMotion(track,'garage-workshop',false);
const rest=hand.matrixWorld.clone();
bracket.visible=false;
motion(.1,false,false);
room.updateMatrixWorld();
assert(!hand.matrixWorld.equals(rest));
bracket.visible=true;
motion(0,true,false);
room.updateMatrixWorld();
assert(hand.matrixWorld.equals(rest));
visits.length=0;
room.updateMatrixWorld(true);
assert.deepEqual(visits,[track.id,pair.id,bracket.id,live.id,hand.id]);
track.position.y=2;
track.updateMatrix();
room.updateMatrixWorld();
assert.equal(pair.matrixWorld.elements[13],2);
assert.equal(hand.matrixWorld.elements[13],4.25);
track.position.y=0;
track.updateMatrix();
room.updateMatrixWorld();

// Compare the six extrema with Three's full eight-corner transform.
// The same margin must cover the exact same camera and shadow edges.
const expectedBox=new T.Box3();
function checkMovingBox(node) {
  expectedBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld).expandByScalar(.001);
  let checked=false;
  node.intersectsFrustum({intersectsObject:()=>true,intersectsBox(box) {
    assert(box.equals(expectedBox),node.name+' moving bounds');
    checked=true;
    return true;
  }});
  assert(checked,node.name+' skipped moving box');
}

// A narrow rotating beam is initially above the view, still visible in a
// shadow pass. A quarter turn brings its end down into the original view.
{
  const group=new T.Group(), pivot=new T.Group(), beam=new T.Mesh(new T.BoxGeometry(6,.1,.2));
  beam.geometry.computeBoundingBox();
  pivot.name='LiveMobile';
  pivot.position.set(0,2,-5);
  group.add(pivot);
  pivot.add(beam);
  const custom=beam.clone(), own=()=>true;
  custom.intersectsFrustum=own;
  pivot.add(custom);
  tightenTrackBounds(group,true);
  assert.equal(custom.intersectsFrustum,own);
  const shadow=light.clone();
  shadow.position.set(0,2,0);
  const view=volume(new T.OrthographicCamera(-1,1,1,-1,.01,20));
  assert(view.intersectsObject(beam));
  assert(!beam.intersectsFrustum(view));
  assert(beam.intersectsFrustum(volume(shadow)));
  assert(!beam.intersectsFrustum(view));
  pivot.rotation.z=Math.PI/2;
  group.updateMatrixWorld();
  assert(beam.intersectsFrustum(view));
  // Nonuniform and mirrored ancestors can shear a rotating child.
  pivot.scale.set(-.3,1.8,.7);
  beam.rotation.set(.73,-1.1,.4);
  group.updateMatrixWorld();
  checkMovingBox(beam);
  beam.matrixWorld.elements[3]=.05; // Non-affine transforms still need all eight corners.
  checkMovingBox(beam);
  pivot.scale.set(1,1,1);
  beam.rotation.set(0,0,0);
  pivot.rotation.z=0;
  group.updateMatrixWorld();
  beam.geometry.attributes.position.needsUpdate=true;
  assert(beam.intersectsFrustum(view),'changed vertices fall back to the sphere');
}

// The same static hull can be queried by both cameras. If the parent moves,
// or the instance buffer is rewritten, let Three re-evaluate the object.
const fallbacks={intersectsObject:node=>node===pair,intersectsSphere:()=>false};
assert(!pair.intersectsFrustum(fallbacks));

// The race camera sees the first copy. A nested shadow draw sees the
// second. Each must get its own range even if the queries overlap.
const narrow=new T.PerspectiveCamera(40,1,.01,20);
light.position.x=8;
assert(pair.intersectsFrustum(volume(narrow)));
pair.onBeforeRender(null,room,narrow);
assert.equal(pair.count,1);
assert(pair.intersectsFrustum(volume(light)));
pair.onBeforeRender(null,room,light);
assert.equal(pair.count,2);
pair.onAfterRender();
assert.equal(pair.count,1);
pair.onAfterRender();
assert.equal(pair.count,2);
function drawPair(camera,expected) {
  pair.onBeforeRender(null,room,camera);
  assert.equal(pair.count,expected);
  pair.onAfterRender();
  assert.equal(pair.count,2);
}
narrow.aspect=5;
narrow.updateProjectionMatrix();
drawPair(narrow,2);
narrow.aspect=1;
narrow.updateProjectionMatrix();
drawPair(narrow,1);
drawPair(new T.ArrayCamera([narrow,light]),2);
pair.frustumCulled=false;
drawPair(narrow,2);
pair.frustumCulled=true;
room.position.z=1;
room.updateMatrix();
room.updateMatrixWorld();
assert(pair.intersectsFrustum(fallbacks));
drawPair(narrow,2);
room.position.z=0;
room.updateMatrix();
room.updateMatrixWorld();
assert(!pair.intersectsFrustum(fallbacks));
drawPair(narrow,1);
const initial=pair.instanceMatrix;
pair.instanceMatrix=initial.clone();
drawPair(narrow,2);
assert(pair.intersectsFrustum(fallbacks));
pair.instanceMatrix=initial;
pair.instanceMatrix.needsUpdate=true;
drawPair(narrow,2);
assert(pair.intersectsFrustum(fallbacks));

// A single copy at the end of the row stays visible between two frames.
// A camera cut has to reject that copy and can still find the first one.
{
  const props=new T.InstancedMesh(part,pair.material,25);
  for (let i=0;i<props.count;i++) props.setMatrixAt(i,new T.Matrix4().makeTranslation(0,i===24 ? -6 : 6,-5-i*.1));
  tightenTrackBounds(props,true);
  function probe(y,visible,standard=false) {
    const camera=new T.OrthographicCamera(-1,1,1,-1,1,10);
    camera.position.y=y;
    const view=volume(camera);
    let reads=0;
    for (const plane of view.planes) {
      const value=plane.constant;
      Object.defineProperty(plane,'constant',{get() { reads++; return value; }});
    }
    if (standard) view.intersectsBox=view.intersectsBox.bind(view);
    assert.equal(props.intersectsFrustum(view),visible);
    return reads;
  }
  const baseline=probe(-6,true,true);
  probe(0,false); // The reference query also found the final copy.
  const first=probe(-6,true);
  assert(first*2<baseline,'reuse the rejecting plane across instances');
  assert(probe(-5.8,true)<first,'try the last visible instance first');
  probe(6,true);
  probe(-6,true);
  probe(0,false);
  probe(6,true);
}

// Leave specialised draw callbacks in control of their own buffers.
const custom=pair.clone();
const hook=()=>{};
custom.onBeforeRender=hook;
tightenTrackBounds(custom,true);
assert.equal(custom.onBeforeRender,hook);
assert.equal(custom.onAfterRender,T.Object3D.prototype.onAfterRender);

// A single indexed draw can leave a gap as wide as a road. Neither a
// driver's view of the gap nor a shadow view at the edge may change the draw.
const signs=new T.BufferGeometry();
signs.setAttribute('position',new T.Float32BufferAttribute([
  -5,-1,-5, -5,1,-5, -3,0,-5, 5,-1,-5, 5,1,-5, 3,0,-5
],3));
signs.setIndex(Array(64).fill([0,1,2,3,4,5]).flat());
signs.computeBoundingBox();
const row=new T.Mesh(signs);
tightenTrackBounds(row,true);
assert(driver.intersectsObject(row) && driver.intersectsBox(signs.boundingBox));
assert(!row.intersectsFrustum(driver),'empty space between the signs');
for (const x of [-2,2]) {
  light.position.x=x;
  assert(row.intersectsFrustum(volume(light)),'include the tip, not only the centre');
}
assert(!row.intersectsFrustum(driver),'shadow query must be independent');
assert.equal(row.geometry.index.count,384);
signs.setDrawRange(1,3);
assert(row.intersectsFrustum(driver),'an offset draw may join different triangles');
signs.setDrawRange(0,Infinity);
assert(!row.intersectsFrustum(driver));
signs.index.setX(1,3);
signs.index.needsUpdate=true;
assert(row.intersectsFrustum(driver),'a new face spans the old gap');

// Contiguous faces on each side give a tighter single draw. A shadow
// camera may need exactly the opposite half while that draw is pending.
{
  const signs=new T.BufferGeometry();
  signs.setAttribute('position',row.geometry.attributes.position.clone());
  signs.setIndex([...Array(64).fill([0,1,2]),...Array(64).fill([3,4,5])].flat());
  signs.computeBoundingBox();
  const props=new T.Mesh(signs);
  tightenTrackBounds(props,true);
  const left=light.clone(), right=light.clone();
  left.position.x=-4;
  right.position.x=4;
  const before=signs.index.version;
  function expect(start=0,count=Infinity) {
    assert.deepEqual(signs.drawRange,{start,count});
    assert.equal(signs.index.version,before,'leave the index buffer intact');
  }
  function render(camera) {
    assert(props.intersectsFrustum(volume(camera)));
    props.onBeforeRender(null,room,camera);
  }
  render(left);
  expect(0,192);
  render(right);
  expect(192,192);
  props.onAfterRender();
  expect(0,192);
  props.onAfterRender();
  expect();
  signs.setDrawRange(3,378);
  render(left);
  expect(3,378);
  props.onAfterRender();
  signs.setDrawRange(0,Infinity);
  props.onBeforeRender(null,room,new T.ArrayCamera([left,right]));
  expect();
  props.onAfterRender();
  props.frustumCulled=false;
  props.onBeforeRender(null,room,left);
  expect();
  props.onAfterRender();
  props.frustumCulled=true;
  // Both signs have moved. The old right-hand range is no longer safe.
  props.position.x=8;
  props.updateMatrix();
  props.updateMatrixWorld();
  render(right);
  expect();
  props.onAfterRender();
  props.position.x=0;
  props.updateMatrix();
  props.updateMatrixWorld();
  signs.index.needsUpdate=true;
  render(right);
  assert.equal(signs.drawRange.count,Infinity);
  props.onAfterRender();

  const shared=new T.Group(), copy=new T.Mesh(signs), animated=copy.clone();
  animated.name='LiveMobile';
  animated.visible=false;
  shared.add(copy,animated);
  tightenTrackBounds(shared,true);
  assert.equal(copy.onBeforeRender,T.Object3D.prototype.onBeforeRender);
}

// Two small prints in the same spatial bin can sit at opposite ends of
// the index buffer. A long run of other props need not connect them.
// A nested shadow draw looking at the other print must start from scratch.
for (const length of [192,600]) {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-5, .2,0,-5, 0,.2,-5,
    9,0,-5, 9.2,0,-5, 9,.2,-5,
    1,0,-5, 1.2,0,-5, 1,.2,-5
  ],3));
  const middle=Array(length).fill([3,4,5]).flat();
  geometry.setIndex([0,1,2,...middle,6,7,8]);
  geometry.computeBoundingBox();
  const prints=new T.Mesh(geometry);
  tightenTrackBounds(prints,true);
  function renderAt(x,start,count,radius=.25) {
    const camera=new T.OrthographicCamera(-radius,radius,1,-1,.01,20);
    camera.position.x=x;
    assert(prints.intersectsFrustum(volume(camera)));
    prints.onBeforeRender(null,room,camera);
    assert.deepEqual(geometry.drawRange,{start,count});
  }
  renderAt(1,middle.length+3,3);
  renderAt(0,0,3);
  prints.onAfterRender();
  assert.deepEqual(geometry.drawRange,{start:middle.length+3,count:3});
  prints.onAfterRender();
  renderAt(9,3,middle.length);
  prints.onAfterRender();
  // Seeing both ends keeps the entire range, even with an invisible middle.
  renderAt(.5,0,geometry.index.count,.8);
  prints.onAfterRender();
  assert.deepEqual(geometry.drawRange,{start:0,count:Infinity});
  const gap=new T.OrthographicCamera(.4,.8,1,-1,.01,20);
  assert(!prints.intersectsFrustum(volume(gap)));
}

// Only the centre card is in view. On the way in from either end the six
// others miss the camera on six different planes. In particular, swapping
// the previous rejecting plane to the front must not skip plane zero.
{
  const position=[],indices=[];
  function card(x,y,z) {
    const i=position.length/3;
    position.push(x-.1,y-.1,z, x+.1,y-.1,z, x,y+.1,z);
    for (let k=0;k<10;k++) indices.push(i,i+1,i+2);
  }
  for (const d of [6,3]) {
    if (d===3) card(0,0,0);
    card(-d,0,0); card(d,0,0);
    card(0,-d,0); card(0,d,0);
    card(0,0,-d); card(0,0,d);
  }
  const geometry=new T.BufferGeometry().setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.computeBoundingBox();
  const cards=new T.Mesh(geometry);
  cards.position.z=-10;
  tightenTrackBounds(cards,true);
  for (const system of [T.WebGLCoordinateSystem,T.WebGPUCoordinateSystem]) {
    const camera=new T.OrthographicCamera(-1,1,1,-1,8,12);
    camera.coordinateSystem=system;
    camera.updateProjectionMatrix();
    const view=volume(camera), planes=view.clone().planes;
    assert(cards.intersectsFrustum(view));
    assert.deepEqual(view.planes,planes);
    cards.onBeforeRender(null,room,camera);
    assert.deepEqual(geometry.drawRange,{start:180,count:30});
    cards.onAfterRender();
    assert.deepEqual(geometry.drawRange,{start:0,count:Infinity});
  }
  // The slit above the centre row misses every card, most on the same
  // side. Count plane coefficient reads against Three's own box test.
  function checks(camera, visible, standard=false) {
    const view=volume(camera);
    let count=0;
    for (const plane of view.planes) {
      const value=plane.constant;
      Object.defineProperty(plane,'constant',{get() { count++; return value; }});
    }
    if (standard) view.intersectsBox=view.intersectsBox.bind(view);
    assert.equal(cards.intersectsFrustum(view),visible);
    return count;
  }
  const slit=new T.OrthographicCamera(-10,10,2,1,1,20);
  assert(checks(slit,false)*2<checks(slit,false,true),'reuse a plane across the row');

  // Consecutive views see the same centre card. Widening the view keeps
  // it visible but adds earlier and later cards to the submitted range.
  const narrow=new T.OrthographicCamera(-1,1,1,-1,8,12);
  const first=checks(narrow,true);
  narrow.position.x=.2;
  assert(checks(narrow,true)<first,'try the previous visible span before rescanning');
  const wide=new T.OrthographicCamera(-7,7,7,-7,1,20);
  assert(cards.intersectsFrustum(volume(wide)));
  cards.onBeforeRender(null,room,wide);
  assert.deepEqual(geometry.drawRange,{start:0,count:indices.length});
  // The shadow camera misses the entire batch even with a warm hint.
  assert(!cards.intersectsFrustum(volume(slit)));
  cards.onAfterRender();
  assert.deepEqual(geometry.drawRange,{start:0,count:Infinity});
}

// The packed position starts inside a strided record. Surrounding words
// and the prefix of the underlying buffer must never enter the bounds.
for (const normalized of [false,true]) {
  const unit=65535/15;
  const data=new Uint16Array(3+6*5).fill(65535).subarray(3);
  const points=[[0,0,1],[0,2,1],[2,1,0],[10,0,1],[10,2,1],[8,1,2]];
  points.forEach((xyz,i)=>data.set(xyz.map(v=>v*unit),5*i+1));
  const positions=new T.InterleavedBufferAttribute(new T.InterleavedBuffer(data,5),3,1,normalized);
  const geometry=new T.BufferGeometry().setAttribute('position',positions);
  geometry.setIndex([...Array(64).fill([0,1,2]),...Array(64).fill([3,4,5])].flat());
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry);
  mesh.position.set(-5,-1,-6);
  mesh.scale.setScalar(normalized ? 15 : 1/unit);
  let reads=0;
  const getX=positions.getX.bind(positions);
  positions.getX=i=>{ reads++;return getX(i); };
  tightenTrackBounds(mesh,true);
  assert.equal(reads,normalized ? geometry.index.count : 0,'only normalised coordinates need conversion');
  const boxes=[];
  mesh.intersectsFrustum({intersectsSphere:()=>true,intersectsBox:box=>{
    boxes.push(box);
    return boxes.length===1;
  }});
  assert.equal(boxes.length,3);
  for (const [side,x] of [-4,4].entries()) {
    const box=boxes[side+1];
    const expected=new T.Box3(new T.Vector3(x-1,-1,-6+side),new T.Vector3(x+1,1,-5+side)).expandByScalar(.001);
    assert(box.min.distanceTo(expected.min)<1e-10 && box.max.distanceTo(expected.max)<1e-10);
    const camera=light.clone();
    camera.position.x=x;
    assert(mesh.intersectsFrustum(volume(camera)));
    mesh.onBeforeRender(null,room,camera);
    assert.deepEqual(geometry.drawRange,{start:side*192,count:192});
    mesh.onAfterRender();
  }
}

// Check the actual packed GLBs. Quantized coordinates and the non-uniform
// transforms of individual instances must remain inside the culling boxes.
const base = new URL('../public/',import.meta.url);
const asset = name => readFile(new URL(name,base));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new T.Texture()}));
async function loadAsync(path) {
  const bytes=await asset(path);
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
}
for (const {id} of engine.catalog.tracks) {
  const {scene}=await loadAsync('models/tracks/'+id+'.glb');
  tightenTrackBounds(scene,true);
  let tested = 0;
  scene.traverse(node=>{
    if (!node.isMesh || !Object.hasOwn(node,'intersectsFrustum')) return;
    const geometry = node.geometry;
    const actual = new T.Box3().setFromBufferAttribute(geometry.attributes.position);
    const matrix = new T.Matrix4();
    let i = 0;
    // Visit every box in this draw call by rejecting each intersect test.
    const expected=(node.boundingSphere ?? geometry.boundingSphere).clone().applyMatrix4(node.matrixWorld);
    let first;
    const sphereCheck={intersectsSphere:sphere=>{
      assert(sphere.equals(expected));
      first ??= sphere;
      assert.equal(sphere,first,'reuse world bounds across camera and shadow passes');
      return false;
    }};
    assert(!node.intersectsFrustum(sphereCheck));
    assert(!node.intersectsFrustum(sphereCheck));
    node.intersectsFrustum({intersectsSphere:()=>true,intersectsBox:box=>{
      if (node.isInstancedMesh) node.getMatrixAt(i,matrix);
      else matrix.identity();
      matrix.premultiply(node.matrixWorld);
      assert(box.containsBox(actual.clone().applyMatrix4(matrix)),id+' '+node.name+' '+i);
      ++i;
      return false;
    }});
    assert.equal(i,node.count);
    tested += i;
    // Culling and shadow tests still need these meshes, but their fixed
    // transforms should not be visited during an ordinary frame.
    node.updateMatrixWorld=()=>assert.fail(id+' revisited '+node.name);
  });
  assert(tested > 0, id+' was not culled');
  scene.updateMatrixWorld();
}

// Inspect the installed meshes including the Studio replacements. Reject
// every inner bound to collect the cells, then verify independently that
// each whole triangle fits in at least one of them, including its long edges.
function checkClusters(scene,id) {
  const batches=[];
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3();
  scene.traverseVisible(node=>{
    if (node.matrixAutoUpdate || !node.isMesh || node.isInstancedMesh || !Object.hasOwn(node,'intersectsFrustum')) return;
    const cells=[];
    let coarse,sphere;
    node.intersectsFrustum({
      intersectsSphere(s) { sphere=s;return true; },
      intersectsBox(box) {
        if (!coarse) { coarse=box;return true; }
        cells.push(box);
        return false;
      }
    });
    if (!cells.length) return;
    const {attributes:{position},index}=node.geometry;
    for (let i=0;i<index.count;i+=3) {
      a.fromBufferAttribute(position,index.getX(i)).applyMatrix4(node.matrixWorld);
      b.fromBufferAttribute(position,index.getX(i+1)).applyMatrix4(node.matrixWorld);
      c.fromBufferAttribute(position,index.getX(i+2)).applyMatrix4(node.matrixWorld);
      if (!cells.some(box=>box.containsPoint(a) && box.containsPoint(b) && box.containsPoint(c)))
        assert.fail(id+' uncovered triangle '+i/3+' on '+node.name);
    }
    batches.push({node,sphere,coarse,cells,triangles:index.count/3});
  });
  return batches;
}

// Use the packed vertices and each original instance transform to check
// every copy omitted by a draw. Include the first and last bounds.
function instanceRows(scene) {
  const rows=[], matrix=new T.Matrix4();
  scene.traverseVisible(node=>{
    if (!node.isInstancedMesh || node.count<2 || !Object.hasOwn(node,'intersectsFrustum')) return;
    const local=new T.Box3().setFromBufferAttribute(node.geometry.attributes.position);
    const boxes=[];
    for (let i=0;i<node.count;i++) {
      node.getMatrixAt(i,matrix);
      boxes.push(local.clone().applyMatrix4(matrix.premultiply(node.matrixWorld)));
    }
    rows.push({node,boxes,version:node.instanceMatrix.version});
  });
  return rows;
}
// Verify excluded triangles independently from the runtime's grouping.
// The exact world box of every omitted face must miss this view.
const omitted=new T.Box3(), vertex=new T.Vector3();
let clipped=0, submittedIndices=0;
let borderTriangles=0, submittedBorder=0;
function checkRange(node,camera,view) {
  const {geometry,matrixWorld}=node;
  const {index,attributes:{position}}=geometry;
  node.onBeforeRender(null,null,camera);
  const {start,count}=geometry.drawRange;
  const end=Math.min(start+count,index.count);
  assert(start>=0 && end>start && start%3===0 && end%3===0);
  function checkOutside(from,to) {
    for (let i=from;i<to;i+=3) {
      omitted.makeEmpty();
      for (let v=i;v<i+3;v++) {
        omitted.expandByPoint(vertex.fromBufferAttribute(position,index.getX(v)).applyMatrix4(matrixWorld));
      }
      if (view.intersectsBox(omitted)) assert.fail(node.name+' clipped visible triangle '+i/3);
    }
  }
  checkOutside(0,start);
  checkOutside(end,index.count);
  node.onAfterRender();
  assert.equal(geometry.drawRange.start,0);
  assert.equal(geometry.drawRange.count,Infinity);
  return end-start;
}

let views=0, draws=0, triangles=0, totalCopies=0, drawnCopies=0;
let movingDraws=0, movingSkipped=0, movingFaces=0, savedFaces=0;
function checkCameras(id,batches,rows,scene,animate,specialStageID) {
  const props=[];
  scene.traverseVisible(node=>{
    if (!node.isMesh) return;
    let live=false, indoor=false;
    node.traverseAncestors(parent=>{
      live ||= parent.name.startsWith('Live');
      indoor ||= parent.name.startsWith('CockpitEnclosure');
    });
    if (live) props.push({node,indoor});
  });
  assert(props.length>0,id);
  const overhead=new OverviewCamera(), pilot=new CockpitCamera(72,1.6,.015,90);
  if (specialStageID) pilot.coordinateSystem=overhead.coordinateSystem=T.WebGPUCoordinateSystem;
  const reference=new T.OrthographicCamera();
  // Three's lookAt builds a view with the old orientation before turning.
  // Only the normal updateMatrixWorld in volume() should build our view.
  overhead.updateWorldMatrix=()=>assert.fail('premature overview camera update');
  engine.start({track:id,driver:'baron',seed:42,mode:specialStageID?'special':'championship',specialStageID});
  // The border is a separate draw spanning the whole room. Check its
  // visible range in both cameras without changing the packed scenery.
  const layout=engine.step(0,{},1.6,false,true).seasonTrack ?? engine.catalog.tracks.find(t=>t.id===id);
  const overlay=new T.Scene();
  assert(installRouteBorder(overlay,new T.Group(),layout.border,false,!!specialStageID));
  const [border]=checkClusters(overlay.getObjectByName('Handmade route border'),layout.id);
  assert(border);
  const drawsToCheck=[...batches,border];
  const lastClip=clipped, previous=draws, skipped=totalCopies-drawnCopies;
  for (let frame=0;frame<120;frame++) {
    const {camera:c}=engine.step(.2,{},1.6,false,true);
    overhead.follow(c,1.6,.2,false,false);
    reference.position.set(c.x,overhead.deck+9,c.z+9*.26795);
    reference.lookAt(c.x,overhead.deck,c.z);
    reference.updateMatrixWorld();
    pilot.position.fromArray(c.eye);
    pilot.lookAt(new T.Vector3().fromArray(c.forward).add(pilot.position));
    pilot.fov=c.fov;
    pilot.updateProjectionMatrix();
    animate(.1,false,false);
    scene.updateMatrixWorld();
    for (const camera of [overhead,pilot]) {
      const view=volume(camera);
      if(camera===overhead) {
        assert(camera.matrixWorld.equals(reference.matrixWorld),layout.id+' overview pose');
        assert(camera.matrixWorldInverse.equals(reference.matrixWorldInverse),layout.id+' overview view');
      }
      for (const {node,indoor} of props) {
        if (indoor && camera===overhead) continue;
        if (!view.intersectsObject(node)) continue;
        checkMovingBox(node);
        const {index,attributes:{position}}=node.geometry;
        movingDraws++;
        movingFaces+=index.count/3;
        if (node.intersectsFrustum(view)) continue;
        // Rebuild from the decoded vertices at the current pose, without
        // relying on the cached local bounding box or its transform.
        omitted.makeEmpty();
        for (let i=0;i<position.count;i++) {
          omitted.expandByPoint(vertex.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld));
        }
        assert(!view.intersectsBox(omitted),id+' lost moving '+node.name);
        movingSkipped++;
        savedFaces+=index.count/3;
      }
      for (const batch of drawsToCheck) {
        const before=view.intersectsSphere(batch.sphere) && view.intersectsBox(batch.coarse);
        const visible=batch.node.intersectsFrustum(view);
        assert.equal(visible,before && batch.cells.some(box=>view.intersectsBox(box)));
        const submitted=visible ? checkRange(batch.node,camera,view) : 0;
        if (batch===border) {
          borderTriangles+=batch.triangles;
          submittedBorder+=submitted/3;
        } else if (visible) {
          submittedIndices+=submitted;
          clipped+=batch.triangles*3-submitted;
        } else if (before) { draws++;triangles+=batch.triangles; }
      }
      for (const {node,boxes,version} of rows) {
        if (!node.intersectsFrustum(view)) continue;
        node.onBeforeRender(null,null,camera);
        assert(node.count>0 && node.count<=boxes.length);
        for (let i=node.count;i<boxes.length;i++) {
          if (view.intersectsBox(boxes[i])) assert.fail(id+' lost '+node.name+' instance '+i);
        }
        totalCopies+=boxes.length;
        drawnCopies+=node.count;
        node.onAfterRender();
        assert.equal(node.count,boxes.length);
        assert.equal(node.instanceMatrix.version,version);
      }
      views++;
    }
  }
  // Don't carry this animation clock into a special stage or the traversal test.
  animate(0,true,false);
  scene.updateMatrixWorld();
  assert(clipped>lastClip,'no triangle ranges trimmed on '+(specialStageID ?? id));
  assert(totalCopies-drawnCopies>skipped,'no clipped instances on '+(specialStageID ?? id));
  assert(draws>previous,'no culling benefit on '+(specialStageID ?? id));
}

// Replay twelve seconds of each assembled room with the real GLBs and
// placeholder textures. Compare every transform (even hidden ones) against
// Three's full traversal at the same instant. Count visits, not frame time.
const textures={loadAsync:async()=>new T.Texture()};
let walked=0, checked=0;
for (const track of engine.catalog.tracks) {
  const {id}=track, {scene}=await loadAsync('models/tracks/'+id+'.glb');
  assert(await installStudio(scene,'tracks/'+id,track,{loadAsync},textures,base));
  const {width,height}=lightAtlas(id);
  addFloorLight(scene,id,new T.Texture({width,height}),false);
  const parent=new T.Scene();
  parent.matrixAutoUpdate=false;
  parent.add(scene);
  const animate=sceneryMotion(scene,id,false), full=scene.updateMatrixWorld;
  tightenTrackBounds(scene,true);
  const clusters=checkClusters(scene,id), rows=instanceRows(scene);
  checkCameras(id,clusters,rows,scene,animate);
  for (const stage of engine.catalog.season.stages) {
    if (stage.trackID===id) checkCameras(id,clusters,rows,scene,animate,stage.id);
  }
  const nodes=[];
  let count=0;
  scene.traverse(node=>{
    const update=node.updateMatrixWorld;
    node.updateMatrixWorld=function(force) { count++; update.call(this,force); };
    nodes.push(node);
  });
  const saved=nodes.map(()=>new T.Matrix4());
  for(let frame=0;frame<720;frame++) {
    animate(frame===120?0:1/60,frame>=120 && frame<180,frame>=600,[3.3,.34,-5]);
    if(frame===60 || frame===180) {
      parent.position.z=frame===60 ? .7 : 0;
      parent.updateMatrix();
    }
    if(frame===300 || frame===360) {
      scene.position.y=frame===300 ? -.6 : 0;
      scene.updateMatrix();
    }
    count=0;
    parent.updateMatrixWorld();
    walked+=count;
    for(let i=0;i<nodes.length;i++) saved[i].copy(nodes[i].matrixWorld);
    count=1; // Call the original root directly, then count its descendants.
    full.call(scene,true);
    assert.equal(count,nodes.length);
    for(let i=0;i<nodes.length;i++) {
      if(!saved[i].equals(nodes[i].matrixWorld)) assert.fail(id+' frame '+frame+' stale '+nodes[i].name);
    }
    checked+=count;
  }
}
assert(movingSkipped>0 && savedFaces>0);
console.log(movingDraws,'animated draws,',movingSkipped,'skipped,',savedFaces,'of',movingFaces,'triangles');
assert(draws>0 && triangles>0);
assert(submittedBorder>0 && submittedBorder<borderTriangles);
console.log(borderTriangles,'route border triangles,',submittedBorder,'submitted');
console.log((submittedIndices+clipped)/3,'triangles in visible clusters,',submittedIndices/3,'submitted');
console.log(totalCopies,'instances in visible batches,',drawnCopies,'submitted');
console.log(views,'views of nine layouts,',draws,'empty decor draws skipped,',triangles,'triangles');
assert(walked<checked);
console.log(checked,'world matrices matched with',walked,'scenery visits.');
console.log('Six packed tracks, static traversal, instanced bounds, viewport edges, shadow cameras and moving props passed.');

// Replay both winter cameras against the complete 192-flake set. Check
// the seeded paths independently using the original per-flake angles.
let seed=127;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const paths=Array.from({length:192},()=>({
  x:random()*32-2, y:random()*10, z:2-random()*26, radius:.042+.032*random(), phase:random()*Math.PI*2
}));
function winter() {
  const root=new T.Group();
  root.name='winter-edge';
  const step=sceneryMotion(root,'christmas-garden',false);
  tightenTrackBounds(root,true);
  return {root,step,snow:root.getObjectByName('Garden snowfall')};
}
// Rebuild the original sixty corners to check winding, exact positions and
// the cool lower edge. The colour is shared only at identical positions.
{
  const {geometry,material,instanceMatrix}=winter().snow;
  assert.deepEqual(Object.keys(geometry.attributes),['position','color','snowPose']);
  const {position,color,snowPose}=geometry.attributes;
  assert.equal(instanceMatrix,undefined,'no second stream of matrices');
  assert(material.positionNode && snowPose.isInstancedBufferAttribute);
  assert.equal(snowPose.meshPerAttribute,1);
  assert.equal(snowPose.itemSize,4);
  assert.equal(snowPose.usage,T.StreamDrawUsage);
  assert.equal(snowPose.array.byteLength,192*16);
  assert.equal(geometry.attributes.position.count,12);
  assert.equal(geometry.attributes.color.count,12);
  const bytes=position.array.byteLength+color.array.byteLength+geometry.index.array.byteLength;
  assert.equal(bytes,408);
  const corners=geometry.toNonIndexed().attributes;
  const original=new T.IcosahedronGeometry().attributes.position;
  assert.deepEqual(corners.position.array,original.array);
  const frost=new T.Color(0x418cce).toArray().map(Math.fround);
  for(let i=0;i<original.count;i++) {
    const tint=Array.from(corners.color.array.subarray(i*3,i*3+3));
    assert.deepEqual(tint,original.getY(i)<.5 ? frost : [1,1,1]);
  }
}
const sphere=new T.Sphere(), fullFrame=new T.Vector4(), packedFrame=new T.Vector4();
let candidates=0, submitted=0;
for (const aspect of [1.6,.6]) for (const specialStageID of [undefined,'etoile-polaire']) {
  let time=0;
  const all=winter(), view=winter(), phone=winter(), buffer=view.snow.geometry.attributes.snowPose;
  // A dirty world matrix keeps the reference field unculled on camera cuts.
  all.root.matrixWorldNeedsUpdate=true;
  const pilot=new CockpitCamera(72,aspect,.015,90), overhead=new OverviewCamera();
  if (specialStageID) pilot.coordinateSystem=overhead.coordinateSystem=T.WebGPUCoordinateSystem;
  engine.start({track:'christmas-garden',driver:'baron',seed:42,
    mode:specialStageID?'special':'championship',specialStageID});
  for(let frame=0;frame<720;frame++) {
    const inside=frame%240>=120, camera=inside?pilot:overhead;
    const dt=frame && frame%120===0 ? 0 : 1/60;
    const {camera:c}=engine.step(dt,{},aspect,false,true);
    overhead.follow(c,aspect,dt,false,inside);
    if(inside) {
      pilot.position.fromArray(c.eye);
      pilot.lookAt(new T.Vector3().fromArray(c.forward).add(pilot.position));
      pilot.fov=c.fov;
      pilot.updateProjectionMatrix();
    }
    const eye=inside?c.eye:null;
    all.step(dt,false,false,eye,camera);
    view.step(dt,false,false,eye,camera);
    // The full profile computes its own clip matrix. The phone reuses
    // the current frame's matrix from culling the cars, even on a cut.
    const carClip=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    phone.step(dt,false,true,eye,camera,null,carClip);
    const frustum=volume(camera);
    time+=dt;
    assert.equal(all.snow.count,paths.length);
    let packed=0, light=0;
    for(let i=0;i<all.snow.count;i++) {
      fullFrame.fromBufferAttribute(all.snow.geometry.attributes.snowPose,i);
      const p=paths[i], r=fullFrame.w;
      const x=p.x+.37*Math.sin(time*.8+p.phase)+.25*Math.sin(time*1.1);
      const y=10-(p.y+time*(.76+.31*(i%3)))%10;
      const z=p.z+.22*Math.cos(time*.73+p.phase);
      const fade=eye ? T.MathUtils.smoothstep(
        (x-eye[0])**2+(y-eye[1])**2+(z-eye[2])**2,1.5,8) : 1;
      assert.equal(r,Math.fround(p.radius*fade*Math.min(1,y*2,10-y)));
      sphere.center.copy(fullFrame);
      assert.equal(sphere.center.x,Math.fround(x));
      assert.equal(sphere.center.y,Math.fround(y));
      assert.equal(sphere.center.z,Math.fround(z));

      // Keep the 1 mm screen-edge margin in either direction, allowing
      // 10 micrometres for the float32 rounding of the uploaded centres.
      if(packed<view.snow.count) {
        packedFrame.fromBufferAttribute(buffer,packed);
        if(packedFrame.equals(fullFrame)) {
          sphere.radius=r+.00101;
          assert(frustum.intersectsSphere(sphere),'offscreen snow at '+frame+' flake '+i);
          packed++;
          if(i<96)light++;
          continue;
        }
      }
      sphere.radius=r+.00099;
      assert(!frustum.intersectsSphere(sphere),'lost snow at '+frame+' flake '+i);
    }
    assert.equal(packed,view.snow.count);
    assert.equal(view.snow.visible,packed>0);
    // A narrow cockpit can point away from all 96 mobile flakes. Every
    // flake that does enter the frame must follow the same path on mobile.
    assert.equal(phone.snow.visible,light>0);
    assert.equal(phone.snow.count,light);
    assert.deepEqual(phone.snow.geometry.attributes.snowPose.array.subarray(0,light*4),buffer.array.subarray(0,light*4));
    if(packed)assert.deepEqual(buffer.updateRanges,[{start:0,count:packed*4}]);
    if(frame%3)buffer.clearUpdateRanges(); // also simulate a skipped upload
    candidates+=all.snow.count;
    submitted+=packed;
  }
  // A cut to an empty view and back must work without advancing the clock.
  const version=buffer.version;
  view.step(0,false,false,null,pilot);
  assert.equal(buffer.version,version,'an unchanged pause should not trigger a new upload');
  overhead.position.set(200,200,200);
  overhead.lookAt(200,200,201);
  view.step(0,false,false,null,overhead);
  assert(!view.snow.visible && !view.snow.count && buffer.version===version);
  view.step(0,false,false,null,pilot);
  assert(view.snow.visible && buffer.version===version+1);
  view.step(0,true,false,null,pilot);
  assert(!view.snow.visible && buffer.version===version+1);
  view.step(1/60,false,true,null);
  assert(view.snow.visible && view.snow.count===96 && buffer.version===version+2);
}
assert(submitted>0 && submitted<candidates/2);
console.log('Two winter tracks, portrait and landscape, complete and packed snow matched,',candidates,'->',submitted,'flakes,',submitted*16,'pose bytes');

// Cut between a distant view containing all weather, a thin depth slice
// and a view where only the side planes can reject particles. Reuse the
// paused positions so a stale plane index would change the packed result.
for(const [id,budget] of [['forest-picnic',24],['christmas-garden',192]]) {
  const root=new T.Group(), step=sceneryMotion(root,id,false);
  root.updateMatrixWorld(true);
  const [field]=root.children;
  const camera=new T.OrthographicCamera(-60,60,40,-40,.1,120);
  camera.position.set(0,0,40);
  const distance=T.Plane.prototype.distanceToPoint;
  let checks=0;
  try {
    T.Plane.prototype.distanceToPoint=function(point) {
      checks++;
      return distance.call(this,point);
    };
    step(.1,false,false,null,camera);
    assert.equal(field.count,budget);
    assert(checks<=4*budget+2,'no per-particle near/far checks when the entire field fits');
  } finally {
    T.Plane.prototype.distanceToPoint=distance;
  }
  function depthSlice(near,far) {
    camera.near=near;
    camera.far=far;
    camera.updateProjectionMatrix();
    step(0,false,false,null,camera);
    return field.count;
  }
  const nearCut=depthSlice(45,120), farCut=depthSlice(.1,53);
  assert(nearCut<budget && farCut<budget && nearCut+farCut>budget);
  assert.equal(depthSlice(45,53),nearCut+farCut-budget,'both cuts apply to '+id);
  camera.near=.1;
  camera.far=120;
  camera.right=-5;
  camera.rotation.z=.001; // Bypass the axis-aligned column shortcut.
  camera.updateProjectionMatrix();
  step(0,false,false,null,camera);
  assert.equal(field.count,0,'formerly depth-clipped particles still need the right plane');
  camera.right=60;
  camera.updateProjectionMatrix();
  step(0,false,false,null,camera);
  assert.equal(field.count,budget);

  // Move only the track. A borrowed matrix must stay in world space
  // and the clear area around the players must not update the camera.
  const carClip=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const saved=carClip.clone();
  camera.updateWorldMatrix=()=>assert.fail('weather repeated the car camera update');
  for(const x of [100,0]) {
    root.position.x=x;
    root.updateMatrixWorld(true);
    step(0,false,false,null,camera,[{playerIndex:0,x:0,y:0,height:0}],carClip);
    assert.equal(field.count,x ? 0 : budget,id+' local weather bounds');
    assert(carClip.equals(saved));
  }
}

// All particles fall below this slit. The next frame should need just
// that plane. Cut to an empty view on the left, then to the whole field
// while paused: the hint must never stand in for testing the current view.
for(const [id,budget] of [['forest-picnic',24],['christmas-garden',192]]) {
  const root=new T.Group(), step=sceneryMotion(root,id,false);
  const camera=new T.OrthographicCamera(-100,100,80,60,.1,150);
  camera.position.z=10;
  root.updateMatrixWorld(true);
  const [field]=root.children;
  const distance=T.Plane.prototype.distanceToPoint;
  let checks=0;
  try {
    T.Plane.prototype.distanceToPoint=function(point) {
      checks++;
      return distance.call(this,point);
    };
    step(1/60,false,false,null,camera);
    assert(!field.visible && checks>budget);
    checks=0;
    step(1/60,false,false,null,camera);
    assert(!field.visible);
    assert.equal(checks,budget,'one plane per particle outside the same edge');
    camera.position.set(-200,-70,10);
    checks=0;
    step(0,false,false,null,camera);
    assert(!field.visible);
    assert.equal(checks,0,'discard whole columns before testing each sphere');
    // A roll breaks X alignment. Now plane zero, displaced by the
    // previous vertical hint, is the only one excluding the whole set.
    camera.rotation.z=.001;
    step(0,false,false,null,camera);
    assert(!field.visible && checks>=budget,'fall back to testing the actual planes');
    // Keep X wide open. At this tilt the complete gusts and all snow
    // paths project between -3 and 27, even at their highest point.
    const tilted=new T.OrthographicCamera(-40,40,40,30,.1,100);
    tilted.position.set(0,20,5);
    tilted.lookAt(0,0,0);
    const south=tilted.clone();
    south.top=-10;
    south.bottom=-20;
    south.updateProjectionMatrix();
    const away=new CockpitCamera(72,1.6,.015,90);
    away.position.set(14,2,-25); // Looks north with all particles behind it.
    // All particles are in front of both portrait cameras. Even at the
    // farthest depth (under 29) the half-width stays below 13.
    const west=new CockpitCamera(72,.6,.015,90), east=west.clone();
    west.position.set(-16,2,4);
    east.position.set(44,2,4);
    for(const cut of [tilted,south,away,west,east]) {
      checks=0;
      step(0,false,false,null,cut);
      assert(!field.visible && !field.count);
      assert.equal(checks,0,'discard whole paths before sphere tests in '+id);
    }
  } finally {
    T.Plane.prototype.distanceToPoint=distance;
  }
  camera.position.x=0;
  step(0,false,false,null,camera);
  assert(field.visible && field.count===budget,'recover the whole field on a paused cut');
}

// Sweep across all four gusts and through the cockpit's side planes.
// Compare the packed draw against the unculled leaves, including rotation
// and the windscreen fade. Allow for Float32 upload at each clipping edge.
{
  function forest() {
    const root=new T.Group(), step=sceneryMotion(root,'forest-picnic',false);
    root.updateMatrixWorld(true);
    const [field]=root.children;
    return {step,field,poses:field.geometry.attributes.poseOrigin.data.array};
  }
  const all=forest(), view=forest();
  all.field.parent.matrixWorldNeedsUpdate=true; // Same unculled reference as for snow.
  const top=new OverviewCamera(), pilot=new CockpitCamera(66,.64,.015,90);
  pilot.coordinateSystem=T.WebGPUCoordinateSystem;
  const spin=new T.Euler(), rotation=new T.Matrix4(), expected=new Float32Array(12);
  const depth=[4.5,9,13.5,17.4], scale=new T.Vector3(), glass=new T.Vector3();
  let shown=0, hidden=0, time=0;
  for(let frame=0;frame<360;frame++) {
    const inside=frame%60>=30, low=frame%80<40;
    const dt=frame && frame%30===0 ? 0 : 1/30;
    const x=14+10*Math.sin(frame*.04), z=-11+9*Math.cos(frame*.07);
    const eye=inside ? [x,1.2,z] : null;
    if(inside) {
      pilot.position.fromArray(eye);
      pilot.rotation.set(.12,frame*.16,.05);
    } else top.follow({x,y:0,z,height:6},1.6,dt,false,false);
    const camera=inside ? pilot : top;
    all.step(dt,false,false,eye,camera);
    view.step(dt,false,low,eye,camera);
    const frustum=volume(camera);
    time+=dt;
    const t=2*Math.PI*time/7.5, flow=time/7.5+.18+.065*Math.sin(t)-.012*Math.sin(2*t);
    let packed=0;
    for(let i=0;i<(low?12:24);i++) {
      const leaf=all.poses.subarray(12*i,12*i+12);
      // Check the packed YZX axes against Three, independently of both
      // weather draws. Use unrounded centres for the windscreen fade.
      const phase=2.4*i, sway=Math.sin(2*t+phase), band=i%4;
      const cycle=flow+.25*band+.031*(i>>2), u=cycle-Math.floor(cycle);
      const px=-2+34*u, py=1.66+.61*Math.sin(3*t+phase)+.28*Math.cos(5*t-phase);
      const pz=-depth[band]+1.12*sway+.52*Math.cos(3*t-phase);
      let size=(.30+.05*Math.cos(phase))*T.MathUtils.smoothstep(Math.min(u,1-u),0,.06);
      if(eye)size*=T.MathUtils.smoothstep(
        sphere.center.set(px,py,pz).distanceTo(glass.fromArray(eye)),2,4);
      spin.set(4*t+phase,.45*sway,.34*Math.cos(3*t+phase),'YZX');
      rotation.makeRotationFromEuler(spin).scale(scale.setScalar(size)).setPosition(px,py,pz);
      for(let j=0;j<12;j++)expected[j]=rotation.elements[j+Math.floor(j/3)];
      assert.deepEqual(leaf,expected,'leaf '+i+' pose at frame '+frame);
      sphere.center.fromArray(leaf,9);
      const radius=.51*Math.hypot(leaf[0],leaf[1],leaf[2])+.001;
      if(packed<view.field.count && leaf[9]===view.poses[12*packed+9]) {
        sphere.radius=radius+.00001;
        assert(frustum.intersectsSphere(sphere),'offscreen leaf');
        assert.deepEqual(view.poses.subarray(12*packed,12*packed+12),leaf);
        packed++;
        shown++;
      } else {
        sphere.radius=radius-.00001;
        assert(!frustum.intersectsSphere(sphere),'missing visible leaf');
        hidden++;
      }
    }
    assert.equal(view.field.count,packed);
    assert.equal(view.field.visible,packed>0);
  }
  assert(shown>0 && hidden>0);
}

// The tilted camera can put high flakes and leaves right over a car at a
// different ground position. Frame the entire field to keep instance order.
for(const [id,budget] of [['forest-picnic',24],['christmas-garden',192]]) {
  const ghost={visible:false,position:new T.Vector3(),paintMaterial:{opacity:.64}};
  const root=new T.Group(), step=sceneryMotion(root,id,false,ghost);
  const [field]=root.children, {snowPose,poseOrigin}=field.geometry.attributes;
  const buffer=snowPose ?? poseOrigin.data;
  const stride=buffer.stride ?? buffer.itemSize;
  assert.equal(stride,id==='forest-picnic'?12:4);
  assert.equal(buffer.array.byteLength,budget*stride*4);
  assert.equal(field.instanceMatrix,undefined,'no secondary upload of full matrices');
  function scale(array,i) {
    if(snowPose)return array[4*i+3];
    const length=j=>Math.hypot(array[j],array[j+1],array[j+2]);
    return Math.max(length(12*i),length(12*i+3),length(12*i+6));
  }
  const camera=new T.OrthographicCamera(-40,40,32,-32,.1,80);
  const tilt=Math.PI/12;
  camera.position.set(14,24,-11+24*Math.tan(tilt));
  camera.lookAt(14,0,-11);
  root.updateMatrixWorld(true);
  step(.1,false,false);
  const original=buffer.array.slice();
  function driver(i,playerIndex,offset=0) {
    const start=stride*i+(snowPose?0:poseOrigin.offset);
    const [x,y,z]=original.subarray(start,start+3);
    const height=.25, chassisLift=.08, rescueLift=.42;
    const north=-z+(y-height-chassisLift-rescueLift)*Math.tan(tilt)+offset/Math.cos(tilt);
    return {playerIndex,x:100*x,y:100*north,height,chassisLift,rescueLift};
  }
  const racers=[driver(2,null),driver(0,0),driver(1,1)];
  function replay() {
    step(0,true,false);
    assert(!field.visible);
    step(.1,false,false,null,camera,racers);
    assert.equal(field.count,budget);
  }
  replay();
  for(const i of [0,1]) {
    assert.equal(scale(buffer.array,i),0,'clear both human drivers in '+id);
  }
  assert.deepEqual(buffer.array.subarray(2*stride,3*stride),original.subarray(2*stride,3*stride),'leave the AI scenery intact');
  racers[0]=driver(0,0,.925);
  racers[1]=driver(0,1,.925);
  racers.pop();
  replay();
  const ratio=scale(buffer.array,0)/scale(original,0);
  assert(Math.abs(ratio-.5)<.00001,'one soft edge at the visible body height, even in a close duel');
  racers[0].eliminated=racers[1].eliminated=true;
  replay();
  assert.deepEqual(buffer.array,original,'hidden drivers leave no holes');

  // A paused quality switch must resize the draw at the same simulation time.
  const version=buffer.version;
  for(const low of [true,false]) {
    const count=low ? budget/2 : budget;
    step(0,false,low,null,camera,racers);
    assert.equal(field.count,count);
    assert.equal(buffer.version,version+(low?1:2));
    assert.deepEqual(buffer.array.subarray(0,stride*count),original.subarray(0,stride*count));
    assert.deepEqual(buffer.updateRanges,[{start:0,count:stride*count}]);
    step(0,false,low,null,camera,racers);
    assert.equal(buffer.version,version+(low?1:2),'unchanged pause writes nothing');
  }

  // Switch cameras on the first frame after resuming (dt = 0).
  // The first particle is centred 30 cm in front of the new camera.
  const pilot=new CockpitCamera(72,1.6,.015,90);
  const start=snowPose ? 0 : poseOrigin.offset;
  const centre=original.subarray(start,start+3);
  pilot.position.fromArray(centre);
  pilot.position.z+=.30;
  const eye=pilot.position.toArray();
  assert(scale(original,0)>0);
  for(const low of [false,true]) {
    step(0,false,low,eye,pilot);
    assert(field.count>0);
    assert.deepEqual(buffer.array.subarray(start,start+3),centre);
    assert.equal(scale(buffer.array,0),0,'clear the windshield on the cut to '+id);
    const frame=buffer.version;
    step(0,false,low,eye,pilot);
    assert.equal(buffer.version,frame,'no upload for a stationary cockpit');
    step(0,false,low,null,camera);
    const end=stride*(low?budget/2:budget);
    assert.deepEqual(buffer.array.subarray(0,end),original.subarray(0,end),'restore the same overhead field');
  }

  // The replay uses the spare seat only in solo overhead view. The same
  // frozen weather must respond immediately to the replay preference.
  racers.length=1;
  racers[0]=driver(1,0);
  for(const low of [false,true]) {
    const redraw=()=>step(0,false,low,null,camera,racers);
    const p=driver(0,0);
    ghost.position.set(p.x/100,p.height+p.chassisLift+p.rescueLift,-p.y/100);
    ghost.visible=true;
    redraw();
    assert.equal(field.count,low?budget/2:budget);
    assert.equal(scale(buffer.array,0),0,'clear the projected ghost in '+id);
    assert.equal(scale(buffer.array,1),0,'keep the driver clear in '+id);
    const frame=buffer.version;
    redraw();
    assert.equal(buffer.version,frame);
    // At fixed time and opacity the replay may have moved to another
    // position. Only its current projection should clear the weather.
    ghost.position.x+=1.3;
    redraw();
    assert.deepEqual(buffer.array.subarray(0,stride),original.subarray(0,stride),'ghost moved in '+id);
    ghost.position.x=p.x/100;
    // At 16 % opacity the same soft edge moves to 40 % of its
    // original radius. Keep the simulation and camera stationary.
    ghost.position.x+=.925*.4;
    ghost.paintMaterial.opacity=.16;
    redraw();
    assert(Math.abs(scale(buffer.array,0)/scale(original,0)-.5)<.00001);
    ghost.paintMaterial.opacity=.64;
    redraw();
    assert.equal(scale(buffer.array,0),0);
    ghost.visible=false;
    redraw();
    assert.deepEqual(buffer.array.subarray(0,stride),original.subarray(0,stride));
    assert.equal(scale(buffer.array,1),0);

    racers[0]=driver(0,0);
    redraw();
    assert.equal(scale(buffer.array,0),0,'driver moved in '+id);
    assert.deepEqual(buffer.array.subarray(stride,2*stride),original.subarray(stride,2*stride));
    const stopped=buffer.version;
    racers[0]=driver(0,0);
    redraw();
    assert.equal(buffer.version,stopped,'same projection with a fresh snapshot');
    racers[0].eliminated=true;
    redraw();
    assert.deepEqual(buffer.array.subarray(0,stride),original.subarray(0,stride),'driver disappeared in '+id);
    racers[0]=driver(1,0);
  }
}
