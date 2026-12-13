// Exercise the actual sprites and orthographic projection without a GPU.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {Scene} from 'three/webgpu';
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
const hud=73, touch=64; // Timers, Pause and both banks of touch controls at minimum size.
const camera=new OverviewCamera();
const box=o=>{
  const ndc=o.position.clone().project(camera), scale=height/camera.duelSpan;
  return {x:(1+ndc.x)*width/2,y:(1-ndc.y)*height/2,w:o.scale.x*scale,h:o.scale.y*scale};
};
for (const track of engine.catalog.tracks) {
  engine.start({track:track.id,driver:'lola',secondDriver:'malia',mode:'championship',seed:42});
  let state=engine.step(0,{},aspect);
  const scene=new Scene(), update=raceEffects(scene,null,state,track,true);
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
  let samples=0;
  // Stop J2 at the grid and steer J1 toward the next gate. This reproduces
  // the garage split where the Pause button used to cover the first label.
  for(let n=0;n<480;n++){
    const car=state.racers[0], diff=car.guideHeading-car.heading;
    const steering=Math.max(-1,Math.min(1,1.2*Math.atan2(Math.sin(diff),Math.cos(diff))));
    state=engine.step(.125,{steering,second:{brake:true}},aspect);
    if (state.phase!=='racing') continue;
    frame(.125);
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
      assert(p.y-23>=hud && p.y+23<=height-touch,track.id+' pointer');
      samples++;
    }
  }
  assert(samples>0,track.id);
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
console.log('Six duel cameras, labels, headings, touch controls and recovery passed.');
