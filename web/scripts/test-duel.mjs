import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {driverFinish,duelGap,finishWatch,pauseClock,sprintTimes,timeText} from '../src/race-finish.js';
import {createEngine} from '../src/engine.js';
import {ControllerSeats,bindings,readControls} from '../src/controls.js';

// At half a millisecond a direct toFixed(3) can disagree with the splits.
assert.deepEqual(sprintTimes(5.4261),{time:'5.426 s'});
assert.deepEqual(sprintTimes(10.7805,5.3544),{time:'10.781 s',split:'5.426 +\u00a05.355\u00a0s'});

const pads=[0,1,2].map(index=>({id:'DualSense',index,axes:[0],buttons:Array.from({length:16},()=>({pressed:false}))}));
const seats=new ControllerSeats(['pad','pad'],pads);
function menu(index) {
  pads[index].buttons[9].pressed=true;
  const action=seats.poll(pads);
  pads[index].buttons[9].pressed=false;
  seats.poll(pads);
  return action;
}
assert.ok(menu(1).joined);
assert.ok(!menu(1).joined);
assert.equal(seats.waiting,1);
assert.ok(menu(0).joined);
assert.equal(seats.waiting,-1);
pads[1].axes[0]=-.5;
pads[0].buttons[0].pressed=true;
const {assigned}=seats.poll([...pads].reverse());
const drive=readControls(seats.slots,assigned,new Set(['brake','p2-brake']));
assert.deepEqual(drive,{steering:.5,brake:false,boost:false,padIndex:1,
  second:{steering:0,brake:false,boost:true,padIndex:0}});
// Only P2 had confirm held when the menu closed. A new press on the
// identical P1 controller is valid even if the browser reorders the pads.
seats.releaseBeforeDriving(pads);
pads[1].buttons[0].pressed=true;
const resumed=readControls(seats.slots,seats.poll([...pads].reverse()).assigned,new Set());
assert.ok(resumed.boost && !resumed.second.boost);
pads[1].buttons[0].pressed=false;
pads[2].buttons[9].pressed=true;
assert.ok(seats.poll(pads.slice(1)).lost);
assert.equal(seats.waiting,1);
assert.ok(!seats.poll(pads.slice(1)).joined,'held Menu cannot join');
pads[2].buttons[9].pressed=false;
seats.poll(pads);
pads[2].axes[0]=.6;
assert.ok(!menu(2).joined,'require neutral');
pads[2].axes[0]=0;
assert.ok(menu(2).joined);
assert.deepEqual(seats.poll(pads).assigned.map(p=>p.index),[1,2]);
assert.ok(seats.disconnect(pads[1],pads));
seats.useKeyboard(0);
const mixed=readControls(seats.slots,seats.poll(pads).assigned,new Set([bindings.Space,bindings.KeyN]));
assert.ok(mixed.boost && !mixed.second.boost);
assert.equal(mixed.second.padIndex,2);
const local = new ControllerSeats(['local','local'],pads);
const keys=new Set(['ArrowLeft','ShiftRight','KeyL','KeyN'].map(key=>bindings[key]));
const keyboard=readControls(local.slots,local.poll(pads).assigned,keys);
assert.ok(keyboard.brake && !keyboard.boost && keyboard.steering===1);
assert.ok(!keyboard.second.brake && keyboard.second.boost && keyboard.second.steering===-1);

// A solo pad remains assigned after it goes idle. Its preferences must not
// change the keyboard, touch, or digital steering used alongside it.
const profiles=[{swap:true,gain:.65},{swap:false,gain:1.5}];
const solo=new ControllerSeats(['auto'],[]);
const pad={id:'DualSense',index:7,mapping:'standard',axes:[0],buttons:[]};
const soloInput=(...keys)=>readControls(solo.slots,solo.poll([pad]).assigned,new Set(keys),profiles);
const localBrake=soloInput(bindings.ShiftLeft,'left');
assert.equal(localBrake.padIndex,undefined);
pad.axes[0]=.13;
assert.equal(soloInput().steering,0);
pad.axes[0]=.5;
assert.equal(soloInput().steering,-.325);
pad.axes[0]=0;
assert.deepEqual(soloInput(bindings.ShiftLeft,'left'),{...localBrake,padIndex:7});
assert.deepEqual(soloInput('boost','right'),{steering:-1,brake:false,boost:true,padIndex:7});
pad.buttons[14]={pressed:true};
pad.buttons[0]={pressed:true};
assert.deepEqual(soloInput('brake'),{steering:1,brake:true,boost:false,padIndex:7});
assert.deepEqual(soloInput('boost'),{steering:1,brake:true,boost:true,padIndex:7});

// Profiles follow the player seat, regardless of hardware indexes.
const other={...pad,index:2,axes:[-.9],buttons:[{pressed:true}]};
const duelInput=()=>readControls([{source:'pad'},{source:'pad'}],[pad,other],new Set(['boost','p2-brake']),profiles);
assert.deepEqual(duelInput(),{steering:1,brake:true,boost:false,padIndex:7,
  second:{steering:1,brake:false,boost:true,padIndex:2}});
