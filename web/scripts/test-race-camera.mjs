import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Texture } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createEngine } from '../src/engine.js';
import { OverviewCamera, cockpitParts, updateCockpit } from '../src/race-camera.js';

// A complete climb in the cockpit must return to the very same view as
// following the car overhead, even if the return frame is a paused resize.
const reference = new OverviewCamera(), switched = new OverviewCamera();
let projections = 0;
switched.updateProjectionMatrix = () => { projections++; OverviewCamera.prototype.updateProjectionMatrix.call(switched); };
const camera = {x:4, y:0, z:-14, height:8.4};
for (let i = 0; i <= 90; i++) {
  camera.y = Math.min(4, i / 12);
  reference.follow(camera, 1.6, 1/60, false, false);
  switched.follow(camera, 1.6, 1/60, false, i > 0);
}
assert.equal(switched.position.y, 9);
switched.follow(camera, 1.6, 0, false, false);
assert.deepEqual(switched.position, reference.position);
assert(switched.quaternion.equals(reference.quaternion));
assert(switched.position.y > 12.98);
assert.equal(projections, 1);
switched.follow({...camera, y:0}, 1.4, 0, true, false);
assert.equal(switched.position.y, 9);
assert.equal(switched.right, camera.height * .5 * 1.4);
assert.equal(projections, 2);
switched.resetHeight();
switched.follow(camera, 1.4, 0, false, false);
assert.equal(switched.position.y, 13);

const asset = path => readFile(new URL('../public/' + path, import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({ name:'skipImages', loadTexture:async () => new Texture() }));

for (const {id} of engine.catalog.drivers) {
  const bytes = await asset('models/cockpits/' + id + '.glb');
  const {scene} = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
  const paint = new Map();
  scene.traverse(node => { if (node.isMesh) paint.set(node, node.material); });
  const gauges = cockpitParts(scene);
  const {wheel, needle, lamps, materials} = gauges;
  assert(wheel && needle && lamps.length === 6 && materials.size > 0, id);
  const pointer = needle.getObjectByProperty('isMesh', true);
  assert.deepEqual([...paint.keys()].filter(node => node.material !== paint.get(node)), [pointer]);
  assert.equal(pointer.material.color.getHex(), 0xffeb71);
  assert.equal(needle.children[0].scale.x, .004);

  engine.start({track:'unicorn-bedroom', mode:'championship', driver:id, seed:42});
  let turning = false, moving = false;
  for (let i = 0; i < 600; i++) {
    const {camera, racers:[player]} = engine.step(1/60, {}, 1.6, false, true);
    updateCockpit(gauges, camera, player, false, 0);
    const speedAngle = Math.PI * (.75 - 1.5 * Math.min(1, Math.max(0, player.speed / 600)));
    assert(Math.abs(camera.speedNeedleAngle - speedAngle) < 1e-10);
    assert.equal(needle.rotation.z, camera.speedNeedleAngle);
    assert.equal(wheel.rotation.z, camera.steeringWheelAngle);
    assert(Math.abs(wheel.rotation.z) <= .65);
    turning ||= Math.abs(wheel.rotation.z) > .1;
    moving ||= player.speed > 100;
    assert.equal(lamps.filter(lamp => lamp.visible).length, Math.ceil(player.boost * 6));
  }
  assert(turning && moving, id);
  const reduced = engine.step(1/60, {}, 1.6, true, true);
  assert.equal(reduced.camera.steeringWheelAngle, 0);
  const legacy = {speed:300, boost:.5, turboState:'active'};
  updateCockpit(gauges, {}, legacy, false, -1);
  assert.equal(wheel.rotation.z, -.46);
  assert.equal(needle.rotation.z, 0);
  assert([...materials].every(m => m.color.getHex() === 0x54eaff));
  updateCockpit(gauges, {steeringWheelAngle:.3}, legacy, true, 1);
  assert.equal(wheel.rotation.z, 0);
}
console.log(engine.catalog.drivers.length, 'cockpits: actual speed, demo steering, lamps and reduced motion OK');
