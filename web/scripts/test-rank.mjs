import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {duelGap,finishWatch} from '../src/race-finish.js';

const engine = await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
function checkRanks(state) {
  const active = state.racers.filter(r => !r.finished && !r.eliminated);
  active.sort((a,b) => b.progress - a.progress || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const classified = state.results.filter(r => !r.isDNF).length;
  for (const [i,car] of active.entries()) assert.equal(car.rank, classified + i + 1, car.id);
  for (const result of state.results) {
    const car = state.racers.find(r => r.id === result.id);
    assert.equal(car.rank, result.isDNF ? null : result.rank, car.id);
  }
  assert.equal(state.rank, state.racers[0].rank);
  const watch=finishWatch(state,'fr');
  const first=state.results.find(r=>!r.isDNF && state.racers.some(c=>c.id===r.id && c.playerIndex!=null));
  if (!first || !['racing','finishing'].includes(state.phase)) return assert.equal(watch,null);
  assert.equal(state.racers[watch.seat].id,first.id,'first human keeps the banner');
  if (state.phase==='finishing' && state.duel) {
    const gap=duelGap(state,'fr');
    assert.equal(watch.badge,gap.order+' · '+gap.amount);
    assert.equal(watch.spoken,gap.spoken);
    return;
  }
  const human=active.find(r=>r.playerIndex!=null);
  const subject=human ? 'J'+(human.playerIndex+1) : active.length+(active.length===1?' pilote':' pilotes');
  assert.equal(watch.badge,active.length ? subject+' en piste' : 'Course terminée');
}

for (const {id:track} of engine.catalog.tracks) {
  for (const {id:driver} of engine.catalog.drivers) {
    for (const {id:secondDriver} of engine.catalog.drivers) {
      engine.start({track,driver,secondDriver,seed:42});
      const grid = engine.step(0);
      assert.ok(grid.duel && grid.racers.every(r => r.progress === 0));
      assert.deepEqual(grid.racers.map(r=>r.rank).sort(),[1,2,3,4]);
      checkRanks(grid);
    }
  }
}

// Identical inputs can keep both copies of Lola exactly level after the lights.
engine.start({driver:'lola',secondDriver:'lola',seed:42});
let duel;
for (let i=0;i<13;i++) duel = engine.step(.25,{brake:true,second:{brake:true}});
assert.equal(duel.phase, 'racing');
const [one,two] = duel.racers;
assert.ok(one.progress > 0 && one.progress === two.progress);
assert.ok(one.rank < two.rank);
checkRanks(duel);

const seen = new Set();
function checkRace(config) {
  engine.start(config);
  let state = engine.step(0);
  for (let i=0;i<720 && state.phase!=='roundOver';i++) {
    state = engine.step(.25,{},1.65,true,true);
    checkRanks(state);
    const watch=finishWatch(state,'fr');
    if (watch) seen.add(state.phase==='finishing' && state.duel ? 'duel gap' : watch.badge);
  }
  assert.equal(state.phase,'roundOver');
  return state;
}
for (const seed of [42, 1]) checkRace({ driver: 'lola', secondDriver: 'lola', seed });

checkRace({ track: 'forest-picnic', driver: 'papi', secondDriver: 'malia', difficulty: 'espresso', seed: 7 });

// Test the exact comparison directly. Changing opponents can move the two
// people off the podium, but the banner must still ignore the winning AI.
const racerIDs = ['papi', 'malia', 'rita', 'bob'];
const racers = [3, 2, 1, 4].map((rank, i) => ({
  id: racerIDs[i], playerIndex: i < 2 ? i : null, rank, finished: true
}));
const results = racers.map(({ id, rank }) => ({ id, rank, finishTime: 50 + rank / 2 }))
  .sort((a, b) => a.rank - b.rank);
const podium = { phase: 'finishing', duel: true, rank: 3, racerIDs, racers, results };
checkRanks(podium);
assert.equal(finishWatch(podium, 'fr').badge, 'J2 devant J1 · 0,50 s');

const grids = Array.from({ length: 10 }, (_, i) => i + 1);
assert.ok(grids.some(seed => {
  const race = checkRace({ track: 'garage-workshop', driver: 'prune', seed });
  return race.results.some(r => r.isDNF);
}), 'A rival misses the grace period and remains unranked');
assert.deepEqual(seen,new Set(['J1 en piste','J2 en piste','3 pilotes en piste','2 pilotes en piste','1 pilote en piste','Course terminée','duel gap']));
console.log('Duel grid and rolling ties, both finish orders, remaining racers, podium and unranked DNF OK');