for (const controller of [pad,other]) controller.buttons=[{pressed:false},{pressed:true}];
assert.deepEqual(duelInput(),{steering:0,brake:false,boost:true,padIndex:7,
  second:{steering:1,brake:true,boost:false,padIndex:2}});

// Starting from the garage must not assign a solo pad just because
// confirm is still held. Fresh inputs keep working during the release.
const launch={...pad,buttons:[{pressed:true},{pressed:false}]};
const fresh=new ControllerSeats(['auto'],[launch]);
const launchInput=(...keys)=>readControls(fresh.slots,fresh.poll([launch]).assigned,new Set(keys),profiles);
assert.equal(launchInput().padIndex,undefined);
launch.buttons[1].pressed=true;
assert.deepEqual(launchInput('left'),{steering:1,brake:false,boost:true,padIndex:7});
assert.ok(launchInput('brake').brake,'touch and keyboard remain available');
fresh.releaseBeforeDriving([launch]);
assert.deepEqual(launchInput(),{steering:0,brake:false,boost:false,padIndex:7});
launch.buttons[0].pressed=false;
launchInput();
launch.buttons[0].pressed=true;
assert.deepEqual(launchInput(),{steering:0,brake:true,boost:false,padIndex:7});

// Losing an automatic solo pad pauses the race. Rejoining still requires
// a neutral Menu edge, then the player can mix touch, keyboard and pad.
for (const viaEvent of [false,true]) {
  const replacement={...pad,index:viaEvent?9:5,buttons:[],axes:[0]};
  const current=solo.poll([pad]).assigned[0];
  if (viaEvent) assert.ok(solo.disconnect(current,[]));
  else assert.ok(solo.poll([]).lost);
  assert.equal(solo.waiting,0);
  replacement.buttons[0]={pressed:true};
  replacement.buttons[9]={pressed:true};
  assert.ok(!solo.poll([replacement]).joined,'must release brake first');
  replacement.buttons[0].pressed=false;
  assert.ok(!solo.poll([replacement]).joined,'held Menu cannot reconnect');
  replacement.buttons[9].pressed=false;
  solo.poll([replacement]);
  replacement.buttons[9].pressed=true;
  assert.ok(solo.poll([replacement]).joined);
  assert.equal(solo.waiting,-1);
  assert.ok(!solo.poll([replacement]).menu,'rejoin must not immediately pause');
  replacement.buttons[9].pressed=false;
  Object.assign(pad,replacement);
  assert.deepEqual(soloInput(bindings.ShiftLeft,'left'),{...localBrake,padIndex:pad.index});
  assert.deepEqual(soloInput('boost','right'),{steering:-1,brake:false,boost:true,padIndex:pad.index});
  pad.buttons[0].pressed=true;
  assert.ok(soloInput().brake,'reconnected pad still uses its seat profile');
}

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const config={driver:'lola',secondDriver:'lola',seed:42};
for (const mode of ['timeTrial','grandPrix']) assert.throws(()=>engine.start({...config,mode}));
assert.throws(()=>engine.start({...config,secondDriver:'missing'}));
engine.start(config);
for(let i=0;i<12;i++) engine.step(.25);
const test=engine.step(.25,keyboard);
const [p1,p2]=test.racers;
assert.ok(p1.heading>0 && p2.heading<0);
assert.ok(p2.boost<1 && p1.boost===1);
assert.ok((p2.events&1) && !(p1.events&1));
assert.ok(Number.isFinite(p2.tires.volume) && Number.isFinite(p2.tires.cutoff));
assert.deepEqual(test.racerIDs.slice(0,2),['lola','lola-p2']);
assert.deepEqual(test.driverIDs.slice(0,2),['lola','lola']);
assert.deepEqual(test.racers.map(r=>r.playerIndex),[0,1,null,null]);

assert.throws(()=>engine.start({mode:'sprint'}));
engine.start({...config,mode:'sprint',track:'garage-workshop'});
const lanes=()=>engine.step(0).racers.map(r=>[r.x,r.y]);
const grid=lanes();
const totals={lola:0,'lola-p2':0};
for (const heat of [1,2]) {
  assert.deepEqual(lanes(),heat===1 ? grid : grid.toReversed());
  let s;
  for (let i=0;i<80;i++) {
    s=engine.step(.25,{},1.65,true,true);
    if (s.phase==='roundOver' || s.phase==='finished') break;
  }
  assert.equal(s.phase,heat===1?'roundOver':'finished');
  assert.equal(s.track,'breakfast');
  assert.deepEqual(s.racerIDs,Object.keys(totals));
  assert.equal(s.totalCheckpoints,1);
  assert.deepEqual(s.racers.map(r=>r.gates),[1,1]);
  for (const result of s.results) totals[result.id]+=result.finishTime;
  assert.deepEqual(s.sprintTotals,totals);
  if (heat===2) assert.equal(s.winnerID,totals.lola<totals['lola-p2']?'lola':'lola-p2');
  engine.nextRound();
}
assert.deepEqual(lanes(),grid);
assert.deepEqual(engine.step(0).sprintTotals,{});

