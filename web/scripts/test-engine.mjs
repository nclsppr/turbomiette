import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { driverFinish } from '../src/race-finish.js';
import { makeRaceLap } from '../src/race-lap.js';
import { makeTurboGauge } from '../src/turbo-gauge.js';
import { createEngine, supportsDuel } from '../src/engine.js';
import { rulesFor } from '../src/online-records.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const native = spawnSync(process.env.NATIVE_SWIFT || 'swift', ['run', '-j', '2', '--package-path', root, '-c', 'release', 'RaceBridge', '--replay'], { encoding: 'utf8' });
assert.equal(native.status, 0, native.stderr);
const references = native.stdout.trim().split('\n').map(line => JSON.parse(line));
assert.equal(references.length, 6);
const engine = await createEngine(await readFile(new URL('../public/runtime/race.wasm', import.meta.url)));
assert.equal(engine.catalog.drivers.length, 8);
for (const {id} of engine.catalog.tracks) {
  assert.equal(engine.ghostKey(id, 'lola', 'picnic'), `turbo-miette.ghost.v${rulesFor(id)}.${id}.lola.picnic`);
}
engine.start({ seed: 42 });
assert.equal(engine.step(0).difficulty, 'picnic');
assert.equal(engine.ghostKey('breakfast', 'lola'), engine.ghostKey('breakfast', 'lola', 'picnic'));
assert.deepEqual(engine.catalog.modes.filter(supportsDuel).sort(), ['championship', 'freeLaps', 'houseCup', 'promenadeCup', 'sprint']);
for (const difficulty of ['espresso', 'spicy']) {
  engine.start({ difficulty, seed: 42 });
  assert.equal(engine.step(0).difficulty, 'spicy');
  assert.equal(engine.ghostKey('breakfast', 'lola', difficulty), 'turbo-miette.ghost.v3.breakfast.lola.spicy');
}
for (const difficulty of ['unknown', null]) {
  assert.throws(() => engine.start({ difficulty }));
  assert.throws(() => engine.ghostKey('breakfast', 'lola', difficulty));
}
assert.equal(engine.catalog.tracks.length, references.length);
// The demo knows the route. A new player only sees the arrow. Can they follow
// it over the kitchen ruler and through every gate without steering help?
for (const {id:track} of engine.catalog.tracks) {
  engine.start({track, seed:42});
  let car = engine.step(0).racers[0];
  for (let tick = 0; tick < 930 && !car.laps; tick++) {
    const angle = car.guideHeading - car.heading;
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
    const steering = Math.max(-1, Math.min(1, 2.3 * turn));
    car = engine.step(.1, {steering}).racers[0];
  }
  assert.equal(car.laps, 1, track + ' first lap following the arrow');
}

