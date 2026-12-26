import assert from 'node:assert/strict';
import backdrop from '../../Sources/TurboMiette/GarageBackdrop.json' with {type:'json'};
import { readFile } from 'node:fs/promises';
import { Frustum, Matrix4, OrthographicCamera, PerspectiveCamera, Raycaster, Texture, Vector3,
  WebGLCoordinateSystem, WebGPUCoordinateSystem } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { kitColors } from '../src/studio-models.js';
import { createEngine } from '../src/engine.js';
import { OverviewCamera, cockpitParts, overviewSlope, updateCockpit } from '../src/race-camera.js';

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

// A short touch screen lets the camera pull far enough out for the near
// plane to cut the snow or the workshop's surround. Park J2 at the start.
function checkDuelDepth(track, floor, reduced, system) {
  const aspect=844/320, near=system===WebGPUCoordinateSystem ? 0 : -1;
  const view=new OverviewCamera(), fixed=new OrthographicCamera(-6,6,4.2,-4.2,.015,100);
  view.coordinateSystem=fixed.coordinateSystem=system;
  view.setDuelInsets(320,102,126);
  engine.start({track,driver:'lola',secondDriver:'malia',mode:'championship',seed:42});
  let state=engine.step(0,{},aspect,reduced,false), cut=0;
  view.follow(state.camera,aspect,0,reduced,false,state.racers);
  for (let i=0;i<480;i++) {
    const car=state.racers[0], delta=car.guideHeading-car.heading;
    const steering=Math.max(-1,Math.min(1,1.2*Math.atan2(Math.sin(delta),Math.cos(delta))));
    state=engine.step(.125,{steering,second:{brake:true}},aspect,reduced,false);
    if (state.phase!=='racing') continue;
    const {camera:c,racers}=state;
    view.follow(c,aspect,.125,reduced,false,racers);
    view.updateMatrixWorld();
    // Reference the same frame from the original fixed-height eye.
    fixed.position.set(c.x,view.deck+9,c.z+9*overviewSlope);
    fixed.lookAt(c.x,view.deck,c.z);
    for (const edge of ['top','bottom','left','right']) fixed[edge]=view[edge];
    fixed.updateProjectionMatrix();
    fixed.updateMatrixWorld();
    const before=new Vector3(0,-1,near).unproject(fixed).y;
    const after=new Vector3(0,-1,near).unproject(view).y;
    if (before<floor) cut++;
    assert(after>=floor && Math.abs(after-Math.max(before,view.deck))<1e-10,'only back up as needed');
    assert(new Vector3(0,1,1).unproject(view).distanceTo(new Vector3(0,1,1).unproject(fixed))<1e-10,
      'far plane stays in place');
    for (const p of racers.slice(0,2)) {
      const point=new Vector3(p.x/100,p.height,-p.y/100);
      const a=point.clone().project(fixed), b=point.project(view);
      assert(Math.abs(a.x-b.x)<1e-12 && Math.abs(a.y-b.y)<1e-12,'same driver positions');
    }
  }
  assert(cut>0,track+' must reach the old clipping limit');
  view.resetHeight();
  view.follow(camera,aspect,0,false,false);
  assert.equal(view.position.y,13);
  assert.equal(view.far,100);
}
checkDuelDepth('christmas-garden',-.472,false,WebGLCoordinateSystem);
checkDuelDepth('garage-workshop',-.41,true,WebGPUCoordinateSystem);

// The engine samples player input at 120 Hz, demo input at 60 Hz. Rendering
// the same tick twice must not straighten the wheel or advance the lens.
function cockpitRun(hz, demo) {
  engine.start({track:'unicorn-bedroom', mode:'championship', driver:'malia', seed:42});
  const samples = new Map();
  for (let frame = 0; frame < 9 * hz; frame++) {
    const {phase, roundTime, camera, racers:[player]} = engine.step(1/hz, {steering:.7}, 1.6, false, demo);
    if (phase !== 'racing') continue;
    const tick = Math.round(roundTime * 120);
    const pose = [player.x, player.y, player.heading, camera.steeringWheelAngle,
      camera.speedNeedleAngle, camera.fov, ...camera.forward];
    if (samples.has(tick)) assert.deepEqual(pose, samples.get(tick), `repeat at ${hz} Hz, tick ${tick}`);
    samples.set(tick, pose);
  }
  return samples;
}
for (const demo of [false, true]) {
  const reference = cockpitRun(demo ? 60 : 120, demo);
  assert.equal(reference.size, demo ? 361 : 721);
  assert([...reference.values()].some(pose => Math.abs(pose[3]) > .25));
  for (const hz of demo ? [120, 144, 240] : [144, 240]) {
    const samples = cockpitRun(hz, demo);
    assert.equal(samples.size, reference.size);
    for (const [tick, expected] of reference) {
      assert.deepEqual(samples.get(tick), expected, `${hz} Hz, tick ${tick}, demo ${demo}`);
    }
  }
}

