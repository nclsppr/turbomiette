// Reproduce the 960 audit configurations without a renderer or a network.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createEngine } from '../src/engine.js';

const wasm = await readFile(new URL('../public/runtime/race.wasm', import.meta.url));
const engine = await createEngine(wasm);
function finish(config, hz) {
  engine.start(config);
  let official;
  for (let frame = 0; frame < hz * 180; frame++) {
    const s = engine.step(1 / hz, {}, 1.65, true, true);
    if (!s.racers[0].finished) continue;
    const result = s.results.find(r => r.id === config.driver);
    const label = JSON.stringify({ ...config, hz, frame });
    assert.ok(result?.rank, label);
    official ??= result;
    assert.equal(s.rank, official.rank, label);
    assert.equal(result.rank, official.rank, label);
    assert.equal(result.finishTime, official.finishTime, label);
    if (s.phase === 'roundOver' || s.phase === 'finished') return s.results;
  }
  assert.fail('Timed out: ' + JSON.stringify(config));
}

const verified = [];
for (const {id: track} of engine.catalog.tracks) {
  for (const {id: driver} of engine.catalog.drivers) {
    for (const difficulty of ['picnic', 'spicy']) {
      for (let seed = 1; seed <= 10; seed++) {
        const config = {track, driver, difficulty, seed};
        const results = finish(config, 60);
        assert.deepEqual(results, finish(config, 4), JSON.stringify(config));
        const {rank, finishTime} = results.find(result => result.id === driver);
        verified.push({...config, rank, finishTime, dnf:results.filter(result => result.isDNF).length});
      }
    }
  }
  console.log(track, '·', verified.length, 'configurations verified so far');
}
assert.equal(verified.length, 960);
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify({rates:[60,4], verified}) + '\n');
console.log(verified.length, 'stable ranks from finish to podium at 60 and 4 Hz');
