import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Texture} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {carLights} from '../src/car-lights.js';
import {createEngine} from '../src/engine.js';

const asset = path => readFile(new URL('../public/'+path, import.meta.url));
const {catalog} = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({name:'skipImages', loadTexture:async () => new Texture()}));

function setup(car) {
  const lamps = car.getObjectByName('Car_brake_lamps') ?? car.getObjectByName('Carbrakelamps');
  const jets = car.getObjectByName('Car_turbo_glow') ?? car.getObjectByName('Carturboglow');
  assert(lamps && jets);
  const update = carLights([lamps],[jets]);
  const red = lamps.getObjectByProperty('isMesh',true).material;
  const blue = jets.getObjectByProperty('isMesh',true).material;
  const check = (brake,boost) => {
    assert(lamps.visible && jets.visible);
    assert.equal(red.color.getHex(),brake ? 0xff315c : 0xe92246);
    assert.equal(red.emissiveIntensity,brake ? 2.4 : .28);
    assert.equal(blue.color.getHex(),boost ? 0x73f5ff : 0x203c59);
    assert.equal(blue.emissiveIntensity,boost ? 3 : 0);
    assert.equal(lamps.getObjectByProperty('isMesh',true).material,red);
  };
  return {update,check};
}

for (const {id} of catalog.drivers) {
  const bytes = await asset('models/cars/'+id+'.glb');
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const twin = scene.clone(true), first = setup(scene), second = setup(twin);
  const racer = {speed:150, boosting:false};
  first.update(racer,{brake:true},true,1/60,150);
  second.update({...racer,boosting:true},{},true,1/60,200);
  first.check(true,false);
  second.check(false,true);
  first.update({...racer,finished:true},{brake:true},true,1/60,200);
  first.check(false,false);
  second.update(racer,null,true,1/60,200);
  second.check(true,false);
  second.update(racer,null,false,1/60,200);
  second.check(false,false);
  second.update({...racer,falling:true},{brake:true},true,1/60,200);
  second.check(false,false);
  second.update(racer,null,true,1/60,undefined);
  second.check(false,false);
  second.update(racer,{brake:true},true,1/60,undefined);
  second.check(true,false);
}
console.log(catalog.drivers.length,'pairs of identical cars, independent brake and turbo lights OK');