// The race clock freezes at the finish, but the steering still eases back
// on the next demo tick. A paused resize and the three intervening frames wait.
engine.start({track:'christmas-garden', driver:'baron', seed:2});
let coast;
for (let i = 0; i < 120 * 60 && coast?.phase !== 'finishing'; i++) {
  coast = engine.step(1/60, {}, 1.6, false, true);
}
assert.equal(coast.phase, 'finishing');
for (const dt of [0, 1/240, 1/240, 1/240]) {
  assert.deepEqual(engine.step(dt, {}, 1.6, false, true).camera, coast.camera);
}
const nextCoast = engine.step(1/240, {}, 1.6, false, true);
assert.equal(nextCoast.roundTime, coast.roundTime);
assert(nextCoast.phaseTime > coast.phaseTime);
assert(Math.abs(nextCoast.camera.steeringWheelAngle) < Math.abs(coast.camera.steeringWheelAngle));

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({ name:'skipImages', loadTexture:async () => new Texture() }));

// Read the actual strokes in the packed model after gltfpack quantization.
function readNumber(scene, number) {
  scene.updateMatrixWorld(true);
  const ray = new Raycaster();
  const strokes = [[0,9],[5,4.5],[5,-4.5],[0,-9],[-5,-4.5],[-5,4.5],[0,0]];
  return strokes.map(([x,y],index) => {
    const u = x + .16*y - (number === 1 ? 5 : 0);
    const point = new Vector3(.159 + u/1000, -.140 + y/1000, -.23);
    ray.set(scene.children[0].localToWorld(point), new Vector3(0,0,-1));
    const [hit] = ray.intersectObject(scene);
    assert.ok(hit && Math.abs(hit.distance - .0054) < .0003, 'missing roundel');
    return hit.object.material.color.getHex() === 0x18243d ? 'abcdefg'[index] : '';
  }).join('');
}

// Trace the front surfaces of the packed panel, including negative space.
// The needle rests at twelve o'clock and stops short of the outer scale.
function checkInstruments(scene, id) {
  scene.updateMatrixWorld(true);
  const ray = new Raycaster();
  const finish = (x,y) => {
    const point = new Vector3(x/1000, y/1000, -.224);
    ray.set(scene.children[0].localToWorld(point), new Vector3(0,0,-1));
    const [hit] = ray.intersectObject(scene);
    assert.ok(hit, id+' missing instrument face');
    return hit.object.material;
  };
  const mark = (step,r) => {
    const a = (step-10)*Math.PI*.075;
    return finish(-102+r*Math.sin(a), -130+r*Math.cos(a));
  };
  for (let i=0; i<=20; i++) {
    if (i%5 === 0) {
      assert.equal(mark(i,30).color.getHex(), 0xd2e0ea, id+' main tick '+i);
    } else {
      assert.equal(mark(i,30).name, 'CockpitTrim', id+' tick '+i);
      assert.equal(mark(i,26).color.getHex(), 0x18243d, id+' short tick '+i);
    }
    if (i<20) assert.equal(mark(i+.4,35.5).name, 'CockpitTrim', id+' arc '+i);
    if (i>0 && i<20) {
      assert.equal(mark(i,35.5).color.getHex() === 0x18243d, i>=16, id+' arc gap '+i);
    }
  }
  assert.equal(finish(-102,-153).name, 'CockpitTrim', id+' dial emblem');
  assert.equal(finish(61,-131).name, 'CockpitTrim', id+' turbo symbol');
  for (let i=0; i<5; i++) {
    const x = 76+i*12;
    assert.equal(finish(x,-134).color.getHex(), 0xd2e0ea, id+' divider '+i);
    assert.equal(finish(x+1.5,-134).color.getHex(), 0x18243d, id+' socket '+i);
  }
}

