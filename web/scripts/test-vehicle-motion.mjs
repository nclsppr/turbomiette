import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group, Quaternion, Texture, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { cacheRigidTransforms, updateVehicleMotion } from '../src/vehicle-motion.js';

// Never overwrite manually authored matrices or freeze an animation's targets.
const manual = new Group(), animated = new Group(), target = new Group();
manual.matrixAutoUpdate = false;
manual.matrix.makeTranslation(1,2,3);
animated.animations.push({name:'turn'});
animated.add(target);
cacheRigidTransforms(new Group().add(manual, animated), new Set());
assert.equal(target.matrixAutoUpdate, true);
assert.deepEqual(new Vector3().setFromMatrixPosition(manual.matrix),new Vector3(1,2,3));

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({ name: 'skipImages', loadTexture: async () => new Texture() }));
const bytes = await readFile(new URL('../public/models/cars/malia.glb', import.meta.url));
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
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
