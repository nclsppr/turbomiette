import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {installCrew} from '../src/crew-art.js';
import {createEngine} from '../src/engine.js';
import {makeGhost, updateGhost} from '../src/ghost-art.js';
import {compactPrimitives, simplifyModel} from '../src/studio-models.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({name:'skipImages', loadTexture:async () => new T.Texture()}));
async function model(path) {
  const bytes = await readFile(new URL('../public/'+path,import.meta.url));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}

const files = (await readdir(new URL('../public/models/cars/',import.meta.url))).filter(file=>file.endsWith('.glb'));
assert(files.length >= 8);
function bytes(g) {
  return g.index.array.byteLength+g.attributes.position.array.byteLength+g.attributes.color.array.byteLength;
}
for (const light of [false,true]) for (const studio of [false,true]) {
  let before=0, after=0;
  for (const file of files) {
    const car = await model('models/cars/'+file);
    const parts = await simplifyModel(car,light);
    if (studio) assert(installCrew(car,file.slice(0,-4),await model('studio/'+file)));
    const reference = makeGhost(car).children[0].geometry;
    compactPrimitives(parts);
    const original = [];
    let count = 0;
    car.traverseVisible(node => {
      if (!node.isMesh) return;
      original.push([node,node.geometry,node.material]);
      if (!node.material.transparent) count += node.geometry.index?.count ?? node.geometry.attributes.position.count;
    });
    const ghost = makeGhost(car);
    assert.equal(ghost.visible,false);
    assert.equal(ghost.children.length,2);
    const [depth, paint] = ghost.children;
    assert(depth.renderOrder < paint.renderOrder);
    assert(depth.material.depthWrite && !depth.material.colorWrite);
    assert(paint.material.transparent && !paint.material.depthWrite && paint.material.vertexColors);
    assert.equal(paint.material.depthFunc,T.EqualDepth);
    assert(paint.material.opacity >= .5 && paint.material.opacity < .75);
    assert(!depth.castShadow && !paint.castShadow);
    assert.equal(depth.geometry,paint.geometry);
    assert.equal(paint.geometry.index.count,count,file);
    updateGhost(ghost,{x:32,y:0,height:0,heading:0},{x:0,y:0},false,true);
    assert.equal(paint.material.opacity,.32,file);
    // Compaction can bring a complete ghost under the 16-bit index limit.
    // Compare the actual indexed triangles, including mirrored parts.
    const g=paint.geometry;
    before+=bytes(reference);
    after+=bytes(g);
    assert.equal(reference.index.count,count);
    for (const key of ['position','color']) {
      const a=reference.attributes[key].array, b=g.attributes[key].array;
      for (let i=0;i<count;i++) {
        const src=reference.index.array[i]*3, dest=g.index.array[i]*3;
        for (let k=0;k<3;k++) assert.equal(a[src+k],b[dest+k],file);
      }
    }
    const colors = paint.geometry.attributes.color;
    let navy = 0, cyan = 0;
    for (let i=0; i<colors.count; i++) {
      if (colors.getY(i)<.02 && colors.getZ(i)>.02) navy++;
      if (colors.getY(i)>.8 && colors.getX(i)<.05 && colors.getZ(i)>.9) cyan++;
    }
    assert.equal(navy+cyan,colors.count);
    assert(Math.min(navy,cyan) > .05*colors.count,file);
    for (const [node,geometry,material] of original) {
      assert.equal(node.geometry,geometry);
      assert.equal(node.material,material);
    }
  }
  assert(after<before);
  console.log(studio?'Studio':'fallback',light?'light':'full','ghost bytes',before,'->',after);
}

// A mirrored non-indexed subassembly keeps its front face. Ignore internal
// glazing and hidden parts, including when the parent already has a pose.
const car = new T.Group(), triangle = new T.BufferGeometry();
car.position.x = 5;
triangle.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
const panel = new T.Mesh(triangle), hidden = new T.Mesh(triangle);
hidden.visible = false;
panel.scale.x = -1;
car.add(panel,hidden,new T.Mesh(triangle,new T.MeshBasicMaterial({transparent:true})));
const ghost = makeGhost(car), {geometry} = ghost.children[0];
assert.deepEqual(Array.from(geometry.index.array),[2,1,0]);
assert.equal(geometry.attributes.position.getX(1),-1);

