// Exercise the actual sprites and orthographic projection without a GPU.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {dioramaSurround} from '../src/floor-light.js';
import {Scene,Color,Vector3} from 'three/webgpu';
import {createEngine} from '../src/engine.js';
import {OverviewCamera} from '../src/race-camera.js';

const css=registerHooks({load(url,ctx,next) {
  return url.endsWith('/race-settings.css') ? {format:'module',source:'',shortCircuit:true} : next(url,ctx);
}});
const {raceEffects}=await import('../src/race-effects.js');
css.deregister();
const ctx={scale(){},save(){},restore(){},translate(){},beginPath(){},moveTo(){},lineTo(){},
  arc(){},roundRect(){},closePath(){},fill(){},stroke(){},clearRect(){},fillText(){}};
globalThis.document={documentElement:{lang:'fr'},createElement:()=>({getContext:()=>ctx})};

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const width=560, height=320, aspect=width/height;
// Rivals must never shorten or deflect either player's trail, including
// when the render budget falls in the middle of a simultaneous boost.
engine.start({track:'christmas-garden',driver:'lola',secondDriver:'malia',mode:'championship',seed:42});
const grid=engine.step(0);
assert(grid.duel);
for(const light of [true,false]) {
  function sample(rivals) {
    const scene=new Scene();
    const racers=(rivals ? [0,100,500,600] : [0,100]).map((x,i)=>({
      ...grid.racers[i%2],id:'car-'+i,playerIndex:i<2?i:null,
      x,y:0,speed:180,heading:0,boosting:true,drift:0,
      rearLeftSurface:'snow',rearRightSurface:'snow'
    }));
    const race={...grid,phase:'racing',racers}, draw=raceEffects(scene,race,light);
    const trail=scene.getObjectByName('Tire debris');
    return tick=>{
      const low=light || tick>=8;
      draw(race,{second:{}},low ? .08 : .04,height,false,false,low);
      if(!tick)assert.equal(trail.count,rivals ? 6 : 4);
      const origin=trail.geometry.attributes.poseOrigin;
      const players=[];
      for(let i=0;i<trail.count;i++)if(origin.getX(i)<3)
        players.push([origin.getX(i),origin.getY(i),origin.getZ(i)]);
      assert(trail.count<=(low?20:60));
      return players;
    };
  }
  const alone=sample(false), pack=sample(true);
  for(let tick=0;tick<16;tick++) {
    assert.deepEqual(pack(tick),alone(tick),'player trails on tick '+tick+', light='+light);
  }
}

for (const course of [...engine.catalog.tracks,...engine.catalog.season.stages]) {
  const config=course.trackID ? {mode:'special',specialStageID:course.id} : {track:course.id};
  engine.start({...config,driver:'malia',seed:42});
  const state=engine.step(.25,{},aspect), p=state.racers[0];
  const scene=new Scene(), update=raceEffects(scene,state,true);
  const ring=scene.getObjectByName('Solo heading'), map=ring.material.map;
  const version=map.version;
  assert.equal(ring.geometry.index.count/3,80,'reuse the annulus budget');
  assert.equal(map.image.data.byteLength,32);
  const vertices=ring.geometry.attributes.position, nose=new Vector3();
  for(let i=0;i<vertices.count;i++) {
    const v=new Vector3().fromBufferAttribute(vertices,i);
    assert(v.length()>=.3,'keep driver visible');
    if(v.length()>nose.length()) nose.copy(v);
  }
  assert(nose.length()>.5,'distinct nose');
  const frame=(size=height,cockpit=false,reduced=false)=>update(state,{},.016,size,cockpit,reduced,true);
  for (const heading of [p.heading,0,Math.PI/2,-Math.PI/4,Math.PI]) {
    Object.assign(p,{heading,guideHeading:heading+Math.PI});
    for (const reduced of [false,true]) {
      frame(height,false,reduced);
      assert(ring.visible && ring.scale.x>1 && ring.scale.x<=1.4,course.id);
      const tip=ring.localToWorld(nose.clone()).sub(ring.position).normalize();
      assert(tip.distanceTo(new Vector3(Math.cos(heading),0,-Math.sin(heading)))<1e-6,
        'follow the chassis even when driving away from the gate');
    }
  }
  frame(900);
  assert.equal(ring.scale.x,1);
  assert.equal(map.version,version,'no texture upload on steering or resize');
  frame(height,true);
  assert(!ring.visible,'cockpit');
  for (const key of ['falling','recovery','rescueMark','eliminated','finished']) {
    const old=p[key];
    p[key]=1; frame(); assert(!ring.visible,key);
    p[key]=old; frame(); assert(ring.visible,key);
  }
  state.camera.height=2; frame(); assert(!ring.visible,'close shot');
}
console.log('Solo heading follows each car on six tracks and three special stages.');

