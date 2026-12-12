import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';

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

// Prune's garage race also exercises the AI grace period and an unranked DNF.
for (const config of [{driver:'lola',secondDriver:'lola',seed:42},{track:'garage-workshop',driver:'prune',seed:1}]) {
  engine.start(config);
  let state = engine.step(0);
  for (let i=0;i<720 && state.phase!=='roundOver';i++) {
    state = engine.step(.25,{},1.65,true,true);
    checkRanks(state);
  }
  assert.equal(state.phase,'roundOver');
  if (config.driver==='prune') assert.ok(state.results.some(r => r.isDNF));
}
console.log('Duel grid and rolling ties, first finish to podium and unranked DNF OK');
