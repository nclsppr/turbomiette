import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { BoxGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Scene, Texture, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CockpitCamera, cockpitParts, updateCockpit } from '../src/race-camera.js';
import { installCrew } from '../src/crew-art.js';
import { createEngine } from '../src/engine.js';
import { instanceWheels } from '../src/studio-models.js';
import { makeGhost } from '../src/ghost-art.js';
import { renderQuality } from '../src/render-quality.js';
import { rescueTemplate } from '../src/rescue-art.js';
import { VehicleGroup, cacheRigidTransforms, crewPivot, updateVehicleMotion, vehicleRadius, vehicleView } from '../src/vehicle-motion.js';

// Never overwrite manually authored matrices or freeze an animation's targets.
const manual = new Group(), animated = new Group(), target = new Group();
manual.matrixAutoUpdate = false;
manual.matrix.makeTranslation(1,2,3);
animated.animations.push({name:'turn'});
animated.add(target);
cacheRigidTransforms(new Group().add(manual, animated), new Set());
assert.equal(target.matrixAutoUpdate, true);
assert.deepEqual(new Vector3().setFromMatrixPosition(manual.matrix),new Vector3(1,2,3));
assert.equal(vehicleRadius(animated),Infinity,'unknown movement disables whole-car culling');

// The fixed tip points inwards at assembly. Steering, suspension travel and
// the driver's nod can all extend it beyond that initial silhouette.
{
  const body=new Group(), suspension=new Group(), pivot=new Group();
  const tip=new Mesh(new BoxGeometry(.1,.1,.1));
  body.add(suspension.add(pivot.add(tip)));
  pivot.position.set(.4,0,0);
  pivot.scale.set(-1,.6,.9);
  tip.matrixAutoUpdate=false;
  tip.matrix.makeTranslation(.3,0,0);
  const limit=vehicleRadius(body,suspension);
  assert(limit>.8 && limit<.82);
  pivot.rotation.y=Math.PI;
  suspension.rotation.z=-Math.PI/2;
  suspension.position.y=-.022;
  body.updateMatrixWorld();
  const outer=new Vector3(.05,0,0).applyMatrix4(tip.matrixWorld);
  assert(outer.length()>.77 && outer.length()<limit);
  tip.frustumCulled=false;
  assert.equal(vehicleRadius(body,suspension),Infinity);
}

// Check that each hub keeps its authored orientation when sharing a rotation.
// Interleave both axles and give the last model a reversed mounting on one side.
{
  const x = new Vector3(1,0,0), y = new Vector3(0,1,0), z = new Vector3(0,0,1);
  const grid = [0,1,2,3].map(i => ({
    wheels: [0,1,2,3].map(j => ({
      node: new Group(), front: j%2 === 0,
      rest: new Quaternion().setFromAxisAngle(x, i===3 && j>=2 ? -1.4 : 1.4)
    })),
    heads: [], suspension: new Group(), previousHeading: 0, wheelAngle: .1*i,
    steering: 0, roll: 0, tilt: 0, compression: -.021
  }));
  const exp = Math.exp, multiply = Quaternion.prototype.multiplyQuaternions;
  let compression = -.021;
  for (const dt of [1/60,1/60,0,1/30,.25,1/90]) {
    const elapsed = Math.min(dt,.1);
    compression *= exp(-elapsed * 11);
    let decays = 0, products = 0;
    try {
      Math.exp = v => { decays++; return exp(v); };
      Quaternion.prototype.multiplyQuaternions = function(a,b) {
        products++;
        return multiply.call(this,a,b);
      };
      for (const [i,model] of grid.entries()) {
        updateVehicleMotion(model,{heading:.17*i, speed:125+i*5, jumpHeight:0},dt,false);
        if (i<3) assert(products<=2*(i+1), 'one spin and one steered pose per model');
      }
    } finally {
      Math.exp = exp;
      Quaternion.prototype.multiplyQuaternions = multiply;
    }
    assert(decays<=4, 'one set of damping factors for the entire grid');
    for (const model of grid) {
      assert.equal(model.suspension.position.y,compression,'pause and frame-rate changes');
      const rotate = new Quaternion().setFromAxisAngle(z,-model.wheelAngle);
      const steer = new Quaternion().setFromAxisAngle(y,model.steering);
      for (const {node,front,rest} of model.wheels) {
        const expected = rotate.clone().multiply(rest);
        if (front) expected.premultiply(steer);
        assert(node.quaternion.equals(expected));
      }
    }
  }
}

