// Run after build:wasm. Exercise both player slots with the actual Swift module.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {Scene, Color} from 'three/webgpu';
import {createEngine} from '../src/engine.js';

// The only UI import from the renderer is the preferences stylesheet.
const css=registerHooks({load(url,ctx,next) {
  return url.endsWith('/race-settings.css') ? {format:'module',source:'',shortCircuit:true} : next(url,ctx);
}});
const {raceEffects}=await import('../src/race-effects.js');
css.deregister();
const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const required={
  breakfast:['table','ruler','coffee','jam','toast'],
  'unicorn-bedroom':['table','cloth'],
  'garage-workshop':['table','oil'],
  'sandbox-square':['sand','wood'],
  'forest-picnic':['earth','cloth'],
  'christmas-garden':['snow','ice']
};
for(const [track,kinds] of Object.entries(required)) {
  engine.start({track,driver:'lola',secondDriver:'malia',seed:42});
  let distinct=false;
  const observed=new Set();
  for(let n=0;n<800;n++) {
    const {phase,racers}=engine.step(.25,{},1.6,false,true);
    if(phase==='roundOver'||phase==='finished')break;
    if(phase!=='racing')continue;
    for(const p of racers.slice(0,2)) {
      assert(engine.catalog.surfaces.includes(p.surface));
      observed.add(p.surface);
    }
    distinct ||= racers[0].surface!==racers[1].surface;
    for(const p of racers.slice(2))assert.equal(p.surface,undefined);
  }
  assert(distinct,track+' should report each player independently');
  for(const kind of kinds)assert(observed.has(kind),track+' missing '+kind);
}

engine.start({track:'christmas-garden',driver:'lola',seed:42});
const state=engine.step(0), scene=new Scene(), p=state.racers[0];
state.phase='racing';
const update=raceEffects(scene,null,state,null,false);
const draw=(dt=1/60,reduced=false,low=false)=>update(state,{},dt,640,false,reduced,low);
const dust=scene.getObjectByName('Tire debris');
const tone=i=>{const c=new Color();dust.getColorAt(i,c);return c.getHex()};
Object.assign(p,{speed:200,drift:0,jumpHeight:.5,surface:'snow'});
draw();
assert.equal(dust.count,0);
p.jumpHeight=0;
draw();
assert.equal(dust.count,4,'touchdown between two ordinary emission ticks');
const first=tone(0);
assert([0xf6faff,0xbedaff].includes(first));
p.surface='ice';
draw(.05);
assert.equal(tone(0),first,'existing snow keeps its launch material');
assert([0xb8edff,0xeaffff].includes(tone(4)));
const before=dust.instanceMatrix.array.slice();
draw(0);
assert.deepEqual(dust.instanceMatrix.array,before);
p.boosting=true;
p.drift=.8;
for(let i=0;i<120;i++) {
  draw(1/60,false,i>=60);
  assert(dust.count>0 && dust.count<=(i>=60?20:60));
  assert(dust.instanceMatrix.array.every(Number.isFinite));
}
draw(0,true);
assert(!dust.visible && !dust.count);
p.falling=true;
draw();
assert.equal(dust.count,0);
console.log('Surface reports for both players, landing, mixed debris, pool limits and motion settings OK');

// The floating cockpit badge must never lead in the opposite direction
// from the HUD, even when the nearest gate itself lies to the right.
const ctx={scale(){},clearRect(){},beginPath(){},roundRect(){},fill(){},stroke(){},save(){},restore(){},
  moveTo(){},lineTo(){},translate(){},rotate(angle){this.rotation=angle;},fillText(text){this.text=text;}};
globalThis.document={documentElement:{lang:'fr'},createElement:()=>({getContext:()=>ctx})};
const camera=new Scene();
camera.fov=65;camera.aspect=1.6;
const sign=raceEffects(new Scene(),camera,state,{checkpoints:[{x:0,y:-100}]},true);
const show=()=>sign(state,{},0,640,true,true,true);
Object.assign(p,{x:0,y:0,heading:0,gates:0,guideHeading:Math.PI/2,missedCheckpoint:true,
  returningToGate:true,falling:false,recovery:0,rescueMark:null});
show();
assert.equal(ctx.rotation,-Math.PI/2);
assert.equal(ctx.text,'REVIENS');
p.guideHeading=Math.PI;
p.returningToGate=false;
document.documentElement.lang='en';
show();
assert.equal(Math.abs(ctx.rotation),Math.PI);
assert.equal(ctx.text,'DRIVE THROUGH');
p.rescueMark={};
show();
assert(!camera.getObjectByName('Next gate').visible);
console.log('Cockpit badge follows the guidance bearing and clears on re-entry');