for (const reference of references) {
  const track = engine.catalog.tracks[reference.track].id;
  engine.start({ track, driver: 'lola', seed: 42 });
  const samples = [];
  const passages = reference.passages.map(() => []);
  const readings = [], badge = {dataset:{}};
  const showLap = makeRaceLap(badge,{set textContent(value) { readings.push(value); }});
  let state;
  for (let tick = 1; tick <= 90000; tick++) {
    state = engine.step(1 / 60, {}, 1.65, true, true);
    showLap(state,state.racers[0],'fr');
    if (state.racers[0].finished) {
      const expected = reference.results.find(r => r.id === state.racers[0].id);
      assert.equal(state.rank, expected.rank, track + ' official rank must hold through AI grace period');
    }
    for (const [i, racer] of state.racers.entries()) {
      const last = passages[i].at(-1);
      if (!last || last[1] !== racer.laps || last[2] !== racer.gates) {
        passages[i].push([tick, racer.laps, racer.gates]);
      }
    }
    if ([200, 300, 450].includes(tick)) {
      const player = state.racers[0];
      samples.push([player.x, player.y, player.heading, player.laps, player.gates]);
    }
    if (state.phase === 'roundOver' || state.phase === 'finished') break;
  }
  for (let i = 0; i < samples.length; i++) {
    samples[i].forEach((value, j) => assert.ok(Math.abs(value - reference.timeline[i][j]) < 0.001, track + ' early trajectory'));
  }
  assert.deepEqual(readings,['tour 1 sur 3','tour 2 sur 3','tour 3 sur 3, dernier tour',''],track+' lap changes');
  assert.equal(badge.dataset.final,'false',track+' final lap ends at the finish');
  assert.equal(state.results.length, 4, track + ' results');
  for (const [i, expected] of reference.passages.entries()) {
    assert.equal(passages[i].length, expected.length, track + ' number of gate passages');
    for (const [n, [tick, lap, gate]] of expected.entries()) {
      const [actualTick, actualLap, actualGate] = passages[i][n];
      assert.deepEqual([actualLap, actualGate], [lap, gate], track + ' gate order');
      assert.ok(Math.abs(actualTick - tick) <= 1, track + ' gate time');
    }
  }
  assert.deepEqual(state.results.map(r => [r.id, r.rank, r.isDNF]), reference.results.map(r => [r.id, r.rank ?? null, r.isDNF]));
  for (const [i, racer] of state.results.entries()) {
    if (racer.finishTime !== null) assert.ok(Math.abs(racer.finishTime - reference.results[i].finishTime) <= 1 / 60, track + ' finish time');
  }
  engine.start({ track, driver: 'lola', seed: 42 });
  assert.deepEqual(finishRound(.25).results, state.results, track + ' demo at 4 Hz vs 60 Hz');
  console.log(track + ' · native/WASM trajectory, every gate and three-lap ranking matched');
}

function finishRound(dt = 1 / 60) {
  let state;
  for (let tick = 0; tick < 90000; tick++) {
    state = engine.step(dt, {}, 1.65, true, true);
    if (state.phase === 'roundOver' || state.phase === 'finished') return state;
  }
  throw new Error('The autopilot did not finish its race.');
}

for (const [mode, itinerary] of Object.entries(engine.catalog.cups)) {
  assert.equal(itinerary.length, 3);
  engine.start({ mode, driver: 'malia', seed: 42 });
  let entrants;
  const points = new Map();
  for (const [index, id] of itinerary.entries()) {
    const track = engine.catalog.tracks.find(track => track.id === id);
    const state = finishRound();
    assert.equal(state.track, track.id);
    if (!entrants) entrants = state.racerIDs;
    assert.deepEqual(state.racerIDs, entrants);
    for (const result of state.results) {
      points.set(result.id, (points.get(result.id) ?? 0) + (result.isDNF ? 0 : 5 - result.rank));
      const medals = [track.id + '-gold', 'silver', 'bronze'];
      assert.equal(result.medal, result.isDNF ? undefined : medals[result.rank - 1], track.name + ' podium');
    }
    assert.deepEqual(state.scores, Object.fromEntries(points));
    if (index < itinerary.length - 1) { assert.equal(state.phase, 'roundOver'); engine.nextRound(); }
    else { assert.equal(state.phase, 'finished'); assert.equal(state.winnerID, state.standings[0].id); }
  }
  console.log(mode + ' · three stages, scoring and final winner verified');
}

for (const track of engine.catalog.tracks) {
  engine.start({track:track.id, driver:'lola', difficulty:'picnic', mode:'freeLaps', seed:3});
  const state = finishRound();
  assert.equal(state.mode, 'freeLaps');
  assert.equal(state.phase, 'finished');
  assert.equal(state.track, track.id);
  assert.equal(state.racers[0].laps, 3);
  assert.equal(state.racers.length, 4);
  assert.equal(state.results.length, 4);
  assert.equal(state.roundWinnerID, state.results[0].id);
  assert.equal(state.winnerID ?? null, null);
  assert.ok(Object.values(state.scores).every(points => points === 0));
  assert.equal(engine.ghostJSON(), null);
  engine.nextRound();
  const restart = engine.step(0);
  assert.equal(restart.phase, 'countdown');
  assert.equal(restart.track, track.id);
  assert.deepEqual(restart.racerIDs, state.racerIDs);
  assert.deepEqual(restart.results, []);
}
console.log('Tours libres · six circuits, three laps, independent finish and replay');