// Compare the complete Float32 instance stream to Three's full products.
// The stock local X axis is isolated, but the YZ plane can still rotate
// and scale. One tilted insert must restore full products for its batch.
for (const mounting of ['axial','mixed','tilted']) {
  const root = new Group(), geometry = new BoxGeometry(), finish = new MeshStandardMaterial();
  const hubs = Array.from({length:4}, (_,i) => {
    const node = new Group(), rim = new Mesh(geometry,finish);
    node.position.set(i < 2 ? -.15 : .15, .08, i%2 ? .14 : -.14);
    node.rotation.x = mounting==='tilted' ? Math.PI/2 : 0;
    rim.position.set(.01*i, -.025, .007);
    if (mounting==='tilted' || (mounting==='mixed' && i===3)) rim.rotation.set(.23, .13*i, -.37);
    else rim.rotation.x=.23+.13*i;
    rim.scale.set(.08, .04, .07);
    root.add(node.add(rim));
    node.updateWorldMatrix(true,true);
    const local = node.matrixWorld.clone().invert().multiply(rim.matrixWorld);
    return {node,local};
  });
  const sync = instanceWheels(root,hubs);
  const batch = root.children.find(child => child.isInstancedMesh);
  assert.equal(batch.count,4);
  const expected = new Float32Array(4*16);
  const limit=vehicleRadius(root);
  for (const angle of [0, .03, 2.7, -1.84, 2*Math.PI, 0]) {
    for (const [i,{node}] of hubs.entries()) {
      node.rotation.set(Math.PI/2, i < 2 ? 0 : Math.sin(angle)*.48, angle, 'YZX');
    }
    sync();
    for (const [i,{node,local}] of hubs.entries()) {
      new Matrix4().multiplyMatrices(node.matrix,local).toArray(expected,i*16);
    }
    assert.deepEqual(batch.instanceMatrix.array,expected,mounting+' wheel matrices');
    for (const {node,local} of hubs) {
      const sphere=geometry.boundingSphere.clone().applyMatrix4(local).applyMatrix4(node.matrix);
      assert(sphere.center.length()+sphere.radius <= limit,'rotating hub stays inside vehicle bound');
    }
  }
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({ name: 'skipImages', loadTexture: async () => new Texture() }));
async function model(folder, file = 'malia.glb') {
  const bytes = await readFile(new URL('../public/' + folder + '/' + file, import.meta.url));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene;
}
const headFor = node => crewPivot(node,node.name.toLowerCase().replace(/[^a-z0-9]/g,''));
const scene = await model('models/cars');
const heads = [], wheels = [];
scene.traverse(node => {
  const head = headFor(node);
  if (head) heads.push(head);
  if (node.name.startsWith('wheel-')) wheels.push({ node, rest: node.quaternion.clone(), front: node.position.x > 0 });
});
assert.equal(heads.length, 2);
assert.equal(heads.filter(h=>h.dog).length, 1);
assert.equal(wheels.filter(w => w.front).length, 2);
const car = { heads, wheels, suspension: new Group(), wheelAngle: 0, steering: 0, roll: 0, tilt: 0, compression: 0 };
function frame(heading, speed, jumpHeight, reduced = false, dt = 1 / 60) {
  updateVehicleMotion(car, Object.freeze({ heading, speed, jumpHeight }), dt, reduced);
}
function assertNeutral() {
  assert.equal(car.suspension.position.y, 0);
  assert.equal(car.suspension.rotation.x, 0);
  assert.equal(car.suspension.rotation.z, 0);
  for (const head of heads) assert(head.node.quaternion.equals(head.rest));
  const spin = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -car.wheelAngle);
  for (const wheel of wheels) assert(wheel.node.quaternion.equals(spin.clone().multiply(wheel.rest)));
}

