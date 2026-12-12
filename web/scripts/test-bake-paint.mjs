import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {installCrew} from '../src/crew-art.js';
import {bakePaint} from '../src/studio-models.js';
import {carLights} from '../src/car-lights.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({name:'skipImages', loadTexture:async () => new T.Texture()}));
async function model(path) {
  const bytes = await readFile(new URL('../public/'+path, import.meta.url));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}

function bake(car, reference) {
  const root = car.children[0], suspension = new T.Group();
  const wheels = [], heads = [], brakes = [], jets = [];
  car.traverse(node => {
    const key = node.name.toLowerCase().replace(/[^a-z0-9]/g,'');
    if (node.name.startsWith('wheel-')) wheels.push(node);
    if (['lolastarhelmet','driverhead','maliablondewithtranslucentglasses','pampygoldenretrieverpassenger'].includes(key)) heads.push(node);
    if (key.includes('carbrakelamps')) brakes.push(node);
    if (key.includes('carturboglow')) jets.push(node);
    // Naming the anonymous wrappers preserves the original, unpruned hierarchy
    // while applying the same geometry batching to both copies.
    if (reference && !node.name && node.constructor===T.Object3D) node.name = 'Wrapper';
  });
  assert.equal(wheels.length,4);
  assert(brakes.length && jets.length);
  for (const part of [...root.children]) if (!wheels.includes(part)) suspension.add(part);
  root.add(suspension);
  const pivots = [...wheels,...heads];
  bakePaint(suspension,true,new Set([...pivots,...brakes,...jets]));
  for (const pivot of pivots) bakePaint(pivot,true);

  // Exercise the independent transforms and lenses after baking.
  suspension.rotation.z = .06;
  for (const wheel of wheels) wheel.rotateZ(.9);
  for (const head of heads) head.rotateY(.18);
  carLights(brakes,jets)({boosting:true},{brake:true},true,1/60,100);
  car.updateMatrixWorld(true);
  for (const pivot of [...pivots,...brakes,...jets]) {
    assert(car.getObjectById(pivot.id) && pivot.getObjectByProperty('isMesh',true),pivot.name);
  }
  const parts = [];
  let count = 0;
  car.traverse(node => {
    count++;
    if (node.isMesh || (node.name && node.name!=='Wrapper')) {
      const g = node.geometry;
      parts.push([node.name,node.matrixWorld.elements,node.material?.emissiveIntensity,
        g?.index?.array,g?.attributes.position.array,g?.attributes.normal?.array,g?.attributes.color?.array]);
    }
  });
  return {count,parts};
}

const files = (await readdir(new URL('../public/models/cars/',import.meta.url))).filter(file=>file.endsWith('.glb'));
assert(files.length >= 8);
for (const studio of [false,true]) {
  let before = 0, after = 0;
  for (const file of files) {
    const car = await model('models/cars/'+file);
    if (studio) assert(installCrew(car,file.slice(0,-4),await model('studio/'+file)));
    const reference = bake(car.clone(true),true), result = bake(car,false);
    assert.deepEqual(result.parts,reference.parts,file);
    assert(result.count < reference.count,file);
    before += reference.count;
    after += result.count;
  }
  console.log(files.length,studio?'Studio':'fallback','cars, identical painted parts and transforms, nodes',before,'->',after);
}

// Stop at anonymous assembly roots too. Leave unrelated empty siblings alone.
const scene = new T.Group(), root = new T.Object3D(), wrapper = new T.Object3D(), empty = new T.Object3D();
scene.add(root);
root.add(wrapper);
wrapper.add(new T.Object3D().add(new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial())));
scene.add(empty);
bakePaint(root,true);
assert.equal(root.parent,scene);
assert.equal(wrapper.parent,null);
assert.equal(empty.parent,scene);
assert(root.children[0].isMesh);