function checkChargeRow(scene, id) {
  const model = scene.clone(true);
  // Use the separate GLB lamps as reference. A translucent lens opts the
  // original model out of batching without changing its shape or positions.
  const part = scene.getObjectByName('Boost_charge_lamp_1').children[0];
  part.material = part.material.clone();
  part.material.transparent = true;
  const original = cockpitParts(scene), batched = cockpitParts(model);
  assert.equal(original.row,undefined,id+' separate translucent lens');
  const {row} = batched;
  assert(row?.isInstancedMesh && row.instanceMatrix.count === 6, id);
  scene.updateMatrixWorld(true);
  model.updateMatrixWorld(true);
  const meshes = root => {
    let count=0;
    root.traverse(n=>{if (n.isMesh) count++;});
    return count;
  };
  assert.equal(meshes(scene)-meshes(model),5,id+' full detail cockpit batches the six lamps');
  const transform = new Matrix4();
  for (const [i,lamp] of original.lamps.entries()) {
    const source = lamp.children[0];
    assert.equal(source.geometry,row.geometry);
    row.getMatrixAt(i,transform);
    transform.premultiply(row.matrixWorld);
    assert(transform.elements.every((v,k)=>Math.abs(v-source.matrixWorld.elements[k]) < 1e-8));
  }
  // The outermost lamps can leave a narrow viewport. Restore them as the
  // screen widens, including a paused resize with no new charge sample.
  const states = [['active',0x54eaff],['ready',0x79f6cc],['charging',0xffe43b]];
  for (const system of [WebGPUCoordinateSystem,WebGLCoordinateSystem]) for (const aspect of [1.6,.76,.55,.4,2]) {
    const camera = new PerspectiveCamera(72,aspect,.015,90);
    camera.coordinateSystem=system;
    camera.updateProjectionMatrix();
    const view = new Frustum().setFromProjectionMatrix(camera.projectionMatrix,system);
    for (const [turboState,color] of states) {
      for (const boost of [1,0,.01,1/6,.25,.5,.66,.8,.99]) {
        const player = {speed:120, turboState, boost};
        updateCockpit(original, {}, player, false, 0);
        updateCockpit(batched, {}, player, false, 0);
        const visible = original.lamps.filter(l=>l.visible && view.intersectsObject(l.children[0]));
        assert.equal(row.visible && row.intersectsFrustum(view),visible.length>0);
        assert.equal(row.count,visible.length,id+' clipped turbo row');
        assert.equal(row.material.color.getHex(),color);
        assert.deepEqual(batched.lamps.map(l=>l.visible), original.lamps.map(l=>l.visible));
      }
    }
  }
  assert.equal(row.instanceMatrix.version,0);
  // A moving camera and both dials must carry their attached parts
  // exactly as before, even when coming back from reduced motion.
  for (const [root,gauges] of [[scene,original],[model,batched]]) {
    const moving = new Set([root,gauges.wheel,gauges.needle]);
    root.traverse(node=>assert.equal(node.matrixAutoUpdate,moving.has(node),node.name));
    for (const reduced of [false,true,false]) {
      root.rotation.y += .18;
      updateCockpit(gauges, {}, {speed:reduced?0:450,boost:.8}, reduced, -.72);
      root.updateMatrixWorld();
      const matrices = new Map();
      root.traverse(node=>{
        matrices.set(node,node.matrixWorld.clone());
        node.updateMatrix();
      });
      root.updateMatrixWorld(true);
      for (const [node,cached] of matrices) assert(node.matrixWorld.equals(cached),node.name);
    }
  }
}

// Sample the original even-odd pennant independently of the triangulation.
// Avoid edges where the 0.7 mm relief can hide the inset at a grazing angle.
function samplePin({mark,horn}) {
  const trim=[], gaps=[];
  for(let x=-12;x<=12;x+=1.5) for(let y=-12;y<=12;y+=1.5) {
    if(Math.hypot(x,y)>13)continue;
    const u=46+x/horn.scale, v=36-y/horn.scale;
    let near=Infinity, inside=false;
    for(const ring of mark) {
      for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2) {
        const a=ring[j], b=ring[j+1], dx=ring[i]-a, dy=ring[i+1]-b;
        const t=Math.max(0,Math.min(1,((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy)));
        near=Math.min(near,Math.hypot(u-a-t*dx,v-b-t*dy));
        if((b>v)!==(ring[i+1]>v) && u<a+(v-b)*dx/dy)inside=!inside;
      }
    }
    if(near*horn.scale>.65) (inside?trim:gaps).push([x,y]);
  }
  assert(trim.length>=10 && gaps.length>=10,'Insufficient pin coverage');
  return {trim,gaps};
}
const badges=Object.fromEntries(Object.entries(backdrop.drivers).map(([id,card])=>[id,samplePin(card)]));

