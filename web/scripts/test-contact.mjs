// Run after build:wasm. Exercise both player slots with the actual Swift module.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {Scene, Box3, Color, DynamicDrawUsage, Euler, Group, IcosahedronGeometry, LinearFilter, Matrix4, OctahedronGeometry, Quaternion, Raycaster, RedFormat, Sphere, Texture, Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {renderQuality} from '../src/render-quality.js';
import {composePose,writePose} from '../src/particle-geometry.js';
import {makeDriftSparks} from '../src/drift-effect.js';
import {alignVehicle,vehicleStep} from '../src/vehicle-motion.js';
import {bedroomRampHeight,jetFloor,sparkFloor,clearParticleTips,makeTireContact,contactInk,placeTireContact} from '../src/tire-contact.js';
import {installRouteBorder} from '../src/route-border.js';
import {installClassicCards,installStageRibbon} from '../src/stage-ribbon.js';
import {OverviewCamera} from '../src/race-camera.js';
import {makeTirePrints,printOffset} from '../src/tire-prints.js';
import {createEngine} from '../src/engine.js';

// The only UI import from the renderer is the preferences stylesheet.
const css=registerHooks({load(url,ctx,next) {
  return url.endsWith('/race-settings.css') ? {format:'module',source:'',shortCircuit:true} : next(url,ctx);
}});
const {raceEffects}=await import('../src/race-effects.js');
css.deregister();
const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));

// At the same simulation tick the third crumb should follow the same
// arc, even when the screen presents a pose twice. Undo its first frame
// of flight to compare launch heights rather than render intervals.
function thirdCrumb(hz) {
  engine.start({track:'breakfast',driver:'malia',seed:42});
  const world=new Scene(), frame=raceEffects(world,engine.step(0),false);
  const trail=world.getObjectByName('Tire debris'), clock={}, dt=1/hz;
  for(let i=0;i<6*hz;i++) {
    const race=engine.step(dt,{},1.6,false,false);
    frame(race,{},dt,640,false,false,false,undefined,vehicleStep(clock,race,dt));
    if(trail.count<3)continue;
    const u=dt/(.34*(1+.12*Math.sin(3*2.399963)));
    return {time:race.roundTime,speed:race.racers[0].speed,
      rise:(trail.geometry.attributes.poseOrigin.getY(2)-.026)/(4*u*(1-u))};
  }
  assert.fail('no third crumb at '+hz+' Hz');
}
const launch=thirdCrumb(120);
assert(launch.rise>.08 && launch.rise<.09);
for(const hz of [144,240]) {
  const sample=thirdCrumb(hz);
  assert.equal(sample.time,launch.time);
  assert.equal(sample.speed,launch.speed);
  assert(Math.abs(sample.rise-launch.rise)<1e-6,hz+' Hz rise '+sample.rise+' vs '+launch.rise);
}

{
  const one=makeTireContact(), two=makeTireContact(one);
  const map=one.material.alphaMap;
  assert.equal(two.geometry,one.geometry);
  assert.equal(two.material.alphaMap,map);
  assert.equal(map.format,RedFormat);
  assert(one.material.opacityNode && two.material.opacityNode);
  assert.equal(map.minFilter,LinearFilter);
  assert.equal(map.magFilter,LinearFilter);
  assert.equal(map.image.data.byteLength,64*64);
  assert.equal(one.geometry.index.count,6);
  // Compare every mirrored sample with the full original alpha channel.
  for(let y=0;y<64;y++) for(let x=0;x<64;x++) {
    const u=Math.abs((x+.5)/32-1),v=Math.abs((y+.5)/32-1);
    const dx=(u*.36-.155)/.105,dz=(v*.26-.148)/.08;
    const wheel=Math.max(0,1-dx*dx-dz*dz), body=Math.max(0,1-u*u-v*v);
    const alpha=map.image.data[y*64+x];
    assert.equal(alpha,Math.round(118*body*body+126*wheel*wheel));
    if(x===0 || x===63 || y===0 || y===63) assert.equal(alpha,0);
  }
  // Check the same floor clearances as StudioLighting.contactLift. The
  // woven rug is thinner at its rim and a jump does not raise the shadow.
  function clearance(x,y,floor=0,jumpHeight=0,track='unicorn-bedroom') {
    placeTireContact(one,{x,y,height:floor+.65*jumpHeight,jumpHeight,rescueLift:0},track);
    return one.position.y-floor;
  }
  assert(Math.abs(clearance(1410,900)-.054)<1e-8);
  assert(Math.abs(clearance(1890,900)-(.025+.029*.6))<1e-8);
  assert.equal(clearance(2300,900),.009);
  const seam=clearance(1410,1358);
  assert.equal(clearance(1410,1394),seam,'one tire still over the embroidery');
  assert.equal(clearance(1410,1410,0,1),seam,'jump widens the contact patch');
  assert(clearance(1410,1410)>.009 && clearance(1410,1410)<seam);
  assert.equal(clearance(1410,1420),.009);
  // One wheel on the ruler is enough, even with no route markings.
  // At the same point a jump widens the footprint without raising it.
  for (const y of [168,712]) {
    const board=clearance(1136,y,.0384,0,'breakfast')+.0384;
    assert(Math.abs(board-.0474)<1e-8,'board height counted once');
    assert.equal(clearance(1136,y+60,0,0,'breakfast'),board);
    assert.equal(clearance(1136,y-60,0,0,'breakfast'),board);
    const fading=clearance(1300,y,0,0,'breakfast');
    assert(fading>.009 && fading<board,'fade to the table');
    assert.equal(clearance(1300,y,0,1,'breakfast'),board);
    assert.equal(clearance(1328,y,0,1,'breakfast'),.009);
  }
  // The butter is a local bump on top of the bread, even without ink.
  assert.equal(clearance(1686,207,0,0,'breakfast'),.009);
  assert(Math.abs(clearance(1720,248,.11,.7,'breakfast')-.033)<1e-8);
  assert(Math.abs(clearance(520,2000,4)-.028)<1e-8);
  assert(Math.abs(clearance(520,2600,4)-.009)<1e-8);
  for(const track of ['forest-picnic','christmas-garden']) assert.equal(clearance(0,0,0,0,track),.018);
  assert(Math.abs(clearance(980,1520,3.75,.6)-.009)<1e-8);
  assert(one.material.opacity<1 && two.material.opacity===1,'a jump fades only its own contact');
  // The plane stays on the ground even while its footprint spreads.
  // A pause at the apex must not enlarge the shadow a second time.
  for(const [jumpHeight,rescueLift,spread,opacity] of [
    [.5,0,1.19,.585],[1,0,1.38,.17],[1,0,1.38,.17],[.5,0,1.19,.585],
    [0,0,1,1],[0,.18,1,.8506],[0,0,1,1]
  ]) {
    placeTireContact(one,{x:1410,y:900,height:.65*jumpHeight,jumpHeight,rescueLift},'unicorn-bedroom');
    assert(Math.abs(one.position.y-.054)<1e-8);
    assert.equal(one.scale.x,spread);
    assert.equal(one.scale.y,spread);
    assert(Math.abs(one.material.opacity-opacity)<1e-8);
    assert.equal(two.scale.x,1);
    assert.equal(two.material.opacity,1);
  }
  assert.equal(bedroomRampHeight(14,15.2,.026),0,'a chip under the ramp stays below it');
  assert(Math.abs(bedroomRampHeight(14,15.2,2)-2)<1e-8);
  // Reach the outer corner of either ramp, but keep the two levels
  // separate when the vehicle passes underneath the raised strips.
  for (const floor of [jetFloor,sparkFloor]) {
    for (const [x,y] of [[1940,1600],[400,260]]) {
      assert.equal(floor('unicorn-bedroom',{x,y,height:0}),bedroomRampHeight);
    }
    for (const [x,y] of [[1860,1520],[320,340],[1940,1680],[480,260],
      [1896,1520],[320,304],[1860,1612],[412,340]]) {
      assert.equal(floor('unicorn-bedroom',{x,y,height:0}),null);
    }
  }
  const world=new Scene();
  world.matrixAutoUpdate=false;
  world.add(one,two);
  world.updateMatrixWorld();
  for(const contact of [one,two]) {
    const previous=contact.matrixWorld.clone();
    contact.visible=false;
    contact.position.x+=3;
    world.updateMatrixWorld();
    assert(contact.matrixWorld.equals(previous),'skip hidden tire contacts in the cockpit');
    world.updateMatrixWorld(true);
    assert.equal(contact.matrixWorld.elements[12],contact.position.x);
    contact.position.x+=2;
    contact.visible=true;
    world.updateMatrixWorld();
    assert.equal(contact.matrixWorld.elements[12],contact.position.x,'refresh on first visible frame');
  }
}
const required={
  breakfast:['table','ruler','coffee','jam','toast'],
  'unicorn-bedroom':['table','cloth'],
  'garage-workshop':['table','oil'],
  'sandbox-square':['sand','wood'],
  'forest-picnic':['earth','cloth'],
  'christmas-garden':['snow','ice']
};
// Across a slope, the car's heading alone does not define the road normal.
// Check both transforms against the real ramps, away from transitions.
const car={pose:new Group(),contact:new Group()};
const up=new Vector3(0,1,0);
// At a crest the shadow can change alone. The chassis may also be
// outside the view while the edge of its contact patch is still visible.
{
  const pose=new Group(), contact=new Group(), pair={pose,contact};
  const p={heading:.6,bank:-.08,chassisBank:.02,contactPitch:.1,pitch:.04,rescueRoll:0};
  const writes=[0,0];
  for(const [i,node] of [pose,contact].entries()) {
    const set=node.quaternion.setFromEuler;
    node.quaternion.setFromEuler=function(...args){writes[i]++;return set.apply(this,args);};
  }
  const draw=(body,floor)=>{
    writes.fill(0);
    alignVehicle(pair,p);
    assert.deepEqual(writes,[body,floor]);
    const ref=new Group();
    ref.rotation.set(p.chassisBank,p.heading,p.pitch+p.rescueRoll,'YZX');
    if(pose.visible)assert(pose.quaternion.equals(ref.quaternion));
    ref.rotation.set(p.bank-Math.PI/2,p.heading,p.contactPitch,'YZX');
    if(contact.visible)assert(contact.quaternion.equals(ref.quaternion));
  };
  draw(1,1);
  draw(0,0);
  p.contactPitch=.18;
  draw(0,1);
  p.chassisBank=-.11;
  draw(1,0);
  pose.visible=false;
  p.heading=-2;
  draw(0,1);
  contact.visible=false;
  p.heading=2;
  draw(0,0);
  pose.visible=true;
  p.rescueRoll=.2;
  draw(1,0);
  contact.visible=true;
  draw(0,1);
}
function checkPlanes(track,racers) {
  let onSlope=false;
  for(const p of racers) {
    assert(Number.isFinite(p.bank) && Number.isFinite(p.contactPitch));
    if (p.falling || p.rescueRoll || p.jumpHeight || Math.abs(p.bank)<.002)continue;
    alignVehicle(car,p);
    const normal=new Vector3(0,0,1).applyQuaternion(car.contact.quaternion);
    assert(normal.distanceTo(up)>0);
    // The chassis blends both axes over a crest.
    if(Math.abs(p.pitch-p.contactPitch)>1e-8 || Math.abs((p.chassisBank??p.bank)-p.bank)>1e-8)continue;
    assert(up.clone().applyQuaternion(car.pose.quaternion).distanceTo(normal)<1e-8);
    if (track==='sandbox-square'||track==='forest-picnic') {
      const height=track==='sandbox-square'?.045:.035;
      const run=track==='sandbox-square'?.42:.22;
      assert(Math.abs(normal.z)<1e-8);
      assert(Math.abs(Math.abs(normal.x/normal.y)-height/run)<1e-8);
    }
    onSlope=true;
  }
  return onSlope;
}
for(const [track,kinds] of Object.entries(required)) {
  engine.start({track,driver:'lola',secondDriver:'malia',seed:42});
  let distinct=false, tilted=false;
  const observed=new Set();
  const straddledIce=new Set();
  for(let n=0;n<800;n++) {
    const {phase,racers}=engine.step(.25,{},1.6,false,true);
    if(phase==='roundOver'||phase==='finished')break;
    if(phase!=='racing')continue;
    if(checkPlanes(track,racers))tilted=true;
    for(const p of racers.slice(0,2)) {
      assert(engine.catalog.surfaces.includes(p.surface));
      observed.add(p.surface);
      for(const material of [p.rearLeftSurface,p.rearRightSurface])
        assert(material===null || engine.catalog.surfaces.includes(material));
      if(track==='christmas-garden') {
        // Reconstruct the two wheel pivots against the rounded ice visible inside its frosted border.
        const c=Math.cos(p.heading),s=Math.sin(p.heading);
        const atTire=side=>{
          const x=p.x-15.5*c+side*14.8*s, y=p.y-15.5*s-side*14.8*c;
          return ((x-2312)/(288*.46))**6 + ((y-1432)/(200*.46))**6 < 1 ? 'ice' : 'snow';
        };
        assert.equal(p.rearLeftSurface,atTire(-1));
        assert.equal(p.rearRightSurface,atTire(1));
        if(p.rearLeftSurface!==p.rearRightSurface)straddledIce.add(p.playerIndex);
      }
    }
    distinct ||= racers[0].surface!==racers[1].surface;
    for(const p of racers.slice(2)) {
      assert.equal(p.surface,undefined);
      assert.equal(p.rearLeftSurface,undefined);
      assert.equal(p.rearRightSurface,undefined);
    }
  }
  if(track==='christmas-garden')assert.deepEqual(straddledIce,new Set([0,1]));
  assert.equal(tilted,!['breakfast','christmas-garden'].includes(track),track);
  assert(distinct,track+' should report each player independently');
  for(const kind of kinds)assert(observed.has(kind),track+' missing '+kind);
}

for(const stage of engine.catalog.season.stages) {
  engine.start({mode:'special',specialStageID:stage.id,driver:'lola',seed:42});
  let tilted=false;
  for(let n=0;n<800;n++) {
    const {phase,racers}=engine.step(.25,{},1.6,true,true);
    if(phase==='roundOver'||phase==='finished')break;
    if(checkPlanes(stage.trackID,racers))tilted=true;
  }
  assert.equal(tilted,stage.trackID!=='christmas-garden',stage.id);
}
alignVehicle(car,{pitch:.12,heading:.27,rescueRoll:0});
assert.equal(car.pose.rotation.x,0);
assert.equal(car.contact.rotation.z,.12);

// Find the actual moment Lola drives onto the side of the plank.
// Only the body should rise ahead of the step.
{
  engine.start({mode:'special',specialStageID:'seau-express',driver:'lola',seed:42});
  const tick=dt=>engine.step(dt,{},1.6,false,true).racers[0];
  let before, after=tick(0);
  for(let i=0;i<60*60;i++){
    before=after;
    after=tick(1/60);
    if(before.surface==='sand' && before.height===0 && after.height>.15)break;
  }
  assert.equal(before.height,0);
  assert(before.chassisLift>.11 && after.chassisLift<0 && after.height>.15);
  assert(Math.abs(after.height+after.chassisLift-before.chassisLift)<.03);
  for(const racer of [before,after]) {
    assert(Math.abs(racer.pitch)<.3 && Math.abs(racer.chassisBank)<.3);
    assert.notEqual(racer.chassisBank,racer.bank);
    alignVehicle(car,racer);
    assert.equal(car.pose.rotation.x,racer.chassisBank);
    assert.equal(car.pose.rotation.z,racer.pitch);
    assert.equal(car.contact.rotation.x,racer.bank-Math.PI/2);
    assert.equal(car.contact.rotation.z,racer.contactPitch);
  }
}

// The car has climbed the side of the plank but one rear tire is still
// on the sand. Observe its first bounce at exactly 75% of the grain's life.
for (const hz of [60,120]) {
  engine.start({mode:'special',specialStageID:'seau-express',driver:'lola',seed:42});
  let crossing;
  for (let i=0;i<60*hz;i++) {
    const race=engine.step(1/hz,{},1.6,false,true), tire=race.racers[0];
    if (tire.height>.15 && tire.rearLeftSurface==='sand' && tire.rearRightSurface==='wood' && tire.speed>=160) {
      crossing=race;
      break;
    }
  }
  assert.ok(crossing,'Seau express split axle at '+hz+' Hz');
  for (const light of [false,true]) {
    const world=new Scene(), step=raceEffects(world,crossing,light);
    const trail=world.getObjectByName('Tire debris');
    const dt=.26*(1+.12*Math.sin(2.399963))/64;
    step(crossing,{},dt,640,false,false,light);
    const parked={...crossing,racers:[{...crossing.racers[0],speed:0,boosting:false}]};
    for (let i=1;i<48;i++) step(parked,{},dt,640,false,false,light);
    // At this crossing a rival can boost alongside the single grain.
    const jets=crossing.racers.slice(1).filter(r=>r.boosting && !r.finished && !r.falling && !r.eliminated);
    assert.equal(trail.count,1+jets.length);
    for(let j=0;j<jets.length;j++) {
      const jet=new Color().fromBufferAttribute(trail.geometry.attributes.color,j+1);
      assert.equal(jet.getHex(),0x71f8ff);
    }
    const y=trail.geometry.attributes.poseOrigin.getY(0);
    assert.ok(Math.abs(y-.012)<1e-6,'grain bounced at '+y+' on the sand, '+hz+' Hz, low='+light);
  }
}

engine.start({track:'christmas-garden',driver:'lola',seed:42});
const state=engine.step(0), scene=new Scene(), p=state.racers[0];
state.phase='racing';
const update=raceEffects(scene,state,false);
const draw=(dt=1/60,reduced=false,low=false)=>update(state,{},dt,640,false,reduced,low);
const dust=scene.getObjectByName('Tire debris');
const tone=i=>new Color().fromBufferAttribute(dust.geometry.attributes.color,i).getHex();
const originAt=(mesh,i)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.poseOrigin,i);

// With a constant drift, the measured acceleration tips the spray over
// the two-grain threshold. The last two launches can fall on repeat poses.
for(const hz of [120,144,240,360]) {
  const driver={...p,heading:0,drift:.4,boosting:false,jumpHeight:0,
    rearLeftSurface:'toast',rearRightSurface:'toast'};
  const race={...state,track:'breakfast',racers:[driver]}, clock={}, world=new Scene();
  const step=raceEffects(world,race,false), trail=world.getObjectByName('Tire debris');
  const bursts=[];
  for(let n=0;n<=Math.floor(.17*hz);n++) {
    race.roundTime=Math.floor(n*120/hz)/120;
    driver.speed=180+300*race.roundTime;
    const before=trail.count;
    step(race,{},1/hz,640,false,false,false,undefined,vehicleStep(clock,race,1/hz));
    if(trail.count!==before)bursts.push(trail.count-before);
  }
  assert.deepEqual(bursts,[1,2,2,2,2],hz+' Hz spray on a steady drift');
  step(race,{},1/hz,640,true,false,false,undefined,0);
  step(race,{},1/hz,640,false,false,false,undefined,0);
  assert.equal(trail.count,1,'returning to the axle clears its previous acceleration');
}

// The player and the rival can drive the same model. The pilot must
// only see the other exhaust and must never inherit the hidden axle.
for (const low of [false,true]) {
  const world=new Scene();
  const driver={...p,x:0,y:0,heading:0,jumpHeight:0,boosting:true,speed:180};
  const rival={...driver,id:'other',playerIndex:null,x:210,height:.6,chassisLift:.027,
    chassisBank:.12,heading:.4,pitch:-.2,jumpHeight:.5};
  const cars=new Map([[rival.id,{pose:{visible:true}}]]);
  const race={...state,racers:[driver,rival]};
  const step=raceEffects(world,race,low,cars);
  const trail=world.getObjectByName('Tire debris');
  const tick=(pilot,reduced=false,dt=.01)=>step(race,{},dt,640,pilot,reduced,low);
  tick(false);
  assert.equal(trail.count,3,'player grain and two exhausts');
  tick(true);
  assert.equal(trail.count,1,'only the other car emits in the cockpit');
  const nozzle=new Vector3(-.32-.67*.01,.09,-.08)
    .applyEuler(new Euler(rival.chassisBank,rival.heading,rival.pitch,'YZX'));
  nozzle.add(new Vector3(2.1,.627+.022*4*(.01/.22)*(1-.01/.22),0));
  assert(nozzle.distanceTo(originAt(trail,0))<1e-6);
  tick(true);
  assert.equal(trail.count,1,'keep the regular cadence');
  tick(true,true);
  assert(!trail.visible && trail.count===0);
  for (const key of ['falling','finished','eliminated','rescueLift']) {
    rival[key]=1;
    tick(true,false,.08);
    assert.equal(trail.count,0,key);
    rival[key]=0;
  }
  cars.get(rival.id).pose.visible=false;
  tick(true,false,.08);
  assert.equal(trail.count,0);
  cars.get(rival.id).pose.visible=true;
  rival.jumpHeight=0;
  rival.boosting=false;
  tick(true,false,.08);
  assert.equal(trail.count,0,'no debris or touchdown from a rival');
  tick(false,false,.08);
  assert.equal(trail.count,2,'ordinary player contact on returning to overview');
}

// Reconstruct the four columns read by the vertex shader, including the
// fixed affine row. Tests below inspect orientation, stretch and volume.
function debrisPose(mesh,i,matrix) {
  const {poseX:x,poseY:y,poseZ:z,poseOrigin:p}=mesh.geometry.attributes;
  return matrix.set(
    x.getX(i),y.getX(i),z.getX(i),p.getX(i),
    x.getY(i),y.getY(i),z.getY(i),p.getY(i),
    x.getZ(i),y.getZ(i),z.getZ(i),p.getZ(i),
    0,0,0,1);
}
// The direct writers must match the four XYZ columns of the former
// Matrix4 path bit for bit, including signs of zero and neighbouring slots.
{
  const packed={array:new Float32Array(12*3).fill(-1)};
  const expected=packed.array.slice();
  for(const order of ['XYZ','YZX']) for(let i=0;i<32;i++) {
    const spin=new Euler(i*.7,i*.17,i*-.31,order);
    const q=new Quaternion().setFromEuler(spin);
    const basis=new Matrix4().makeRotationFromEuler(spin);
    const position=new Vector3(i*.31,-i*.008,7-i*.57);
    const scale=new Vector3(.03*i,.015,.047*i);
    const reference=[new Matrix4().compose(position,q,scale),basis.clone().scale(scale).setPosition(position)];
    composePose(packed,1,position,q,scale);
    writePose(packed,2,position,basis,scale);
    for(const [slot,matrix] of reference.entries()) {
      expected.set(matrix.elements.filter((_,k)=>k%4!==3),(slot+1)*12);
    }
    assert.deepEqual(packed.array,expected);
    assert(basis.equals(new Matrix4().makeRotationFromEuler(spin)));
  }
}
// Above the jam and rug, a level fan can clear all six tips without
// computing a single world X. A pitched fan still needs the low tip.
for(const [track,x,y,top] of [['breakfast',560,680,.075],['unicorn-bedroom',1410,900,.054]]) {
  const support=sparkFloor(track,{x,y});
  const frame=new Matrix4().makeTranslation(x/100,.05,-y/100);
  const pose=new Float32Array([.069,0,0, 0,.012,0, 0,0,.011, -.16,.08,0]);
  const original=pose.slice();
  let horizontal=0;
  const level={elements:new Proxy(frame.elements,{get(m,k) {
    if(k==='0')horizontal++;
    return m[k];
  }})};
  clearParticleTips(pose,0,support,level);
  assert.equal(horizontal,0,track+' high sparks skip all world X transforms');
  assert.deepEqual(pose,original);
  frame.makeRotationZ(.4).setPosition(x/100,.05,-y/100);
  clearParticleTips(pose,0,support,frame);
  const tip=new Vector3().fromArray(pose,9).sub(new Vector3().fromArray(pose)).applyMatrix4(frame);
  const floor=support(tip.x,-tip.z);
  assert(Math.abs(floor-top)<.001 && Math.abs(tip.y-floor-.001)<1e-6,track+' pitched spark');
}

