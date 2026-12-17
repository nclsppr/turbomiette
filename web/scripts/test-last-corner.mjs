import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {lastCorner,finishRecorder} from '../src/last-corner.js';
import {replayCars} from '../src/replay-cars.js';
import {drawFinish,finishView} from '../src/finish-art.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const {catalog}=engine, stages=[];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
for (const layout of [...catalog.tracks,...catalog.season.stages]) {
  engine.start(layout.trackID ? {mode:'special',specialStageID:layout.id,seed:42} : {track:layout.id,seed:42});
  const history=[], replay=lastCorner();
  let state;
  for (let i=0;i<1200;i++) {
    state=engine.step(.25,{},1.65,true,true);
    history.push({cars:state.racers});
    if (layout.trackID) replay.record(state);
    if (history.length>19) history.shift();
    if (state.racers[0].finished) break;
  }
  assert.ok(state.racers[0].finished,layout.id);
  if (layout.trackID) stages.push({state,replay});
  const view=finishView(history,state,catalog);
  assert.equal(view.room,layout.trackID ?? layout.id);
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

// A single 4.5 s window would lose one of the two crossings in the garage.
// Swap the winning seat, then race two identical drivers to a close finish.
for (const [track,driver,secondDriver,winner] of [
  ['garage-workshop','lola','malia',0],['garage-workshop','malia','lola',1],['breakfast','lola','lola',1]
]) {
  const tape=finishRecorder(), finishes=[];
  engine.start({mode:'championship',track,driver,secondDriver,seed:42});
  let state;
  for (let tick=0;tick<600;tick++) {
    state=engine.step(.25,{},1.65,true,true);
    tape.record(state);
    for (const seat of [0,1]) if (state.racers[seat].finished) finishes[seat]??=state;
    if (state.phase==='roundOver') break;
  }
  assert.equal(state.phase,'roundOver');
  assert.ok(finishes[winner].roundTime<finishes[1-winner].roundTime);
  assert.equal(finishes[1-winner].roundTime-finishes[winner].roundTime>4.5,track==='garage-workshop');
  for (const seat of [0,1]) {
    const clip=tape.clip(seat);
    assert.ok(clip.length>10 && clip.length<=95 && clip.at(-1).time-clip[0].time<=4.5);
    assert.equal(clip.at(-1).time,finishes[seat].roundTime);
    const view=finishView(clip,state,catalog,seat);
    assert.equal(view.cars[seat].rim,seat===0?'#62f5f2':'#ffe43b');
    assert.deepEqual(view.path.at(-1),view.project(finishes[seat].racers[seat]));
    for (const [x,y] of view.path) assert.ok(x>=24 && x<=326 && y>=23 && y<=153);
  }
  if (driver===secondDriver) assert.ok(tape.clip(0).includes(tape.clip(1).at(-1)),'shared crossing pose');
  tape.record({phase:'countdown'});
  assert.equal(tape.clip(0).length+tape.clip(1).length,0);
}

// A fixed label 16 units above the car covered the spoiler, another
// player and the finish posts. Exercise the real clip at reduced motion
// (last frame first) and then scrub it backwards.
for (const layout of catalog.tracks) {
  const tape=finishRecorder();
  engine.start({track:layout.id,driver:'lola',secondDriver:'lola',bodyKit:'sprint',seed:42});
  let state;
  for (let i=0;i<1200;i++) {
    state=engine.step(.125,{},1.65,true,true);
    tape.record(state);
    if (state.phase==='roundOver') break;
  }
  assert.equal(state.phase,'roundOver');
  for (const seat of [0,1]) {
    const clip=tape.clip(seat),view=finishView(clip,state,catalog,seat);
    view.map={};
    view.toys=()=>{};
    let disc,offset;
    const canvas={beginPath(){},moveTo(){},lineTo(){},stroke(){},setLineDash(){},drawImage(){},
      arc(x,y){disc=[x,y];},fill(){},fillText(n){assert.equal(n,String(seat+1));}};
    for (let i=clip.length-1;i>=0;i--) {
      disc=null;
      drawFinish(canvas,view,i);
      if (!view.path[i]) { assert.equal(disc,null); continue; }
      const [x,y]=disc,[cx,cy]=view.path[i];
      offset??=[x-cx,y-cy];
      near(x-cx,offset[0]); near(y-cy,offset[1]);
      assert.ok(x>=9 && x<=341 && y>=9 && y<=167);
      assert.ok(Math.hypot(x-cx,y-cy)>=24);
      const other=clip[i].cars[1-seat];
      if (!other.hidden) {
        const [u,v]=view.project(other);
        assert.ok(Math.hypot(x-u,y-v)>=24,layout.id+' rival');
      }
      for (const [u,v] of view.gates.flat()) assert.ok(Math.hypot(x-u,y-v)>=12,layout.id+' post');
      const [a,b]=view.gates.at(-1),[u,v]=a[1]<b[1]?a:b;
      assert.ok(Math.hypot(x-u-7,y-v+15)>=19,layout.id+' flag');
      const dx=b[0]-a[0],dy=b[1]-a[1],along=(x-a[0])*dx+(y-a[1])*dy;
      if (along>=0 && along<=dx*dx+dy*dy) {
        const gap=Math.abs((x-a[0])*dy-(y-a[1])*dx)/Math.hypot(dx,dy);
        assert.ok(gap>=13,layout.id+' finish line');
      }
    }
  }
}

// Use the same paint on every car. Check the drawing commands before
// compositing and ensure the second frame needs no new sprite sheet.
const paint=catalog.paints.find(p=>p.color).color;
function artwork(driver,kit) {
  engine.start({driver,secondDriver:driver,bodyKit:kit,paints:[{[driver]:paint},{[driver]:paint}],seed:42});
  const state=engine.step(.1,{},1.65,true,true);
  const poses=state.racers;
  const view=finishView([{cars:poses}],state,catalog);
  assert.deepEqual(view.cars.slice(0,2).map(c=>c.bodyKit),[kit,undefined]);
  assert.equal(view.cars[0].driverID,driver);
  assert.equal(view.cars[0].colour,view.cars[1].colour);
  assert.equal(parseInt(view.cars[0].colour.slice(1),16),paint);
  const ops=[];
  const bg=new Proxy({},{
    get:(target,method)=>(...args)=>ops.push([method,...args]),
    set:(target,key,value)=>{ ops.push([key,value]); return true; }
  });
  let sheets=0,draws=0;
  globalThis.document={createElement:()=>{sheets++; return {getContext:()=>bg};}};
  const draw=replayCars(view.cars.slice(0,1));
  assert.ok(ops.some(([op,c])=>op==='fillStyle' && c===view.cars[0].colour));
  const output={save(){},restore(){},translate(){},rotate(){},drawImage(){draws++;}};
  const count=ops.length;
  for (const angle of [0,Math.PI]) draw(output,0,[12,26],angle);
  assert.deepEqual([sheets,draws,ops.length],[1,2,count]);
  return JSON.stringify(ops);
}
const standard=catalog.drivers.map(d=>artwork(d.id));
assert.equal(new Set(standard).size,8);
for (const [i,driver] of catalog.drivers.entries()) {
  assert.equal(new Set([standard[i],artwork(driver.id,'raid'),artwork(driver.id,'sprint')]).size,3);
}

// Observe the actual recorded path on both sides of the slider. The fall
// and landing occur within one normal sampling interval. The off-map
// pose must neither shrink the view nor add a shortcut across the board.
const strokes=[];
const ctx={
  arc(){},scale(){},save(){},restore(){},rotate(){},translate(){},drawImage(){},fill(){},fillRect(){},
  setLineDash(){},closePath(){},roundRect(){},createLinearGradient(){return {addColorStop(){}};},
  beginPath(){this.path=[];},
  moveTo(x){this.path.push(['M',x]);},
  lineTo(x){this.path.push(['L',x]);},
  stroke(){if (this.lineWidth===3 || this.lineWidth===2) strokes.push(this.path);},
};
globalThis.document={createElement:()=>({setAttribute(k,v){this[k]=v;},getContext:()=>ctx,append(...children){this.children=children;}})};
globalThis.matchMedia=()=>({matches:true});
globalThis.cancelAnimationFrame=()=>{};
const clip=lastCorner();
const racer={driverID:'lola',paint:0x013a97,playerIndex:0,heading:0,y:0};
const sample=(roundTime,x,props={},phase='racing')=>({roundTime,phase,racers:[{...racer,x,...props}]});
const tape=finishRecorder();
for (const state of [sample(0,0),sample(.1,10),sample(.11,2000,{falling:true}),
  sample(.12,2000,{recovery:.1}),sample(.13,90),sample(.2,95,{eliminated:true}),sample(.3,110)]) {
  tape.record({...state,duel:true,racers:[{...racer,x:0},{...state.racers[0],playerIndex:1}]});
}
assert.equal(tape.clip(0).at(-1).time,.3);
assert.equal(tape.clip(1).at(-1).time,.2);
assert.deepEqual(tape.clip(1).map(f=>f.cars[1].hidden),[false,false,true,false,true]);
assert.ok(tape.clip(0).every(f=>!f.cars[0].hidden));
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
// A special borrows another circuit's scenery but has its own spoken name.
const titles={'Seau express':'Bucket Express','Le grand détour':'The Long Way Round','Étoile polaire':'North Star'};
assert.equal(stages.length,3);
for (const {state,replay} of stages) {
  for (const lang of ['fr','en']) {
    document.documentElement={lang};
    const title=state.seasonTrack.title;
    const spoken=replay.panel(true,state,catalog).children[1]['aria-label'];
    assert.ok(spoken.startsWith((lang==='en'?titles[title]:title)+' · '),spoken);
    assert.ok(spoken.includes(lang==='en'?'Replay of the last':'Reconstitution des dernières'),spoken);
  }
}
clip.record(sample(0,0,{},'countdown'));
assert.equal(clip.panel(false,end,catalog),null);
console.log('Nine replay layouts, both duel finishes, stable seat markers, seat colours, eight cars, three body kits, rescue gaps and round reset OK');