frame(0, 140, .4);
frame(.2, 200, 0);
assert(car.suspension.position.y < 0 && car.suspension.rotation.x < 0 && car.suspension.rotation.z > 0);
for (const head of heads) assert(!head.node.quaternion.equals(head.rest));
const angle = car.wheelAngle;
frame(.2, 200, 0, true, 0);
assertNeutral();
assert.equal(car.wheelAngle, angle);
frame(.7, 200, .5, true);
assertNeutral();
assert.notEqual(car.wheelAngle, angle);
frame(1.1, 200, 0);
assertNeutral();
frame(1.2, 200, 0);
assert(car.steering > 0 && car.suspension.rotation.x < 0);
// Apply steering after tire spin, including the authored rest rotation.
const steer = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), car.steering);
const spin = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -car.wheelAngle);
for (const wheel of wheels) {
  const expected = spin.clone().multiply(wheel.rest);
  if (wheel.front) expected.premultiply(steer);
  assert(wheel.node.quaternion.equals(expected));
}
// Reduced motion may be enabled during a hidden cockpit frame.
car.pose = scene;
scene.visible = false;
const before = car.wheelAngle;
frame(1.3, 200, 0, true);
assert.notEqual(car.wheelAngle, before);
scene.visible = true;
frame(1.3, 200, 0, true, 0);
assertNeutral();
console.log('Malia and Pampy: steering, landing, zero-time comfort switch, reactivation OK');

// Match the native crew's local rotations relative to the authored poses.
// Measure the motion without folding in the bank of the chassis.
{
  const yaw=new Vector3(0,1,0), pitch=new Vector3(0,0,1);
  function checkHeads(nod=0) {
    for(const {node,rest,dog} of heads) {
      const look=Math.max(-.31,Math.min(.31,car.steering)) * (dog ? -.43 : .72);
      const reaction=-car.tilt*.7 + car.compression*4.1 + nod*(dog ? 1.4 : 1);
      const expected=new Quaternion().setFromAxisAngle(yaw,look)
        .multiply(new Quaternion().setFromAxisAngle(pitch,reaction)).multiply(rest);
      assert(Math.abs(expected.dot(node.quaternion))>1-1e-12,node.name);
    }
  }
  // Keep turning across the heading seam in mid-air, then touch down
  // without a new turn. Only the next grounded input should steer again.
  for (const hz of [30, 60, 120]) {
    const dt = 1/hz;
    let heading = 2.8;
    frame(heading,330,0,true,dt);
    frame(heading,330,0,false,dt);
    frame(heading += 3*dt,330,0,false,dt);
    assert(car.steering>0 && car.roll<0);
    for (let i=1;i<=hz/2;i++) {
      const { steering, wheelAngle } = car;
      heading += 3*dt;
      if (heading>Math.PI) heading -= 2*Math.PI;
      frame(heading,330,Math.sin(Math.PI*i/(hz/2+1)),false,dt);
      assert(car.steering>0 && car.steering<steering, 'ease steering back while airborne');
      assert.equal(car.roll,0);
      assert.notEqual(car.wheelAngle,wheelAngle);
      checkHeads();
    }
    assert(car.steering<.001);
    frame(heading,330,0,false,dt);
    assert(car.compression<0 && car.steering<.001 && car.roll===0);
    checkHeads();
    frame(heading-3*dt,330,0,false,dt);
    assert(car.steering<0 && car.roll>0);
    checkHeads();
    frame(heading,330,0,true,dt);
  }

  frame(0,150,0);
  frame(.03,150,0);
  assert(car.steering>0 && car.steering<.31);
  checkHeads();
  frame(.03,150,.3);
  frame(.03,150,0);
  assert(car.compression<0);
  checkHeads();
  const finish=(dt,reduced=false)=>updateVehicleMotion(car,
    {heading:.03,speed:150,jumpHeight:0,finished:true},dt,reduced);
  finish(.1); finish(.025);
  checkHeads(.16*.875);
  finish(0);
  checkHeads(.16*.875);
  finish(.1); finish(.1); finish(.05);
  checkHeads(-.16*.625);
  // A hidden finish must not delay the salute until the view reopens.
  scene.visible=false;
  for(let i=0;i<7;i++)finish(.1);
  scene.visible=true;
  finish(0);
  checkHeads();

  frame(.05,150,0,true);
  assertNeutral();
  finish(.1,true);
  finish(0);
  assertNeutral();
  frame(1,150,0,false,.1);
  assert(car.steering>.31);
  checkHeads();
  updateVehicleMotion(car,{heading:1,speed:150,falling:true,jumpHeight:0},.05,false);
  assertNeutral();
}