// With no raised support the markings are the floor. Only the downhill
// end of this pitched spark reaches them, even though the centre clears.
{
  let reads=0;
  const ink=()=>{reads++;return .032;};
  ink.maxRelief=.033;
  const pose=new Float32Array([.069,0,0, 0,.012,0, 0,0,.011, 0,0,0]);
  const frame=new Matrix4().makeRotationZ(Math.PI/6).setPosition(10,.06,-6);
  clearParticleTips(pose,0,ink,frame);
  assert.equal(reads,1,'only one spark tip below the height limit');
  const low=new Vector3().fromArray(pose,9).sub(new Vector3().fromArray(pose)).applyMatrix4(frame);
  assert(Math.abs(low.y-.033)<1e-6,'banked spark follows the mark');
}

// A banked burst near a wooden slope needs paint samples at launch.
// At its apex, one centre transform per spark should suffice.
for(const [track,x,y] of [['garage-workshop',525,1577],['sandbox-square',954,1592],['forest-picnic',1514,1744]]) {
  const floor=sparkFloor(track,{x,y}), world=new Scene();
  const driver={x,y,height:floor(x/100,y/100),heading:.55,bank:.12,pitch:.04};
  let reads=0, horizontal=0;
  const burst=makeDriftSparks(world,()=>{reads++;return .035;});
  burst(driver,1/240,true,false,track);
  assert(reads>0,track+' low sparks still check the paint');
  reads=0;
  const [fan]=world.children;
  fan.matrix.elements=new Proxy(fan.matrix.elements,{get(m,k) {
    if(k==='0')horizontal++;
    return m[k];
  }});
  burst(driver,.14,false,false,track);
  assert.equal(reads,0,track+' high sparks clear the paint');
  assert.equal(horizontal,fan.count,track+' one world X per spark');
}

// Test both ramp directions. A low tip can still touch the tape
// when the vertical gap exceeds the radius.
for(const [x,north,heading] of [[19,15.2,0],[3.2,3,-Math.PI/2]]) {
  const floor=sparkFloor('unicorn-bedroom',{x:x*100,y:north*100,height:.2/2.6});
  const frame=new Matrix4().makeRotationFromEuler(new Euler(0,heading,-Math.atan(1/2.6),'YZX'));
  frame.setPosition(x,floor(x,north)+.052+.001+.072,-north);
  const pose=new Float32Array([.012,0,0, 0,.069,0, 0,0,.011, 0,0,0]);
  let reads=0;
  const tape=()=>{reads++;return .052;};
  clearParticleTips(pose,0,floor,frame,tape);
  const tip=new Vector3().fromArray(pose,9).sub(new Vector3().fromArray(pose,3)).applyMatrix4(frame);
  assert(reads>0 && Math.abs(tip.y-floor(tip.x,-tip.z)-.052-.001)<1e-6,'tip just touches ramp tape');
  reads=0;
  frame.elements[13]+=.01;
  const original=pose.slice();
  clearParticleTips(pose,0,floor,frame,tape);
  assert.equal(reads,0,'a spark above the ramp clears all six tips');
  assert.deepEqual(pose,original);
}

// A shrinking jet is still long along the chassis, but its vertical
// reach is small. Above the deck it should not need six ink samples.
for(const [track,x,north] of [['unicorn-bedroom',19,15.2],['garage-workshop',5.19,15.88],
  ['sandbox-square',9.54,15.92],['forest-picnic',15.14,17.44]]) {
  const floor=jetFloor(track,{x:x*100,y:north*100,height:.2/2.6});
  const deck=floor(x,north);
  const pose=new Float32Array([.08,0,0, 0,.02,0, 0,0,.01, x,deck+.09,-north]);
  let reads=0;
  const paint=()=>{reads++;return .035;};
  paint.maxRelief=.035;
  const original=pose.slice();
  clearParticleTips(pose,0,floor,null,paint);
  assert.equal(reads,0,track+' high jet clears the markings');
  assert.deepEqual(pose,original);
  pose[10]=deck+.019;
  clearParticleTips(pose,0,floor,null,paint);
  assert(reads>0 && pose[10]>=deck+.021-1e-6,track+' low jet still follows the deck');
  clearParticleTips(pose,0,floor,null,()=>.25);
  assert(pose[10]>=.271-1e-6,track+' sampler without a known upper bound');
}
// At the foot of a ramp, the centre and the lowest tip clear the tape,
// but the far end reaches uphill into it. Check both ramp directions.
for(const [x,north,dx,dz] of [[19.2,15.2,-.18,0],[3.2,2.8,0,-.18]]) {
  const floor=jetFloor('unicorn-bedroom',{x:x*100,y:north*100,height:0});
  const pose=new Float32Array([dx,0,dz, 0,.032,0, -dz/8,0,dx/8, x,.09,-north]);
  let reads=0;
  const tape=()=>{reads++;return .035;};
  tape.maxRelief=.035;
  clearParticleTips(pose,0,floor,null,tape);
  assert.equal(reads,1,'only the uphill tip reaches the tape');
  assert(Math.abs(pose[10]-(.18/2.6+.036))<1e-6,'uphill tip over rainbow tape');

  // Sample the uphill tip first, this time with the centre below the
  // tape. Its correction also clears the other five tips.
  pose[0]=-dx; pose[2]=-dz; pose[10]=.02;
  const reference=pose.slice();
  reads=0;
  clearParticleTips(pose,0,floor,null,tape);
  assert.equal(reads,1,'no more tape samples once the jet has enough lift');
  reads=0;
  clearParticleTips(reference,0,floor,null,()=>tape());
  assert.equal(reads,6,'unbounded ink needs every tip');
  assert.deepEqual(pose,reference);
}

// An older cached WASM module still supplies the car-centre surface.
Object.assign(p,{speed:200,drift:0,jumpHeight:.5,surface:'snow',rearLeftSurface:undefined,rearRightSurface:undefined,
  chassisBank:undefined,chassisLift:undefined});
draw();
assert.equal(dust.count,0);
p.jumpHeight=0;
draw();
assert.equal(dust.count,4,'touchdown between two ordinary emission ticks');
const first=tone(0);
assert([0xf6faff,0xbedaff].includes(first));
// Three uploads dynamic attributes on every draw regardless of version.
// Keep a copy of what a backend consuming only the dirty range would see.
const matrices=dust.geometry.attributes.poseOrigin.data;
assert(matrices.isInstancedInterleavedBuffer && dust.material.positionNode);
assert.equal(matrices.stride,12);
assert.equal(matrices.array.byteLength,60*48);
assert.equal(dust.instanceMatrix,undefined);
let poseVersion=matrices.version;
assert.notEqual(matrices.usage,DynamicDrawUsage);
assert.deepEqual(matrices.updateRanges,[{start:0,count:4*12}]);
matrices.clearUpdateRanges();
const rgb=dust.geometry.attributes.color, uploaded=rgb.array.slice();
assert.notEqual(rgb.usage,DynamicDrawUsage);
const colorRange=rgb.updateRanges[0];
rgb.clearUpdateRanges();
const still=rgb.version, moving=matrices.version;
draw(.001);
assert.equal(rgb.version,still);
assert.equal(matrices.version,moving+1);
assert.equal(rgb.updateRanges.length,0);
p.surface='ice';
draw(.05);
assert.equal(tone(0),first,'existing snow keeps its launch material');
assert([0xb8edff,0xeaffff].includes(tone(4)));
assert.deepEqual(rgb.updateRanges,[{start:12,count:3}],'only the fifth grain changed colour');
assert.equal(rgb.version,still+1);
assert.equal(rgb.updateRanges[0],colorRange,'reuse the colour range after the backend consumes it');
const before=matrices.array.slice(), version=matrices.version;
draw(0);
state.paused=true;
draw();
state.paused=false;
assert.deepEqual(matrices.array,before);
assert.equal(matrices.version,version);
assert.deepEqual(matrices.updateRanges,[{start:0,count:5*12}]);
p.boosting=true;
p.drift=.8;
for(let i=0;i<120;i++) {
  draw(1/60,false,i>=60);
  assert(dust.count>0 && dust.count<=(i>=60?20:60));
  assert(matrices.array.every(Number.isFinite));
  // Defer some draws across pool wraparound, expiry and the switch to low.
  assert(rgb.updateRanges.length<=1);
  if(rgb.updateRanges.length)assert.equal(rgb.updateRanges[0],colorRange);
  assert.deepEqual(matrices.updateRanges,[{start:0,count:12*dust.count}]);
  if(i%5===4) {
    assert(matrices.version>poseVersion);
    poseVersion=matrices.version;
    matrices.clearUpdateRanges();
    for(const {start,count} of rgb.updateRanges) {
      assert(start>=0 && count>0 && start+count<=rgb.array.length);
      uploaded.set(rgb.array.subarray(start,start+count),start);
    }
    rgb.clearUpdateRanges();
    assert.deepEqual(uploaded,rgb.array,'repacked colours must reach the GPU together');
  }
}
draw(0,true);
assert(!dust.visible && !dust.count);
assert.equal(matrices.version,poseVersion);
assert.equal(matrices.updateRanges.length,0);
p.falling=true;
draw();
assert.equal(dust.count,0);
Object.assign(p,{falling:false,boosting:false,rescueLift:.12});
draw(.05);
assert.equal(dust.count,0,'no tire contact while the car is lifted for re-entry');
p.rescueLift=0;

// Local +Z is the right wheel at zero heading. A tire over a gap emits nothing.
for(const low of [false,true])for(const left of ['ice',null]) {
  draw(0,true);
  Object.assign(p,{x:0,y:0,heading:0,speed:0,drift:0,jumpHeight:.5,
    rearLeftSurface:left,rearRightSurface:'snow'});
  draw(1/60,false,low);
  assert.equal(dust.count,0);
  p.jumpHeight=0;
  draw(1/60,false,low);
  const perWheel=low ? 1 : 2;
  assert.equal(dust.count,left ? 2*perWheel : perWheel);
  let rights=0;
  for(let i=0;i<dust.count;i++) {
    const right=dust.geometry.attributes.poseOrigin.getZ(i)>0;
    if(right)rights++;
    assert((right ? [0xf6faff,0xbedaff] : [0xb8edff,0xeaffff]).includes(tone(i)));
  }
  assert.equal(rights,perWheel);
}
// A cross-slope separates the two launch heights. Sample the instant
// before the grains' own velocity makes them leave their wheel pivots.
draw(0,true);
Object.assign(p,{x:0,y:0,height:0,heading:.48,pitch:.12,bank:.31,speed:220,drift:.8,
  rearLeftSurface:'snow',rearRightSurface:'snow'});
alignVehicle(car,p);
draw(1e-7);
assert.equal(dust.count,2);
const grains=[0,1].map(i=>originAt(dust,i));
for (const side of [-1,1]) {
  const wheel=new Vector3(-.18,.026,side*.146).applyQuaternion(car.pose.quaternion);
  assert(grains.some(g=>g.distanceTo(wheel)<1e-5),'cross-slope launch at rear tire');
}
// Debris, exhaust and drift sparks leave the raised chassis. The player
// marker stays on the contact plane, including when the chassis is level.
for(const chassisBank of [0,-.19]) {
  const world=new Scene();
  const racer={...p,height:.21,chassisLift:.027,chassisBank,drift:0,boosting:true,events:16};
  const sample={...state,racers:[racer]}, step=raceEffects(world,sample,false);
  step(sample,{},1e-7,640,false,false,false);
  const debris=world.getObjectByName('Tire debris'), fan=world.getObjectByName('Drift sparks');
  const ring=world.children.find(node=>node.geometry?.type==='RingGeometry');
  assert.equal(ring.position.y,racer.height+.025);
  assert(fan.visible && Math.abs(fan.position.y-.237)<1e-8);
  assert.equal(fan.rotation.x,chassisBank);
  const pose=new Euler(chassisBank,racer.heading,racer.pitch,'YZX');
  const offsets=[new Vector3(-.18,.026,-.146),new Vector3(-.32,.09,-.08)];
  assert.equal(debris.count,offsets.length);
  for(const [i,point] of offsets.entries()) {
    const actual=originAt(debris,i);
    assert(actual.distanceTo(point.applyEuler(pose).add(fan.position))<1e-5);
  }
}
console.log('Both rear tires in duel, split landings, overhangs, legacy debris, pool limits and motion settings OK');

// Straddle each raised surface on landing. One wheel is over the original
// floor and the other must emit above the edge, irrespective of heading.
for (const [track,material,x,north] of [
  ['breakfast','ruler',12.4,2.16],
  // Centre the axle on the long edge of the rotated slice.
  ['breakfast','toast',17.2-.4*Math.sin(1.07),2.48+.4*Math.cos(1.07)],
  ['unicorn-bedroom','cloth',14.1,13.8]
]) {
  for (const light of [false,true]) for (const direction of [1,-1]) {
    const world=new Scene();
    const racer={...p,x:100*(x+direction*.18),y:100*north,height:0,heading:direction>0?0:Math.PI,
      pitch:0,bank:0,speed:0,drift:0,boosting:false,jumpHeight:.1,surface:'table',
      rearLeftSurface:direction>0?'table':material,rearRightSurface:direction>0?material:'table'};
    const sample={...state,track,racers:[racer]}, frame=raceEffects(world,sample,light);
    frame(sample,{},1/60,640,false,false,light);
    racer.jumpHeight=0;
    frame(sample,{},1e-7,640,false,false,light);
    const trail=world.getObjectByName('Tire debris');
    assert.equal(trail.count,light?2:4);
    let raised=0;
    const {poseOrigin}=trail.geometry.attributes;
    for (let i=0;i<trail.count;i++) {
      const height=poseOrigin.getY(i);
      const high=-poseOrigin.getZ(i)<north;
      if(track==='breakfast' && (!high || material==='toast')) {
        // The centre keeps its original .026 clearance unless a long
        // rotating tip would cross its own side of the step.
        const m=debrisPose(trail,i,new Matrix4()).elements;
        const reach=Math.max(Math.abs(m[1]),Math.abs(m[5]),Math.abs(m[9]));
        const expected=(high ? .11 : 0)+Math.max(.026,reach+.001);
        assert(Math.abs(height-expected)<1e-6,'crumb on its own side of the crust');
        if(high)raised++;
      } else if(high) {
        if (material==='cloth') {
          // The centre starts on the rug. Only a tip dipping into
          // the weave or the adjacent raised rim can lift it further.
          const m=debrisPose(trail,i,new Matrix4()).elements;
          const reach=Math.max(Math.abs(m[1]),Math.abs(m[5]),Math.abs(m[9]));
          const launch=.026+.025+.029*Math.sqrt(1-((4.8-.146)/4.8)**2);
          assert(height>=launch-1e-6 && height<=Math.max(launch,.053+reach)+1e-6);
        } else assert(height>.05 && height<.066,material+' launch above the raised edge');
        raised++;
      } else assert(Math.abs(height-.026)<1e-6,'other tire keeps its original height');
    }
    assert.equal(raised,trail.count/2);
  }
}

// A cached engine only knows the centre material. Keep the smoothed
// chassis height instead of inferring a rear tire from the crumb colour.
for (const surface of ['table','toast']) {
  const world=new Scene();
  const racer={...p,surface,height:0,chassisLift:.06,pitch:0,bank:0,speed:200,drift:0,
    boosting:false,jumpHeight:0,rearLeftSurface:undefined,rearRightSurface:undefined};
  const sample={...state,track:'breakfast',racers:[racer]};
  raceEffects(world,sample,false)(sample,{},1e-7,640,false,false,false);
  assert(Math.abs(originAt(world.getObjectByName('Tire debris'),0).y-.086)<1e-6);
}

// A cached engine reporting only the centre surface cannot locate the
// axle on either side of the crest. Preserve the original launch pose.
for (const [track,surface,x,north,height] of [
  ['unicorn-bedroom','wood',3.2,13.04,4.03],
  ['unicorn-bedroom','cloth',8.76,15.2,4.03],
  ['sandbox-square','wood',12.22,15.92,.36],
  ['forest-picnic','wood',16.22,17.44,.28]
]) {
  const world=new Scene();
  const racer={...p,surface,x:(x+.18)*100,y:north*100,height,heading:0,pitch:0,bank:0,
    speed:200,drift:0,boosting:false,jumpHeight:0,rearLeftSurface:undefined,rearRightSurface:undefined};
  const sample={...state,track,racers:[racer]};
  raceEffects(world,sample,false)(sample,{},1e-7,640,false,false,false);
  assert(Math.abs(originAt(world.getObjectByName('Tire debris'),0).y-height-.026)<1e-6);
}

// The left or right tire can return to the soil while the other one is
// halfway up the root. The centre of the chassis still rests on the wood.
for (const low of [false,true]) for (const side of [-1,1]) for (const direction of [-1,1]) {
  const x=15.52+direction*.18, north=17.44+side*1.44;
  const leftOnSoil=direction===side;
  const world=new Scene(), racer={...p,x:x*100,y:north*100,height:(x-14.64)*.28/1.76,
    heading:direction===1 ? 0 : Math.PI,pitch:direction*Math.atan(.28/1.76),
    speed:0,drift:0,bank:0,boosting:false,jumpHeight:.1,surface:'wood',
    rearLeftSurface:leftOnSoil?'earth':'wood',rearRightSurface:leftOnSoil?'wood':'earth'};
  const sample={...state,track:'forest-picnic',racers:[racer]}, frame=raceEffects(world,sample,low);
  frame(sample,{},1/60,640,false,false,low);
  racer.jumpHeight=0;
  frame(sample,{},1e-7,640,false,false,low);
  const trail=world.getObjectByName('Tire debris');
  assert.equal(trail.count,low?2:4);
  let leaves=0;
  for (let i=0;i<trail.count;i++) {
    const grain=originAt(trail,i);
    if (Math.abs(-grain.z-17.44)>1.52) {
      assert(Math.abs(grain.y-.026)<1e-6,'leaf at '+grain.y+' must start on the soil');
      leaves++;
    } else assert(Math.abs(grain.y-.166)<.002,'chip must stay on the elevated root');
  }
  assert.equal(leaves,trail.count/2);
}

// Cross the lower joint in both directions, including a jump.
// The shadow eases to half the grade at the seam and clears its tilt
// on the first frame back on flat ground, without changing the chassis.
{
  const car={pose:new Group(),contact:makeTireContact()};
  for (const jumpHeight of [0,.8]) for (const heading of [0,Math.PI]) {
    const spread=1+.38*jumpHeight, span=.155*spread;
    for (const t of [-1.1,-.5,0,.5,1.1,-2]) {
      const depth=span*t, floor=Math.max(0,depth/2.6);
      const racer={x:(19.2-depth)*100,y:1520,heading,height:floor+.65*jumpHeight,
        jumpHeight,rescueLift:0,rescueRoll:0,bank:0,pitch:.13,
        contactPitch:depth>0 ? Math.atan(-Math.cos(heading)/2.6) : 0};
      placeTireContact(car.contact,racer,'unicorn-bedroom');
      alignVehicle(car,racer);
      const start=Math.max(0,depth-span)/2.6, end=Math.max(0,depth+span)/2.6;
      assert(Math.abs(car.contact.position.y-.009-(start+end)/2)<1e-8);
      assert(Math.abs(Math.tan(car.contact.rotation.z)+Math.cos(heading)*(end-start)/(2*span))<1e-8);
      assert.equal(car.pose.rotation.z,racer.pitch);
    }
  }
}

