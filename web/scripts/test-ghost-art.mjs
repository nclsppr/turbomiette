import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {installCrew} from '../src/crew-art.js';
import {makeGhost, updateGhost} from '../src/ghost-art.js';
import {simplifyModel} from '../src/studio-models.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({name:'skipImages', loadTexture:async () => new T.Texture()}));
async function model(path) {
  const bytes = await readFile(new URL('../public/'+path,import.meta.url));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}

const files = (await readdir(new URL('../public/models/cars/',import.meta.url))).filter(file=>file.endsWith('.glb'));
assert(files.length >= 8);
for (const file of files) {
  const car = await model('models/cars/'+file);
  await simplifyModel(car,true);
  for (const studio of [false,true]) {
    if (studio) assert(installCrew(car,file.slice(0,-4),await model('studio/'+file)));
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
for (const [cockpit,limit] of [[false,12],[true,53]]) {
  const pose = Object.freeze({x:110,y:80+limit+1,height:.18,heading:-.4});
  updateGhost(ghost,pose,player,cockpit,true);
  assert(ghost.visible);
  assert.deepEqual(ghost.position.toArray(),[pose.x/100,pose.height,-pose.y/100]);
  assert.equal(ghost.rotation.y,pose.heading);
  for (const [sample,enabled] of [[null,true],[pose,false],[{...pose,y:80+limit},true]]) {
    updateGhost(ghost,sample,player,cockpit,enabled);
    assert(!ghost.visible);
  }
}
console.log(files.length,'Studio and fallback ghosts, two passes, replay pose and camera clearance OK');
