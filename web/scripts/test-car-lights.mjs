import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Texture,Raycaster,Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {vehicleStep,updateVehicleMotion} from '../src/vehicle-motion.js';
import {OverviewCamera} from '../src/race-camera.js';
import {bodyKit} from '../src/studio-models.js';
import {addBrakeStrip,carLights} from '../src/car-lights.js';
import {createEngine} from '../src/engine.js';

const asset = path => readFile(new URL('../public/'+path, import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const {catalog} = engine;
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
  return {update,check,stopping:()=>red.emissiveIntensity===2.4};
}

// A rear view can see the stock lamps even when the overhead camera
// cannot. Aim through the lid / spoiler at the centre and both ends.
const camera = new OverviewCamera();
camera.follow({x:0,y:0,z:0,height:1},1,1/60,false,false,null);
camera.updateMatrixWorld(true);
const ray = new Raycaster();
function checkStopStrip(model,id,style) {
  const car = model.clone(true);
  car.rotation.y = Math.PI/2;
  const root = car.children[0];
  const lamps = root.getObjectByName('Car_brake_lamps') ?? root.getObjectByName('Carbrakelamps');
  const lens = lamps.getObjectByProperty('isMesh',true);
  const original = lens.geometry, finish = lens.material;
  addBrakeStrip(root,[lamps],'classic');
  assert(lens.geometry===original);
  const kit = bodyKit(style,false);
  root.add(kit);
  addBrakeStrip(root,[lamps],style);
  car.updateMatrixWorld(true);

  for (const z of [-.055,0,.055]) {
    const target = style==='raid' ? new Vector3(-.333,.2775,z) : new Vector3(-.348,.2925,z);
    ray.setFromCamera(root.localToWorld(target).project(camera),camera);
    const hit = ray.intersectObject(car)[0];
    assert(hit?.object===lens,id+' '+style+' brake lamp hidden at '+z);
    const panel = ray.intersectObject(kit)[0];
    const gap = panel.distance - hit.distance;
    assert(gap>.001 && gap<.002,id+' '+style+' lamp must sit flush');
  }
  assert.equal(lens.material,finish);
  assert(lens.geometry!==original);
  assert.equal(lens.geometry.index.count,original.index.count+18);
  assert.deepEqual(lens.geometry.index.array.subarray(0,original.index.count),original.index.array);
  for (const name of ['position','normal']) {
    const source = original.attributes[name], next = lens.geometry.attributes[name];
    assert.equal(next.count,source.count+8);
    assert.deepEqual(next.array.subarray(0,source.array.length),source.array);
  }
}

const models=new Map();
for (const {id} of catalog.drivers) {
  const bytes = await asset('models/cars/'+id+'.glb');
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  models.set(id,scene);
  for (const style of ['raid','sprint']) checkStopStrip(scene,id,style);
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
  // No new speed sample. Preserve the rival's decision but still react
  // to a turbo change, a human release and a switch out of racing.
  second.update({...racer,boosting:true},null,true,0,150);
  second.check(true,true);
  first.update(racer,{brake:true},true,0,150);
  first.check(true,false);
  first.update(racer,{brake:false},true,0,150);
  first.check(false,false);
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

// Compare the actual GLB lamps and secondary movement to one draw per
// simulation sample. The same racer can be redrawn between physics steps.
function run(hz,demo,reference) {
  engine.start({track:'breakfast',driver:'malia',seed:42});
  const clock={}, frames=[];
  let rivals, held=0, coastSteps=0, podium=false;
  // Drive the demo through the finish. During the coast only phaseTime
  // advances. Publishing the results resets it to zero.
  for (let i=0;i<(demo?60:20)*hz;i++) {
    const s=engine.step(1/hz,{},1.6,false,demo);
    const dt=vehicleStep(clock,s,1/hz);
    if (s.phase==='roundOver') {
      assert.equal(dt,1/hz);
      podium=true;
      break;
    }
    const coasting=s.phase==='finishing';
    if (!coasting && s.phase!=='racing') continue;
    if (coasting && dt>0) coastSteps++;
    const tick=Math.round((s.roundTime+(coasting?s.phaseTime:0))*(demo?60:120));
    rivals??=s.racers.slice(1).map(r=>({
      ...setup(models.get(r.driverID).clone(true)),pose:{visible:false}, wheels:[],
      steering:0,wheelAngle:0,compression:0,tilt:0,roll:0
    }));
    frames[tick]=rivals.map((car,j)=>{
      const r=s.racers[j+1];
      const lamp=car.update(r,null,s.phase==='racing',dt,car.lastSpeed);
      assert.equal(lamp,car.stopping(),'replay bit follows the actual lens at '+hz+' Hz');
      if (coasting) assert.equal(car.stopping(),false,'brake lamps off past the line');
      updateVehicleMotion(car,r,dt,false);
      const pose=[car.stopping(),car.wheelAngle,car.steering,car.tilt,car.roll,car.compression,car.salute];
      if (reference) {
        assert.deepEqual(pose,reference[tick][j],r.driverID+' at '+hz+' Hz, tick '+tick);
        if (dt===0 && pose[0]) held++;
      }
      return pose;
    });
  }
  if (demo) assert(coastSteps>1 && podium,'keep rolling until the podium');
  if (reference) assert(held>0,'exercise a repeated braking pose');
  return frames;
}
const race=run(120,false);
for (const hz of [144,240]) run(hz,false,race);
const demo=run(60,true);
for (const hz of [120,240]) run(hz,true,demo);
const clock={};
for (const [phase,roundTime,expected] of [
  ['racing',4,.02],['racing',4,0],['racing',4.025,.025],
  ['finishing',4.025,.02],['countdown',0,.02],['racing',0,.02]
]) assert(Math.abs(vehicleStep(clock,{phase,roundTime},.02)-expected)<1e-10);
console.log('Rival brakes and poses follow the same simulation samples at 60–240 Hz');