const camera=new OverviewCamera();
function checkDuel(track,width,hud,touch,demo=false,reduced=false) {
  const aspect=width/height;
  const box=o=>{
    const ndc=o.position.clone().project(camera), scale=height/camera.duelSpan;
    return {x:(1+ndc.x)*width/2,y:(1-ndc.y)*height/2,w:o.scale.x*scale,h:o.scale.y*scale};
  };
  engine.start({track:track.id,driver:'lola',secondDriver:'malia',mode:'championship',seed:42});
  let state=engine.step(0,{},aspect,reduced,demo);
  const scene=new Scene(), update=raceEffects(scene,state,true);
  const labels=['J1','J2'].map(name=>scene.getObjectByName(name));
  const pointers=[1,2].map(i=>scene.getObjectByName('Duel heading '+i));
  const maps=pointers.map(p=>p.material.map);
  const versions=maps.map(m=>m.version);
  camera.resetHeight();
  camera.setDuelInsets(height,hud,touch);
  function frame(dt,reduced=false){
    camera.follow(state.camera,aspect,dt,reduced,false,state.racers);
    camera.updateMatrixWorld();
    update(state,{},dt,height,false,reduced,true,camera);
  }
  frame(0);
  assert.equal(camera.duelSpan,state.camera.height,'no extra zoom at the grid');
  let samples=0, compact=0;
  // Stop J2 at the grid and steer J1 toward the next gate. This reproduces
  // the garage split where the Pause button used to cover the first label.
  // With larger insets also follow a moving pair through close passes.
  const dt=demo ? .1 : .125;
  for(let n=0;n<480;n++){
    const car=state.racers[0], diff=car.guideHeading-car.heading;
    const steering=Math.max(-1,Math.min(1,1.2*Math.atan2(Math.sin(diff),Math.cos(diff))));
    state=engine.step(dt,demo ? {} : {steering,second:{brake:true}},aspect,reduced,demo);
    if (state.phase!=='racing') continue;
    frame(dt,reduced);
    const names=labels.filter(o=>o.visible).map(box);
    for(const a of names){
      assert(a.y-a.h/2>=hud && a.y+a.h/2<=height-touch,track.id+' controls');
      assert(a.x>=a.w/2 && a.x<=width-a.w/2,track.id+' frame');
    }
    if(names.length===2){
      const [a,b]=names;
      assert(Math.abs(a.x-b.x)>=a.w || Math.abs(a.y-b.y)>=a.h,track.id+' labels overlap');
    }
    for (const pointer of pointers) if (pointer.visible) {
      const p=box(pointer);
      if(!demo) {
        assert(Math.abs(p.w-48)<1e-6,'keep full-size pointers when there is room');
        assert(p.y-23>=hud && p.y+23<=height-touch,track.id+' pointer');
      } else {
        // Read the actual atlas cell. Include the outline around the tip.
        const {x,y}=pointer.material.map.offset, t=(4*x+8*(.5-y)+1)/8;
        const extent=(14.5+8*t)*p.w/48;
        assert(p.y-extent>=hud && p.y+extent<=height-touch,track.id+' compact pointer');
        if(p.w<47.999) {
          assert((14.5+6.5*t)*pointer.scale.x/48>=.38-1e-6,'tip clears the car');
          compact++;
        }
      }
      samples++;
    }
  }
  assert(samples>0,track.id);
  if(demo) assert(compact>0,track.id+' must exercise smaller pointers');
  assert.deepEqual(maps.map(m=>m.version),versions,'steering should not re-upload the atlas');

  // The pointer follows the car, including with reduced motion and when
  // guidance points in the opposite direction. Rescue symbols take priority.
  const [first,second]=state.racers;
  for(const p of [first,second]) Object.assign(p,{height:0,falling:false,rescueMark:null,
    finished:false,eliminated:false,y:0,heading:Math.PI/4,guideHeading:-Math.PI/4});
  first.x=-500; second.x=500;
  Object.assign(state.camera,{height:22,x:0,y:0,z:0});
  frame(0,true);
  assert(pointers.every(o=>o.visible));
  assert(Math.abs(pointers[0].material.rotation-Math.atan(Math.cos(Math.PI/12)))<1e-6);
  second.x=first.x+60;
  frame(0,true);
  assert(pointers.every(o=>!o.visible));
  second.x=500;
  for(const field of ['rescueMark','falling','eliminated','finished']){
    first[field]=true; frame(0,true);
    assert(!pointers[0].visible && !labels[0].visible && pointers[1].visible,field);
    first[field]=false;
  }
  camera.resetHeight();
  camera.follow(state.camera,aspect,0,true,false);
  assert.equal(camera.top,-camera.bottom,'solo after a duel');
  assert.equal(camera.duelSpan,state.camera.height);
}
// Touch keys grow with screen width, even at the 320 px height limit.
for (const track of engine.catalog.tracks) {
  checkDuel(track,560,73,64);
  checkDuel(track,1024,81,96);
  checkDuel(track,1200,85,96);
  checkDuel(track,1200,85,116); // 34 px bottom safe area
  checkDuel(track,1200,102,126,true);
  checkDuel(track,560,102,126,true,true);
}