// Steer Malia off the first ruler. The rescue changes both speed and heading
// instantaneously. It must not look like a hard turn, a landing or a brake.
const engine = await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
for (const hz of [30,60,120]) {
  engine.start({track:'breakfast',driver:'malia',mode:'timeTrial',seed:42});
  let previous, recovered = false;
  for (let tick=0; tick<9*hz; tick++) {
    const steering = tick>=5*hz && tick<5*hz+hz/10 ? -1 : 0;
    const racer = engine.step(1/hz,{steering},1.6,false).racers[0];
    const angle = car.wheelAngle;
    if (previous?.falling) assert.equal(car.lastSpeed,undefined,'no braking sample during rescue');
    updateVehicleMotion(car,racer,1/hz,false);
    if (previous?.falling && !racer.falling) {
      assert(Math.abs(previous.heading-racer.heading)>.2 && previous.speed-racer.speed>100);
      assert.notEqual(car.wheelAngle,angle);
      assertNeutral();
      const next = engine.step(1/hz,{steering:1},1.6,false).racers[0];
      updateVehicleMotion(car,next,1/hz,false);
      assert(car.steering>0 && car.tilt>0,'respond immediately to real input after recovery');
      recovered = true;
      break;
    }
    previous = racer;
  }
  assert(recovered,`No recovery at ${hz} Hz`);
}

// Check every replacement crew as well as the fallback above. Once motion
// is reduced, freeze the neutral values so any repeated write fails.
for (const file of await readdir(new URL('../public/models/cars/',import.meta.url))) {
  if (!file.endsWith('.glb')) continue;
  const body=await model('models/cars',file);
  const id=file.slice(0,-4);
  assert(installCrew(body,id,await model('studio',file)));
  const heads=[];
  body.traverse(node=>{ const head=headFor(node); if(head)heads.push(head); });
  assert.equal(heads.filter(h=>!h.dog).length,1,id);
  assert.equal(heads.filter(h=>h.dog).length,id==='malia'?1:0,id);
  const vehicle={heads,wheels:[],suspension:new Group(),wheelAngle:0,tilt:0,roll:0,steering:0,compression:0};
  cacheRigidTransforms(body,new Set(heads.map(part=>part.node)));
  const limit=vehicleRadius(body);
  assert(Number.isFinite(limit) && limit>0,id+' usable vehicle bound');
  const racer={speed:150,heading:0,jumpHeight:0,finished:true};
  updateVehicleMotion(vehicle,racer,.1,false);
  body.updateMatrixWorld();
  const point=new Vector3();
  body.traverse(node=>{
    if (!node.isMesh) return;
    const {position}=node.geometry.attributes;
    for (let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
      assert(point.length()<=limit,id+' articulated pose within bounds');
    }
  });
  for(const head of heads)assert(!head.node.quaternion.equals(head.rest));
  updateVehicleMotion(vehicle,racer,0,true);
  for(const head of heads) {
    assert(head.node.quaternion.equals(head.rest));
    Object.freeze(head.node.quaternion);
  }
  Object.freeze(vehicle.suspension.rotation);
  const rolling=vehicle.wheelAngle;
  for(let i=0;i<60;i++)updateVehicleMotion(vehicle,racer,1/60,true);
  assert.notEqual(vehicle.wheelAngle,rolling);
}
console.log('Independent crew reactions, landing, finish and comfort mode verified');