// Compare the entire flight against the decoded decks and both rug layers.
// Sample bare patches to find the meshes without relying on export names.
// Both silhouettes fit inside the unit sphere. Its transformed vertical
// extent bounds even a tumbling fibre or a rounded grain in a mixed trail.
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new Texture()}));
// Brake before the toast. At 15 units Lola grazes the edge without a
// jump. One unit later she takes off, leaving her shadow on the butter.
function checkToast(model,ink) {
  const area=new Box3(new Vector3(16.52,.06,-3.18),new Vector3(17.88,.18,-1.78));
  const meshes=[], ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.17);
  const point=new Vector3(), tint=new Color();
  model.traverseVisible(m=>{
    if (m.isMesh && m.material.depthWrite && area.intersectsBox(new Box3().setFromObject(m))) meshes.push(m);
  });
  function below() {
    if (point.x<area.min.x || point.x>area.max.x || point.z<area.min.z || point.z>area.max.z) return;
    ray.ray.origin.set(point.x,.17,point.z);
    const [hit]=ray.intersectObjects(meshes,false);
    if (hit && hit.point.y>=area.min.y) return hit.point.y;
  }
  // The arrow extends over bare table. A crumb from below must not
  // teleport onto that arrow before it has even left the tire.
  point.set(16.86,0,-2.07);
  assert(below()>.14 && ink(point.x,-point.z,.11)>.14);
  // An entire spark can clear the arrow vertically or miss the tilted
  // outline sideways. A centre just outside is not enough on its own.
  {
    const floor=sparkFloor('breakfast',{x:1720,y:248});
    const angle=1.07, frame=new Matrix4().makeRotationY(angle);
    let horizontal=0;
    const level={elements:new Proxy(frame.elements,{get(m,k) {
      if(k==='0')horizontal++;
      return m[k];
    }})};
    function spark(d,h,sampler=ink) {
      horizontal=0;
      frame.setPosition(17.2+d*Math.cos(angle),h,-2.48-d*Math.sin(angle));
      const pose=new Float32Array([.069,0,0, 0,.012,0, 0,0,.011, 0,0,0]);
      clearParticleTips(pose,0,floor,level,sampler);
      return pose[10];
    }
    assert.equal(spark(0,.17),0);
    assert.equal(horizontal,0,'above the printed arrow');
    assert.equal(spark(.60,.08),0);
    assert.equal(horizontal,1,'clear of the rotated crust');
    assert(spark(.52,.08)>.029,'one low tip on the bread');
    assert(Math.abs(spark(.60,.008)-.005)<1e-6,'one low tip on the table');
    assert(Math.abs(spark(0,.17,()=>.19)-.033)<1e-6,'unknown ink height');
  }
  const low={...p,x:1704,y:192.4,heading:0,pitch:0,bank:0,chassisBank:0,speed:200,
    drift:0,boosting:false,jumpHeight:0,rearLeftSurface:'table',rearRightSurface:'table'};
  const launch={...state,track:'breakfast',racers:[low]}, probe=new Scene();
  raceEffects(probe,launch,false,null,null,ink)(launch,{},1e-7,640,false,false,false);
  assert(originAt(probe.getObjectByName('Tire debris'),0).distanceTo(point.setY(.026))<1e-5);
  // At the same overhang a jet aimed towards the crust should still
  // travel under the arrow. Its leading tip is just outside the bread.
  const flat={...low,x:1636,y:215,height:0,chassisLift:0,speed:0,heading:Math.PI,boosting:true};
  const bare=new Scene(), table={...launch,racers:[flat]};
  raceEffects(bare,table,false,null,null,ink)(table,{},1e-7,640,false,false,false);
  const jet=debrisPose(bare.getObjectByName('Tire debris'),0,new Matrix4());
  assert(point.set(-1,0,0).applyMatrix4(jet).distanceTo(new Vector3(16.86,.09,-2.07))<1e-5);
  assert(below()>.14);
  const pose=new Matrix4(), centre=new Vector3();
  const breadRay=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.079);
  // The tire is .005 past the crust, on the table. At the start of
  // the arc a rotating tip can reach the bread before the centre does.
  breadRay.ray.origin.set(17.2,.119,-2.48);
  const [slice]=breadRay.intersectObjects(meshes,false);
  assert(slice && Math.abs(slice.point.y-.11)<.001);
  checkTableCrumbs([0,1,2,3].map(side=>{
    const heading=1.07+side*Math.PI/2, d=(side%2 ? .40 : .48)+.185;
    return [100*(17.2+d*Math.cos(heading)),100*(2.48+d*Math.sin(heading)),heading,[slice.object]];
  }));
  // The second tire throws a crumb obliquely across the printed
  // crust. At 1/15 s its tip is over both the bread and the arrow.
  for(const hz of [60,120,240]) {
    const driver={...low,x:1665.71,y:196.53,heading:Math.PI+.27,height:0,chassisLift:0,speed:300,drift:1};
    const race={...launch,racers:[driver]}, world=new Scene();
    const frame=raceEffects(world,race,false,null,null,ink), trail=world.getObjectByName('Tire debris');
    for(let n=0;n<hz/15;n++) {
      frame(race,{},1/hz,640,false,false,false);
      driver.speed=driver.drift=0;
    }
    assert.equal(trail.count,2);
    debrisPose(trail,1,pose);
    point.fromBufferAttribute(trail.geometry.attributes.position,1).applyMatrix4(pose);
    breadRay.ray.origin.set(point.x,.139,point.z);
    const top=below();
    assert(breadRay.intersectObject(slice.object,false).length && top>.14);
    assert(point.y>top,'crumb through the printed crust at '+hz+' Hz');
  }
  // Free laps hide the arrow and omit the ink grid. In a duel the
  // other car's coffee spray can round every crumb in the shared batch.
  for(const [hz,light,mixed=false] of [[60,false],[60,true],[120,false],[120,true],[120,false,true]]) {
    const driver={...low,x:1738,y:238,height:.11,chassisLift:0,drift:1,speed:260,
      rearLeftSurface:'toast',rearRightSurface:'toast'};
    const world=new Scene(), race={...launch,mode:'freeLaps',racers:[driver]};
    const frame=raceEffects(world,race,light), crumbs=world.getObjectByName('Tire debris');
    // Seed one coffee spray in the same batch without the two-player HUD.
    if(mixed) {
      const coffee={...low,x:1738,y:608,height:0,rearLeftSurface:'coffee',rearRightSurface:'coffee'};
      frame({...race,racers:[coffee]}, {},1/hz,640,false,false,light);
    }
    const {position}=crumbs.geometry.attributes;
    let checked=0;
    for(let n=0;n<hz;n++) {
      frame(race,{},1/hz,640,false,false,light);
      const round=crumbs.geometry.drawRange.start>0;
      for(let i=0;i<crumbs.count;i++) {
        debrisPose(crumbs,i,pose);
        centre.setFromMatrixPosition(pose);
        if(centre.y>.18 || centre.z<-4)continue;
        // The first six vertices form the chip, the next twelve the drop.
        for(let k=round?6:0;k<(round?18:6);k++) {
          point.fromBufferAttribute(position,k).applyMatrix4(pose);
          breadRay.ray.origin.set(point.x,.139,point.z);
          const [hit]=breadRay.intersectObjects(meshes,false);
          if(!hit || hit.point.y<.12)continue;
          if(round===mixed)checked++;
          assert(point.y>hit.point.y,'crumb through butter at '+hz+' Hz, light='+light+', mixed='+mixed);
        }
      }
    }
    assert(checked>0,'missing crumbs over butter');
  }
  // Fire one pulse back across each edge with the chassis already on
  // the table. Keep its launch transform after the car has moved away.
  for(const hz of [60,120]) for(const light of [false,true]) for(let side=0;side<4;side++) {
    const heading=1.07+side*Math.PI/2, d=(side%2 ? .40 : .48)+.32;
    const car={...low,x:(17.2+d*Math.cos(heading))*100,y:(2.48+d*Math.sin(heading))*100,
      heading,boosting:true,events:16,speed:0,height:0,chassisLift:0};
    const world=new Scene(), race={...launch,racers:[car]}, step=raceEffects(world,race,light,null,null,ink);
    const jets=world.getObjectByName('Tire debris'), sparks=world.getObjectByName('Drift sparks');
    let jetHits=0, sparkHits=0;
    for(let n=1;n<.30*hz;n++) {
      step(race,{},1/hz,640,false,false,light);
      car.boosting=false; car.events=0; car.x=1200; car.y=800;
      assert.equal(jets.count,n<.22*hz ? 1 : 0);
      assert(sparks.visible && sparks.count===8);
      for(const mesh of [jets,sparks]) for(let slot=0;slot<mesh.count;slot++) {
        debrisPose(mesh,slot,pose);
        if(mesh===sparks)pose.premultiply(sparks.matrix);
        centre.setFromMatrixPosition(pose);
        for(let axis=0;axis<3;axis++) for(const sign of [-1,1]) {
          point.setFromMatrixColumn(pose,axis).multiplyScalar(sign).add(centre);
          // The overhanging part of the arrow has no bread below it.
          breadRay.ray.origin.set(point.x,.139,point.z);
          if(!breadRay.intersectObjects(meshes,false).length)continue;
          const top=below();
          if(mesh===jets)jetHits++; else sparkHits++;
          assert(point.y>top,mesh.name+' through toast '+side+' at '+hz+' Hz frame '+n+' ('+point.y+' / '+top+')');
        }
      }
    }
    assert(jetHits && sparkHits,'missing pulse across toast edge '+side);
  }
  for (const hz of [60,120]) for (const [brakeAt,light] of [[1500,false],[1500,true],[1600,false]]) {
    engine.start({track:'breakfast',driver:'lola',seed:42});
    const world=new Scene(), update=raceEffects(world,engine.step(0),light,null,null,ink);
    const trail=world.getObjectByName('Tire debris'), {poseOrigin,color}=trail.geometry.attributes;
    const shadow={pose:new Group(),contact:makeTireContact()};
    let p, crumbs=0, butter=0;
    for (let n=0;n<12*hz;n++) {
      const delta=p ? p.guideHeading-p.heading : 0;
      const steering=Math.max(-1,Math.min(1,1.2*Math.atan2(Math.sin(delta),Math.cos(delta))));
      const brake=!!p && p.x>=brakeAt && p.x<1820 && p.y<420;
      const state=engine.step(1/hz,{steering,brake},1.6,false,false);
      p=state.racers[0];
      update(state,{},1/hz,640,false,false,light);
      if (p.height-.65*p.jumpHeight>.10) {
        placeTireContact(shadow.contact,p,'breakfast',ink);
        alignVehicle(shadow,p);
        shadow.contact.updateMatrix();
        for (const x of [-.155,.155]) for (const y of [-.148,.148]) {
          point.set(x,y,0).applyMatrix4(shadow.contact.matrix);
          const top=below();
          if (!top) continue;
          if (top>.12 && top<.134) butter++;
          assert(point.y>top,'shadow under toast topping at '+hz+' Hz, frame '+n);
        }
      }
      for (let i=0;i<trail.count;i++) {
        const hex=tint.fromBufferAttribute(color,i).getHex();
        if (hex!==0xffcd6f && hex!==0xdb8d42) continue;
        point.fromBufferAttribute(poseOrigin,i);
        const top=below();
        if (!top) continue;
        crumbs++;
        assert(point.y>top,'crumb under toast or arrow at '+hz+' Hz, frame '+n);
      }
    }
    if (brakeAt===1500) assert(crumbs>30,'missing crumbs over the crust');
    else assert(butter>0,'missing shadow over the butter');
  }
}

// On the table the rear wheels are dry, but the rotating tips can
// cross the crust, a ruler end or the rim of a spill before the centre does.
function checkTableCrumbs(cases) {
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.11);
  const point=new Vector3(), pose=new Matrix4();
  const failures=[];
  for(const [x,y,heading,meshes] of cases) {
    for(const [hz,light,mixed=false] of [[60,false],[60,true],[120,false],[120,true],[120,false,true]]) {
      const driver={...p,x,y,heading,drift:1,speed:260,boosting:false,height:0,chassisLift:0,
        pitch:0,bank:0,chassisBank:0,jumpHeight:0,rearLeftSurface:'table',rearRightSurface:'table'};
      const race={...state,track:'breakfast',mode:'freeLaps',racers:[driver]}, world=new Scene();
      const frame=raceEffects(world,race,light), crumbs=world.getObjectByName('Tire debris');
      if(mixed) {
        const splash={...driver,x:1738,y:608,rearLeftSurface:'coffee',rearRightSurface:'coffee'};
        frame({...race,racers:[splash]},{},1/hz,640,false,false,light);
      }
      const {position,poseOrigin}=crumbs.geometry.attributes;
      let checked=0, clipped=0;
      for(let n=0;n<hz;n++) {
        frame(race,{},1/hz,640,false,false,light);
        const round=crumbs.geometry.drawRange.start>0;
        if(round!==mixed)continue;
        for(let i=0;i<crumbs.count;i++) {
          if(mixed && Math.abs(poseOrigin.getX(i)-x/100)>.5)continue;
          debrisPose(crumbs,i,pose);
          let over=false, through=false;
          for(let k=round?6:0;k<(round?18:6);k++) {
            point.fromBufferAttribute(position,k).applyMatrix4(pose);
            ray.ray.origin.set(point.x,.11,point.z);
            const [hit]=ray.intersectObjects(meshes,false);
            if(!hit)continue;
            over=true;
            if(point.y<=hit.point.y)through=true;
          }
          if(over)checked++;
          if(through)clipped++;
        }
      }
      if(!checked || clipped)failures.push({x,y,hz,light,mixed,checked,clipped});
    }
  }
  assert.deepEqual(failures,[],'table crumbs must clear the kitchen model');
}

// Leave the oil in both directions. In free laps there is no ink grid
// to lift a dry tire's shavings. One wet tire rounds the entire batch.
function checkGarageShavings(oil) {
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.05);
  const tip=new Vector3(), pose=new Matrix4(), tint=new Color();
  const cases=[
    [625,2136,0,'table','table'],[363,2100,Math.PI,'table','table'],
    [575,1980,0,'oil','table'],[391,2044,Math.PI,'table','oil']
  ];
  for(const [x,y,heading,rearLeftSurface,rearRightSurface] of cases) {
    for(const light of [true,false]) for(const hz of [60,120,240]) {
      const world=new Scene(), driver={...p,x,y,heading,height:0,pitch:0,bank:0,chassisBank:0,chassisLift:0,
        rearLeftSurface,rearRightSurface,drift:1,speed:260,jumpHeight:0,boosting:false};
      const race={...state,track:'garage-workshop',mode:'freeLaps',racers:[driver]};
      const frame=raceEffects(world,race,light), trail=world.getObjectByName('Tire debris');
      const {color,position,poseOrigin,poseX,poseY,poseZ}=trail.geometry.attributes;
      let closest=Infinity;
      for(let n=0;n<hz;n++) {
        frame(race,{},1/hz,640,false,false,light);
        const round=trail.geometry.drawRange.start>0;
        for(let i=0;i<trail.count;i++) {
          const hex=tint.fromBufferAttribute(color,i).getHex();
          if(hex!==0xa1b6cb && hex!==0xffcf79)continue;
          const bottom=poseOrigin.getY(i)-Math.hypot(poseX.getY(i),poseY.getY(i),poseZ.getY(i));
          assert(bottom>0,'shaving below the workshop floor');
          if(bottom>.03)continue;
          debrisPose(trail,i,pose);
          for(let k=round?6:0;k<(round?18:6);k++) {
            tip.fromBufferAttribute(position,k).applyMatrix4(pose);
            ray.ray.origin.set(tip.x,.05,tip.z);
            const [hit]=ray.intersectObject(oil,false);
            if(hit)closest=Math.min(closest,tip.y-hit.point.y);
          }
        }
      }
      assert(closest>0 && closest<.03,'shaving over oil at '+x+' / '+y+' at '+hz+' Hz, gap '+closest);
    }
  }
}

