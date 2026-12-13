import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';
import {tightenTrackBounds} from '../src/track-culling.js';
import {sceneryMotion} from '../src/scenery-motion.js';
import {installStudio} from '../src/studio-art.js';
import {lightAtlas} from '../src/light-rig.js';
import {addFloorLight} from '../src/floor-light.js';

function volume(camera) {
  camera.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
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

// The same static hull can be queried by both cameras. If the parent moves,
// or the instance buffer is rewritten, let Three re-evaluate the object.
const fallbacks={intersectsObject:node=>node===pair,intersectsSphere:()=>false};
assert(!pair.intersectsFrustum(fallbacks));
room.position.z=1;
room.updateMatrix();
room.updateMatrixWorld();
assert(pair.intersectsFrustum(fallbacks));
room.position.z=0;
room.updateMatrix();
room.updateMatrixWorld();
assert(!pair.intersectsFrustum(fallbacks));
pair.instanceMatrix.needsUpdate=true;
assert(pair.intersectsFrustum(fallbacks));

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
assert(walked<checked);
console.log(checked,'world matrices matched with',walked,'scenery visits.');
console.log('Six packed tracks, static traversal, instanced bounds, viewport edges, shadow cameras and moving props passed.');
