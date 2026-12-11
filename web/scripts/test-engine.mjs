import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../src/engine.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const native = spawnSync(process.env.NATIVE_SWIFT || 'swift', ['run', '-j', '2', '--package-path', root, '-c', 'release', 'RaceBridge', '--replay'], { encoding: 'utf8' });
assert.equal(native.status, 0, native.stderr);
const references = native.stdout.trim().split('\n').map(line => JSON.parse(line));
assert.equal(references.length, 3);
const engine = await createEngine(await readFile(new URL('../public/runtime/race.wasm', import.meta.url)));
assert.equal(engine.catalog.drivers.length, 8);
assert.equal(engine.catalog.tracks.length, 3);
for (const reference of references) {
  const track = engine.catalog.tracks[reference.track].id;
  engine.start({ track, driver: 'lola', seed: 42 });
  const samples = [];
  let state;
  for (let tick = 1; tick <= 90000; tick++) {
    state = engine.step(1 / 60, {}, 1.65, true, true);
    if ([200, 300, 450].includes(tick)) {
      const player = state.racers[0];
      samples.push([player.x, player.y, player.heading, player.laps, player.gates]);
    }
    if (state.phase === 'roundOver' || state.phase === 'finished') break;
  }
  for (let i = 0; i < samples.length; i++) {
    samples[i].forEach((value, j) => assert.ok(Math.abs(value - reference.timeline[i][j]) < 0.001, track + ' early trajectory'));
  }
  assert.equal(state.results.length, 4, track + ' results');
  assert.deepEqual(state.results.map(r => [r.id, r.rank, r.isDNF]), reference.results.map(r => [r.id, r.rank ?? null, r.isDNF]));
  for (const [i, racer] of state.results.entries()) {
    if (racer.finishTime !== null) assert.ok(Math.abs(racer.finishTime - reference.results[i].finishTime) <= 1 / 60, track + ' finish time');
  }
  console.log(track + ' · native/WASM trajectory and three-lap ranking matched');
}

function finishRound() {
  let state;
  for (let tick = 0; tick < 90000; tick++) {
    state = engine.step(1 / 60, {}, 1.65, true, true);
    if (state.phase === 'roundOver' || state.phase === 'finished') return state;
  }
  throw new Error('The autopilot did not finish its race.');
}

engine.start({ mode: 'houseCup', driver: 'malia', seed: 42 });
let entrants;
const points = new Map();
for (const [index, track] of engine.catalog.tracks.entries()) {
  const state = finishRound();
  assert.equal(state.track, track.id);
  if (!entrants) entrants = state.racerIDs;
  assert.deepEqual(state.racerIDs, entrants);
  for (const result of state.results) {
    points.set(result.id, (points.get(result.id) ?? 0) + (result.isDNF ? 0 : 5 - result.rank));
  }
  assert.deepEqual(state.scores, Object.fromEntries(points));
  if (index < 2) { assert.equal(state.phase, 'roundOver'); engine.nextRound(); }
  else { assert.equal(state.phase, 'finished'); assert.equal(state.winnerID, state.standings[0].id); }
}
console.log('Coupe de la maison · roster, scoring and final winner verified on all three circuits');

const trial = {track:'breakfast', driver:'lola', difficulty:'picnic', mode:'timeTrial', seed:42};
engine.start(trial);
let state = finishRound();
assert.equal(state.results.length, 1);
assert.equal(state.improvedRecord, true);
const ghost = engine.ghostJSON();
assert.equal(JSON.parse(ghost).key, engine.ghostKey(trial.track, trial.driver, trial.difficulty));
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