const player = Object.freeze({x:110,y:80});
// The saved record has no pitch or bank. Reconstruct both slope
// axes on playback, including where the driver crosses a ramp at an angle.
const engine = await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const trial = {track:'unicorn-bedroom',mode:'timeTrial',driver:'lola',difficulty:'picnic',seed:42};
engine.start(trial);
for (let i=0; i<1000; i++) if (engine.step(.25,{},1.65,true,true).phase === 'finished') break;
const replay = engine.ghostJSON();
assert(replay);
engine.start({...trial,ghost:replay});
const ramps = [
  {x:1.75,y:1.9,dx:.6,dy:.06,up:new T.Vector3(.5,1.3,0).normalize(),seen:false},
  {x:.4,y:1,dx:.06,dy:.6,up:new T.Vector3(0,1.3,.5).normalize(),seen:false},
];
let banked = false;
for (let i=0; i<2000; i++) {
  const {ghost:pose,phase} = engine.step(.1,{},1.65,true,true);
  if (phase === 'finished') break;
  if (!pose) continue;
  assert(Number.isFinite(pose.pitch) && Number.isFinite(pose.bank));
  const ramp = ramps.find(r=>Math.abs(pose.x/800-r.x)<r.dx && Math.abs(pose.y/800-r.y)<r.dy);
  if (!ramp) continue;
  updateGhost(ghost,pose,player,false,true);
  assert(ghost.visible);
  assert(new T.Vector3(0,1,0).applyQuaternion(ghost.quaternion).distanceTo(ramp.up) < 1e-8);
  ramp.seen = true;
  if (Math.abs(pose.bank)>.01) banked = true;
}
assert(ramps.every(r=>r.seen) && banked);

// Approaching a ghost must reveal the road continuously. Rewind the
// same distances obliquely, switch cameras and hide the replay at rest.
{
  const [depth,paint]=ghost.children, material=paint.material;
  function opacity(dx,dy,cockpit,enabled=true) {
    const pose={x:player.x+dx,y:player.y+dy,height:.3,heading:1};
    updateGhost(ghost,pose,player,cockpit,enabled);
    assert.equal(ghost.children.length,2);
    assert.equal(depth.geometry,paint.geometry);
    assert.equal(paint.material,material);
    return ghost.visible ? material.opacity : 0;
  }
  for(const [cockpit,limit] of [[false,12],[true,53]]) {
    const outward=[];
    for(let gap=0;gap<=40;gap++) {
      const alpha=opacity(limit+gap,0,cockpit);
      if(gap)assert(alpha>outward.at(-1) && alpha-outward.at(-1)<.025);
      outward.push(alpha);
    }
    assert.equal(outward[0],0);
    assert.equal(outward[20],.32);
    assert.equal(outward[40],.64);
    assert.equal(opacity(limit+150,0,cockpit),.64);
    for(let gap=40;gap>=0;gap--) {
      const d=limit+gap;
      assert(Math.abs(opacity(-.6*d,.8*d,cockpit)-outward[gap])<1e-12);
    }
  }
  assert.equal(opacity(73,0,true,false),0);
  assert.equal(opacity(73,0,true),.32);
  assert.equal(opacity(73,0,false),.64);
  assert.equal(opacity(73,0,true),.32);
}

// Cached engines that omit the trailing angles must reset the previous tilt.
for (const [cockpit,limit] of [[false,12],[true,53]]) {
  const pose = Object.freeze({x:110,y:80+limit+1,height:.18,heading:-.4});
  updateGhost(ghost,pose,player,cockpit,true);
  assert(ghost.visible);
  assert.deepEqual(ghost.position.toArray(),[pose.x/100,pose.height,-pose.y/100]);
  assert.equal(ghost.rotation.y,pose.heading);
  assert.equal(ghost.rotation.x,0);
  assert.equal(ghost.rotation.z,0);
  for (const [sample,enabled] of [[null,true],[pose,false],[{...pose,y:80+limit},true]]) {
    updateGhost(ghost,sample,player,cockpit,enabled);
    assert(!ghost.visible);
  }
}
console.log(files.length,'Studio and fallback ghosts, two passes, replay pose and camera clearance OK');
