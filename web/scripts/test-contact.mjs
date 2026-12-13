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
  const straddledIce=new Set();
  for(let n=0;n<800;n++) {
    const {phase,racers}=engine.step(.25,{},1.6,false,true);
    if(phase==='roundOver'||phase==='finished')break;
    if(phase!=='racing')continue;
    for(const p of racers.slice(0,2)) {
      assert(engine.catalog.surfaces.includes(p.surface));
      observed.add(p.surface);
      for(const material of [p.rearLeftSurface,p.rearRightSurface])
        assert(material===null || engine.catalog.surfaces.includes(material));
      if(track==='christmas-garden') {
        // Reconstruct the two wheel pivots against the tree-ice rectangle in core units.
        const c=Math.cos(p.heading),s=Math.sin(p.heading);
        const atTire=side=>{
          const x=p.x-15.5*c+side*14.8*s, y=p.y-15.5*s-side*14.8*c;
          return Math.abs(x-2312)<120 && Math.abs(y-1432)<80 ? 'ice' : 'snow';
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
// An older cached WASM module still supplies the car-centre surface.
Object.assign(p,{speed:200,drift:0,jumpHeight:.5,surface:'snow',rearLeftSurface:undefined,rearRightSurface:undefined});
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
    const right=dust.instanceMatrix.array[16*i+14]>0;
    if(right)rights++;
    assert((right ? [0xf6faff,0xbedaff] : [0xb8edff,0xeaffff]).includes(tone(i)));
  }
  assert.equal(rights,perWheel);
}
console.log('Both rear tires in duel, split landings, overhangs, legacy debris, pool limits and motion settings OK');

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