const bridgeProbes=[-2,-1,0,1,2].map(d=>{
  const offset=d/Math.hypot(.37,.55);
  return [6.36-.37*offset,14.12+.55*offset];
});
const woodInks=[0xd89a54,0xffdaa1], jamInks=[0xe82f62,0x971440];
for (const [track,probes,inks,stage] of [
  ['breakfast',[[10.36,7.3],[12.41,1.826]],[0xffed9a,0xffcd5a]],
  ['unicorn-bedroom',[[14.1,9]],[0xffdfff,0xc3b5f7]],
  ['garage-workshop',bridgeProbes,[...woodInks,0xa1b6cb,0xffcf79]],
  // Probe both slopes of the plank and the root at about .04 high.
  ['sandbox-square',[[9.44,15.92],[15.36,15.92]],woodInks,'seau-express'],
  ['forest-picnic',[[14.9,17.44],[17.9,17.44]],woodInks,'grand-detour'],
  // Snow has the same printed guides but no raised deck or ramp feet.
  ['christmas-garden',[],[],'etoile-polaire']
]) {
  const data=await readFile(new URL('../public/models/tracks/'+track+'.glb',import.meta.url));
  const glb=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  glb.scene.updateMatrixWorld();
  const garage=track==='garage-workshop';
  const top=garage ? .6 : stage ? .5 : .12;
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,top);
  const supports=new Set();
  for (const [x,north] of probes) {
    ray.ray.origin.set(x,top,-north);
    const hits=ray.intersectObject(glb.scene,true);
    if(garage) {
      assert(hits.length && hits[0].point.y>.08 && hits[0].point.y<.35,'cable bridge');
      for(const hit of hits)if(hit.point.y>.03)supports.add(hit.object);
      continue;
    }
    assert(hits.length && hits[0].point.y>.038 && hits[0].point.y<.047,track+' raised floor');
    for (const hit of hits) supports.add(hit.object);
  }
  const floor=[...supports], tint=new Color();
  const ceiling=Math.max(0,...floor.map(mesh=>new Box3().setFromObject(mesh).max.y));
  // Sample the blanket, its two hems and the translucent patch of ice
  // separately from the route paint. The GLB is the height reference.
  const fabric=track==='forest-picnic', ice=track==='christmas-garden';
  const sheets=new Set();
  for(const [x,north] of fabric ? [[8.64,4.8],[10,7.97],[5.9,1.64]] : ice ? [[23.12,14.32]] : []) {
    ray.ray.origin.set(x,.05,-north);
    const [hit]=ray.intersectObject(glb.scene,true);
    assert(hit && hit.point.y>.01 && hit.point.y<.025 && hit.object.material.transparent===ice);
    sheets.add(hit.object);
  }
  // Pick the six coloured strips on each rainbow ramp halfway up the
  // actual model. The rear wheels can still be on the slope after the
  // car's centre reaches the parquet, and chips fly back up the incline.
  const ramps=[];
  let binding;
  if(track==='unicorn-bedroom') {
    ray.ray.origin.set(14.1,top,-13.58);
    const [seam]=ray.intersectObject(glb.scene,true);
    assert(seam.object.material.depthWrite && Math.abs(seam.point.y-.05)<.001);
    binding=seam.object;
    for(const descent of [true,false]) {
      const strips=new Set();
      for(let i=0;i<6;i++) {
        const side=(i-2.5)*.24;
        ray.ray.origin.set(descent?14:3.2+side,2.06,descent?-15.2+side:-8);
        const [hit]=ray.intersectObject(glb.scene,true);
        assert(hit && Math.abs(hit.point.y-2)<.001);
        strips.add(hit.object);
      }
      ramps.push([...strips]);
    }
  }
  // Sample the thick pulp on the table. A drop can touch the film at
  // launch, but its centre should emerge and stay above it on descent.
  let jam;
  if(track==='breakfast') {
    ray.ray.origin.set(5.6,top,-6.8);
    const [hit]=ray.intersectObject(glb.scene,true);
    assert(hit && hit.point.y>.065 && hit.point.y<.075,'raised strawberry pulp');
    jam=hit.object;
  }
  // The whole decal must clear the opaque liquid, even if just one tire
  // reaches the edge. Derive the surface height from the decoded model.
  const spills=garage ? [[4.96,20.88]] : jam ? [[5.6,6.8],[17.2,6.08]] : [];
  const puddles=[];
  for(const [x,north] of spills) {
    ray.ray.origin.set(x,.12,-north);
    const [hit]=ray.intersectObject(glb.scene,true);
    assert(hit && hit.point.y>.009 && hit.object.material.depthWrite);
    puddles.push(hit.object);
    const bounds=new Box3().setFromObject(hit.object);
    const contact=makeTireContact();
    function shadow(u,v,jumpHeight=0) {
      placeTireContact(contact,{x:u*100,y:v*100,height:.65*jumpHeight,jumpHeight,rescueLift:0},track);
      return contact.position.y;
    }
    const wet=shadow(x,north);
    assert(wet>bounds.max.y && wet<bounds.max.y+.01,'contact clears '+track+' spill at '+x);
    for(const edge of [bounds.min.x,bounds.max.x]) {
      const side=Math.sign(edge-x);
      assert.equal(shadow(edge+side*.22,north),wet,'one tire over the spill');
      assert.equal(shadow(edge+side*.3,north,1),wet,'jump keeps the shadow on the spill');
      const fading=shadow(edge+side*.48,north);
      assert(fading>.009 && fading<wet,'blend back to dry ground');
      assert.equal(shadow(edge+side*.8,north),.009,'dry ground');
    }
    ray.far=top;
  }
  // Match scene.js, including the replacement workshop arrows and
  // the new markings of the specials. Keep raised yarn and straw out.
  function floorArt(layout) {
    engine.start({...layout,driver:'lola',seed:42});
    const model=glb.scene.clone(), artwork=new Scene(), guides=[];
    const special=engine.step(0).seasonTrack;
    const circuit=special ?? engine.catalog.tracks.find(t=>t.id===track);
    assert(installRouteBorder(artwork,model,circuit.border,false,!!special));
    if (special) {
      model.traverse(node=>{if (/^Zone[ _]RouteGuide[ _]/.test(node.name)) node.visible=false;});
      assert(installStageRibbon(artwork,model,circuit.ribbon,false));
    } else if (stage) assert(installClassicCards(artwork,model,circuit.cardPrint,false));
    model.updateMatrixWorld();
    artwork.updateMatrixWorld();
    function collect(m) { if (m.isMesh && m.material.depthWrite) guides.push(m); }
    model.traverseVisible(group=>{
      if (/^Zone[ _]RouteGuide[ _]/.test(group.name)) group.traverseVisible(collect);
    });
    for (const name of ['Garage arrows','Stage ribbon and cards','Classic cards']) {
      artwork.getObjectByName(name)?.traverseVisible(collect);
    }
    const ink=contactInk(model,track,artwork);
    assert(Number.isFinite(ink.maxRelief) && ink.maxRelief>0,track+' marking height bound');
    // In the kitchen the card centred at (.96,1.95) reaches the pad at (1,1).
    assert.equal(ink(1,jam ? .5 : 1,0),0,track+' bare floor');
    if (jam) {
      assert.equal(ink(16.64,2.16,0),0,'toast arrow stays off the table');
      const paper=ink(17.375,1.625,0);
      assert(paper>.016 && paper<.020 && ink(17.375,1.625,.11)>.14,'paper and toast arrow share a cell');
    }
    return {guides,ink};
  }
  const {ink,guides}=floorArt({track});
  if (jam) checkToast(glb.scene,ink);
  if (garage) checkGarageShavings(puddles[0]);
  const reverse=stage && floorArt({mode:'special',specialStageID:stage});
  const shadow={pose:new Group(),contact:makeTireContact()}, tire=new Vector3();
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.3);
  const layouts=stage ? [{track},{mode:'special',specialStageID:stage}] : [{track}];
  // Both rulers share their board, graduations and number batches.
  // Pick the raised meshes inside the measured board bounds, including
  // labels, without relying on export names or sampling only the centre.
  const rulers=[];
  if (jam) {
    const bounds=new Box3().setFromObject(floor[0]).expandByScalar(.001);
    bounds.max.y=.05;
    glb.scene.traverseVisible(m=>{
      if (m.isMesh && m.material.depthWrite && bounds.containsBox(new Box3().setFromObject(m))) rulers.push(m);
    });
    assert(rulers.length>1,'board and printed graduations');
  }
  const feetAt=jam ? [[11.36,1.68],[11.36,7.12]] : ramps.length ? [[19.2,15.2],[3.2,2.8]] : garage ? [-2.56,2.56].map(d=>{
    const offset=d/Math.hypot(.37,.55);
    return [6.36-.37*offset,14.12+.55*offset];
  }) : probes;
  // At each exit the chassis probes are already on the flat, but the
  // longest sparks can still reach the slope at the end of their flight.
  const exits=garage ? feetAt : track==='sandbox-square' ? [[9.04,15.92],[15.76,15.92]]
    : track==='forest-picnic' ? [[14.64,17.44],[18.16,17.44]] : [];
  // Fire through the jam in both directions, from the table back over
  // each ruler end, and above the raised arrows on the two boards.
  const launches=jam ? [
    {x:592,y:672,heading:0}, {x:528,y:688,heading:Math.PI},
    ...[168,712].flatMap(y=>[
      {x:1270,y,heading:0}, {x:1002,y,heading:Math.PI}, {x:y===168 ? 1142 : 1162,y,heading:0,height:.0384}
    ])
  ].map(pose=>({height:0,pitch:0,...pose})) : ramps.length ? [
    {x:1933,y:1520,heading:0,height:0,pitch:0},
    {x:320,y:293,heading:Math.PI/2,height:.13/2.6,pitch:Math.atan(1/2.6)},
    {x:1410,y:900,heading:0,height:0,pitch:0},
    {x:1428,y:1373,heading:0,height:0,pitch:0}
  ] : exits.map(([x,north],index)=>{
    const heading=(garage ? Math.atan2(.55,-.37) : 0)+(index===0 ? Math.PI : 0);
    return {x:x*100+13*Math.cos(heading),y:north*100+13*Math.sin(heading),heading,height:0,pitch:0};
  });
  // The car is level alongside the wood. Aim the left nozzle back
  // across a corner, then across the long side far from either foot.
  const lateral=garage ? [2.3,1.6].map(along=>{
    const heading=Math.atan2(.55,-.37), u=Math.cos(heading), v=Math.sin(heading);
    return {x:100*(6.36+along*u+1.24*v),y:100*(14.12+along*v-1.24*u),heading};
  }) : binding ? [
    // Just outside the rainbow ramps, pointing away from the side fascia.
    {x:1896,y:1612,heading:Math.PI/2,ramp:0},
    {x:412,y:304,heading:0,ramp:1}
  ] : fabric ? [1790,1710].map(x=>({x,y:1588,heading:0})) :
    stage==='seau-express' ? [{x:1240,y:1407,heading:-Math.PI/2}] : [];
  for(const pose of lateral)launches.push({...pose,height:0,pitch:0});
  const model=new Matrix4(), tip=new Vector3(), origin=new Vector3();
  const probe=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1);
  function tipGap(meshes,base,ceiling=1) {
    origin.setFromMatrixPosition(model);
    let gap=Infinity;
    for(let axis=0;axis<3;axis++) for(const sign of [-1,1]) {
      tip.setFromMatrixColumn(model,axis).multiplyScalar(sign).add(origin);
      probe.ray.origin.set(tip.x,ceiling,tip.z);
      const [hit]=probe.intersectObjects(meshes,false);
      gap=Math.min(gap,tip.y-Math.max(base,hit?.point.y??base));
    }
    return gap;
  }
  // The baked room cards are independent of the route guides. A rear
  // tire can touch paper even on free laps, including on the high quilt.
  if(!stage) {
    const plain=glb.scene.clone(), cards=[];
    plain.traverse(layer=>{
      if(/^Zone[ _]RouteGuide[ _]/.test(layer.name))layer.visible=false;
      if(/^Zone[ _]FlatArt[ _]/.test(layer.name))layer.traverseVisible(m=>{
        if(m.isMesh && Math.abs(m.material.roughness-.66)<.001)cards.push(m);
      });
    });
    plain.updateMatrixWorld();
    const free=contactInk(plain,track);
    assert(free.maxRelief<.05,'no raised arrows, signs or windows on free laps');
    if(jam)assert.equal(ink(17.375,1.625,0),free(17.375,1.625,0),'only the paper touches the table');
    // Aim a rear tire at one check and both chevrons of every flat
    // gate. These remain visible even when the route tape is hidden.
    const gates=engine.catalog.tracks.find(t=>t.id===track).gateGeometry;
    for(const gate of gates) {
      if(gate.z)continue; // finish on the raised quilt
      const {dx,dy}=gate;
      for(const [ahead,left] of [[.03,gate.width/2000],[-.28,.044],[.24,-.044]]) {
        const x=gate.x/100+ahead*dx-left*dy, north=gate.y/100+ahead*dy+left*dx;
        down.ray.origin.set(x,.02,-north);
        const mark=down.intersectObject(plain,true).find(hit=>Math.abs(hit.object.material.roughness-.85)<.001);
        assert(mark && mark.point.y>.011 && mark.point.y<.015,track+' crossing paint');
        for(const paint of [ink,free]) {
          const racer={x:(x+.155)*100,y:(north+.148)*100,height:0,heading:0,jumpHeight:0,rescueLift:0};
          placeTireContact(shadow.contact,racer,track,paint);
          assert(shadow.contact.position.y>mark.point.y,track+' tire on crossing');
          const chip=new Float32Array([.01,0,0,0,.01,0,0,0,.01,x,.02,-north]);
          clearParticleTips(chip,0,paint);
          assert(chip[10]-.01>mark.point.y,track+' chip on crossing');
        }
      }
    }
    const poses=garage ? [[2642,3119,0,'table']] : jam ? [[1781,144,0,'table']] :
      [[470,1696,4,'cloth'],[1871,1944,0,'wood']];
    for(const [x,y,height,surface] of poses) for(const paint of [ink,free]) for(const light of [true,false]) {
      const racer={...p,x,y,height,heading:0,pitch:0,bank:0,chassisLift:0,chassisBank:0,
        jumpHeight:.1,speed:0,drift:0,boosting:false,rearLeftSurface:surface,rearRightSurface:surface};
      const race={...state,track,racers:[racer]},world=new Scene();
      const step=raceEffects(world,race,light,null,null,paint);
      const trail=world.getObjectByName('Tire debris');
      step(race,{},1/120,640,false,false,light);
      racer.jumpHeight=0;
      step(race,{},1/120,640,false,false,light);
      assert.equal(trail.count,light?2:4);
      for(let i=0;i<trail.count;i++) {
        debrisPose(trail,i,model);
        const gap=tipGap(cards,-Infinity,height+.1);
        assert(gap>0 && gap<.09,track+' landing on paper, gap '+gap);
      }
      placeTireContact(shadow.contact,racer,track,paint);
      for(const side of [-1,1]) {
        down.ray.origin.set(x/100-.155,height+.1,-y/100+side*.148);
        const [hit]=down.intersectObjects(cards,false);
        assert(hit && shadow.contact.position.y>hit.point.y,track+' rear shadow on paper');
      }
    }
  }
  function checkSparkExit(driver,support,paints,limit) {
    for (const paint of paints) for (const hz of [60,120]) {
      const scene=new Scene(), burst=makeDriftSparks(scene,paint);
      const sparks=scene.getObjectByName('Drift sparks');
      let closest=Infinity;
      for(let n=1;n<.30*hz;n++) {
        burst(driver,1/hz,n===1,false,track);
        assert(sparks.visible && sparks.count===8);
        for(let slot=0;slot<sparks.count;slot++) {
          debrisPose(sparks,slot,model);
          origin.setFromMatrixPosition(model);
          assert(origin.distanceTo(sparks.boundingSphere.center)+model.getMaxScaleOnAxis()<sparks.boundingSphere.radius);
          model.premultiply(sparks.matrix);
          closest=Math.min(closest,tipGap(support,-Infinity,.5));
        }
      }
      // The tape on the bedroom descent can add .044 above the strips.
      const clearance=binding && paint ? .047 : limit;
      assert(closest>0 && closest<clearance,track+' side exit at '+driver.x+','+driver.y+
        ' at '+hz+' Hz, spark gap '+closest);
    }
  }
  // Trigger one drift reward at Malia's exit from the rainbow ramp
  // or beside the plank on Seau express. Both centres are off the deck.
  // The outer sparks can still hit the corner, or dive into the sand
  // because the launch retains the bank of the chassis.
  if (binding || stage==='seau-express') {
    engine.start({track,driver:'malia',seed:42,mode:binding?'championship':'special',
      specialStageID:stage});
    let driver;
    for(let n=0;n<=(binding ? 489 : 1168);n++)driver=engine.step(1/60,{},1.6,false,true).racers[0];
    assert.equal(driver.height,0);
    assert(binding ? driver.y>1592 && driver.x>1920 : driver.y<1448 && driver.chassisLift>0);
    ray.ray.origin.set(14.45,.05,-13.64);
    const support=binding ? ramps[0] : [ray.intersectObject(glb.scene,true)[0].object];
    checkSparkExit(driver,support,[null,binding ? ink : reverse.ink],.003);
  }
  // Fire from the flat just outside a corner. The launch point misses
  // the deck laterally, but the tips cross back onto the incline.
  if (garage) {
    const heading=Math.atan2(.55,-.37), u=Math.cos(heading), v=Math.sin(heading);
    for (const along of [-2.3,2.3]) for (const side of [-1.24,1.24]) {
      const x=100*(6.36+along*u+side*v), y=100*(14.12+along*v-side*u);
      checkSparkExit({x,y,height:0,heading:heading+(along<0 ? Math.PI : 0)},floor,[null,ink],.024);
    }
  } else if (fabric || stage==='seau-express') {
    const [x,y]=fabric ? [1490,1588] : [903,1444];
    checkSparkExit({x,y,height:0,heading:Math.PI},floor,[null,ink,reverse.ink],fabric ? .003 : .012);
    assert.equal(sparkFloor(track,{x,y:y-90}),null,'Skip corners beyond the fan');
  }
  // In free laps, the metal shaving has no route paint to lift it.
  // Start each rear emitter just .005 past the lip of the cable bridge.
  if (garage) {
    for (const [index,[x,north]] of exits.entries()) for (const light of [false,true]) for (const hz of [60,120,240]) {
      const {heading}=launches[index];
      const driver={...p,x:x*100+18.5*Math.cos(heading),y:north*100+18.5*Math.sin(heading),heading,
        speed:320,drift:1,jumpHeight:0,height:0,chassisLift:0,pitch:0,bank:0,chassisBank:0,
        rearLeftSurface:'table',rearRightSurface:'table',boosting:false};
      const race={...state,track,mode:'freeLaps',racers:[driver]}, world=new Scene();
      const frame=raceEffects(world,race,light), trail=world.getObjectByName('Tire debris');
      frame(race,{},1/hz,640,false,false,light);
      let closest=Infinity;
      for(let i=0;i<trail.count;i++) {
        const hex=tint.fromBufferAttribute(trail.geometry.attributes.color,i).getHex();
        assert(hex===0xa1b6cb || hex===0xffcf79,'metal from the workshop floor');
        debrisPose(trail,i,model);
        closest=Math.min(closest,tipGap(floor,-Infinity,top));
      }
      const limit=index===0 && hz===240 ? .002 : .04;
      assert(closest>0 && closest<limit,'shaving at bridge exit '+index+' at '+hz+' Hz, gap '+closest);
    }
    const angle=Math.atan2(.55,-.37), u=Math.cos(angle), v=Math.sin(angle);
    // Put one rear tire at the low end of a horizontal chalk dash.
    // The local slope alone misses the overhang on both approaches.
    const chalk=guides.filter(m=>new Box3().setFromObject(m).max.y>.3);
    for(const along of [-1.51,1.86]) for(const light of [false,true]) for(const hz of [60,120,240]) {
      const direction=-Math.sign(along), pitch=Math.atan(1/6.5);
      const at=along+direction*(.18*Math.cos(pitch)-.026*Math.sin(pitch));
      const driver={...p,x:100*(6.36+at*u+.146*v),y:100*(14.12+at*v-.146*u),
        heading:angle+(direction<0?Math.PI:0),speed:260,drift:1,jumpHeight:0,height:(2.56-Math.abs(at))/6.5,
        chassisLift:0,pitch,bank:0,chassisBank:0,boosting:false,rearLeftSurface:'table',rearRightSurface:'table'};
      const race={...state,track,racers:[driver]}, world=new Scene();
      const frame=raceEffects(world,race,light,null,null,ink), trail=world.getObjectByName('Tire debris');
      let closest=Infinity;
      for(let n=0;n<hz;n++) {
        frame(race,{},1/hz,640,false,false,light);
        for(let i=0;i<trail.count;i++) {
          debrisPose(trail,i,model);
          // The paint spans .02 either side, plus .032 for a spinning tip.
          if(Math.abs((model.elements[12]-6.36)*v+(model.elements[14]+14.12)*u)>.053)continue;
          closest=Math.min(closest,tipGap(chalk,-Infinity,top));
        }
      }
      assert(closest>0 && closest<.03,'bridge chip over chalk at '+along+' at '+hz+' Hz, gap '+closest);
    }
    // Drive straight away from each long edge. A shaving from the
    // concrete clears the low side and lands on the slope. The same
    // spray at the centre must stay beneath the level deck. A .01
    // change in offset lets the chip rise above the edge before entry,
    // even when two frames straddle the crossing.
    for(const side of [-1,1]) for(const [distance,offset,above] of [
      [2.35,1.42,true],[0,1.42,false],[2.17,1.40,false],[2.17,1.41,true]
    ])
      for(const light of [false,true]) for(const hz of [30,60,120,144,240]) {
        const along=-side*distance, across=side*offset;
        const driver={...p,x:100*(6.36+along*u+across*v),y:100*(14.12+along*v-across*u),
          heading:angle-side*Math.PI/2,speed:320,drift:1,jumpHeight:0,height:0,
          chassisLift:0,pitch:0,bank:0,chassisBank:0,boosting:false,
          rearLeftSurface:'table',rearRightSurface:'table'};
        const race={...state,track,mode:'freeLaps',racers:[driver]}, world=new Scene();
        const frame=raceEffects(world,race,light), trail=world.getObjectByName('Tire debris');
        let closest=Infinity, peak=0, last;
        for(let n=1;n<hz*.24;n++) {
          frame(race,{},1/hz,640,false,false,light);
          driver.speed=driver.drift=0;
          if(!trail.count)break;
          debrisPose(trail,0,model);
          // A tip can reach the slope while the centre is outside.
          if(above)closest=Math.min(closest,tipGap(floor,-Infinity,top));
          probe.ray.origin.set(model.elements[12],top,model.elements[14]);
          if(!probe.intersectObjects(floor,false).length)continue;
          last=model.elements[13];
          peak=Math.max(peak,last);
        }
        const label='shaving at bridge side '+side+' / '+distance+' / '+offset+' at '+hz+' Hz';
        assert(last>0,label+' missed the deck');
        if(above)assert(closest>0 && closest<.003,label+', gap '+closest);
        else assert(peak<.13 && last<.065,label+' lifted onto the bridge, peak '+peak+', height '+last);
      }
  }
  // The root probes also pick up the forest floor. Sample that flat
  // mesh just west of the foot and test the two supports separately.
  ray.ray.origin.set(14.4,.05,-17.44);
  const soil=fabric && ray.intersectObjects(floor,false)[0];
  if(fabric)assert(soil && soil.point.y>0 && soil.point.y<.002);
  // The rear tires have just cleared the wood. A leaf can turn back
  // into the root on launch, or sand can skip back onto the plank.
  if (fabric || track==='sandbox-square') {
    const surface=fabric ? 'earth' : 'sand';
    const wood=fabric ? floor.filter(m=>m!==soil.object) : floor;
    // At high refresh the first visible spin can put a long tip below
    // the grain of the wood even as the centre climbs the correct slope.
    const grade=fabric ? .28/1.76 : .36/3.36;
    for(const light of [false,true]) for(const hz of [120,240,360]) {
      const driver={...p,x:fabric ? 1746 : 1506,y:fabric ? 1744 : 1592,heading:0,
        height:.7*grade,pitch:-Math.atan(grade),jumpHeight:0,chassisLift:0,bank:0,chassisBank:0,
        speed:330,drift:1,rearLeftSurface:'wood',rearRightSurface:'wood',boosting:false};
      const race={...state,track,racers:[driver]}, world=new Scene();
      const frame=raceEffects(world,race,light,null,null,ink), trail=world.getObjectByName('Tire debris');
      let closest=Infinity;
      for(let n=0;n<hz;n++) {
        frame(race,{},1/hz,640,false,false,light);
        // Only the newest pair can still be at the rear axle.
        for(let i=Math.max(0,trail.count-2);i<trail.count;i++) {
          debrisPose(trail,i,model);
          const m=model.elements;
          if(m[12]<driver.x/100-.185)continue;
          const bottom=m[13]-Math.max(Math.abs(m[1]),Math.abs(m[5]),Math.abs(m[9]));
          if(bottom>driver.height+.18*grade+.008)continue;
          closest=Math.min(closest,tipGap(wood,-Infinity,top));
        }
      }
      assert(closest>0 && closest<.008,track+' wood tip at '+hz+' Hz, low='+light+', gap '+closest);
    }
    // Compare the first chip at a common age on an unmarked course.
    // A shift along the slope puts the entry just above or below the wood.
    // The last case starts inside the edge on the lower layer.
    const sideProbes=fabric ? [[77,177,false],[78,177,true],[78,169,false]]
      : [[255,166,false],[257,166,true],[257,161,false]];
    for(const side of [-1,1]) for(const [along,across,above] of sideProbes) {
      let reference;
      for(const light of [false,true]) for(const hz of [30,60,120,240]) {
        const driver={...p,x:(fabric ? 1640 : 1240)+side*along,y:(fabric ? 1744 : 1592)+side*across,
          heading:side*Math.PI/2,speed:320,drift:1,jumpHeight:0,height:0,chassisLift:0,pitch:0,
          bank:0,chassisBank:0,rearLeftSurface:surface,rearRightSurface:surface,boosting:false};
        const race={...state,track,mode:'freeLaps',racers:[driver]}, world=new Scene();
        const frame=raceEffects(world,race,light), trail=world.getObjectByName('Tire debris');
        for(let n=0;n<(fabric ? 12 : 8)*(hz/30);n++) {
          frame(race,{},1/hz,640,false,false,light);
          driver.speed=driver.drift=0;
        }
        const label=surface+' edge '+side+' / '+along+' / '+across+' at '+hz+' Hz';
        assert(trail.count,label+' missing first grain');
        debrisPose(trail,0,model);
        const gap=tipGap(wood,-Infinity,top);
        assert(above ? gap>0 && gap<.003 : gap<-.05,label+' gap '+gap);
        reference??=model.elements[13];
        assert(Math.abs(model.elements[13]-reference)<1e-6,label+' height changed');
      }
    }
    // Leave the long side at right angles. Near the end, sand and
    // leaves clear the vertical edge and land back on the slope.
    // Near the crest the same spray must stay on the lower level.
    for(const [side,paint] of [[-1,ink],[1,reverse.ink]]) for(const crest of [false,true])
      for(const light of [false,true]) for(const hz of [60,120,144]) {
        const x=fabric ? 16.4 : 12.4, north=fabric ? 17.44 : 15.92;
        const driver={...p,x:100*x+(crest ? 0 : side*(fabric ? 124 : 298)),
          y:100*north+side*(fabric ? 178 : 167),heading:side*Math.PI/2,
          speed:320,drift:1,jumpHeight:0,height:0,chassisLift:0,pitch:0,bank:0,chassisBank:0,
          rearLeftSurface:surface,rearRightSurface:surface,boosting:false};
        const race={...state,track,racers:[driver]}, world=new Scene();
        const frame=raceEffects(world,race,light,null,null,paint), trail=world.getObjectByName('Tire debris');
        let closest=Infinity, peak=0;
        for(let n=1;n<hz*(fabric ? .48 : .30);n++) {
          frame(race,{},1/hz,640,false,false,light);
          driver.speed=driver.drift=0;
          for(let slot=0;slot<trail.count;slot++) {
            debrisPose(trail,slot,model);
            peak=Math.max(peak,model.elements[13]);
            if(!crest)closest=Math.min(closest,tipGap(wood,-Infinity,top));
          }
        }
        if(crest)assert(peak>0 && peak<(fabric ? .22 : .15),surface+' lifted onto the crest');
        else assert(closest>0 && closest<.003,surface+' side '+side+' at '+hz+' Hz, gap '+closest);
      }
    for (const [index,[x,north]] of exits.entries()) for (const light of [false,true]) for (const hz of [60,120]) {
      const driver={...p,x:x*100+(index ? 18 : -18),y:north*100,heading:index ? 0 : Math.PI,
        speed:320,drift:1,jumpHeight:0,height:0,chassisLift:0,pitch:0,bank:0,chassisBank:0,
        rearLeftSurface:surface,rearRightSurface:surface,boosting:false};
      const race={...state,track,racers:[driver]}, world=new Scene();
      const frame=raceEffects(world,race,light,null,null,ink), trail=world.getObjectByName('Tire debris');
      let closest=Infinity;
      for(let n=1;n<=(fabric ? 1 : hz*.26);n++) {
        frame(race,{},1/hz,640,false,false,light);
        driver.speed=0;
        if(!fabric && n<hz*.16)continue;
        for(let i=0;i<trail.count;i++) {
          debrisPose(trail,i,model);
          closest=Math.min(closest,tipGap(wood,-Infinity,top));
        }
      }
      assert(closest>0 && closest<.03,surface+' above wood at exit '+index+' at '+hz+' Hz, gap '+closest);
    }
  }
  if (binding) {
    // The bare boards sit below zero, but both kinds of parquet joint
    // stand above it. Aim one tire at each decoded strip in free laps.
    for(const [x,north,carX,carY] of [[6,4,618,400],[6.45,5.1,645,495.4]]) {
      ray.ray.origin.set(x,top,-north);
      const [joint]=ray.intersectObject(glb.scene,true);
      assert(Math.abs(joint.point.y-.0045)<.0001);
      const strip=[joint.object];
      for(const light of [false,true]) for(const hz of [120,240,360]) {
        const racer={...p,x:carX,y:carY,height:0,jumpHeight:0,chassisLift:0,pitch:0,heading:0,
          bank:0,chassisBank:0,drift:1,speed:330,boosting:false,rearLeftSurface:'wood',rearRightSurface:'wood'};
        const race={...state,mode:'freeLaps',track,racers:[racer]}, world=new Scene();
        const frame=raceEffects(world,race,light), trail=world.getObjectByName('Tire debris');
        let closest=Infinity;
        for(let n=0;n<hz;n++) {
          frame(race,{},1/hz,640,false,false,light);
          for(let i=0;i<trail.count;i++) {
            debrisPose(trail,i,model);
            const m=model.elements;
            if(m[13]-Math.max(Math.abs(m[1]),Math.abs(m[5]),Math.abs(m[9]))>.02)continue;
            closest=Math.min(closest,tipGap(strip,-Infinity,top));
          }
        }
        assert(closest>0 && closest<.012,'parquet joint '+x+' at '+hz+' Hz, low='+light+', gap '+closest);
      }
    }
    // A chip from the parquet can catch the side of a rainbow strip
    // while its centre is still outside. Halfway up the same side,
    // the parquet lies well below the deck, even without route paint.
    const underpass={x:412,y:800,heading:0,ramp:1};
    for(const pose of [...lateral,underpass]) for(const paint of [null,ink]) {
      for(const light of [false,true]) for(const hz of [60,120]) {
        const racer={...p,...pose,height:0,jumpHeight:0,chassisLift:0,pitch:0,
          bank:0,chassisBank:0,drift:1,speed:260,boosting:false,
          rearLeftSurface:'wood',rearRightSurface:'wood'};
        const race={...state,track,racers:[racer]}, world=new Scene();
        const frame=raceEffects(world,race,light,null,null,paint);
        const trail=world.getObjectByName('Tire debris');
        let closest=Infinity;
        for(let n=0;n<.4*hz;n++) {
          frame(race,{},1/hz,640,false,false,light);
          for(let i=0;i<trail.count;i++) {
            debrisPose(trail,i,model);
            if(pose===underpass)assert(model.elements[13]<.12,'chip jumped from parquet onto ramp');
            closest=Math.min(closest,tipGap(ramps[pose.ramp],-Infinity,pose===underpass ? 2.3 : .3));
          }
        }
        if(pose===underpass)assert(closest< -1.8,'tips pass beneath the raised strips');
        else assert(closest>0 && closest<.05,'wood chip at ramp '+pose.ramp+' at '+hz+' Hz, gap '+closest);
      }
    }
    // Drift across a bare quilt panel, away from the protection of the tape.
    ray.ray.origin.set(4,4.06,-22);
    const [panel]=ray.intersectObject(glb.scene,true);
    assert(Math.abs(panel.point.y-4)<.005 && ink(4,22,4)===0);
    const quilt=[panel.object];
    for(const light of [false,true]) for(const hz of [60,120]) {
      const racer={...p,x:400,y:2200,height:4,jumpHeight:0,chassisLift:0,pitch:0,
        heading:0,bank:0,chassisBank:0,drift:1,speed:260,boosting:false,
        rearLeftSurface:'cloth',rearRightSurface:'cloth'};
      const race={...state,track,racers:[racer]}, world=new Scene();
      const frame=raceEffects(world,race,light,null,null,ink);
      const trail=world.getObjectByName('Tire debris');
      let close=0;
      for(let n=0;n<hz;n++) {
        frame(race,{},1/hz,640,false,false,light);
        for(let i=0;i<trail.count;i++) {
          debrisPose(trail,i,model);
          if(model.elements[13]>4.076)continue;
          const gap=tipGap(quilt,-Infinity,4.07);
          assert(gap>0,'fibre under quilt at '+hz+' Hz, frame '+n+' gap '+gap);
          if(gap<.05)close++;
        }
      }
      assert(close>0,'sample tumbling tips close to the quilt');
    }
  }
  if(jam || garage || binding) {
    // Aim the outer tips at a spill or a raised marking. Isolate the film
    // too, since the paint grid extends beyond the actual printed arrow.
    const targets=jam ? [[17.2,6.08,[puddles[1]]],[16.82,6.53,guides]]
      : garage ? [[4.96,20.88,puddles],[22.30,6.58,guides]]
      : [[19.75,16.42,guides],[19.68,15.94,guides]];
    for(const [x,north,meshes] of targets) {
      const scene=new Scene(), burst=makeDriftSparks(scene,meshes===guides ? ink : undefined);
      const sparks=scene.getObjectByName('Drift sparks');
      let closest=Infinity;
      for(const hz of [120,144,240,360]) for(const side of [-1,1]) {
        const pose={x:x*100+20.56,y:north*100+side*18.33,height:0,heading:0};
        burst(pose,1/hz,true,false,track);
        debrisPose(sparks,side<0 ? 3 : 7,model).premultiply(sparks.matrix);
        const gap=tipGap(meshes,-Infinity);
        assert(gap>0,track+' spark below surface at '+x+' / '+north+' at '+hz+' Hz');
        closest=Math.min(closest,gap);
      }
      // The raised arrow shares a grid cell with lower bedroom tape.
      assert(closest<(binding ? .016 : .01),track+' missing close spark over '+x+' / '+north);
    }
    // No lift over bare ground, no more paint samples high in the arc.
    const scene=new Scene(), pose={x:100,y:100,height:0,heading:0};
    let reads=0;
    const burst=makeDriftSparks(scene,()=>{reads++;return 0;});
    const bare=new Scene(), dry=makeDriftSparks(bare);
    burst(pose,1/360,true,false,track);
    dry(pose,1/360,true,false);
    assert.deepEqual(scene.children[0].geometry.attributes.poseOrigin.data.array,
      bare.children[0].geometry.attributes.poseOrigin.data.array);
    const count=reads;
    assert(count>0);
    burst(pose,.025,false,false,track);
    assert.equal(reads,count);
    if(binding) {
      // At the same plan coordinates the lower layer must not be
      // lifted onto the ramp. The launch support stays with the burst.
      const below={...pose,x:1400,y:1520};
      burst(below,1/240,true,false,track);
      dry(below,1/240,true,false);
      assert.deepEqual(scene.children[0].geometry.attributes.poseOrigin.data.array,
        bare.children[0].geometry.attributes.poseOrigin.data.array);
      burst({...below,height:2,pitch:-Math.atan(1/2.6)},1/240,true,false,track);
      const atLaunch=reads;
      burst(below,.025,false,false,track);
      assert.equal(reads,atLaunch,'no extra paint queries high above the ramp');
    }
  }
  if(fabric) {
    // Both rear fans can reach the raised hem on their first frame.
    for(const paint of [ink,reverse.ink]) for(const hz of [144,240]) {
      const scene=new Scene(), burst=makeDriftSparks(scene,paint);
      const sparks=scene.getObjectByName('Drift sparks');
      const support=[...sheets];
      for(const [y,slot] of [[778,3],[815,7]]) {
        burst({x:1000,y,heading:0,height:0},1/hz,true,false,track);
        debrisPose(sparks,slot,model).premultiply(sparks.matrix);
        const gap=tipGap(support,-Infinity);
        assert(gap>0 && gap<.01,'spark skims the hem at '+hz+' Hz');
      }
    }
  }
  if(launches.length) {
    const toppings=[];
    if (jam) {
      const area=new Box3(new Vector3(4.7,.009,-7.45),new Vector3(6.49,.082,-6.15));
      glb.scene.traverseVisible(m=>{
        if(m.isMesh && m.material.depthWrite && area.containsBox(new Box3().setFromObject(m))) toppings.push(m);
      });
      assert(toppings.includes(jam) && toppings.length>1,'jam and seeds');
      checkTableCrumbs([
        [1276,168,0,rulers],[996,168,Math.PI,rulers],
        [1276,712,0,rulers],[996,712,Math.PI,rulers],
        [654,667.4,0,toppings],[1804,557.4,0,[puddles[1]]]
      ]);
    }
    const rug=binding && [binding,...floor.filter(m=>m.material.depthWrite)];
    // Fire just once. Inspect the packed octahedra while the driver moves
    // away. The launch plane must stay with the original pose.
    for(const [index,pose] of launches.entries()) for(const light of [false,true]) for(const hz of [60,120,144]) {
      const world=new Scene();
      const sideExit=index>=launches.length-lateral.length;
      const strips=jam ? [...(pose.x<800 ? toppings : rulers),...guides] : ramps[pose.ramp??index]??rug??floor;
      // Isolate a single power pulse without rolling grains.
      const driver={...p,...pose,speed:0,boosting:true,events:16,jumpHeight:0,chassisLift:0,bank:0,chassisBank:0};
      const rival={...driver,id:'opponent',playerIndex:null,events:0};
      const race={...state,track,racers:[driver,rival]};
      const step=raceEffects(world,race,light,null,null,jam || strips===rug ? ink : null);
      const jets=world.getObjectByName('Tire debris'), sparks=world.getObjectByName('Drift sparks');
      const launch=new Matrix4().makeRotationFromEuler(new Euler(0,driver.heading,driver.pitch,'YZX'));
      launch.setPosition(driver.x/100,driver.height,-driver.y/100);
      const nozzle=new Vector3();
      let closeJets=0, closeSparks=0;
      for(let n=1;n<.30*hz;n++) {
        step(race,{},1/hz,640,false,false,light);
        driver.x=rival.x=1200;
        driver.y=rival.y=800;
        driver.boosting=rival.boosting=false;
        driver.events=0;
        assert.equal(jets.count,n<.22*hz ? 2 : 0);
        assert(sparks.visible && sparks.count===8);
        // Only the tail of a burst can reach the shallower slopes.
        if(!ramps.length && !jam && !sideExit && n>1 && n<.26*hz)continue;
        // Sample takeoff and landing over the two large woven meshes.
        if(strips===rug && n>1 && n<.29*hz)continue;
        nozzle.set(-.32-.67*n/hz,.09,-.08).applyMatrix4(launch);
        for(const mesh of [jets,sparks]) for(let slot=0;slot<mesh.count;slot++) {
          debrisPose(mesh,slot,model);
          if(mesh===sparks) {
            origin.setFromMatrixPosition(model);
            assert(origin.distanceTo(sparks.boundingSphere.center)+model.getMaxScaleOnAxis()<sparks.boundingSphere.radius);
            model.premultiply(sparks.matrix);
          }
          const gap=tipGap(strips,jam ? -Infinity : 0);
          if(mesh===jets)assert(Math.hypot(origin.x-nozzle.x,origin.z-nozzle.z)<2e-6);
          assert(gap>=0,track+' '+mesh.name+' below joint '+index+' at '+hz+' Hz, frame '+n+' slot '+slot);
          // Between seeds the jam dips below its highest point.
          // The bridge supports an extra .020 of chalk above the deck.
          if(gap<(jam ? .030 : strips===rug ? .010 : garage ? .023 : .003)) {
            if(mesh===jets)closeJets++;
            else closeSparks++;
          }
        }
      }
      if(sideExit)assert(closeJets && closeSparks,track+' missing close jet or spark along the side');
      if(ramps[index])assert(closeJets>0,'the turbo jets skim the rainbow ramp');
      if(jam && pose.x<800)assert(closeJets>0,'turbo over the jam');
      if(jam || ramps.length || hz===144)assert(closeSparks>0,track+' sparks skim the surface');
    }
  }
  // In a duel the trailing car can hit the joint at a different angle.
  // Probe both axles as the centre moves on and off each ramp, including
  // the reverse approaches of the special courses. Those are solo only.
  for (const layout of layouts) for (const hz of [60,120]) {
    if (!feetAt.length) continue;
    const solo=!!layout.specialStageID;
    engine.start({...layout,driver:'lola',secondDriver:solo ? undefined : 'lola',seed:42});
    const cars=Array.from({length:solo ? 1 : 2},()=>({pose:new Group(),contact:makeTireContact()}));
    const feet=[0,0], players=cars.map(()=>0);
    const paint=solo ? reverse.ink : ink;
    const marks=solo ? reverse.guides : guides;
    const markedJoint=ramps.length || garage || layout.specialStageID==='grand-detour';
    const world=new Scene(), burst=markedJoint && hz===60 && makeDriftSparks(world,paint);
    const sparks=world.getObjectByName('Drift sparks');
    let painted=0, sparksOnInk=0, sparksOnDeck=0;
    const ends=jam && new Set();
    const onSeam=[0,0];
    for (let n=0;n<120*hz;n++) {
      const race=engine.step(1/hz,{},1.6,false,true);
      if (race.phase==='roundOver' || race.phase==='finished') break;
      for (const driver of race.racers) {
        if (driver.playerIndex==null || driver.falling || driver.jumpHeight || driver.rescueLift) continue;
        const x=driver.x/100, north=driver.y/100;
        const index=feetAt.findIndex(([u,v])=>jam
          ? Math.abs(x-u)<1.8 && Math.abs(north-v)<1
          : Math.hypot(x-u,north-v)<.7);
        if (index<0) {
          // A single simulation pose can be presented at high refresh.
          // Test both rear fans above the actual elevated paint, away
          // from the feet where the joint already protects the full arc.
          if(burst && (garage || ramps.length) && driver.height>.14 && n%4===0) {
            burst(driver,1/240,true,false,track);
            for(const slot of [3,7]) {
              debrisPose(sparks,slot,model).premultiply(sparks.matrix);
              const gap=tipGap(marks,-Infinity,driver.height+.3);
              assert(gap>0,track+' spark through raised paint at frame '+n+' slot '+slot);
              if(gap<.01)sparksOnDeck++;
            }
          }
          if(!binding || Math.abs(Math.hypot((x-14.1)/5.84,(north-9)/4.64)-1)>.13)continue;
          const car=cars[driver.playerIndex];
          placeTireContact(car.contact,driver,track,paint);
          alignVehicle(car,driver);
          car.contact.updateMatrix();
          for (const u of [-.155,.155]) for (const v of [-.148,.148]) {
            tire.set(u,v,0).applyMatrix4(car.contact.matrix);
            down.ray.origin.set(tire.x,.12,tire.z);
            const [hit]=down.intersectObject(binding,false);
            if(!hit)continue;
            onSeam[driver.playerIndex]++;
            assert(tire.y>hit.point.y && tire.y<hit.point.y+.01,'shadow over the binding');
          }
          continue;
        }
        // Sample the longest tip at launch and the next one as it lands
        // across the printed guides. Use the actual pitch of each axle.
        if(burst) {
          let last=0;
          for(const age of [.01,.29,43/144]) {
            burst(driver,age-last,last===0,false,track);
            debrisPose(sparks,last===0 ? 3 : 2,model).premultiply(sparks.matrix);
            const gap=tipGap(marks,-Infinity);
            if(Number.isFinite(gap))sparksOnInk++;
            assert(gap>0,(layout.specialStageID??track)+' spark under ink at frame '+n+' age '+age);
            last=age;
          }
        }
        const car=cars[driver.playerIndex];
        placeTireContact(car.contact,driver,track,paint);
        alignVehicle(car,driver);
        car.contact.updateMatrix();
        const lift=car.contact.position.y-driver.height;
        assert(lift>0 && lift<.09,'keep the shadow close to the tires');
        assert.equal(car.pose.rotation.z,driver.pitch+driver.rescueRoll);
        assert.equal(car.pose.rotation.x,driver.chassisBank??driver.bank);
        feet[index]++;
        players[driver.playerIndex]++;
        for (const u of [-.155,.155]) for (const v of [-.148,.148]) {
          tire.set(u,v,0).applyMatrix4(car.contact.matrix);
          down.ray.origin.set(tire.x,driver.height+.15,tire.z);
          const [deck]=down.intersectObjects(jam ? rulers : ramps[index]??floor,false);
          if (jam && deck && driver.height===0) ends.add(index*2+Number(x>11.36));
          const [mark]=down.intersectObjects(marks,false);
          if (mark) painted++;
          const y=Math.max(0,deck?.point.y??0,mark?.point.y??0);
          assert(tire.y>y,(layout.specialStageID??track)+' foot '+index+' P'+(driver.playerIndex+1)+
            ' '+hz+' Hz frame '+n+' at '+tire.y+' below '+y);
        }
      }
    }
    // Seau express leaves the side of the plank before the second foot.
    assert(players.every(n=>n>0) && (layout.specialStageID==='seau-express' || feet.every(n=>n>0)),
      (layout.specialStageID??track)+' missing ramp samples');
    if (binding) assert(onSeam.every(n=>n>0),'both players cross the embroidery');
    if (jam) assert.equal(ends.size,4,'both ends of both rulers with one axle still on the table');
    if (burst) assert(sparksOnInk>0,'missing spark samples over ink');
    if (burst && (garage || ramps.length)) assert(sparksOnDeck>0,track+' missing close spark over raised paint');
    if (markedJoint) {
      assert(painted>0,'missing ink at a ramp joint on '+(layout.specialStageID??track));
    }
  }
  for (const layout of layouts) for (const light of [false,true]) for (const hz of [60,120]) {
    engine.start({...layout,driver:'lola',seed:42});
    const paint=layout.specialStageID ? reverse.ink : ink;
    const marks=layout.specialStageID ? reverse.guides : guides;
    const world=new Scene(), frame=raceEffects(world,engine.step(0),light,undefined,undefined,paint);
    const trail=world.getObjectByName('Tire debris');
    const {poseX,poseY,poseZ,poseOrigin,color}=trail.geometry.attributes;
    let marked=0, inclined=0, sandOnInk=0, tipsOnInk=0;
    const axes=[poseX,poseY,poseZ];
    let checked=0, takeoffs=0, jamSamples=0, bridgeChips=0, previous;
    let crumbsOnWood=0, crumbsOnJam=0, onSeam=0, sheetTips=0;
    let paintedChips=0, rampChips=0, bedFibres=0;
    let dropsOnFilm=0, dropsOnPulp=0, paintedCrumbs=0, paintedRuler=0;
    const sheetAndPaint=[...sheets,...marks];
    const approaches=new Set();
    const crossings=ramps.map(()=>0);
    for (let n=0;n<120*hz;n++) {
      const race=engine.step(1/hz,{},1.6,false,true);
      if (race.phase==='roundOver'||race.phase==='finished') break;
      const driver=race.racers[0];
      if (!stage && !driver.falling && !driver.rescueLift && !driver.jumpHeight) {
        placeTireContact(shadow.contact,driver,track,ink);
        alignVehicle(shadow,driver);
        shadow.contact.updateMatrix();
        for (const x of [-.155,.155]) for (const y of [-.148,.148]) {
          tire.set(x,y,0).applyMatrix4(shadow.contact.matrix);
          down.ray.origin.set(tire.x,driver.height+.15,tire.z);
          const [hit]=down.intersectObjects(guides,false);
          // The arrow on the toast can overlap a tire still on the
          // lower table. It must remain in front until the step up.
          if (!hit || (jam && hit.point.y>.11 && driver.height<.10)) continue;
          marked++;
          if (Math.abs(driver.contactPitch)>.1) inclined++;
          assert(tire.y>hit.point.y,track+' shadow under '+hit.object.name+' at '+hz+' Hz, frame '+n);
        }
      }
      if (stage && probes.length && !approaches.size) {
        // At the crest the chassis levels out before the rear tires.
        // Compare the launch itself with the plank or root under the chip.
        const car=race.racers[0], crest=track==='sandbox-square' ? .36 : .28;
        if (car.height>crest-.005 && car.jumpHeight===0 && car.speed>=160 &&
            car.rearLeftSurface==='wood' && car.rearRightSurface==='wood') {
          const probe=new Scene();
          raceEffects(probe,race,light)(race,{},1e-7,640,false,false,light);
          const debris=probe.getObjectByName('Tire debris');
          assert(debris.count>0);
          const pos=originAt(debris,0);
          ray.ray.origin.set(pos.x,top,pos.z);
          const [hit]=ray.intersectObjects(floor,false);
          assert(hit && Math.abs(pos.y-hit.point.y-.026)<.001,
            (layout.specialStageID??track)+' chip at '+pos.y+' above crest mesh '+hit?.point.y);
          approaches.add('crest');
        }
      }
      if (ramps.length && approaches.size<2) {
        // Isolate the first grain as Lola's nose leaves the bed or reaches
        // it. The rear axle is still on the previous surface in both cases.
        const car=race.racers[0], material=car.rearLeftSurface;
        const uphill=car.height===4 && material==='wood';
        const downhill=car.height>3 && car.height<4 && material==='cloth';
        if ((uphill || downhill) && car.rearRightSurface===material && car.speed>=160 &&
            car.jumpHeight===0 && !approaches.has(material)) {
          const probe=new Scene();
          raceEffects(probe,race,light)(race,{},1e-7,640,false,false,light);
          const debris=probe.getObjectByName('Tire debris');
          assert(debris.count>0);
          const pos=originAt(debris,0);
          const deck=uphill ? bedroomRampHeight(pos.x,-pos.z,pos.y) : 4;
          assert(deck>3 && Math.abs(pos.y-deck-.026)<1e-6,material+' floated above '+deck+' at '+pos.y);
          ray.ray.origin.set(pos.x,deck+.06,pos.z);
          const [hit]=ray.intersectObject(glb.scene,true);
          assert(hit && Math.abs(hit.point.y-deck)<.005,material+' launch plane '+deck+' vs mesh '+hit?.point.y);
          approaches.add(material);
        }
      }
      if (track==='breakfast') {
        // Lola leaves the crust while the jump is still climbing. The
        // floor under her shadow drops by .11, but neither the body nor
        // the cockpit may follow that step or sink before the apex.
        const car=race.racers[0], body=car.height+car.chassisLift;
        // At the front edge the body rises before the rear tires.
        // Isolate the first emission on each approach, before the arc.
        if (body>.02 && car.speed>=160 && car.jumpHeight===0 &&
            car.rearLeftSurface==='table' && car.rearRightSurface==='table') {
          const approach=car.chassisLift>0 ? 'crust' : car.height>.1 ? 'toast' : 'ruler';
          if (!approaches.has(approach)) {
            const probe=new Scene();
            raceEffects(probe,race,light)(race,{},1e-7,640,false,false,light);
            const debris=probe.getObjectByName('Tire debris');
            assert(debris.count>0);
            assert(Math.abs(originAt(debris,0).y-.026)<1e-6,'table crumb lifted by '+approach);
            approaches.add(approach);
          }
        }
        if(previous && car.jumpHeight>previous.jumpHeight && car.height<previous.height) {
          const contact=makeTireContact();
          placeTireContact(contact,car,track,ink);
          assert(Math.abs(contact.position.y-.009)<1e-8,'shadow returns to the kitchen table');
          assert(body>=previous.height+previous.chassisLift,'toast edge knocked the car down');
          assert(Math.abs(race.camera.eye[1]-body-.34)<1e-8,'driver and body stay together in flight');
          takeoffs++;
        }
        previous=car;
      }
      frame(race,{},1/hz,640,false,false,light);
      for (let i=0;i<trail.count;i++) {
        tint.fromBufferAttribute(color,i);
        const bottom=poseOrigin.getY(i)-Math.hypot(poseX.getY(i),poseY.getY(i),poseZ.getY(i));
        const hex=tint.getHex();
        // A mixed batch draws all grains with the same silhouette.
        // Probe the actual 6 or 12 packed vertices, including drops
        // stretched along the launch tangent and crumbs beside them.
        const oil=garage && (hex===0x3c415c || hex===0x63759c);
        const coffee=jam && (hex===0x854020 || hex===0xdd8f47);
        const pulp=jam && jamInks.includes(hex);
        const crumb=jam && (hex===0xffcd6f || hex===0xdb8d42);
        const ruler=jam && inks.includes(hex);
        if(oil || coffee || pulp || ((crumb || ruler) && bottom<.1 && paint(poseOrigin.getX(i),-poseOrigin.getZ(i),0))) {
          debrisPose(trail,i,model);
          const start=trail.geometry.drawRange.start ? 6 : 0;
          let onFilm=false, onInk=false;
          for(let k=start;k<(start ? 18 : 6);k++) {
            tip.fromBufferAttribute(trail.geometry.attributes.position,k).applyMatrix4(model);
            probe.ray.origin.set(tip.x,.11,tip.z);
            if(!ruler && tip.y<.08) {
              const [hit]=probe.intersectObjects(puddles,false);
              if(hit) {
                onFilm=true;
                assert(tip.y>hit.point.y,track+' spray under liquid at '+hz+' Hz, frame '+n);
              }
            }
            if(tip.y<.11) {
              const [inkHit]=probe.intersectObjects(marks,false);
              if(inkHit) {
                onInk=true;
                assert(tip.y>inkHit.point.y,track+' spray under ink at '+hz+' Hz, frame '+n);
              }
            }
          }
          if(onFilm && (oil || coffee))dropsOnFilm++;
          if(onFilm && pulp)dropsOnPulp++;
          if(onInk && crumb)paintedCrumbs++;
          if(onInk && ruler)paintedRuler++;
        }
        // Follow the bedroom descent from the bed to the parquet, and
        // the workshop shavings at the two sets of arrows. Cast just
        // above each particle to exclude tape on a higher storey.
        const shaving=garage && (hex===0xa1b6cb || hex===0xffcf79);
        if(shaving)assert(bottom>0,'workshop shaving under a bare tile');
        if((shaving || (binding && (woodInks.includes(hex) || hex===0xffdfff || hex===0xc3b5f7))) &&
            n>=4*hz && n<13*hz && (bottom<.055 || bottom>.12)) {
          debrisPose(trail,i,model);
          const gap=tipGap(marks,-Infinity,poseOrigin.getY(i)+.075);
          if(gap<Infinity) {
            paintedChips++;
            if(binding && bottom>.2 && bottom<3.8)rampChips++;
            if(binding && bottom>4 && !woodInks.includes(hex))bedFibres++;
            assert(gap>0,track+' debris under paint at '+hz+' Hz, frame '+n);
          }
        }
        // The centre can clear a stripe while a spinning tip cuts it.
        // Trace the actual lowest vertex of this octahedron in world space.
        if(hex===0xdeb05b || hex===0xacc964 || hex===0xf6faff || hex===0xbedaff) {
          let tip=poseOrigin.getY(i), x, z;
          for (const axis of axes) for (const sign of [-1,1]) {
            const y=poseOrigin.getY(i)+sign*axis.getY(i);
            if (y>=tip) continue;
            tip=y;
            x=poseOrigin.getX(i)+sign*axis.getX(i);
            z=poseOrigin.getZ(i)+sign*axis.getZ(i);
          }
          assert(fabric ? tip>soil.point.y : tip>=0,track+' buried tip at '+hz+' Hz, frame '+n);
          down.ray.origin.set(x,.07,z);
          const [mark]=down.intersectObjects(marks,false);
          if(mark) {
            tipsOnInk++;
            assert(tip>mark.point.y,(layout.specialStageID??track)+' tip under ink at '+hz+' Hz, frame '+n);
          }
        }
        // Check all six tips. The lowest can be over the snow or soil
        // while the opposite one crosses the raised edge or a ribbon.
        if(bottom<.035 && ((fabric && (hex===0xffdfff || hex===0xc3b5f7)) ||
           (ice && (hex===0xb8edff || hex===0xeaffff)))) {
          debrisPose(trail,i,model);
          const gap=tipGap(sheetAndPaint,-Infinity);
          if(Number.isFinite(gap))sheetTips++;
          assert(gap>0,(layout.specialStageID??track)+' fibre or shard under surface at '+hz+' Hz, frame '+n);
        }
        // Sand skips once before settling. Check the entire grain over
        // both the baked arrows and the special's replacement ribbon.
        if(hex===0xf6bf65 || hex===0xffe6a3) {
          down.ray.origin.set(poseOrigin.getX(i),.05,poseOrigin.getZ(i));
          const [mark]=down.intersectObjects(marks,false);
          if(mark) {
            sandOnInk++;
            assert(bottom>mark.point.y,(layout.specialStageID??track)+' sand under ink at '+hz+' Hz, frame '+n);
          }
        }
        // A table crumb keeps its own colour even when its flight
        // takes it back over the printed ruler or the strawberry pulp.
        if(jam && (hex===0xffcd6f || hex===0xdb8d42)) {
          const x=poseOrigin.getX(i);
          ray.ray.origin.set(x,top,poseOrigin.getZ(i));
          const [hit]=x<8 ? ray.intersectObject(jam,false) : ray.intersectObjects(rulers,false);
          if(hit) {
            if(x<8)crumbsOnJam++; else crumbsOnWood++;
            assert(poseOrigin.getY(i)>hit.point.y,'buried crumb on '+(x<8?'jam':'ruler')+' at '+hz+' Hz, frame '+n);
          }
        }
        if(jam && jamInks.includes(hex)) {
          ray.ray.origin.set(poseOrigin.getX(i),top,poseOrigin.getZ(i));
          const [hit]=ray.intersectObject(jam,false);
          if(hit) {
            jamSamples++;
            assert(poseOrigin.getY(i)>hit.point.y+.015,'jam drop buried at '+hz+' Hz, frame '+n);
          }
        }
        if(binding && bottom<.06 && Math.abs(Math.hypot((poseOrigin.getX(i)-14.1)/5.84,
            (poseOrigin.getZ(i)+9)/4.64)-1)<.06) {
          debrisPose(trail,i,model);
          const gap=tipGap([binding],-Infinity);
          if(gap<Infinity)onSeam++;
          assert(gap>=0,'tumbling tip under the binding at '+hz+' Hz, frame '+n);
        }
        if(ramps.length && woodInks.includes(hex)) {
          ray.ray.origin.set(poseOrigin.getX(i),4.2,poseOrigin.getZ(i));
          ray.far=4.21;
          for(const [r,strips] of ramps.entries()) {
            const [hit]=ray.intersectObjects(strips,false);
            if(!hit) continue;
            crossings[r]++;
            assert(bottom>=hit.point.y,'wood chip buried on ramp '+r+' at '+hz+' Hz, frame '+n);
          }
          ray.far=top;
        }
        if (!inks.includes(hex)) continue;
        if (bottom>ceiling && checked>=10) continue;
        ray.ray.origin.set(poseOrigin.getX(i),top,poseOrigin.getZ(i));
        const [hit]=ray.intersectObjects(floor,false);
        if (!hit) continue;
        checked++;
        if(garage && woodInks.includes(hex))bridgeChips++;
        assert(bottom>=hit.point.y,(layout.specialStageID??track)+' at '+hz+' Hz, buried grain on frame '+n);
      }
    }
    if(garage || jam)assert(dropsOnFilm>0,track+' drops above coffee or oil');
    if(jam)assert(dropsOnPulp && paintedCrumbs && paintedRuler,'jam and both kitchen markings');
    if(garage || binding)assert(paintedChips>0,'missing debris above indoor markings');
    if(binding)assert(rampChips && bedFibres,'check both the slope and the bed');
    if(sheets.size) assert(sheetTips>0,'missing low fibres or ice shards');
    if(binding) assert(onSeam>0,'check low fibres over the embroidery');
    if (probes.length) assert(checked>=10,track+' emitted on the raised surface at '+hz+' Hz');
    if (track==='forest-picnic' || track==='christmas-garden') {
      assert(tipsOnInk>100,'missing tips over ink on '+(layout.specialStageID??track)+' at '+hz+' Hz');
    }
    if (!stage) {
      assert(marked>300,track+' tire centres over painted guides');
      if (garage || ramps.length) assert(inclined>0,track+' guide on an incline');
    }
    if(track==='sandbox-square') assert(sandOnInk>10,'sand crossing arrows on '+(layout.specialStageID??track));
    if(garage) assert(bridgeChips>100,'wooden bridge at '+hz+' Hz');
    if(stage && probes.length) assert(approaches.has('crest'),'missing crest on '+(layout.specialStageID??track));
    if(ramps.length) assert.deepEqual(approaches,new Set(['cloth','wood']));
    assert(crossings.every(n=>n>100),'wood chips above both rainbow ramps');
    if(track==='breakfast') {
      assert(crumbsOnWood>10 && crumbsOnJam>10,'crumbs cross both the wood and the jam');
      assert(jamSamples>10,'missing jam spray at '+hz+' Hz');
      assert.equal(takeoffs,3,'all three toast exits at '+hz+' Hz');
      assert.deepEqual(approaches,new Set(['ruler','crust','toast']));
    }
  }
}
console.log('Split axles, ruler, jam, wet shadows, indoor markings, ramp joints, cable bridge, rug, rainbow ramps, sand, leaves and snow over arrows, plank and root on the decoded tracks at 60 and 120 Hz OK');

