import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoxGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Scene, Texture, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CockpitCamera, cockpitParts } from '../src/race-camera.js';
import { instanceWheels } from '../src/studio-models.js';
import { makeGhost } from '../src/ghost-art.js';
import { rescueTemplate } from '../src/rescue-art.js';
import { VehicleGroup, cacheRigidTransforms, updateVehicleMotion } from '../src/vehicle-motion.js';

// Never overwrite manually authored matrices or freeze an animation's targets.
const manual = new Group(), animated = new Group(), target = new Group();
manual.matrixAutoUpdate = false;
manual.matrix.makeTranslation(1,2,3);
animated.animations.push({name:'turn'});
animated.add(target);
cacheRigidTransforms(new Group().add(manual, animated), new Set());
assert.equal(target.matrixAutoUpdate, true);
assert.deepEqual(new Vector3().setFromMatrixPosition(manual.matrix),new Vector3(1,2,3));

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
// Different poses and scales exercise every column and every hub offset.
{
  const root = new Group(), geometry = new BoxGeometry(), finish = new MeshStandardMaterial();
  const hubs = Array.from({length:4}, (_,i) => {
    const node = new Group(), rim = new Mesh(geometry,finish);
    node.position.set(i < 2 ? -.15 : .15, .08, i%2 ? .14 : -.14);
    node.rotation.x = Math.PI/2;
    rim.position.set(.01*i, -.025, .007);
    rim.rotation.set(.23, .13*i, -.37);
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
  for (const angle of [0, .03, 2.7, -1.84, 2*Math.PI, 0]) {
    for (const [i,{node}] of hubs.entries()) {
      node.rotation.set(Math.PI/2, i < 2 ? 0 : Math.sin(angle)*.48, angle, 'YZX');
    }
    sync();
    for (const [i,{node,local}] of hubs.entries()) {
      new Matrix4().multiplyMatrices(node.matrix,local).toArray(expected,i*16);
    }
    assert.deepEqual(batch.instanceMatrix.array,expected);
  }
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({ name: 'skipImages', loadTexture: async () => new Texture() }));
async function model(folder) {
  const bytes = await readFile(new URL('../public/models/' + folder + '/malia.glb', import.meta.url));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene;
}
const scene = await model('cars');
const heads = [], wheels = [];
scene.traverse(node => {
  const rest = node.quaternion.clone();
  if (/^(Pampy|Malia)_/.test(node.name)) heads.push({ node, rest });
  if (node.name.startsWith('wheel-')) wheels.push({ node, rest, front: node.position.x > 0 });
});
assert.equal(heads.length, 2);
assert.equal(wheels.filter(w => w.front).length, 2);
const car = { heads, wheels, suspension: new Group(), wheelAngle: 0, steering: 0, roll: 0, tilt: 0, compression: 0 };
function frame(heading, speed, jumpHeight, reduced = false, dt = 1 / 60) {
  updateVehicleMotion(car, Object.freeze({ heading, speed, jumpHeight }), dt, reduced);
  car.lastSpeed = speed;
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

// Match the static scene root in scene.js. Hidden models stay attached so
// their resources can still be found when leaving the race.
const world = new Scene();
world.matrixAutoUpdate = false;
const pose = new VehicleGroup().add(scene);
car.pose = pose;
const dash = await model('cockpits');
const gauges = cockpitParts(dash);
const camera = new CockpitCamera(72, 1.6, .015, 90).add(dash);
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