// Match the static scene root in scene.js. Hidden models stay attached so
// their resources can still be found when leaving the race.
const world = new Scene();
world.matrixAutoUpdate = false;
const pose = new VehicleGroup().add(scene);
car.pose = pose;
// Drop shadows mid-race without reloading Malia. A rival behind the eye
// must still cast a shadow until the last resolution step has failed.
{
  const view=vehicleView(), eye=new CockpitCamera(90,1,.015,90);
  const quality=renderQuality({deviceRatio:1}), light={castShadow:true};
  const rival={pose,radius:vehicleRadius(scene)};
  assert(Number.isFinite(rival.radius));
  pose.position.set(0,0,8);
  quality.startRace();
  for (let n=0;n<140;n++) {
    quality.sample(.05,n*50,true);
    light.castShadow=!quality.light;
    const clip=view.update(eye,light,4);
    assert.equal(!!clip,quality.light);
    assert.equal(view.visible(rival),!quality.light);
  }
  assert(quality.light);
  assert(view.visible({pose,radius:Infinity}),'unknown motion stays visible');
  pose.position.z=3;
  assert(view.visible(rival),'close pass behind the cockpit');
  pose.position.z=8;
  eye.rotation.y=Math.PI;
  view.update(eye,light,4);
  assert(view.visible(rival),'camera turns back to the rival');
  eye.rotation.y=0;
  view.update(eye,light,4);
  assert(!view.visible(rival));
  assert.equal(view.update(eye,light,1),null);
  assert(view.visible(rival),'no clipping in a solo grid');
  assert.equal(view.update(eye,{castShadow:true},4),null);
  assert(view.visible(rival),'the next full-quality race restores casters');
  pose.position.z=0;
}
const dash = await model('models/cockpits');
const gauges = cockpitParts(dash);
const camera = new CockpitCamera(72, 1.6, .015, 90).add(dash);
{
  const reference = new CockpitCamera(72, 1.6, .015, 90);
  world.add(camera, reference);
  // Compare the old root-space lookAt path through turns and comfort
  // changes. Count only the inversions before visibility and rendering.
  let premature = 0;
  camera.matrixWorldInverse.invert = function() {
    premature++;
    return Matrix4.prototype.invert.call(this);
  };
  engine.start({track:'breakfast',driver:'malia',mode:'timeTrial',seed:42});
  for (let i=0;i<360;i++) {
    const {camera:c} = engine.step(1/30, {}, 1.6, i>=180 && i<240, true);
    reference.position.fromArray(c.eye);
    reference.lookAt(new Vector3().fromArray(c.forward).add(reference.position));
    if (Math.abs(reference.fov-c.fov)>.02) {
      reference.fov = c.fov;
      reference.updateProjectionMatrix();
    }
    premature = 0;
    camera.follow(c);
    assert.equal(premature,0);
    if (i%2) camera.updateWorldMatrix(false,false);
    else world.updateMatrixWorld();
    reference.updateWorldMatrix(false,false);
    assert(camera.matrixWorldInverse.equals(reference.matrixWorldInverse));
    assert(camera.projectionMatrix.equals(reference.projectionMatrix));
  }
  delete camera.matrixWorldInverse.invert;
  world.remove(reference);
  const sample = {steeringWheelAngle:.3, speedNeedleAngle:.8};
  const player = {speed:200, boost:1, turboState:'ready'};
  for (const reduced of [false,true,false]) {
    updateCockpit(gauges,sample,player,reduced);
    assert.equal(gauges.wheel.rotation.z,reduced?0:.3);
    assert.equal(gauges.needle.rotation.z,.8);
    for (const pivot of [gauges.needle, gauges.wheel]) {
      pivot.quaternion.setFromEuler = () => assert.fail('stationary dial recomputed');
    }
    updateCockpit(gauges,sample,player,reduced);
    for (const pivot of [gauges.needle, gauges.wheel]) delete pivot.quaternion.setFromEuler;
  }
}
const ghost = makeGhost(scene);
const marker = rescueTemplate([]).clone();
world.add(pose, camera, ghost, marker);
const branches = [pose, camera, ghost, marker];
for (const branch of branches) {
  let products = 0, nodes = 0;
  branch.traverse(node => {
    nodes++;
    node.matrixWorld.multiplyMatrices = function(a,b) {
      products++;
      return Matrix4.prototype.multiplyMatrices.call(this,a,b);
    };
  });
  branch.visible = false;
  world.updateMatrixWorld();
  assert.equal(products, 0);
  // A forced rebuild must still work for inspection tools.
  world.updateMatrixWorld(true);
  assert.equal(products, nodes);
  products = 0;
  branch.position.set(4,2,7);
  branch.rotation.set(.1,-.23,.5);
  branch.scale.setScalar(.9);
  if (branch === camera) gauges.wheel.rotation.z = .31;
  if (branch === pose) frame(1.5, 220, .1);
  world.updateMatrixWorld();
  assert.equal(products, 0);
  branch.visible = true;
  if (branch === pose) frame(1.5, 220, .1, false, 0);
  world.updateMatrixWorld();
  assert.equal(products, nodes, 'must refresh every part on the first visible frame');
  const restored = [];
  branch.traverse(node => restored.push(node.matrixWorld.clone()));
  const view = branch.matrixWorldInverse?.clone();
  world.updateMatrixWorld(true);
  let n = 0;
  branch.traverse(node => assert(node.matrixWorld.equals(restored[n++]), node.name));
  if (view) assert(view.equals(camera.matrixWorldInverse));
}
console.log('Hidden car, cockpit, ghost and recovery prints skip world products and restore immediately');