// Decode the same edge and endpoint as the instanced tread vertex shader.
function treadCorner(mesh,stamp,vertex) {
  const {position,treadNear,treadFar}=mesh.geometry.attributes;
  const edge=position.getZ(vertex)>0?treadFar:treadNear;
  const right=position.getX(vertex)>0;
  return new Vector3(right?edge.getZ(stamp):edge.getX(stamp),position.getY(vertex),
                     right?edge.getW(stamp):edge.getY(stamp));
}
function treadCenter(mesh,stamp) {
  return treadCorner(mesh,stamp,0).lerp(treadCorner(mesh,stamp,2),.5);
}
// Read the ink height from each decoded room. A tire can overlap a
// stripe before the centre of the car crosses it.
for (const track of ['sandbox-square','forest-picnic','christmas-garden']) {
  const data=await readFile(new URL('../public/models/tracks/'+track+'.glb',import.meta.url));
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  scene.updateMatrixWorld();
  const ink=contactInk(scene,track), contact=makeTireContact();
  function shadow(x,north,height=0,contactPitch=0) {
    placeTireContact(contact,{x:x*100,y:north*100,height,contactPitch,jumpHeight:0,rescueLift:0},track,ink);
    return contact.position.y;
  }
  assert.equal(shadow(1,1),.018);
  let highest=0;
  const v=new Vector3(), crest=new Vector3();
  scene.traverseVisible(node=>{
    if (!node.name.startsWith('Zone_FlatArt_')) return;
    node.traverseVisible(mesh=>{
      if (!mesh.isMesh || mesh.material.transparent || !mesh.material.depthWrite) return;
      const p=mesh.geometry.attributes.position;
      crest.y=-Infinity;
      for(let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
        if (v.y>crest.y && v.x>1 && v.x<31 && v.z<0 && v.z>-24) crest.copy(v);
      }
      if (crest.y<.018 || crest.y>=.038) return;
      for(const dx of [-.24,0,.24]) assert(shadow(crest.x+dx,-crest.z)>crest.y,track+' wheel over ink');
      highest=Math.max(highest,crest.y);
    });
  });
  assert(highest>.028);
  if(track==='forest-picnic') {
    // East foot of the root. The front axle has reached the ribbon.
    assert(shadow(18.146,17.593,.0022,.158)-.155*Math.sin(.158)>.013);
    assert.equal(shadow(16.4,17.44,.28),.28+.018);
  }
  const world=new Scene(), camera=new OverviewCamera();
  world.matrixAutoUpdate=false;
  const patches=engine.catalog.tracks.find(t=>t.id===track).mapSurfaces;
  const surface={'sandbox-square':'sand','forest-picnic':'earth','christmas-garden':'snow'}[track];
  const car={heading:0,playerIndex:0,jumpHeight:0,rearLeftSurface:surface,rearRightSurface:surface};
  const state={track,racers:[car],phase:'racing',round:0};
  const step=makeTirePrints(world,state,patches);
  const mesh=world.getObjectByName('Tire prints'), style=mesh.geometry.attributes.treadStyle;
  for(const {center,size,rotation,kind} of patches) {
    assert.equal(rotation,0);
    // Approach the west edge. On the blanket the last mark has its
    // centre at 2.03, with the front corners just inside the cloth.
    state.round++;
    step(state,.1,false,false);
    car.x=center.x-size.x/2-25.5;
    car.y=center.y;
    step(state,.1,false,false);
    car.x+=20.5;
    step(state,.1,false,false);
    assert.equal(mesh.count,2);
    assert.equal(style.getY(0),1);
    car.x+=20;
    step(state,.1,false,false);
    assert.equal(mesh.count,4);
    assert(treadCenter(mesh,0).x*100<center.x-size.x/2);
    if(kind==='wood')assert(Math.abs(treadCorner(mesh,0,1).x*100-(center.x-size.x/2))<.001);
    else assert(treadCorner(mesh,0,1).x*100>center.x-size.x/2);
    assert.deepEqual([0,1,2,3].map(i=>style.getY(i)),[0,1,0,1],track+' clip both tires at patch edge');
  }
  world.updateMatrixWorld();
  camera.resetHeight();
  camera.follow({x:12,y:0,z:-8,height:8},1.6,1/60,false,false);
  camera.updateMatrixWorld();
  for(let i=0;i<4;i++) {
    const corner=treadCorner(mesh,1,i);
    const lifted=corner.clone().addScaledVector(printOffset,style.getY(1)).applyMatrix4(mesh.matrixWorld);
    assert(lifted.y>highest && lifted.y<.038,track+' between print and arch foot');
    lifted.project(camera); corner.project(camera);
    assert(Math.hypot(lifted.x-corner.x,lifted.y-corner.y)<1e-10 && lifted.z<corner.z);
  }
  const wood=patches.find(p=>p.kind==='wood');
  if(wood) {
    // At both feet of the slope the wood starts below the tread plane.
    // Even an opaque deck lets the print show on its first bevel.
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.05);
    for(const side of [-1,1]) {
      const edge=(wood.center.x+side*wood.size.x/2)/100;
      ray.ray.origin.set(edge-side*.018,.05,-wood.center.y/100-.148);
      const [hit]=ray.intersectObject(scene,true);
      assert(hit && hit.object.material.depthWrite && hit.point.y>.001 && hit.point.y<.004,
        track+' exposed wood at the foot of the slope');
      for(const tilt of [0,-.38]) {
        state.round++;
        step(state,.1,false,false);
        // Leave the left rear probe .02 outside the deck at emission.
        car.heading=(side<0 ? 0 : Math.PI)+tilt;
        car.x=100*(edge+side*.22+.155*Math.cos(car.heading)+.148*Math.sin(car.heading));
        car.y=wood.center.y;
        step(state,.1,false,false);
        car.x-=side*20.5;
        step(state,.1,false,false);
        assert.equal(mesh.count,2);
        for(let k=0;k<4;k++) {
          const dx=side*(treadCorner(mesh,0,k).x-edge);
          assert(dx>=0,track+' print visible on wood at '+edge);
          if(!tilt)assert(Math.abs(dx-(k===0 || k===3 ? .105 : 0))<1e-5,
            'keep the dry end of the tread');
        }
      }
    }
  }
  if(track==='christmas-garden') {
    // The decoded sheet blends over the snow. A stamp centred outside
    // the ice can still cross it, even when depth testing is enabled.
    const sheet=scene.getObjectByName('StudioIce');
    assert(sheet.material.transparent && !sheet.material.depthWrite);
    const box=new Box3().setFromObject(sheet);
    const edge=box.min.x+.04*(box.max.x-box.min.x);
    state.round++;
    step(state,.1,false,false);
    car.x=(edge-.02+.155-.2)*100;
    step(state,.1,false,false);
    car.x+=20.5;
    step(state,.1,false,false);
    assert.equal(mesh.count,2);
    for(let i=0;i<2;i++) {
      const back=treadCorner(mesh,i,0), front=treadCorner(mesh,i,1);
      assert(Math.abs(back.x-(edge-.105))<1e-5,'keep the trailing edge in snow');
      assert(Math.abs(front.x-edge)<.001,'trim only the part crossing the frost');
    }
  }
}
// A low, fixed-frequency display and a high-refresh panel should leave the
// same marks on the ground. Read the submitted vertices, not a trail counter.
{
  const car=index=>({playerIndex:index,x:600,y:400+index*200,heading:0,jumpHeight:0,
    rearLeftSurface:'snow',rearRightSurface:'snow'});
  function fixture(duel=false,drivers=[]) {
    const state={track:'christmas-garden',phase:'racing',racers:duel?[car(0),car(1)]:[car(0)],duel};
    drivers.forEach((id,i)=>Object.assign(state.racers[i],{driverID:id,id:id+(i?'-p2':'')}));
    const scene=new Scene(),step=makeTirePrints(scene,state);
    const mesh=scene.getObjectByName('Tire prints'), {geometry}=mesh;
    const {treadNear,treadFar,treadStyle,uv}=geometry.attributes, position=treadNear.data;
    const read=()=>Array.from({length:mesh.count},(_,i)=>{
      const {x,z}=treadCenter(mesh,i);
      return [Math.round(x*10000)/10000,Math.round(z*10000)/10000,treadStyle.getW(i)];
    });
    step(state,1/60,false,false);
    assert.equal(mesh.visible,false);
    assert.equal(mesh.count,0);
    assert.equal(geometry.index.count,6);
    assert.equal(treadFar.data,position);
    assert(position.isInstancedInterleavedBuffer && treadStyle.isInstancedBufferAttribute);
    assert.equal(position.array.byteLength,48*32);
    assert.equal(treadStyle.array.byteLength,48*4);
    assert.equal(uv.count,4);
    assert(mesh.material.positionNode && mesh.material.opacityNode);
    assert.equal(mesh.material.map.image.data.byteLength,64*32*4);
    return {state,step,read,mesh,position};
  }
  // Read the raised blocks in UV space. Viewed from below, the centre of
  // a road V trails the shoulders. On the brick car the two rows alternate.
  function profile(mesh,stamp) {
    const {uv,treadStyle}=mesh.geometry.attributes;
    const {width,data}=mesh.material.map.image;
    const span=uv.getX(1)*width;
    const left=mesh.material.colorNode?treadStyle.getX(stamp)*width/2:0;
    const row=j=>{
      let total=0, moment=0;
      for(let i=span/2;i<span;i++) {
        const a=Math.max(0,data[(j*width+left+i)*4+3]-135);
        total+=a;
        moment+=a*((i+.5)*2/span-1);
      }
      assert(total>0,'visible tread blocks');
      return moment/total;
    };
    const shoulder=row(5), middle=row(12), opposite=row(19);
    if(Math.abs(middle-opposite)>.35) {
      assert(Math.abs(middle-shoulder)<.04,'square bricks');
      return 'malia';
    }
    assert(Math.abs(middle-opposite)<.01 && shoulder>middle+.06,'contact side of the chevron');
    return shoulder-middle>.14?'gigi':'road';
  }
  for(const {id} of engine.catalog.drivers) {
    const {mesh,state,step}=fixture(false,[id]);
    state.racers[0].x+=25;
    step(state,.05,false,false);
    assert.equal(profile(mesh,0),['gigi','malia'].includes(id)?id:'road',id);
  }
  for(const drivers of [['gigi','malia'],['malia','gigi'],['malia','malia']]) {
    const {mesh,state,step,read}=fixture(true,drivers);
    const [one,two]=state.racers;
    one.x+=25; two.x+=25;
    step(state,.05,false,false);
    const {uv,treadStyle}=mesh.geometry.attributes;
    const styles=()=>read().map((_,i)=>profile(mesh,i));
    assert.deepEqual(styles(),[drivers[0],drivers[0],drivers[1],drivers[1]]);
    assert.equal(!!mesh.material.colorNode,drivers[0]!==drivers[1]);
    treadStyle.clearUpdateRanges();
    step(state,.1,false,false);
    one.rearRightSurface=one.rearLeftSurface='ice';
    two.x+=25;
    step(state,.1,false,false);
    step(state,1.5,false,false);
    assert.deepEqual(styles(),[drivers[1],drivers[1]],'second trail repacked into first two slots');
    assert.equal(uv.version,0,'repacking the second trail never uploads UVs');
    assert.deepEqual(treadStyle.updateRanges,[{start:0,count:24}],'one merged style range for six prints');
  }
  // Check every corner of an isolated impression, then reuse the only live
  // slot for a different tire. Both stamps start opaque, so only the atlas
  // selector can trigger the second style upload.
  {
    const {mesh,state,step}=fixture(true,['malia','gigi']);
    const [one,two]=state.racers, {treadStyle}=mesh.geometry.attributes;
    one.rearRightSurface=two.rearRightSurface='ice';
    one.x+=25;
    step(state,.03,false,false);
    assert.equal(mesh.count,1);
    const corners=[[5.96,-4.193],[6.13,-4.193],[6.13,-4.103],[5.96,-4.103]];
    corners.forEach(([x,z],vertex)=>{
      assert.deepEqual(treadCorner(mesh,0,vertex).toArray(),[x,.004,z].map(Math.fround));
    });
    assert.equal(profile(mesh,0),'malia');
    assert.equal(treadStyle.getW(0),1);
    treadStyle.clearUpdateRanges();
    step(state,.03,true,false);
    step(state,.03,false,false);
    two.x+=25;
    step(state,.03,false,false);
    assert.equal(mesh.count,1);
    assert.equal(profile(mesh,0),'gigi');
    assert.equal(treadStyle.getW(0),1);
    assert.deepEqual(treadStyle.updateRanges,[{start:0,count:4}]);
  }
  // In a duel one car can cross the ±π seam while the other moves in a
  // straight line. Check each wheel separately, including the inside tire
  // and the second car after its left tire leaves the snow.
  {
    const {mesh,state,step}=fixture(true);
    const [one,two]=state.racers;
    step(state,.1,true,false);
    one.heading=Math.PI-.2;
    two.heading=.65;
    two.rearLeftSurface='ice';
    step(state,.1,false,false);
    one.heading=-Math.PI+.2;
    one.x-=64;
    two.x+=65*Math.cos(two.heading);
    two.y+=65*Math.sin(two.heading);
    step(state,.1,false,false);
    let mark=0;
    for(const [p,side,start,turn,north] of [[one,-1,Math.PI-.2,.4,4],[one,1,Math.PI-.2,.4,4],[two,1,.65,0,6]]) {
      const axle=(x,y,a)=>[x-.155*Math.cos(a)+side*.148*Math.sin(a),-y+.155*Math.sin(a)+side*.148*Math.cos(a)];
      const [x,z]=axle(6,north,start), [endX,endZ]=axle(p.x/100,p.y/100,p.heading);
      const distance=Math.hypot(endX-x,endZ-z);
      for(let i=Math.floor(distance/.2);i>0;i--,mark++) {
        const t=i*.2/distance, a=start+t*turn;
        const centre=treadCenter(mesh,mark);
        assert(Math.abs(centre.x-x-(endX-x)*t)<1e-6 && Math.abs(centre.z-z-(endZ-z)*t)<1e-6);
        const edge=treadCorner(mesh,mark,1).sub(treadCorner(mesh,mark,0));
        assert(Math.abs(edge.x-.17*Math.cos(a))<1e-6 && Math.abs(edge.z+.17*Math.sin(a))<1e-6);
        assert.equal(mesh.geometry.attributes.treadStyle.array[mark*4+3],Math.round(255*(1-((1-t)*.1/1.65)**2)));
      }
    }
    assert.equal(mesh.count,mark);
  }
  // Two fresh prints are fully opaque. Fading in place must only touch
  // colours, and the first dirtied range must survive a deferred draw.
  {
    const {state,step,mesh,position,read}=fixture();
    const {treadStyle:color}=mesh.geometry.attributes;
    const tire=state.racers[0];
    tire.x+=25;
    step(state,.03,false,false);
    assert.deepEqual(position.updateRanges,[{start:0,count:16}]);
    assert.equal(color.version,0);
    const initial=read(), version=position.version;
    position.clearUpdateRanges();
    step(state,.1,false,false);
    assert.equal(position.version,version);
    assert.deepEqual(color.updateRanges,[{start:0,count:8}]);
    assert(read()[0][2]<initial[0][2]);
    // The left wheel stops printing. Keep its last mark until expiry,
    // then move the right trail into the vacated slot.
    tire.rearLeftSurface='ice';
    tire.x+=25;
    step(state,.1,false,false);
    assert.deepEqual(position.updateRanges,[{start:8,count:16}]);
    assert.deepEqual(color.updateRanges,[{start:0,count:12}]);
    const right=read()[1];
    step(state,1.5,false,false);
    assert.equal(read().length,1);
    assert.deepEqual(read()[0].slice(0,2),right.slice(0,2));
    assert.deepEqual(position.updateRanges,[{start:0,count:24}],'unsubmitted right trail plus new slot');
  }
  // The left stamp expires just as the right wheel adds one. Its new
  // neighbour takes slot 0, so the original right stamp stays in slot 1.
  {
    const {state,step,mesh,position}=fixture();
    const tire=state.racers[0];
    tire.rearRightSurface='ice';
    tire.x+=25;
    step(state,.1,false,false);
    tire.rearLeftSurface='ice';
    tire.rearRightSurface='snow';
    tire.heading=.31;
    step(state,.1,false,false);
    tire.x+=25;
    step(state,.1,false,false);
    assert.equal(mesh.count,2);
    const right=position.array.slice(8,16);
    step(state,1.35,false,false);
    step(state,.01,false,false);
    position.clearUpdateRanges();
    tire.x+=25;
    step(state,.1,false,false);
    assert.equal(mesh.count,2);
    assert.deepEqual(position.array.slice(8,16),right,'all four angled corners stay fixed');
    assert.deepEqual(position.updateRanges,[{start:0,count:8}],'only upload the new print');
  }
  // Probe both sides of every half-step in the 8-bit alpha during a fade.
  {
    const {state,step,mesh}=fixture();
    const tire=state.racers[0];
    tire.rearRightSurface='ice';
    tire.x+=25;
    step(state,.1,false,false);
    let age=(1-.20/.25)*.1;
    for(let level=254;level>=0;level--)for(const delta of [1e-10,0,-1e-10]) {
      const dt=1.65*Math.sqrt(1-(level+.5+delta)/255)-age;
      step(state,dt,false,false);
      age+=dt;
      assert.equal(mesh.geometry.attributes.treadStyle.array[3],
        Math.round(255*(1-(age/1.65)**2)),'fade at '+(level+.5+delta));
    }
  }
  // Three new snow prints cross the end of a 12-slot duel ring as
  // quality drops. One old print survives and its neighbour expires.
  {
    const {state,step,mesh,position,read}=fixture(true,['malia','gigi']);
    const tire=state.racers[0];
    tire.rearRightSurface='ice';
    for(let i=0;i<11;i++) {
      tire.x+=20.5;
      step(state,.1,false,false);
    }
    step(state,1.44,false,false);
    step(state,.01,false,false);
    assert.equal(mesh.count,2);
    position.clearUpdateRanges();
    tire.x+=65;
    step(state,.14,false,true);
    assert.deepEqual(read().map(stamp=>stamp[0]),[8.7,8.5,8.3,8.045]);
    assert.deepEqual(position.updateRanges,[{start:0,count:32}]);
    // The car stopped 5.5 cm beyond its last mark, then 5 cm beyond
    // the new one. The final 15 cm to the next print is 3/4 of a pitch.
    const opacity=(age,fade=1)=>Math.round(255*(1-(age/1.65)**2)*fade);
    const alpha=mesh.geometry.attributes.treadStyle.array;
    assert.deepEqual([alpha[3],alpha[7],alpha[11],alpha[15]],[
      opacity(.14*5/65),opacity(.14*25/65),opacity(.14*45/65,(3+.75)/4),
      opacity(1.59+.1*5.5/20.5,(2+.75)/4)
    ],'age new prints from their exact contact time and old prints by the whole step');
  }
  // When the quality drops between two simulation samples, trim both
  // wheels immediately, without ageing the retained marks.
  {
    const {state,step,read}=fixture();
    for(let i=0;i<20;i++) {
      state.racers[0].x+=25;
      step(state,.04,false,false);
    }
    const full=read();
    assert.equal(full.length,48);
    step(state,1/240,false,true,0);
    assert.equal(read().length,24);
    assert.deepEqual(read().slice(0,8),full.slice(0,8));
    assert.deepEqual(read().slice(12,20),full.slice(24,32));
    const before=read().map(v=>v[0]);
    state.racers[0].x+=60;
    step(state,.151,false,true,.15);
    assert.deepEqual(read().map(v=>v[0]),before,
      'a long display frame breaks contact even if the physics interval rounds down');
  }
  // Fill both trails, then let only the left wheel lose contact. Existing
  // marks must age just like the right track, even on resuming the trail.
  {
    const {state,step,read}=fixture(), tire=state.racers[0];
    for(let i=0;i<50;i++) {
      tire.x+=5;
      step(state,1/60,false,true);
    }
    assert.equal(read().length,24);
    for(const surface of ['ice','snow']) {
      tire.rearLeftSurface=surface;
      step(state,1/60,false,true);
      const alpha=read().map(v=>v[2]);
      assert.deepEqual(alpha.slice(0,12),alpha.slice(12),'fade across '+surface);
    }
    const before=read();
    step(state,1/60,false,false);
    assert(read().every((v,i)=>v[2]<=before[i][2]),'raising quality must not revive a fading tread');
    for(let i=0;i<24;i++) {
      tire.x+=25;
      step(state,1/60,false,false);
    }
    assert.equal(read()[0][2],1,'a reused slot starts fully opaque');
  }
  let reference;
  for(const hz of [10,30,60,120,144]) {
    const {state,step,read,mesh,position}=fixture();
    for(let i=1;i<=hz;i++) {
      state.racers[0].x=600+318*i/hz;
      step(state,1/hz,false,false);
    }
    const stamps=read();
    assert.equal(stamps.length,30);
    assert.deepEqual(stamps[0].slice(0,2),[8.845,-4.148]);
    assert.deepEqual(stamps[15].slice(0,2),[8.845,-3.852]);
    assert.ok(stamps[0][2]>stamps[14][2] && stamps[14][2]>0);
    reference??=stamps;
    assert.deepEqual(stamps,reference,'tread pitch and fade at '+hz+' Hz');
    assert.equal(mesh.geometry.attributes.treadNear.data,position);
    assert(Math.abs(treadCorner(mesh,0,0).y-.004)<1e-6);
    const ray=new Raycaster(new Vector3(8.845,1,-4.148),new Vector3(0,-1,0));
    // Raycaster only sees the template quad, so intersect the submitted triangles.
    const vertices=Array.from(mesh.geometry.index.array,v=>treadCorner(mesh,0,v));
    assert([0,3].some(i=>ray.ray.intersectTriangle(vertices[i],vertices[i+1],vertices[i+2],true,new Vector3())),
      'printed face points up');
    state.paused=true;
    step(state,1,false,false);
    assert.deepEqual(read(),stamps);
    step(state,1,true,false);
    assert.deepEqual(read(),[]);
    state.paused=false;
    state.racers[0].x+=60;
    step(state,.1,false,false);
    assert.deepEqual(read(),[],'no connection after hiding');
  }
  // A duel can already be coasting while a player is still moving
  // without an individual finish flag. Age both trails in place.
  for (const low of [false,true]) {
    const {state,step,read}=fixture(true,['malia','gigi']);
    for(const racer of state.racers)racer.x+=35;
    step(state,.05,false,low);
    const stamps=read();
    assert.equal(stamps.length,4);
    state.phase='finishing';
    state.paused=true;
    step(state,2,false,low);
    assert.deepEqual(read(),stamps,'pause keeps the last marks at the line');
    state.paused=false;
    for(const racer of state.racers)racer.x+=35;
    step(state,.1,false,low);
    const faded=read();
    assert.deepEqual(faded.map(v=>v.slice(0,2)),stamps.map(v=>v.slice(0,2)));
    assert(faded.every((v,i)=>v[2]<stamps[i][2]));
    state.phase='roundOver';
    step(state,0,false,low);
    assert.deepEqual(read(),[],'clear the trail before the next grid');
  }
  for(const gap of [{jumpHeight:.1},{falling:true},{rescueLift:.15},{eliminated:true},{finished:true},
                     {rearLeftSurface:null,rearRightSurface:'ice'},{rearLeftSurface:undefined,rearRightSurface:undefined}]) {
    const {state,step,read}=fixture();
    Object.assign(state.racers[0],gap,{x:630});
    step(state,.1,false,false);
    state.racers[0]=car(0);
    step(state,.1,false,false);
    assert.deepEqual(read(),[]);
  }
  const {state,step,read,mesh}=fixture(true);
  state.racers[0].rearLeftSurface='ice';
  state.racers[1].rearRightSurface=null;
  for(let i=0;i<24;i++) {
    for(const p of state.racers)p.x+=30;
    step(state,.05,false,false);
  }
  assert.equal(read().length,24);
  assert.deepEqual(new Set(read().map(v=>v[1])),new Set([-3.852,-6.148]));
  step(state,.05,false,true);
  assert.equal(read().length,12);
  step(state,.05,false,false);
  assert.equal(read().length,12,'old marks stay retired after the quality rises');
  const previous=read().map(v=>v.slice(0,2));
  state.racers[0].x+=240;
  step(state,.1,false,false);
  state.racers[0].x+=50;
  step(state,.2,false,false);
  assert.deepEqual(read().map(v=>v.slice(0,2)),previous,'no bridge across a teleport or stall');
  step(state,2,false,false);
  assert(!mesh.visible);
  assert.equal(read().length,0);
  for(const track of ['breakfast','unicorn-bedroom','garage-workshop']) {
    const scene=new Scene();
    assert.equal(makeTirePrints(scene,{track}),null);
    assert.equal(scene.children.length,0);
  }
}

