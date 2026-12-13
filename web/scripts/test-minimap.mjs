import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {makeMinimap} from '../src/minimap.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));

// Record positions at the 2D canvas boundary, independently of a font or GPU.
function surface() {
  return {
    paints:0, labels:0, getContext(){return this;},
    setAttribute(name,value){assert.equal(name,'aria-label');this.labels++;this.label=value;},
    clearRect(){this.paints++; this.halos=[];this.numbers=[];this.checks=0;this.route=[];this.leg=[];},
    beginPath(){this.shape=null;this.points=[];},
    moveTo(x,y){this.points.push([x,y]);},
    lineTo(x,y){this.points.push([x,y]);},
    closePath(){if (this.points.length>4) this.route=this.points;},
    arc(x,y){this.shape=['gate',x,y];},
    rect(x,y,w,h){this.shape=['finish',x+w/2,y+h/2];},
    fillRect(){this.checks++;},
    fillText(text){this.numbers.push(text);},
    stroke(){
      if (this.strokeStyle!=='#ffe43b') return;
      if (this.shape) this.halos.push(this.shape);
      else { assert.equal(this.lineWidth,8); this.leg=this.points; }
    },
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
  const legs=engine.catalog.minimapLegs[course.id];
  assert.equal(legs.length,4);
  // Leaving the route must not move any gate or rotate the driver's arrow.
  const original=bg.route;
  for (const sx of [-1,1]) for (const sy of [-1,1]) {
    const car={...initial.racers[0],x:sx*9000,y:sy*9000,heading:.86};
    const checkCorner=radius=>{
      const [mx,my]=canvas.lastCenter;
      const dx=(mx-(sx<0?29:227))*sx, dy=(my-(sy<0?147:29))*(-sy);
      assert(dx>0 && dy>0);
      near(Math.hypot(dx,dy)+radius,29);
    };
    draw({...initial,racers:[car]},true);
    checkCorner(16.5);
    near(canvas.lastRotation,-car.heading);
    draw({...initial,racers:[{...car,eliminated:true},car]},true);
    checkCorner(6.5);
    assert.deepEqual(bg.route,original);
  }
  for (let frame=0;frame<720;frame++) {
    const state=engine.step(.25,{},1.6,true,true), player=state.racers[0];
    draw(state,true);
    checkPoint(canvas.lastCenter,player);
    near(canvas.lastRotation,-player.heading);
    assert.equal(canvas.lastFill,'#00dcec');
    if (player.finished) {
      assert.deepEqual(bg.halos,[],course.id+' must not point at gate one after finishing');
      assert.deepEqual(bg.leg,[]);
      assert.equal(canvas.label,'Mini-carte · Arrivé');
      seen.push('done'); break;
    }
    if (seen.at(-1)===state.nextGate) continue;
    seen.push(state.nextGate);
    const leg=legs[player.gates];
    assert.equal(bg.leg.length,leg.length);
    leg.forEach((p,i)=>checkPoint(bg.leg[i],p));
    assert.equal(bg.checks,6);
    assert.equal(bg.halos.length,1);
    const [kind,...center]=bg.halos[0];
    assert.equal(kind,state.nextGate?'gate':'finish');
    checkPoint(center,gates[player.gates]);
    assert.deepEqual(bg.numbers,['1','2','3'].slice(player.gates));
    assert.equal(canvas.label,'Mini-carte · '+(state.nextGate?'Porte '+state.nextGate:'Arrivée'));
    const paints=bg.paints, labels=canvas.labels;
    draw(state,true);
    assert.equal(canvas.labels,labels,'stable accessible label');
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
    assert.deepEqual(bg.leg,[]);
    assert.deepEqual(bg.numbers,['1','2','3']);
    assert.equal(bg.halos.length,1);
    assert.equal(bg.checks,6);
  }
}
// Reproduce a real shortcut beyond the old forest minimap crop.
engine.start({track:'forest-picnic',mode:'championship',driver:'lola',seed:42});
let shortcut;
for(let i=0;i<=40;i++) shortcut=engine.step(.25,{steering:0},1.6,false,false);
assert(!shortcut.racers[0].falling);
assert(shortcut.racers[0].x>2900);
draw(shortcut,true);
near(canvas.lastCenter[0],238);
assert(!canvas.hidden);
// An older WebAssembly bundle still provides an accurate plain map.
const offline=makeMinimap(canvas,{tracks:engine.catalog.tracks});
offline(shortcut,true);
assert.deepEqual(bg.leg,[]);
assert(bg.route.length>0 && bg.halos.length===1);
console.log('Minimap positions, gate sequence, finish and cache verified on six tracks and three specials');
