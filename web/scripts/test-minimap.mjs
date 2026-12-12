import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {makeMinimap} from '../src/minimap.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));

// Record positions at the 2D canvas boundary, independently of a font or GPU.
function surface() {
  return {
    paints:0, getContext(){return this;},
    clearRect(){this.paints++; this.halos=[];this.numbers=[];this.checks=0;this.route=[];},
    beginPath(){this.shape=null;this.points=[];},
    moveTo(x,y){this.points.push([x,y]);},
    lineTo(x,y){this.points.push([x,y]);},
    closePath(){if (this.points.length>4) this.route=this.points;},
    arc(x,y){this.shape=['gate',x,y];},
    rect(x,y,w,h){this.shape=['finish',x+w/2,y+h/2];},
    fillRect(){this.checks++;},
    fillText(text){this.numbers.push(text);},
    stroke(){if(this.strokeStyle==='#ffe43b') this.halos.push(this.shape);},
    fill(){this.lastFill=this.fillStyle;},
    translate(x,y){this.lastCenter=[x,y];},
    rotate(a){this.lastRotation=a;},
    drawImage(){},save(){},restore(){}
  };
}
const canvas=surface(), bg=surface();
globalThis.document={createElement:()=>bg};
const draw=makeMinimap(canvas,engine.catalog);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);

for (const course of [...engine.catalog.tracks,...engine.catalog.season.stages]) {
  const config=course.trackID ? {mode:'special',specialStageID:course.id} : {track:course.id};
  engine.start({...config,seed:42});
  const initial=engine.step(0), gates=course.gateGeometry;
  const seen=[];
  // Derive the projection from the first two distinct route coordinates.
  // Check the whole route, every actual gate and the player's live position.
  draw(initial,true);
  // Two one-pixel borders on the minimum 100 CSS px canvas.
  const fontSize=Number.parseFloat(bg.font.split(' ')[1]);
  assert.ok(fontSize*(100-2)/canvas.width>=8,'compact gate label');
  near(bg.route.length,course.route.length);
  const start=course.route[0], end=course.route.find(p=>p.x!==start.x);
  const [x,y]=bg.route[0], k=(bg.route[course.route.indexOf(end)][0]-x)/(end.x-start.x);
  assert.ok(k>0);
  const checkPoint=([u,v],p)=>{near(u,x+(p.x-start.x)*k);near(v,y-(p.y-start.y)*k);};
  course.route.forEach((p,i)=>checkPoint(bg.route[i],p));
  for (let frame=0;frame<720;frame++) {
    const state=engine.step(.25,{},1.6,true,true), player=state.racers[0];
    draw(state,true);
    checkPoint(canvas.lastCenter,player);
    near(canvas.lastRotation,-player.heading);
    assert.equal(canvas.lastFill,'#00dcec');
    if (player.finished) {
      assert.deepEqual(bg.halos,[],course.id+' must not point at gate one after finishing');
      seen.push('done'); break;
    }
    if (seen.at(-1)===state.nextGate) continue;
    seen.push(state.nextGate);
    assert.equal(bg.checks,6);
    assert.equal(bg.halos.length,1);
    const [kind,...center]=bg.halos[0];
    assert.equal(kind,state.nextGate?'gate':'finish');
    checkPoint(center,gates[player.gates]);
    assert.deepEqual(bg.numbers,['1','2','3'].slice(player.gates));
    const paints=bg.paints;
    draw(state,true);
    assert.equal(bg.paints,paints,'cache while the same gate remains active');
  }
  assert.deepEqual(seen,[...Array(initial.laps).fill([1,2,3,0]).flat(),'done'],course.id);
  if (!course.trackID) {
    engine.start({track:course.id,mode:'freeLaps',seed:42});
    const free=engine.step(0);
    draw(free,false);
    assert.ok(canvas.hidden);
    draw(free,true);
    assert.deepEqual(bg.route,[],'no prescribed line in free laps');
    assert.deepEqual(bg.numbers,['1','2','3']);
    assert.equal(bg.halos.length,1);
    assert.equal(bg.checks,6);
  }
}
console.log('Minimap positions, gate sequence, finish and cache verified on six tracks and three specials');
