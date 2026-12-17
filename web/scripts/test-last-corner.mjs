import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {lastCorner} from '../src/last-corner.js';
import {finishView} from '../src/finish-art.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const {catalog}=engine;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
for (const layout of [...catalog.tracks,...catalog.season.stages]) {
  engine.start(layout.trackID ? {mode:'special',specialStageID:layout.id,seed:42} : {track:layout.id,seed:42});
  const history=[];
  let state;
  for (let i=0;i<1200;i++) {
    state=engine.step(.25,{},1.65,true,true);
    history.push({cars:state.racers});
    if (history.length>19) history.shift();
    if (state.racers[0].finished) break;
  }
  assert.ok(state.racers[0].finished,layout.id);
  const view=finishView(history,state,catalog);
  assert.equal(view.gates.length,4);
  assert.deepEqual(view.route,layout.route.map(view.project));
  const [x,y]=view.project({x:0,y:0}), scale=view.project({x:1,y:0})[0]-x;
  layout.gateGeometry.forEach((gate,i)=>{
    const [[ax,ay],[bx,by]]=view.gates[i];
    near((ax+bx)/2,x+gate.x*scale);
    near((ay+by)/2,y-gate.y*scale);
    near(Math.hypot(bx-ax,by-ay),gate.width*scale);
    near((bx-ax)*gate.dx-(by-ay)*gate.dy,0);
  });
  for (const [u,v] of [...view.path,...view.gates.at(-1)]) assert.ok(u>=24 && u<=326 && v>=23 && v<=153);
  // Lola's body is turquoise even though her podium badge is pink.
  const lola=catalog.drivers.find(d=>d.id==='lola');
  assert.notEqual(view.cars[0].colour,lola.color);
  assert.equal(parseInt(view.cars[0].colour.slice(1),16),lola.factoryPaint);
}

// Observe the actual recorded path on both sides of the slider. The fall
// and landing occur within one normal sampling interval. The off-map
// pose must neither shrink the view nor add a shortcut across the board.
const strokes=[];
const ctx={
  scale(){},save(){},restore(){},rotate(){},translate(){},drawImage(){},fill(){},fillRect(){},
  setLineDash(){},closePath(){},roundRect(){},createLinearGradient(){return {addColorStop(){}};},
  beginPath(){this.path=[];},
  moveTo(x){this.path.push(['M',x]);},
  lineTo(x){this.path.push(['L',x]);},
  stroke(){if (this.lineWidth===3 || this.lineWidth===2) strokes.push(this.path);},
};
globalThis.document={createElement:()=>({setAttribute(){},getContext:()=>ctx,append(...children){this.children=children;}})};
globalThis.matchMedia=()=>({matches:true});
globalThis.cancelAnimationFrame=()=>{};
const clip=lastCorner();
const racer={driverID:'lola',paint:0x013a97,playerIndex:0,heading:0,y:0};
const sample=(roundTime,x,props={},phase='racing')=>({roundTime,phase,racers:[{...racer,x,...props}]});
const end=sample(.21,100,{finished:true},'roundOver');
for (const state of [sample(0,0),sample(.1,10),sample(.11,2000,{falling:true}),
  sample(.12,2000,{recovery:.1}),sample(.13,90),sample(.2,95),end,sample(.3,110)]) clip.record(state);
const panel=clip.panel(true,end,catalog);
panel.open=true;
panel.ontoggle();
const [seek,playback]=panel.children[2].children;
assert.equal(playback.hidden,true);
assert.equal(seek.value,'5');
const path=[['M',25],['L',55],['M',295],['L',310],['L',325]];
assert.deepEqual(strokes[1],path);
seek.valueAsNumber=0;
seek.oninput();
assert.deepEqual(strokes[2],path);
assert.equal(finishView([{cars:[racer]}],end,catalog).cars[0].colour,'#013a97');
clip.record(sample(0,0,{},'countdown'));
assert.equal(clip.panel(false,end,catalog),null);
console.log('Nine replay layouts, finishes, body paints, rescue gaps and round reset OK');