// If enlarged controls leave too little space for both margins, the
// projection stays bounded and centred between the two control banks.
camera.setDuelInsets(320,102,126);
assert.equal(camera.freeHalf,.1);
assert.equal(camera.duelShift*320,-12);

// When the leader finishes far ahead, the centre is still halfway between
// cars. Reduced motion used to restore the solo zoom one frame too soon.
function checkHandoff(seed, dt) {
  const track=engine.catalog.tracks.find(t=>t.id==='garage-workshop');
  const w=1024, h=768, ratio=w/h;
  engine.start({track:track.id,driver:'lola',secondDriver:'malia',mode:'championship',seed});
  const scene=new Scene(), update=raceEffects(scene,engine.step(0,{},ratio,true,true),true);
  const first=scene.getObjectByName('J1'), last=scene.getObjectByName('J2');
  camera.resetHeight();
  camera.setDuelInsets(h,73,96);
  let handoff=false, recentered=false;
  for(let i=0;i<110/dt;i++) {
    const state=engine.step(dt,{},ratio,true,true);
    if(state.phase==='roundOver') break;
    camera.follow(state.camera,ratio,dt,true,false,state.racers);
    if(!state.racers[0].finished || state.racers[1].finished) continue;
    camera.updateMatrixWorld();
    update(state,{},dt,h,false,true,true,camera);
    assert(!first.visible && last.visible,'only the remaining driver has a badge');
    const label=last.position.clone().project(camera);
    const x=(1+label.x)*w/2, y=(1-label.y)*h/2;
    assert(x>=23 && x<=w-23 && y>=73+16 && y<=h-96-16,'J2 must stay in frame at the finish');
    handoff ||= state.camera.height>8.4;
    recentered ||= handoff && state.camera.height===8.4;
    if(recentered) break;
  }
  if (handoff) assert(recentered,'return to normal zoom after J2 is safely in frame');
  return handoff;
}
// At 4 Hz a changed finish time can skip the whole zoom transition.
// Keep the slow replay and check every frame at 60 Hz until a wide finish occurs.
const slowHandoff = checkHandoff(27, .25);
const wideHandoff = [27, 42, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].some(seed => checkHandoff(seed, 1/60));
assert(slowHandoff || wideHandoff, 'J2 stays in view through an actual wide finish');
console.log('Six duel cameras, labels, headings, touch controls and recovery passed.');