// Same steering as RaceModesTests. A full drift can earn 15 points, but
// the bedroom car has only 13 points of space left when it straightens.
for (const [track,seat,expected] of [['breakfast',1,15],['unicorn-bedroom',0,13]]) {
  engine.start({track,mode:'freeLaps',seed:3,driver:seat?'malia':'lola',secondDriver:seat?'lola':'malia'});
  const turn=seat?126:105;
  const classes=new Set(), title={classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}};
  const live={}, status={}, readings=[], cues=new Set();
  const meter={getAttribute:key=>meter[key],setAttribute(key,value){
    if(key==='aria-description') readings.push(value);
    meter[key]=value;
  }};
  const fields={meter,'.boost-title':title,'.boost-title + span':status,'.boost-reward':live,
    '.boost-track span':{style:{}},b:{}};
  const update=makeTurboGauge({
    querySelector:key=>fields[key],dataset:{},style:{setProperty(){}},
    classList:{toggle:(c,on)=>on?classes.add(c):classes.delete(c)}
  },seat);
  const feedback=(state,car)=>update(state,{boost:1,turboState:'unavailable',...car},'fr');
  let rewards=0;
  for(let frame=0;frame<turn+58;frame++) {
    const brake=frame>=turn && frame<turn+12;
    const input={steering:brake?(seat?1:-1):0,brake,boost:frame>=90 && frame<turn-3};
    const step=engine.step(1/30,seat?{second:input}:input,1.65,!!seat);
    const car=step.racers[seat];
    feedback({...step,input:seat?{second:input}:input,reduced:!!seat},car);
    if (car.driftChargeReady) {
      const prompt=brake?'Relâche le frein':'Redresse';
      assert.equal(status.textContent,prompt);
      assert.equal(readings.at(-1),prompt);
      assert.equal(meter['aria-valuetext'],Math.round(car.boost*100)+' %');
      assert.ok(!live.textContent,'no live announcement before the reward');
      cues.add(prompt);
    }
    assert.equal(step.racers[1-seat].driftGain,0);
    if (!(car.events&16)) {
      assert.equal(car.driftGain,0,'clear the previous frame');
      continue;
    }
    rewards++;
    assert.equal(Math.round(car.driftGain*100),expected);
    if (expected<15) assert.equal(car.boost,1);
    assert.equal(title.textContent,'+'+expected+' %');
    assert.equal(live.textContent,'J'+(seat+1)+' · DÉRAPAGE · TURBO +'+expected+' %');
    assert.equal(classes.has('earned'),!seat,'reduce motion suppresses the pulse only');
  }
  assert.equal(rewards,1);
  assert.deepEqual([...cues],['Relâche le frein','Redresse']);
  assert.equal(meter['aria-label'],'Réserve de turbo J'+(seat+1));
  assert.equal(title.textContent,'Turbo');
  assert.equal(live.textContent,'');
  assert.equal(classes.size,0);
  const held={phase:'racing',roundTime:1,input:{brake:true,second:{brake:true}}};
  feedback(held,{driftChargeReady:true});
  assert.equal(readings.at(-1),'Relâche le frein');
  const writes=readings.length;
  for (let i=0;i<60;i++) feedback(held,{driftChargeReady:true});
  assert.equal(readings.length,writes,'a held drift must not rewrite the spoken value every frame');
  for (const inactive of [{falling:true},{eliminated:true},{finished:true},{recovery:1}]) {
    feedback(held,{driftChargeReady:true,...inactive});
    assert.equal(readings.at(-1),'En attente');
    assert.equal(classes.size,0);
  }
  for (const mode of [{demo:true},{phase:'countdown'},{phase:'finishing'}]) {
    feedback({...held,...mode},{driftChargeReady:true});
    assert.equal(readings.at(-1),'En attente');
    assert.equal(classes.size,0);
  }
  // Two identical cars start abreast. Let one pull ahead, then tuck in behind it.
  engine.start({track:'sandbox-square',driver:'rita',secondDriver:'rita',seed:42});
  const drive=(dt,follower,leader={})=>engine.step(dt,seat?{...leader,second:follower}:{...follower,second:leader});
  for(let i=0;i<20;i++) drive(.25,{boost:i<16},{boost:i<19});
  for(const turn of [.65,.65,-.65,-.65]) drive(.15,{steering:seat?-turn:turn});
  const pack=drive(.15,{});
  assert.equal(pack.racers[1-seat].rechargeBonus,undefined);
  const following=pack.racers[seat];
  feedback(pack,following);
  assert.equal(status.textContent,'Aspiration ×2');
  // The slipstream can stop between two whole percentage points.
  const racing={phase:'racing',roundTime:2};
  feedback(racing,{...following,rechargeBonus:'bridge'});
  assert.equal(status.textContent,'Pont ×2');
  feedback(racing,{...following,rechargeBonus:'jump'});
  assert.equal(status.textContent,'Saut ×2');
  feedback(racing,{...following,rechargeBonus:undefined});
  assert.equal(status.textContent,'Prêt');
  feedback(racing,{...following,turboState:'release'});
  assert.equal(status.textContent,'Relâcher');
  feedback(racing,{...following,driftChargeReady:true});
  assert.equal(status.textContent,'Redresse');
  // Older cached Wasm sends a reward flag without an amount.
  feedback({phase:'racing',roundTime:3},{events:16});
  assert.equal(title.textContent,'+');
  feedback({phase:'countdown',roundTime:0},{events:16});
  assert.equal(title.textContent,'Turbo');
  assert.equal(live.textContent,'');
  feedback({phase:'racing',roundTime:2},{events:16,driftGain:.003});
  assert.equal(live.textContent,'DÉRAPAGE · TURBO moins de 1 %');
  feedback({phase:'racing',roundTime:2.1},{events:0,falling:true});
  assert.equal(title.textContent,'Turbo');
  assert.equal(classes.size,0);
}