function checkBadge(scene, wheel, id) {
  const {trim, gaps} = badges[id];
  for (const angle of [-.65,.65,0]) {
    wheel.rotation.z = angle;
    scene.updateMatrixWorld(true);
    for (const [points, raised] of [[trim,true],[gaps,false]]) {
      for (const [x,y] of points) {
        const ray = wheel.localToWorld(new Vector3(x/1000,y/1000,.0122));
        const label = id + ' badge at ' + angle + ' (' + x + ',' + y + ')';
        assert(ray.y > ray.z * Math.tan(Math.PI/5), label + ' below frame');
        const [hit] = new Raycaster(new Vector3(),ray.normalize()).intersectObject(scene);
        assert.equal(hit.object.material.name === 'CockpitTrim', raised, label);
      }
    }
  }
}

// The small wheel held by the 3D driver uses helmet widths, not metres.
// Probe the packed mesh on the same pattern as the full-size cockpit.
// Start inside the windshield so neither pillars nor glass can pass as trim.
async function checkCrewBadge(id) {
  const model = await asset('studio/' + id + '.glb');
  const {scene} = await loader.parseAsync(new Uint8Array(model).buffer, '');
  scene.updateMatrixWorld(true);
  const height = {lola:.34, papi:.44, baron:.35, bob:.40, gigi:.38, malia:.35, prune:.39, rita:.38};
  const center = new Vector3(id === 'papi' ? .88 : .83, height[id], 0);
  const up = new Vector3(-.120,.275,0).normalize();
  const right = new Vector3(0,0,-1);
  const front = right.clone().cross(up);
  const ray = new Raycaster();
  const body = scene.getObjectByName('Body');
  function depth(x,y) {
    const start = center.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(front,.09);
    ray.set(start,front.clone().negate());
    const [hit] = ray.intersectObject(body);
    assert.ok(hit, id+' missing steering wheel at '+x+','+y);
    return .09-hit.distance;
  }
  for (const [label,relief] of [['trim',.074],['gaps',.070]]) {
    for (const [x,y] of badges[id][label]) {
      const actual = depth(x*.0065,y*.0065);
      assert.ok(Math.abs(actual-relief)<.001, id+' '+label+' at '+x+','+y+' depth '+actual);
    }
  }
  for (const sign of [-1,1]) {
    const grip = depth(sign*.30,0);
    assert.ok(grip>.030 && grip<.085, id+' grip beside thumb');
  }
}

const digits = ['bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg'];
for (const [index, {id}] of engine.catalog.drivers.entries()) {
  await checkCrewBadge(id);
  const bytes = await asset('models/cockpits/' + id + '.glb');
  const {scene} = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
  const paint = new Map();
  scene.traverse(node => { if (node.isMesh) paint.set(node, node.material); });
  const triangles = [...paint.keys()].reduce((sum, mesh) => sum + mesh.geometry.index.count/3, 0);
  assert.ok(paint.size <= 16 && triangles < 5600 && bytes.length < 45000, id + ' cockpit budget');
  assert.equal(readNumber(scene, index+1), digits[index], id);
  checkInstruments(scene, id);
  const top = new Raycaster(scene.children[0].localToWorld(new Vector3(.105, 0, -.28)), new Vector3(0,-1,0));
  const [dash] = top.intersectObject(scene);
  // A pink landmark in Safari's kitchen capture, above Lola's blue bonnet.
  assert.equal(dash.object.material.name, id === 'lola' ? 'CockpitTrim' : 'CockpitPaint');
  if (id === 'lola') assert.equal(dash.object.material.color.getHex(), 0xff2fa8);
  checkChargeRow(scene.clone(true), id);
  const gauges = cockpitParts(scene);
  const {wheel, needle, lamps, materials} = gauges;
  assert(wheel && needle && lamps.length === 6 && materials.size > 0, id);
  checkBadge(scene, wheel, id);
  const pointer = needle.getObjectByProperty('isMesh', true);
  for (const [mesh, original] of paint) assert.equal(mesh.material, original);
  assert(pointer.material.isMeshBasicMaterial && !pointer.material.toneMapped);
  assert(!materials.has(pointer.material));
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

  for (const [kit, body, stripe] of [['raid', 0xff6533, 0xfff0cf], ['sprint', 0x235aca, 0x48eedc]]) {
    cockpitParts(scene, kitColors(kit));
    const colored = [...paint.values()].filter(m => m.name === 'CockpitPaint');
    const accents = [...paint.values()].filter(m => m.name === 'CockpitTrim');
    assert.equal(colored.length, 2);
    assert.equal(accents.length, 2);
    assert(colored.every(m => m.color.getHex() === body));
    assert(accents.every(m => m.color.getHex() === stripe));
    assert.equal(pointer.material.color.getHex(), 0xffeb71);
  }
}
console.log(engine.catalog.drivers.length, 'cockpits: actual speed, demo steering, lamps and reduced motion OK');