// Compare the actual uploads at the same race tick, including duplicate
// poses on fast screens. The stamp must not age between physics samples.
function printFrames(track,hz,demo,reference) {
  engine.start({track,mode:'championship',driver:'malia',seed:42});
  const scene=new Scene(), frame=raceEffects(scene,engine.step(0),false);
  const mesh=scene.getObjectByName('Tire prints'), clock={}, samples=[];
  const {treadNear,treadStyle}=mesh.geometry.attributes, corners=treadNear.data;
  const dt=1/hz;
  let repeated=0;
  for(let i=0;i<7*hz;i++) {
    const race=engine.step(dt,{},1.6,false,demo);
    const step=vehicleStep(clock,race,dt);
    const position=corners.version, color=treadStyle.version;
    frame(race,{},dt,640,false,false,false,undefined,step);
    if(race.phase!=='racing')continue;
    const tick=Math.round(race.roundTime*(demo?60:120));
    if(!reference) {
      samples[tick]=[corners.array.slice(0,8*mesh.count),treadStyle.array.slice(0,4*mesh.count)];
      continue;
    }
    if(step===0 && mesh.visible) {
      repeated++;
      assert.equal(corners.version,position,'no movement between samples');
      assert.equal(treadStyle.version,color,'no fade between samples');
    }
    const [vertices,style]=reference[tick];
    assert.deepEqual(corners.array.subarray(0,8*mesh.count),vertices);
    assert.deepEqual(treadStyle.array.subarray(0,4*mesh.count),style);
  }
  if(reference)assert(repeated>0,track+' repeats visible marks at '+hz+' Hz');
  return samples;
}
for(const track of ['sandbox-square','forest-picnic','christmas-garden']) {
  const frames=printFrames(track,120,false);
  for(const hz of [144,240])printFrames(track,hz,false,frames);
  printFrames(track,120,true,printFrames(track,60,true));
}