const trial = {track:'breakfast', driver:'lola', difficulty:'picnic', mode:'timeTrial', seed:42};
engine.start(trial);
let state = finishRound();
assert.equal(state.results.length, 1);
assert.equal(state.results[0].medal, undefined, 'A time trial only awards a finishing time');
assert.equal(state.improvedRecord, true);
const ghost = engine.ghostJSON();
assert.ok(engine.validGhost(ghost, 12));
assert.equal(engine.validGhost(ghost, 11), false);
assert.equal(engine.validGhost('broken', 12), false);
const corrupt = JSON.parse(ghost);
corrupt.frames[2].time = corrupt.frames[1].time;
assert.equal(engine.validGhost(JSON.stringify(corrupt), 12), false);
assert.equal(JSON.parse(ghost).key, engine.ghostKey(trial.track, trial.driver, trial.difficulty));
assert.equal(state.trial.splitsMs.length,12);
assert.equal(state.trial.lapsMs.reduce((sum,t)=>sum+t,0),state.trial.splitsMs.at(-1));
const time = state.results[0].finishTime;
engine.start({...trial,ghost});
state = engine.step(4 / 120, {}, 1.65, true, true);
assert.equal(state.referenceTime, time);
state = finishRound();
assert.equal(state.improvedRecord, false);
assert.ok(Math.abs(state.checkpointDelta) < 1 / 60);
engine.start({...trial,driver:'rita',ghost});
assert.equal(engine.step(0).referenceTime ?? null, null);
console.log('Contre-la-montre · personal ghost, same-race delta and incompatible driver verified');

// The raw simulation clock can still be just below 66.20 on this frame.
// The last gate, the results and the shared run must use the same split.
engine.start({...trial,driver:'malia',track:'christmas-garden'});
const phases=new Set();
for(let tick=0;tick<1000;tick++){
  const frame=engine.step(.25,{},1.65,true,true);
  if(frame.phase!=='finishing' && frame.phase!=='finished') continue;
  phases.add(frame.phase);
  assert.equal(frame.trial.splitsMs.at(-1),66200);
  assert.equal(driverFinish(frame,frame.racers[0],'fr').time,'1:06.20');
  if(frame.phase==='finished'){
    assert.deepEqual(frame.trial.lapsMs,[22400,21900,21900]);
    assert.equal(frame.trial.bestLapIndex,1);
    break;
  }
}
assert.deepEqual([...phases],['finishing','finished']);
