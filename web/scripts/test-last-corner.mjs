import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {lastCorner,finishRecorder} from '../src/last-corner.js';
import {replayCars} from '../src/replay-cars.js';
import {drawFinish,finishView,landmarkSpot} from '../src/finish-art.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const {catalog}=engine, stages=[], boards=[];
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
  boards.push(view);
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
  const {x:fx,y:fy,below}=view.flag;
  assert.ok(fx>=9 && fx<=340 && fy>=7 && fy<=169,layout.id+' flag inside replay');
  assert.ok(view.gates.at(-1).some(([u,v])=>u+7===fx && v+(below?15:-15)===fy));
  if (layout.id==='garage-workshop') assert.ok(below,'clear the bend above the garage finish');
  // Lola's body is turquoise even though her podium badge is pink.
  const lola=catalog.drivers.find(d=>d.id==='lola');
  assert.notEqual(view.cars[0].colour,lola.color);
  assert.equal(parseInt(view.cars[0].colour.slice(1),16),lola.factoryPaint);
}

// A rival can cross the chequers between two safe samples. A rescue
// breaks that segment and must keep the upper post available.
{
  const track={id:'probe',gateGeometry:[{x:0,y:0,dx:1,dy:0,width:80}]};
  const state={track:track.id,racers:[]};
  const fixed={x:0,y:0};
  const shot=(x,hidden=false)=>({cars:[fixed,{x,y:50,hidden}]});
  const flag=frames=>finishView(frames,state,{tracks:[track]}).flag;
  assert.ok(flag([shot(-40),shot(40)]).below);
  assert.ok(!flag([shot(-40),shot(0,true),shot(40)]).below);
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
// In the forest the two players can arrive beside the same post.
for (const layout of catalog.tracks) for (const seed of layout.id==='forest-picnic' ? [42,2] : [42]) {
  const tape=finishRecorder();
  engine.start({track:layout.id,driver:'lola',secondDriver:'lola',bodyKit:'sprint',seed});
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
    const canvas={save(){},restore(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},setLineDash(){},drawImage(){},
      arc(x,y){disc=[x,y];},fill(){},fillText(n){assert.equal(n,String(seat+1));}};
    // Include the swept path of the number between recorded positions.
    for (let step=8*(clip.length-1);step>=0;step--) {
      const i=Math.floor(step/8), blend=step/8-i;
      disc=null;
      drawFinish(canvas,view,i,blend);
      if (!view.path[i]) { assert.equal(disc,null); continue; }
      const position=(a,b)=>a.map((v,j)=>b ? v+(b[j]-v)*blend : v);
      const [x,y]=disc,[cx,cy]=position(view.path[i],view.path[i+1]);
      offset??=[x-cx,y-cy];
      near(x-cx,offset[0]); near(y-cy,offset[1]);
      assert.ok(x>=9 && x<=341 && y>=9 && y<=167);
      assert.ok(Math.hypot(x-cx,y-cy)>=24);
      for (const [index,other] of clip[i].cars.entries()) {
        if (index===seat || other.hidden) continue;
        const next=clip[i+1]?.cars[index];
        const [u,v]=position(view.project(other),next && !next.hidden && view.project(next));
        assert.ok(Math.hypot(x-u,y-v)>=24,layout.id+' seat '+seat+' covers car '+index+' at '+step/8);
      }
      for (const [u,v] of view.gates.flat()) assert.ok(Math.hypot(x-u,y-v)>=12,layout.id+' post');
      const [a,b]=view.gates.at(-1);
      assert.ok(Math.hypot(x-view.flag.x,y-view.flag.y)>=19,layout.id+' flag');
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

// Interpolate both seats on the short arc. Each side of a rescue gap
// stays on its own segment, even when only the other car can move.
{
  const history=[
    {cars:[{x:0,y:0,heading:3},{x:30,y:0,heading:-3}]},
    {cars:[{x:40,y:0,heading:-3},{x:10,y:0,heading:3}]},
    {cars:[{x:2000,y:0,heading:0,hidden:true},{x:30,y:0,heading:3}]},
    {cars:[{x:80,y:0,heading:0},{x:40,y:0,heading:3}]}
  ];
  const original=structuredClone(history);
  const state={duel:true,racers:[{playerIndex:0},{playerIndex:1}]};
  const view=finishView(history,state,catalog);
  let cars=[],paths=[],disc;
  view.map={};
  view.toys=(_,i,point,heading)=>cars.push({i,point,heading});
  const canvas={beginPath(){this.path=[];},moveTo(...p){this.path.push(p);},lineTo(...p){this.path.push(p);},
    stroke(){paths.push(this.path);},setLineDash(){},drawImage(){},arc(x,y){disc=[x,y];},fill(){},fillText(){}};
  drawFinish(canvas,view,0,.5);
  const mid=view.project({x:20,y:0});
  assert.deepEqual(cars.map(c=>c.i),[1,0]);
  for (const car of cars) {
    assert.deepEqual(car.point,mid);
    near(car.heading,car.i===0?Math.PI:-Math.PI);
  }
  assert.deepEqual(paths[0][0],mid);
  assert.deepEqual(paths[1],paths[0],'outline under the dotted trail');
  assert.deepEqual(paths[2].at(-1),mid);
  assert.deepEqual(paths[4][0],mid);
  assert.deepEqual(disc,mid.map((x,i)=>x+view.offset[i]));
  cars=[]; paths=[];
  drawFinish(canvas,view,1,.5);
  assert.deepEqual(cars[1].point,view.path[1]);
  assert.deepEqual(cars[0].point,mid);
  assert.deepEqual(paths[0],[view.path[1],view.path[3]]);
  cars=[]; disc=null;
  drawFinish(canvas,view,2,.5);
  assert.deepEqual(cars.map(c=>c.i),[1]);
  assert.equal(disc,null);
  assert.deepEqual(history,original);
}

// Observe the actual recorded path on both sides of the slider. The fall
// and landing occur within one normal sampling interval. The off-map
// pose must neither shrink the view nor add a shortcut across the board.
const strokes=[];
globalThis.Path2D=class {
  constructor(d){this.d=d;}
  ellipse(x,y,a,b){this.size=[2*a,2*b];}
  roundRect(x,y,w,h){this.size=[w,h];}
  rect(){} moveTo(){} lineTo(){}
};
const ctx={
  arc(){},scale(){},save(){},restore(){},rotate(){},translate(){},drawImage(){},fill(){},fillRect(){},clip(){},
  setLineDash(){},closePath(){},roundRect(){},createLinearGradient(){return {addColorStop(){}};},
  beginPath(){this.path=[];},
  moveTo(x){this.path.push(['M',x]);},
  lineTo(x){this.path.push(['L',x]);},
  stroke(){if (this.lineWidth===3 || this.lineWidth===2) strokes.push(this.path);},
};
globalThis.document={createElement:()=>({
  setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},getContext:()=>ctx,append(...children){this.children=children;},
  get classList(){
    return {
      add:name=>{this.className+=' '+name;},
      remove:name=>{this.className=this.className.replace(' '+name,'');}
    };
  }
})};
// The same room can have two different finishes. A paper cutout stays
// off the ribbon, flag and moving cars, and is printed only on first use.
const cuts=new Set();
for (const view of boards) {
  const {id}=view.circuit;
  const {x,y,room:r}=landmarkSpot(view);
  assert.ok(r>=22 && Math.min(x,y,350-x,176-y)>r+6,id+' paper edge');
  const clear=([u,v],[a,b],pad)=>{
    for (let i=0;i<=16;i++) {
      assert.ok(Math.hypot(u+(a-u)*i/16-x,v+(b-v)*i/16-y)>=r+pad-1e-6,id+' landmark clearance');
    }
  };
  for (const [a,b] of view.gates) clear(a,b,10);
  const pole=[view.flag.x,view.flag.y];
  clear(pole,pole,18);
  const half=Math.max(12,Math.min(21,view.circuit.gateGeometry.at(-1).width*view.scale*.425));
  view.route.forEach((p,i)=>clear(p,view.route.at(i-1),half+9));
  view.history.forEach(({cars},i)=>cars.forEach((car,j)=>{
    if (car.hidden) return;
    const next=view.history[i+1]?.cars[j];
    clear(view.project(car),view.project(!next || next.hidden ? car : next),26);
  }));
  const create=document.createElement;
  const prints=[];
  document.createElement=()=>({getContext:()=>({...ctx,stroke(path){
    if (path?.d && this.lineWidth===7 && this.strokeStyle==='#fff6d9') prints.push(path.d);
  }})});
  view.toys=()=>{};
  drawFinish(ctx,view,view.history.length-1);
  drawFinish(ctx,view,0);
  document.createElement=create;
  assert.equal(prints.length,1,id+' single print after rewind');
  cuts.add(prints[0]);
}
assert.equal(cuts.size,9,'each replay has its own silhouette');

// The first clear margin is crossed only between the two samples.
// A rescue breaks the trail. A duel badge can still occupy this margin
// even when the car carrying it never approaches the sticker.
{
  const frame=(x,hidden=false)=>({cars:[[110,47],Object.assign([x,47],{hidden})]});
  const plan={circuit:{},route:[[175,90]],gates:[],focus:0,project:p=>p,
    cars:[{seat:0},{}],history:[frame(-20),frame(116)]};
  const corner={x:48,y:47,room:35};
  assert.notDeepEqual(landmarkSpot(plan),corner,'clear the interpolated pass');
  plan.history.splice(1,0,frame(48,true));
  assert.deepEqual(landmarkSpot(plan),corner,'no trail across a rescue');
  plan.cars[1].seat=1;
  plan.offset=[-62,0];
  assert.notDeepEqual(landmarkSpot(plan),corner,'leave the seat number clear');
}
const covered={...boards[0],circuit:{mapSurfaces:[{center:{x:0,y:0},size:{x:1e5,y:1e5},rotation:0}]}};
assert.equal(landmarkSpot(covered),undefined,'leave crowded maps clear');

// A printed surface is part of the cached map, in exactly the same
// projection as the route. Stickers from the minimap would hide the cars.
for (const layout of [...catalog.tracks,...catalog.season.stages]) {
  const clip=[{cars:[{x:100,y:300,heading:0}]},{cars:[{x:480,y:620,heading:0}]}];
  const view=finishView(clip,{track:layout.id,seasonTrack:layout.trackID ? layout : null,racers:[{}]},catalog);
  const patches=[];
  const bg={...ctx,translate(x,y){this.center=[x,y];},rotate(angle){this.angle=angle;},
    fill(shape){if (shape?.size) patches.push([this.center,this.angle,...shape.size]);}};
  const create=document.createElement;
  document.createElement=()=>({getContext:()=>bg});
  view.toys=()=>{};
  drawFinish(ctx,view,1);
  drawFinish(ctx,view,0);
  document.createElement=create;
  assert.equal(patches.length,layout.mapSurfaces.length,layout.id+' terrain drawn once');
  for (const [i,[center,angle,w,h]] of patches.entries()) {
    const p=layout.mapSurfaces[i];
    assert.deepEqual(center,view.project(p.center));
    near(angle,-p.rotation); near(w,p.size.x*view.scale); near(h,p.size.y*view.scale);
  }
}
strokes.length=0;

// Only the selected player's actual contacts leave a wake. Compare the
// recorded draw commands after a backwards seek, including a mixed axle.
{
  const tape=finishRecorder();
  const driver={x:120,y:300,heading:0,speed:195,rearLeftSurface:'jam',rearRightSurface:'ruler'};
  const rival={...driver,heading:Math.PI/2,rearLeftSurface:'snow',rearRightSurface:null};
  const record=(roundTime,extra)=>tape.record({roundTime,duel:true,phase:'racing',
    racers:[{...driver,...extra},rival]});
  record(0,{});
  record(.05,{jumpHeight:.03});
  record(.10,{falling:true});
  record(.15,{rescueLift:.2});
  record(.20,{speed:0});
  record(.25,{rearLeftSurface:undefined,rearRightSurface:undefined});
  record(.30,{rearLeftSurface:null,rearRightSurface:'coffee'});
  record(.40,{speed:60});
  record(.95,{speed:0});
  // Both tires report table at the workshop bridge. Only the right
  // wheel is over the wooden ramp, the left stays on the concrete.
  record(1.05,{x:798,y:1412,rearLeftSurface:'table',rearRightSurface:'table'});
  const replay=seat=>{
    const view=finishView(tape.clip(seat),{track:'garage-workshop',duel:true,
      racers:[{playerIndex:0},{playerIndex:1}]},catalog,seat);
    view.map={}; view.toys=()=>{};
    const grains=[];
    const output={...ctx,stroke(){},fillText(){},
      fillRect(...rect){grains.push(['chip',this.fillStyle,this.globalAlpha,...rect]);},
      arc(x,y,r){if(r!==7)grains.push(['drop',this.fillStyle,this.globalAlpha,x,y,r]);}};
    return (i,t=0)=>{
      grains.length=0;
      drawFinish(output,view,i,t);
      return structuredClone(grains);
    };
  };
  const first=replay(0), second=replay(1);
  const mixed=first(0,.5);
  assert.deepEqual(mixed.map(g=>g[0]),['drop','chip']);
  assert.ok(mixed[0][4]<mixed[1][4],'left above, right below');
  assert.equal(second(0).length,1,'no right contact');
  assert.equal(first(1).length,2,'no new launch while airborne');
  for(const i of [2,3,4,5]) assert.deepEqual(first(i),[],'gap, lift, idle and missing material');
  assert.deepEqual(first(6).map(g=>g[0]),['drop']);
  assert.deepEqual(first(8),[],'no expired marks after a long step');
  const bridge=first(9);
  assert.equal(bridge.length,2);
  assert.ok(['#a1b6cb','#ffcf79'].includes(bridge[0][1]),'concrete');
  assert.ok(['#d89a54','#ffdaa1'].includes(bridge[1][1]),'wood');
  assert.deepEqual(first(0,.5),mixed,'reverse seek preserves mixed materials and positions');
  assert.notDeepEqual(first(0,.25),mixed,'smooth travel between recorded poses');
}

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
// A pair of identical cars can brake independently even when the rival
// is the one being followed. Lamps are discrete, height is continuous.
{
  const recording=finishRecorder();
  const pair=(time,brakeLights,first={},second={})=>recording.record({
    phase:'racing',duel:true,roundTime:time,brakeLights,
    racers:[{...racer,x:10,...first},{...racer,x:100,playerIndex:1,...second}]
  });
  pair(0,1,{boosting:true});
  pair(.01,2,{jumpHeight:.4},{boosting:true});
  pair(.03,0,{speed:14,rearLeftSurface:'jam',rearRightSurface:null});
  pair(.10,3,{rescueLift:.1,boosting:true},{falling:true,boosting:true});
  const history=recording.clip(0);
  assert.deepEqual(history.map(f=>f.time),[0,.01,.03,.10],'takeoff and landing between samples');
  const view=finishView(history,{duel:true,racers:history[0].cars},catalog,1);
  const commands=[];
  view.map={};
  view.toys=(_,i,point,heading,pose,lift)=>commands.push([i,pose.braking,pose.boosting,lift]);
  drawFinish(ctx,view,0,.5);
  drawFinish(ctx,view,1,.75);
  assert.deepEqual(commands.slice(0,2),[[0,true,true,.2],[1,false,false,0]]);
  assert.deepEqual(commands[2].slice(0,3),[0,false,false]);
  near(commands[2][3],.1);
  assert.deepEqual(commands[3],[1,true,true,0]);
  const touchdown=history[2].cars[0];
  assert.ok(touchdown.landed && touchdown.spray,'a slow landing still dislodges crumbs');
  assert.ok(history[3].cars.every(c=>!c.braking && !c.boosting && !c.landed));
  strokes.length=0;
}

// A seek restores the same lit pixels without rerasterising a body.
// Turbo is drawn behind the sprite. The stop strip sits on top of the kit.
for (const bodyKit of ['classic','raid','sprint']) {
  const toy=replayCars([{driverID:'lola',bodyKit,colour:'#23bebf',seat:0,rim:'#ffe43b'}]);
  const ops=[];
  const out={...ctx,stroke(){},drawImage(){ops.push('car');},
    fill(){ops.push(this.fillStyle);},fillRect(){ops.push(this.fillStyle);}};
  const paint=(braking,boosting,jump=0)=>{
    ops.length=0;
    toy(out,0,[12,20],Math.PI/2,{braking,boosting},jump);
    return ops.slice();
  };
  const both=paint(true,true);
  assert.equal(both.filter(op=>op==='#ff315c').length,bodyKit==='classic'?2:1);
  assert.equal(both.filter(op=>op==='#71f8ff').length,2);
  assert.ok(both.indexOf('#71f8ff')<both.indexOf('car') && both.indexOf('car')<both.indexOf('#ff315c'));
  assert.deepEqual(paint(false,false),['car']);
  assert.deepEqual(paint(false,false,.5),['#070e35a8','car']);
  assert.deepEqual(paint(true,true),both);
}

for (const [lang,air,land] of [['fr','Frein · Turbo · Saut','Atterrissage'],['en','Brake · Turbo · Jump','Landing']]) {
  document.documentElement={lang};
  const replay=lastCorner();
  replay.record(sample(0,0));
  replay.record({...sample(.1,10,{boosting:true,jumpHeight:.4}),brakeLights:1});
  replay.record(sample(.15,20));
  replay.record(end);
  const box=replay.panel(true,end,catalog);
  box.open=box.isConnected=true;
  box.closest=()=>box;
  box.ontoggle();
  const slider=box.children[1].children[2].children[0];
  for (const [i,action] of [[1,air],[2,land],[3,null],[1,air]]) {
    slider.valueAsNumber=i;
    slider.oninput();
    const text=slider['aria-valuetext'];
    if (action) assert.ok(text.endsWith(' · '+action),text);
    else assert.ok(!text.includes(' · '),text);
  }
}
document.documentElement={lang:'fr'};
strokes.length=0;
// Announce only hazards actually touched in the clip, once per material,
// even at a crawl. Omit a wheel over air and the whole airborne axle.
{
  const slow=lastCorner();
  const axle={speed:20,rearLeftSurface:'jam',rearRightSurface:null};
  slow.record(sample(0,10,axle));
  slow.record(sample(.05,20,{...axle,rearRightSurface:'oil',jumpHeight:.2}));
  slow.record(sample(.10,30,{...axle,rearRightSurface:'jam'}));
  slow.record(sample(.15,40,{rearRightSurface:'ice'}));
  for (const [lang,description] of [['fr','La confiture te ralentit · Glace, ça glisse'],
    ['en','Jam slows you down · Slippery ice']]) {
    document.documentElement={lang};
    const map=slow.panel(true,end,catalog).children[1].children[1];
    assert.equal(map['aria-description'],description);
  }
  document.documentElement={lang:'fr'};
}
for (const state of [sample(0,0),sample(.1,10),sample(.11,2000,{falling:true}),
  sample(.12,2000,{recovery:.1}),sample(.13,90),sample(.2,95),end,sample(.3,110)]) clip.record(state);
const panel=clip.panel(true,end,catalog);
panel.open=panel.isConnected=true;
panel.closest=()=>panel;
panel.ontoggle();
const [seek,playback]=panel.children[1].children[2].children;
assert.equal(playback.hidden,true);
assert.equal(seek.value,'5');
const path=[['M',25],['L',55],['M',295],['L',310],['L',325]];
assert.deepEqual(strokes[1],path);
seek.valueAsNumber=0;
seek.oninput();
assert.deepEqual(strokes[2],path);
assert.equal(seek['aria-valuetext'],'0,00 seconde sur 0,21 seconde');
assert.equal(panel.children[1].children[2].children[2].textContent,'0,00 / 0,21 s');
assert.equal(finishView([{cars:[racer]}],end,catalog).cars[0].colour,'#013a97');
// A special borrows another circuit's scenery but has its own spoken name.
const titles={'Seau express':'Bucket Express','Le grand détour':'The Long Way Round','Étoile polaire':'North Star'};
assert.equal(stages.length,3);
for (const {state,replay} of stages) {
  for (const lang of ['fr','en']) {
    document.documentElement={lang};
    const title=state.seasonTrack.title;
    const spoken=replay.panel(true,state,catalog).children[1].children[1]['aria-label'];
    assert.ok(spoken.startsWith((lang==='en'?titles[title]:title)+' · '),spoken);
    assert.ok(spoken.includes(lang==='en'?'Replay of the last':'Reconstitution des dernières'),spoken);
  }
}
// Playback uses the actual intervals, not the sample index. Pausing
// halfway to the next sample must not rewind on the first resumed frame.
{
  const clock=globalThis.performance;
  let now=1000, raf;
  globalThis.performance={now:()=>now};
  globalThis.requestAnimationFrame=callback=>{raf=callback; return 1;};
  globalThis.cancelAnimationFrame=()=>{raf=undefined;};
  let changed, mutation;
  const motion={matches:false,
    addEventListener(type,fn){assert.equal(type,'change');assert.equal(changed,undefined);changed=fn;},
    removeEventListener(type,fn){assert.equal(type,'change');assert.equal(changed,fn);changed=undefined;}
  };
  globalThis.MutationObserver=class {
    constructor(fn){mutation=fn;}
    observe(){}
    disconnect(){mutation=undefined;}
  };
  globalThis.matchMedia=()=>motion;
  document.documentElement={lang:'en'};
  const replay=lastCorner();
  for (const s of [sample(0,0),sample(.2,40),sample(.25,60),{...end,roundTime:.4}]) replay.record(s);
  const box=replay.panel(false,end,catalog);
  box.open=box.isConnected=true;
  const dialog={open:true};
  box.closest=()=>dialog.open ? dialog : null;
  box.ontoggle();
  const [slider,button,time]=box.children[1].children[2].children;
  assert.equal(button.className,'gp-button is-playing');
  const tip=()=>strokes.at(-1).at(-1)[1];
  const count=strokes.length;
  for (let i=1;i<=12;i++) raf(now+i*1000/120);
  assert.equal(strokes.length-count,6,'three draws in 100 ms at 120 Hz');
  near(tip(),85);
  assert.equal(slider.value,'0');
  button.onclick();
  assert.equal(button.className,'gp-button');
  assert.equal(raf,undefined);
  now+=2000;
  button.onclick();
  raf(now+50);
  near(tip(),115);
  raf(now+125);
  near(tip(),175);
  assert.equal(slider.value,'1');
  assert.equal(slider['aria-valuetext'],'0.20 seconds of 0.40 seconds');
  assert.equal(time.textContent,'0.20 / 0.40 s');
  motion.matches=true;
  raf(now+170);
  assert.equal(raf,undefined);
  assert.equal(button.hidden,true);
  near(tip(),175);
  slider.valueAsNumber=2;
  slider.oninput();
  near(tip(),205);
  motion.matches=false;
  changed();
  assert.equal(button.hidden,false);
  assert.equal(raf,undefined);
  button.onclick();
  raf(now+500);
  near(tip(),325);
  assert.equal(slider.value,slider.max);
  assert.equal(raf,undefined);
  box.open=false;
  box.ontoggle();
  assert.equal(changed,undefined);
  assert.equal(mutation,undefined);
  // Even a replay opened with motion already reduced must track later
  // changes and release the listener without another animation frame.
  for (const close of [()=>{dialog.open=false;},()=>{box.isConnected=false;}]) {
    dialog.open=box.open=true;
    motion.matches=true;
    box.ontoggle();
    assert.equal(button.hidden,true);
    assert.equal(slider.value,slider.max);
    motion.matches=false;
    changed();
    assert.equal(button.hidden,false);
    assert.equal(button.textContent,'Relire l’extrait');
    assert.equal(raf,undefined);
    close();
    mutation();
    assert.equal(changed,undefined);
    assert.equal(mutation,undefined);
  }
  // Calm mode still needs resize handling. A dialog can disappear
  // without toggling the open details element or receiving a frame.
  const observed=new Set();
  globalThis.ResizeObserver=class {
    observe(target){observed.add(target);}
    disconnect(){observed.clear();}
  };
  dialog.open=true;
  const calm=replay.panel(true,end,catalog);
  calm.parentElement={};
  calm.closest=()=>dialog;
  calm.open=calm.isConnected=true;
  calm.ontoggle();
  assert.equal(changed,undefined);
  assert.deepEqual([...observed],[calm.parentElement,calm.children[1]]);
  calm.isConnected=false;
  mutation();
  assert.equal(observed.size,0);
  assert.equal(mutation,undefined);
  delete globalThis.ResizeObserver;
  delete globalThis.MutationObserver;
  globalThis.performance=clock;
  delete globalThis.requestAnimationFrame;
}
clip.record(sample(0,0,{},'countdown'));
assert.equal(clip.panel(false,end,catalog),null);
console.log('Nine replay layouts, both duel finishes, stable seat markers, seat colours, eight cars, three body kits, rescue gaps and round reset OK');