// Cross the line with fresh snow, sand and earth prints. The clock
// advances in finishing even though the race time is already frozen.
for(const route of [{track:'christmas-garden'},{mode:'special',specialStageID:'seau-express'},
                    {mode:'special',specialStageID:'grand-detour'}]) {
  engine.start({...route,driver:'baron',seed:2});
  const scene=new Scene(), frame=raceEffects(scene,engine.step(0),false);
  const mesh=scene.getObjectByName('Tire prints'), clock={};
  let previous=0, coast=0;
  for(let i=0;i<120*60;i++) {
    const race=engine.step(1/60,{},1.6,false,true);
    frame(race,{},1/60,640,false,false,false,undefined,vehicleStep(clock,race,1/60));
    if(race.phase==='finishing') {
      if(!coast)assert(previous>0 && mesh.count>0,race.track+' erased its prints at the finish');
      assert(mesh.count<=previous,'new marks after the line');
      if(++coast===121)break;
    }
    previous=mesh.count;
  }
  assert.equal(coast,121);
  assert(!mesh.visible && mesh.count===0,'prints expire during the coast');
}

// Run the actual rear-wheel probes on all six outdoor layouts. Only the
// exposed loose ground receives prints, even where the two wheels disagree.
const outdoor=engine.catalog.season.stages.map(stage=>engine.catalog.tracks.find(t=>t.id===stage.trackID));
let centers=0;
for(const course of [...outdoor,...engine.catalog.season.stages]) {
  const track=course.trackID??course.id;
  engine.start({track,seed:42,driver:'lola',secondDriver:course.trackID?undefined:'malia',
    mode:course.trackID?'special':'championship',specialStageID:course.id});
  const world=new Scene(), start=engine.step(0);
  // Exercise the full integration in solo. A duel also has two Web-only
  // labels that need a DOM, so drive its two axle samplers directly here.
  const update=start.duel ? makeTirePrints(world,start,course.mapSurfaces)
    : raceEffects(world,start,false,null,course.mapSurfaces);
  const draw=(state,cockpit=false)=>start.duel?update(state,.1,cockpit,false)
    :update(state,{},.1,640,cockpit,false,false);
  const mesh=world.getObjectByName('Tire prints');
  let peak=0,printed=0;
  for(let i=0;i<280;i++) {
    const state=engine.step(.1,{},1.6,false,true);
    draw(state);
    const n=mesh.count;
    peak=Math.max(peak,n);
    if(n)printed++;
    assert.equal(mesh.visible,n>0);
    for(let j=0;j<n;j++) {
      const {x,z}=treadCenter(mesh,j), north=-z;
      function onDeck(cx,cy,w,h) { return Math.abs(x-cx*8)<w*4 && Math.abs(north-cy*8)<h*4; }
      if(track==='sandbox-square')assert(!onDeck(1.55,1.99,.84,.36),'sand on plank');
      if(track==='forest-picnic') {
        assert(!onDeck(1.08,.60,1.65,.80),'earth on picnic blanket');
        assert(!onDeck(2.05,2.18,.44,.38),'earth on root');
      }
      if(track==='christmas-garden') {
        const u=(x-23.12)/(2.88*.46), v=(north-14.32)/(2*.46);
        assert(u**6+v**6>=1,'snow on ice');
        if(Math.abs(u)<1.1 && Math.abs(v)<1.12) {
          for(let k=0;k<4;k++) {
            const tip=treadCorner(mesh,j,k);
            assert(((tip.x-23.12)/(2.88*.46))**6+((-tip.z-14.32)/(2*.46))**6>=1,
              course.id+' tread corner on ice');
          }
        }
      }
      centers++;
    }
    if(i===200) {
      draw(state,true);
      assert(!mesh.visible);
    }
  }
  assert(peak>0 && peak<=48 && printed>100,course.id+' active prints in budget');
}
console.log(centers,'tire print centres on six outdoor layouts, pitch, contact breaks and fade at 10 to 144 Hz OK');

// Fill the complete instance buffer using only landings between ticks.
// A new landing wraps to the first slots. Neither the last slot nor the
// untouched middle rows should inherit another particle's transform.
for(const low of [false,true]) {
  const world=new Scene();
  const racer={...p,speed:0,boosting:false,drift:0,heading:0,pitch:0,bank:0,
    rearLeftSurface:'snow',rearRightSurface:'snow'};
  const sample={...state,racers:[racer]}, step=raceEffects(world,sample,low);
  const trail=world.getObjectByName('Tire debris');
  const capacity=low?20:60, stride=low?2:4;
  const frame=()=>step(sample,{},.001,640,false,false,low);
  for(let n=0;n<=capacity/stride;n++) {
    racer.x=100*n;
    racer.jumpHeight=.1;
    frame();
    if(!n) assert.equal(trail.count,0);
    racer.jumpHeight=0;
    frame();
    assert.equal(trail.count,Math.min(capacity,(n+1)*stride));
    for(let slot=0;slot<trail.count;slot++) {
      const landing=n*stride===capacity && slot<stride ? n : Math.floor(slot/stride);
      assert(Math.abs(trail.geometry.attributes.poseOrigin.getX(slot)-(landing-.18))<.04);
    }
  }
  step(sample,{},1,640,false,false,low);
  assert.equal(trail.count,0);
  const v=trail.geometry.attributes.poseOrigin.data.version;
  frame();
  assert.equal(trail.geometry.attributes.poseOrigin.data.version,v,'no matrix upload after expiry');
}

// In the two rooms with puddles, rounding a drop should add no draw and
// still transform fewer vertices than the original 24 unindexed corners.
const chip=new OctahedronGeometry().attributes.position.array;
const drop=new IcosahedronGeometry().attributes.position.array;
for(const [track,liquid] of [['breakfast',true],['garage-workshop',true],['christmas-garden',false]]) {
  for(const light of [false,true]) {
    const world=new Scene();
    raceEffects(world,{...state,track},light);
    const trails=world.children.filter(m=>m.name==='Tire debris');
    assert.equal(trails.length,1);
    const {geometry}=trails[0], rounded=liquid&&!light;
    assert.equal(geometry.attributes.position.count,rounded ? 18 : 6);
    assert.equal(geometry.index.count/3,rounded ? 28 : 8);
    assert.deepEqual(geometry.drawRange,{start:0,count:24});
    const {color,poseX,poseY,poseZ,poseOrigin}=geometry.attributes;
    assert(color.isInstancedBufferAttribute);
    assert.equal(poseOrigin.data.array.byteLength,(light?20:60)*48);
    for(const [n,col] of [poseX,poseY,poseZ,poseOrigin].entries()){
      assert.equal(col.data,poseOrigin.data);
      assert.equal(col.offset,3*n);
      assert.equal(col.itemSize,3);
    }
    assert.deepEqual(Object.keys(geometry.attributes).filter(k=>!geometry.attributes[k].isInterleavedBufferAttribute),
      ['position','color']);
    for(let i=0;i<geometry.attributes.position.count;i++){
      const v=new Vector3().fromBufferAttribute(geometry.attributes.position,i);
      assert(Math.abs(v.length()-1)<1e-6);
    }
    const corners=geometry.toNonIndexed().attributes.position.array;
    assert.deepEqual(corners.subarray(0,chip.length),chip);
    if(rounded)assert.deepEqual(corners.subarray(chip.length),drop);
    const fan=world.getObjectByName('Drift sparks');
    assert.notEqual(fan.geometry,geometry,'the chip draw range belongs to the debris alone');
    assert.equal(fan.geometry.drawRange.count,Infinity);
    assert.deepEqual(Object.keys(fan.geometry.attributes).filter(k=>!fan.geometry.attributes[k].isInterleavedBufferAttribute),
      ['position','color']);
    assert.equal(fan.geometry.attributes.position.count,6);
    assert.equal(fan.geometry.index.array.byteLength+fan.geometry.attributes.position.array.byteLength,120);
    assert.deepEqual(fan.geometry.toNonIndexed().attributes.position.array,chip);
  }
}

{
  const world=new Scene();
  const racer={...p,speed:0,boosting:false,drift:0,rearLeftSurface:'jam',rearRightSurface:'jam'};
  const sample={...state,track:'breakfast',racers:[racer]};
  const step=raceEffects(world,sample,false);
  const trail=world.getObjectByName('Tire debris'), geometry=trail.geometry;
  function tick(jumpHeight,low=false) {
    racer.jumpHeight=jumpHeight;
    step(sample,{},.001,640,false,false,low);
    assert.equal(trail.geometry,geometry);
    assert(geometry.drawRange.count*trail.count<=(low?20:60)*24);
  }
  tick(.1);tick(0);
  assert.equal(geometry.drawRange.count,60);
  tick(0,true);
  assert.equal(geometry.drawRange.count,24);
  for(let i=0;i<14;i++) { tick(.1);tick(0); }
  assert.equal(trail.count,60);
  assert.equal(geometry.drawRange.count,24);
  step(sample,{},1,640,false,false,false);
  racer.rearLeftSurface=racer.rearRightSurface='toast';
  tick(.1);tick(0);
  assert.equal(geometry.drawRange.count,24);
}

// In a liquid drift one extra jet used to switch every droplet from
// 20 to 8 triangles for a single frame, even with just one rival.
for(const surface of ['jam','coffee','oil']) {
  const driver={...p,x:0,y:0,speed:220,heading:0,jumpHeight:0,boosting:true,drift:.8,
    rearLeftSurface:surface,rearRightSurface:surface};
  const others=Array.from({length:5},(_,i)=>({...driver,id:'rival'+i,playerIndex:null}));
  function sample(rivals) {
    const world=new Scene(), race={...state,track:surface==='oil'?'garage-workshop':'breakfast',
      racers:[driver,...others.slice(0,rivals)]};
    const step=raceEffects(world,race,false), trail=world.getObjectByName('Tire debris');
    return tick=>{
      step(race,{},.04,640,false,false,false);
      const {drawRange}=trail.geometry;
      assert.equal(drawRange.count,60,surface+' with '+rivals+' rivals on tick '+tick);
      assert(trail.count*drawRange.count<=480*3);
      const player=[], jets=[];
      for(let i=0;i<trail.count;i++) {
        const pos=originAt(trail,i);
        if(pos.x<1)player.push(pos);
        else jets.push(Math.round(pos.x));
      }
      return {player,jets:jets.sort((a,b)=>b-a)};
    };
  }
  for(const rivals of [1,5]) {
    const solo=sample(0), pack=sample(rivals);
    for(let tick=2;tick<=34;tick++) {
      // A metre per tick identifies the launch of each rival jet.
      for(const car of others)car.x=tick*100;
      const {player}=solo(tick), result=pack(tick);
      assert.deepEqual(result.player,player);
      const kept=Math.min(24-player.length,Math.min(5,tick-1)*rivals);
      assert.deepEqual(result.jets,Array.from({length:kept},(_,i)=>tick-Math.floor(i/rivals)));
    }
  }
}