// Each rewarded driver keeps an independent burst at its original launch
// position even if the other car triggers, or the camera moves in between.
{
  const track=engine.catalog.tracks[0], scene=new Scene();
  engine.start({track:track.id,driver:'lola',secondDriver:'malia',seed:42});
  const state=engine.step(0,{},aspect), update=raceEffects(scene,state,true);
  const [a,b]=scene.children.filter(node=>node.name==='Drift sparks');
  const frame=(j1,j2,reduced=false)=>{
    state.racers[0].events=j1;
    state.racers[1].events=j2;
    update(state,{},.04,height,false,reduced,true);
  };
  frame(16,0);
  assert(a.visible && !b.visible);
  const position=a.position.clone();
  state.racers[0].x+=35;
  frame(0,16);
  assert(a.visible && b.visible && a.position.equals(position));
  assert.equal(b.position.x,state.racers[1].x/100);
  frame(16,16,true);
  assert(!a.visible && !b.visible);
}

// The floor slabs are larger than the routes. Check the underside and
// contact contour against the actual authored boxes in the shipped GLBs.
for(const {id} of engine.catalog.tracks) {
  const scene=new Scene();
  const sky=new Color(0xb1c8f0);
  scene.background=sky;
  const show=dioramaSurround(scene,id);
  if (!['breakfast','unicorn-bedroom','garage-workshop'].includes(id)) {
    assert(!show && scene.children.length===0 && scene.background===sky);
    continue;
  }
  const path=new URL('../public/models/tracks/'+id+'.glb',import.meta.url);
  const bytes=await readFile(path);
  const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  const slab=doc.nodes.find(n=>n.scale?.[0]>20 && n.scale[2]>20 &&
    n.scale[1]<1 && n.translation?.[1]<0);
  const [x,y,z]=slab.translation, [w,h,d]=slab.scale;
  const rim=scene.getObjectByName('Diorama surround');
  const vertices=rim.geometry.getAttribute('position');
  for(let i=0;i<vertices.count;i++){
    assert(Math.abs(vertices.getY(i)-(y-h/2))<.02);
    assert(Math.abs(vertices.getX(i)-x)>=w/2-.46 || Math.abs(vertices.getZ(i)-z)>=d/2-.46);
  }
  assert(!rim.material.map && rim.geometry.index.count/3<=400 && !rim.castShadow);
  const view={deck:y,left:-6,right:6,top:4.2,bottom:-4.2};
  show({x,z},view); assert(!rim.visible);
  show({x:x+w/2,z},view); assert(rim.visible);
  show({x,z:z-d/2},view); assert(rim.visible);
  const night=scene.background;
  assert.notEqual(night,sky);
  // The cockpit can be selected before the first overview projection,
  // then the race can return to the same corner of the room.
  show({x,z:z-d/2},view,true);
  assert(!rim.visible && scene.background===sky && sky.getHex()===0xb1c8f0);
  show({x,z:z-d/2},view,false);
  assert(rim.visible && scene.background===night);
  show({x,z},view); assert(!rim.visible);
}
console.log('Three diorama surrounds match the floors and stay out of close shots.');