// Deliberately separate two cars. Two copies of the same demo driver can
// follow nearly identical lines throughout a cup without needing extra zoom.
engine.start({driver:'lola',secondDriver:'malia',track:'garage-workshop',seed:42});
let expanded=false;
for (let i=0;i<80;i++) {
  const state=engine.step(.25,{boost:true,second:{brake:true}},1.65,true);
  expanded ||= state.camera.height>8.4;
  for (const car of state.racers.slice(0,2)) {
    assert.ok(Math.abs(car.x/100-state.camera.x)<state.camera.height*1.65/2);
    assert.ok(Math.abs(car.y/100+state.camera.z)<state.camera.height/2);
  }
}
assert.ok(expanded,'duel camera expands');
function finishRound(hz=4) {
  const finishes=new Map();
  let finishBanner;
  for(let i=0;i<180*hz;i++) {
    const state=engine.step(1/hz,{},1.65,true,true);
    if (state.duel) {
      if (state.phase==='finishing') finishBanner=finishWatch(state,'fr');
      const humans=state.racers.slice(0,2);
      if (humans.every(r=>!r.finished)) for (const car of humans) {
        assert.ok(Math.abs(car.x/100-state.camera.x)<state.camera.height*1.65/2);
        assert.ok(Math.abs(car.y/100+state.camera.z)<state.camera.height/2);
      }
      // After the first player finishes, the shared stopwatch belongs
      // only to the other player. Ignore the remaining AI grace period.
      if (humans.some(r=>r.finished)) {
        const active=humans.some(r=>!r.finished && !r.eliminated);
        assert.equal(pauseClock(state,'fr')?.time,active ? timeText(state.roundTime,2) : undefined);
      }
      for (const car of humans) if (car.finished) {
        const result=state.results.find(r=>r.id===car.id);
        assert.equal(result.rank,car.rank);
        assert.equal(driverFinish(state,car,'fr').time,timeText(result.finishTime,2));
        if (!finishes.has(car.id)) finishes.set(car.id,result);
        assert.deepEqual(finishes.get(car.id),result);
      }
    }
    if (state.phase==='roundOver'||state.phase==='finished') {
      if (state.duel) {
        assert.equal(finishes.size,2);
        const [p1,p2]=state.racerIDs.slice(0,2).map(id=>finishes.get(id));
        const gap=duelGap(state,'fr');
        assert.equal(finishBanner.badge,gap.order+' · '+gap.amount);
        assert.equal(finishBanner.spoken,gap.spoken);
        assert.equal(finishWatch(state,'fr'),null,'only the podium reads the result now');
        assert.equal(gap.order,p1.rank<p2.rank?'J1 devant J2':'J2 devant J1');
        assert.match(gap.spoken,/^Duel\. Joueur [12] devant Joueur [12]/);
      } else assert.equal(duelGap(state,'fr'),null);
      return state;
    }
  }
  assert.fail('Round timeout');
}
for(const mode of ['houseCup','promenadeCup']) {
  engine.start({...config,mode});
  for(const [index,track] of engine.catalog.cups[mode].entries()) {
    const state=finishRound();
    assert.equal(state.track,track);
    if (index===2) {
      assert.equal(state.phase,'finished');
      assert.equal(state.cupResume,undefined);
      assert.equal(state.winnerID,state.standings[0].id);
      break;
    }
    engine.nextRound();
    const direct=engine.step(0);
    assert.throws(()=>engine.start({resume:'bad JSON'}));
    const corrupt=JSON.parse(state.cupResume);
    corrupt.scores.lola+=1;
    assert.throws(()=>engine.start({resume:JSON.stringify(corrupt)}));
    engine.start({resume:state.cupResume});
    const resumed=engine.step(0);
    assert.deepEqual(resumed,direct,'restored grid matches direct advance');
    assert.deepEqual(resumed.scores,state.scores,'no extra points');
    assert.equal(resumed.round,index+2);
  }
}
for (const chapter of engine.catalog.grandPrix) {
  engine.start({mode:'grandPrix',track:chapter.trackID,seed:42});
  const result=finishRound();
  assert.ok(!result.duel && result.mode==='grandPrix');
  assert.equal(result.grandPrixStatus.trackID,chapter.trackID);
  assert.equal(result.rivalFinish.driverID,result.driverIDs[1]);
  assert.ok(result.rivalFinish.quote.length>0);
  assert.ok(result.grandPrixStatus.earned.every(id=>chapter.objectives.some(goal=>goal.id===id)));
}
console.log('Controller ownership, independent inputs, finish ranks, shared camera, six duel stages, cup recovery and all Grand Prix chapters passed.');