// A liquid's long axis follows its flight, independent of later turns,
// surface changes and render quality. Estimate tangents from the rendered
// centres, not from a second copy of the renderer's velocity equations.
for(const [kind,lifetime,stretch] of [['coffee',.27,.8],['jam',.32,.4],['oil',.24,.6]]) {
  for(const light of [false,true]) {
    const world=new Scene();
    const racer={...p,speed:220,heading:light?1.37:-2.25,pitch:.14,bank:.09,drift:0,
      boosting:false,jumpHeight:0,rearLeftSurface:kind,rearRightSurface:kind};
    // Lola leaves the jam with one rear tire on its lip. The drop
    // travels back uphill even as the car drives onto the bare table.
    if(kind==='jam') Object.assign(racer,{x:488.07,y:687.39,heading:-2.823,pitch:0,bank:0,
      rearRightSurface:'table',surface:'table'});
    const sample={...state,track:kind==='oil'?'garage-workshop':'breakfast',racers:[racer]};
    const step=raceEffects(world,sample,light);
    const drops=world.getObjectByName('Tire debris');
    const life=lifetime*(1+.12*Math.sin(2.399963));
    const frames=32, poses=[];
    for(let n=1;n<=frames;n++) {
      step(sample,{},life/frames,640,false,false,light);
      racer.speed=0;
      racer.heading+=.13;
      racer.rearLeftSurface=racer.rearRightSurface='snow';
      if(n===frames)break;
      assert.equal(drops.count,1);
      assert.deepEqual(drops.geometry.drawRange,light ? {start:0,count:24} : {start:24,count:60});
      const m=new Matrix4();
      debrisPose(drops,0,m);
      const t=n/frames, size=new Vector3().setFromMatrixScale(m);
      const long=1+stretch*(1-2*t)**2;
      assert(Math.abs(size.x-size.z)<1e-7 && Math.abs(size.y/size.x-long**1.5)<1e-6);
      poses.push({center:new Vector3().setFromMatrixPosition(m),
        axis:new Vector3(0,1,0).transformDirection(m),volume:m.determinant()/(1-t*t)**3});
    }
    if(kind==='jam') {
      assert(poses[0].center.y>.085 && poses[0].center.y<.09,'stretched drop at the rim');
      assert(poses.at(-1).center.y>.09,'drop must clear the rising pulp');
    }
    for(let i=1;i<poses.length-1;i++) {
      const tangent=poses[i+1].center.clone().sub(poses[i-1].center).normalize();
      assert(tangent.dot(poses[i].axis)>.999999,kind+' launch, apex and descent');
      assert(Math.abs(poses[i].volume/poses[0].volume-1)<1e-6,kind+' stretch preserves volume');
    }
    step(sample,{},.001,640,false,false,light);
    assert(!drops.visible);
  }
}
console.log('Coffee, jam and oil follow their arcs, round at the apex and stretch without inflating');

// Sample the same tire at different bearings. A steering change after
// launch must not redirect a leaf, a cotton fibre or a snowflake.
function dryFlight(surface,life,heading,light,pitch=0) {
  const world=new Scene();
  const racer={...p,x:0,y:0,height:0,pitch,bank:0,heading,speed:200,drift:0,boosting:false,
    jumpHeight:0,rearLeftSurface:surface,rearRightSurface:surface};
  const sample={...state,racers:[racer]}, step=raceEffects(world,sample,light);
  const trail=world.getObjectByName('Tire debris');
  const duration=life*(1+.12*Math.sin(2.399963)), poses=[];
  for(let i=1;i<64;i++) {
    step(sample,{},duration/64,640,false,false,light);
    racer.speed=0;
    racer.heading+=.11;
    racer.rearLeftSurface=racer.rearRightSurface='oil';
    assert.equal(trail.count,1);
    if(surface==='sand') {
      // The six vertices are the positive and negative axes of the grain.
      const {poseX,poseY,poseZ,poseOrigin}=trail.geometry.attributes;
      assert(poseOrigin.getY(0)>=Math.max(Math.abs(poseX.getY(0)),Math.abs(poseY.getY(0)),Math.abs(poseZ.getY(0))),'sand below the floor');
    }
    poses[i]=originAt(trail,0).applyAxisAngle(up,-heading);
  }
  step(sample,{},duration/32,640,false,false,light);
  assert.equal(trail.count,0);
  return poses;
}
for(const light of [false,true]) {
  for(const [surface,life] of [['earth',.42],['cloth',.41],['snow',.49]]) {
    const forward=dryFlight(surface,life,0,light);
    for(const heading of [-1.9,Math.PI/2]) {
      const turned=dryFlight(surface,life,heading,light);
      forward.forEach((pose,i)=>assert(pose.distanceTo(turned[i])<1e-6,surface+' follows the launch heading'));
    }
    // The grain always travels back. The wake can only reverse its lateral motion.
    for(let i=2;i<64;i++)assert(forward[i].x<forward[i-1].x);
    assert(forward.some((p,i)=>i>1 && p.z>forward[i-1].z),surface+' sways across the wake');
  }
  const sand=dryFlight('sand',.26,-1.2,light);
  const crests=sand.flatMap((p,i)=>i>1 && i<63 && p.y>sand[i-1].y && p.y>sand[i+1].y ? [p.y] : []);
  assert.equal(crests.length,2);
  assert(crests[1]<crests[0]/3 && crests[1]>sand[48].y);
  assert(Math.abs(sand[48].y-.012)<1e-6);
  assert(sand.every(p=>p.y>0));
  for(let i=2;i<64;i++)assert(sand[i].x<sand[i-1].x);
  assert(sand[48].x-sand[49].x<sand[47].x-sand[48].x);
  // Legacy Seau express pose, before the plank-edge pitch correction.
  dryFlight('sand',.26,2.2,light,.596);
}
console.log('Sand skips once and slows, light debris flutters across the original wake');

// Compare the complete scaled basis against Three's quaternion path.
// One axle straddles the picnic blanket. Each side keeps its own size,
// flutter and launch yaw after the car has turned away.
for(const light of [false,true]) {
  const world=new Scene(), heading=light?-2.17:.53;
  const racer={...p,heading,speed:0,drift:0,boosting:false,jumpHeight:.1,
    rearLeftSurface:'earth',rearRightSurface:'cloth'};
  const sample={...state,track:'forest-picnic',racers:[racer]}, frame=raceEffects(world,sample,light);
  const trail=world.getObjectByName('Tire debris');
  const dt=1/100;
  frame(sample,{},dt,640,false,false,light);
  racer.jumpHeight=0;
  for(let n=1,age=0;n<=32;n++) {
    frame(sample,{},dt,640,false,false,light);
    racer.heading+=.19;
    age+=dt;
    assert.equal(trail.count,light?2:4);
    for(let i=0;i<trail.count;i++) {
      const [life,radius,length,thickness,sway]=i%2 ? [.41,.020,2.1,.42,.025] : [.42,.036,1.6,.24,.048];
      const spin=(i+1)*2.399963, variance=Math.sin(spin), t=age/(life*(1+.12*variance));
      const flutter=sway*4*t*(1-t)*Math.sin(spin+8*t);
      const size=radius*(.9+.18*variance+.16)*(1-t*t);
      const angles=new Euler(spin+t*4,heading+spin,t*3+12*flutter);
      const basis=new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromEuler(angles))
        .scale(new Vector3(size*length,size*thickness,size));
      const actual=debrisPose(trail,i,new Matrix4());
      assert.deepEqual(actual.elements.slice(0,12),basis.elements.slice(0,12).map(Math.fround));
    }
  }
}

// Rotate the car away from a fresh launch. The snow keeps tumbling
// around its original heading and the jet follows the original chassis
// axis, including its pitch and bank, even when the car leaves the ramp.
for(const heading of [-2.7,.4]) for(const hz of [60,120]) {
  const world=new Scene();
  const racer={...p,heading,drift:0,boosting:true,pitch:.12,bank:.31,contactPitch:-.25};
  alignVehicle(car,racer);
  const sample={...state,racers:[racer]};
  const step=raceEffects(world,sample,false);
  const debris=world.getObjectByName('Tire debris');
  const spin=2.399963, life=.49*(1+.12*Math.sin(spin));
  const nozzle=new Vector3(-.32,.09,-.08).applyQuaternion(car.pose.quaternion);
  const thrust=new Vector3(-.67,0,0).applyQuaternion(car.pose.quaternion);
  const expected=new Matrix4(), actual=new Matrix4(), rotation=new Matrix4();
  function check(i,angles) {
    debrisPose(debris,i,actual);
    rotation.extractRotation(actual);
    expected.makeRotationFromEuler(angles);
    assert(rotation.elements.every((v,j)=>Math.abs(v-expected.elements[j])<1e-6));
  }
  let age=0;
  for(let frame=0;frame<hz/2;frame++) {
    step(sample,{},1/hz,640,false,false,false);
    racer.heading=heading+1.4;
    racer.pitch=racer.bank=0;
    racer.boosting=false;
    racer.speed=0;
    age+=1/hz;
    const t=age/life;
    const flutter=.021*4*t*(1-t)*Math.sin(spin+8*t);
    assert.equal(debris.count,age<.22 ? 2 : 1);
    check(0,new Euler(spin+t*4,heading+spin,t*3+12*flutter));
    if(age<.22) {
      // Compare every packed column to the original quaternion composition,
      // including the shrinking non-uniform axes and the launch trajectory.
      const u=age/.22;
      const jet=nozzle.clone().addScaledVector(thrust,age);
      jet.y+=4*u*(1-u)*.022;
      const size=new Vector3(.18*(1-u),.032*(1-u*u),.023*(1-u));
      expected.compose(jet,car.pose.quaternion,size);
      debrisPose(debris,1,actual);
      assert.deepEqual(actual.elements,expected.elements.map(Math.fround));
    }
  }
}

// Turbo can engage at the start, before the tires lift any debris.
for(const low of [false,true]) for(const [speed,boosting,count] of [
  [40,false,0],[40,true,1],[79,true,1],[80,true,2]
]) {
  const world=new Scene();
  const racer={...p,speed,boosting,drift:0,heading:0,pitch:0,bank:0,jumpHeight:0};
  const sample={...state,racers:[racer]};
  const step=raceEffects(world,sample,low);
  const trail=world.getObjectByName('Tire debris');
  step(sample,{},.01,640,false,false,low);
  assert.equal(trail.count,count,`speed ${speed}, boosting ${boosting}, low ${low}`);
  if(boosting) {
    const jet=originAt(trail,count-1);
    assert(Math.abs(jet.x-(racer.x/100-.32-.67*.01))<1e-6);
  }
  step(sample,{},.01,640,false,false,low);
  assert.equal(trail.count,count,'no extra jet between ticks');
}

// No wheel contact in mid-air. Neither nozzle can inherit a stale pose
// from the last grounded wheel or the previous turbo emission.
{
  const world=new Scene();
  const racer={...p,x:130,y:75,jumpHeight:.35,boosting:true,height:.67};
  const sample={...state,racers:[racer]};
  const step=raceEffects(world,sample,true);
  const debris=world.getObjectByName('Tire debris');
  for(const [i,side] of [-1,1].entries()) {
    Object.assign(racer,{heading:.73*side,pitch:.37*side,bank:-.2*side});
    alignVehicle(car,racer);
    step(sample,{},.08,640,false,false,true);
    assert.equal(debris.count,i+1);
    const jet=new Vector3(-.32-.67*.08,.09,side*.08).applyQuaternion(car.pose.quaternion);
    jet.add(new Vector3(racer.x/100,racer.height,-racer.y/100));
    jet.y+=.022*4*(.08/.22)*(1-.08/.22);
    assert(jet.distanceTo(originAt(debris,i))<1e-6);
  }
}

// One grain and one jet per tick. Advance the car a metre per frame so
// freshly emitted particles are distinct from the entire existing trail.
function emissionCounter() {
  const world=new Scene(), racer={...p,x:0,heading:0,pitch:0,bank:0,drift:0,speed:200,boosting:true};
  const sample={...state,racers:[racer]}, step=raceEffects(world,sample,false);
  const trail=world.getObjectByName('Tire debris');
  return (dt,low,paused=false)=>{
    racer.x+=100;
    sample.paused=paused;
    step(sample,{},dt,640,false,false,low);
    assert(trail.count<=(low ? 20 : 60));
    let fresh=0;
    for(let i=0;i<trail.count;i++)if(trail.geometry.attributes.poseOrigin.getX(i)>racer.x/100-.5)fresh++;
    assert(fresh===0 || fresh===2);
    return fresh/2;
  };
}
for(const low of [false,true]) for(const hz of [4,25,30,50,60,90,120,144]) {
  const tick=emissionCounter(), rate=Math.min(hz,low ? 12.5 : 25);
  let ticks=0;
  for(let frame=0;frame<4*hz;frame++) {
    ticks+=tick(1/hz,low);
    assert.equal(ticks,1+Math.floor(frame*rate/hz),`${hz} Hz, low=${low}, frame ${frame}`);
  }
}
{
  const tick=emissionCounter();
  assert.equal(tick(.01,false),1);
  assert.equal(tick(.02,false),0);
  assert.equal(tick(.25,false,true),0);
  assert.equal(tick(.039,true),0);
  assert.equal(tick(.001,true),1,'half a tick left at the profile switch');
  assert.equal(tick(.25,true),1);
  assert.equal(tick(.079,true),0,'no queued bursts after a stall');
  assert.equal(tick(.001,true),1);
}
console.log('Tire debris and turbo cadence from 4 to 144 Hz, pause, fallback and stalled frames OK');

// Drive the actual fallback at 25 Hz. At this point the newest snow is
// outside the first 20 slots. While coasting, only the cadence of new
// emissions should change, never the positions or colours already in flight.
for(const drift of [0,.8]) {
  const quality=renderQuality({deviceRatio:.8});
  quality.startRace();
  const racer={...p,drift,boosting:true,pitch:0,bank:0,heading:0,x:0};
  const sample={...state,racers:[racer]};
  function trail() {
    const world=new Scene(), step=raceEffects(world,sample,false);
    const debris=world.getObjectByName('Tire debris');
    return low=>{
      step(sample,{},.04,640,false,false,low);
      const grains=[];
      for(let i=0;i<debris.count;i++) {
        const pose=debrisPose(debris,i,new Matrix4()).elements;
        const color=debris.geometry.attributes.color.array.subarray(3*i,3*i+3);
        grains.push([...pose,...color]);
      }
      return grains.sort((a,b)=>b[12]-a[12]);
    };
  }
  const full=trail(), economy=trail();
  for(let frame=0;frame<60 && !quality.light;frame++) {
    racer.x+=100;
    full(false); economy(false);
    quality.sample(.04,frame*40,true);
  }
  assert(quality.light);
  racer.boosting=false;
  racer.speed=0;
  const expected=full(false);
  assert.equal(expected.length>20,drift>0);
  assert.deepEqual(economy(true),expected.slice(0,20),'keep the newest live particles across fallback');
  for(let i=0;i<14;i++)economy(true);
  assert.deepEqual(economy(false),[],'discarded particles never return');
}

// Fill every slot with fresh snow before a rival hits the turbo.
for(const low of [false,true]) {
  const world=new Scene();
  const driver={...p,x:0,y:0,heading:0,speed:0,boosting:false,drift:0,
    rearLeftSurface:'snow',rearRightSurface:'snow'};
  const rival={...driver,id:'other',playerIndex:null,x:270};
  const race={...state,racers:[driver,rival]}, step=raceEffects(world,race,low);
  const trail=world.getObjectByName('Tire debris');
  const tick=dt=>step(race,{},dt,640,false,false,low);
  for(let i=0;i<(low?10:15);i++) {
    driver.jumpHeight=.3;
    tick(.0001);
    driver.jumpHeight=0;
    tick(.0001);
  }
  assert.equal(trail.count,low?20:60);
  rival.boosting=true;
  tick(.08);
  assert.equal(trail.count,low?20:60);
  for(let i=0;i<trail.count;i++)assert(originAt(trail,i).x<1,'preserve the player’s snow');
  tick(.5);
  tick(.08);
  assert.equal(trail.count,1);
  assert(originAt(trail,0).x>2,'resume the rival jet once space is available');
}

// A burst on landing writes both sides of the axle. Label each burst by
// its launch X and check the *draw order* as the pool fills and wraps.
{
  const world=new Scene(), racer={...p,speed:0,boosting:false,drift:0,heading:0,
    pitch:0,bank:0,rearLeftSurface:'snow',rearRightSurface:'snow'};
  const sample={...state,racers:[racer]}, step=raceEffects(world,sample,false);
  const trail=world.getObjectByName('Tire debris');
  function land(n,low=false) {
    racer.x=n*100;
    for(const height of [.1,0]) {
      racer.jumpHeight=height;
      step(sample,{},.001,640,false,false,low);
    }
  }
  function bursts() {
    return Array.from({length:trail.count},(_,i)=>Math.round(originAt(trail,i).x));
  }
  for(let n=1;n<=16;n++)land(n);
  assert.deepEqual(bursts(),[16,2,3,4,5,6,7,8,9,10,11,12,13,14,15].flatMap(n=>[n,n,n,n]));
  // The cursor is back inside the occupied slots when quality rises.
  // Overwriting one must never insert a second copy of its particles.
  land(17,true);
  land(18);
  assert.deepEqual(bursts(),[16,16,16,16,17,17,18,18,18,18,13,13,14,14,14,14,15,15,15,15]);
  step(sample,{},.001,640,false,true,false);
  assert.deepEqual(bursts(),[]);
  land(19);
  assert.deepEqual(bursts(),[19,19,19,19]);
}

// A long frame ends with a newly sampled car pose. The new puff should
// still be visible even if the previous frame lasted longer than its life.
{
  const world=new Scene(), racer={...p,boosting:true,drift:0,heading:0,pitch:0,bank:0,
    rearLeftSurface:'ruler',rearRightSurface:'ruler',events:16};
  const sample={...state,racers:[racer]}, step=raceEffects(world,sample,true);
  const trail=world.getObjectByName('Tire debris'), fan=world.getObjectByName('Drift sparks');
  const frame=dt=>step(sample,{},dt,640,false,false,true);
  frame(.25);
  assert.equal(trail.count,2,'chips and turbo visible at 4 Hz');
  const poses=fan.geometry.attributes.poseOrigin.data;
  assert(fan.visible && poses.array[0]>.02,'sparks still visible at launch');
  assert.notEqual(poses.usage,DynamicDrawUsage);
  const version=poses.version;
  racer.events=0;
  frame(0);
  sample.paused=true;
  frame(.25);
  assert.equal(poses.version,version,'no spark uploads during pause or a zero-time redraw');
  sample.paused=false;
  racer.boosting=false;
  racer.speed=0;
  frame(.25);
  assert(!trail.visible && !fan.visible,'existing particles age by the whole frame');
}
console.log('Live trails survive the light profile switch and long frames');

// In the cockpit the local car is hidden, including its rear-axle
// sparks. Changing views while paused must clear an existing burst.
for(const light of [false,true]) {
  const world=new Scene(), racer={...p,events:16};
  const sample={...state,racers:[racer]}, step=raceEffects(world,sample,light);
  const fan=world.getObjectByName('Drift sparks'), poses=fan.geometry.attributes.poseOrigin.data;
  const frame=cockpit=>step(sample,{},1/120,640,cockpit,false,light);
  frame(false);
  assert(fan.visible);
  const version=poses.version;
  sample.paused=true;
  racer.events=0;
  frame(true);
  assert(!fan.visible,'switching to cockpit clears paused sparks');
  sample.paused=false;
  for(let i=0;i<30;i++) {
    racer.events=i===10 ? 16 : 0;
    frame(true);
    assert(!fan.visible);
  }
  frame(false);
  assert(!fan.visible,'no stale burst on return');
  assert.equal(poses.version,version,'no spark buffer updates in cockpit');
  racer.events=16;
  frame(false);
  assert(fan.visible && poses.version>version,'the next drift still sparks in overhead view');
}

// The eight original opaque sparks now share a draw per player. Verify the
// whole trajectory including the outer tips against the culling hull.
{
  const world=new Scene(), burst=makeDriftSparks(world);
  const [fan]=world.children;
  assert.equal(world.children.length,1);
  const {color,poseOrigin}=fan.geometry.attributes, poses=poseOrigin.data;
  assert(!fan.visible && fan.count===8 && fan.frustumCulled);
  assert.equal(fan.instanceMatrix,undefined);
  assert(fan.material.positionNode && poses.isInstancedInterleavedBuffer && color.isInstancedBufferAttribute);
  assert.equal(poses.array.byteLength,8*48);
  assert.equal(color.array.byteLength,8*12);
  assert(!fan.material.transparent && fan.material.depthWrite && !fan.material.toneMapped);
  fan.geometry.computeBoundingSphere();
  const matrix=new Matrix4(), bounds=new Sphere(), tint=new Color();
  const launch={x:120,y:240,height:.65,heading:.71,pitch:.09,bank:-.36,rescueRoll:0};
  alignVehicle(car,launch);
  car.pose.position.set(launch.x/100,launch.height,-launch.y/100);
  car.pose.updateMatrix();
  let age=0;
  for(let n=0;n<30;n++) {
    const dt=n===0?0:.01;
    burst(launch,dt,n===0,false);
    age+=dt;
    assert(fan.visible);
    assert(fan.matrix.equals(car.pose.matrix),'the spark fan must keep its original axle pose');
    launch.bank=launch.pitch=0;
    const t=age/.30;
    for(let j=0;j<8;j++){
      const i=j%4, side=j<4?-1:1;
      debrisPose(fan,j,matrix);
      tint.fromBufferAttribute(color,j);
      assert.equal(tint.getHex(),i%2?0xffcb43:0xfff0a1);
      const center=new Vector3(-.16-t*(.29+i*.072),.045+.15*Math.sin(t*Math.PI)*(1+i*.12),side*(.14+t*(.12+i*.045)));
      const expected=new Matrix4().makeRotationFromEuler(new Euler(0,side*(.35+i*.15),.26+i*.12))
        .scale(new Vector3(.048+i*.007,.012,.011).multiplyScalar(1-t)).setPosition(center);
      // Rebuild each side independently, preserving all signs and the exact
      // Float32 values sent to the GPU when the pairs are mirrored.
      assert.deepEqual(matrix.elements,expected.elements.map(Math.fround),'spark orientation, size and position');
      bounds.copy(fan.geometry.boundingSphere).applyMatrix4(matrix);
      assert(bounds.center.distanceTo(center)<1e-6);
      assert(bounds.center.distanceTo(fan.boundingSphere.center)+bounds.radius<fan.boundingSphere.radius);
    }
  }
  burst(launch,.02,false,false);
  assert(!fan.visible);
  const version=poses.version;
  burst(launch,.02,true,true);
  burst(launch,.02,false,false);
  assert(!fan.visible && poses.version===version,'no uploads while resting');
  burst({x:0,y:0,height:0,heading:.9},.02,true,false);
  assert(fan.rotation.x===0 && fan.rotation.y===.9 && fan.rotation.z===0,
    'the next launch resets both slopes for older frames');
  // The geometry owns the static colours and every column of the dynamic
  // stream. Disposing that geometry releases them together.
  for(const name of ['poseX','poseY','poseZ','poseOrigin']) assert.equal(fan.geometry.attributes[name].data,poses);
  assert.equal(color.version,0,'no colour transfers after initialization');
}
console.log('Turbo jets and drift sparks follow the launch pose on ramps and banked turns');
