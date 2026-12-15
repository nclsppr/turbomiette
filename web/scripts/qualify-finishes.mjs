// Reproduce the 960 audit configurations without a renderer or a network.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createEngine } from '../src/engine.js';

const wasm = await readFile(new URL('../public/runtime/race.wasm', import.meta.url));
const engine = await createEngine(wasm);
// Observe the three rival pairs at 10 Hz during the existing podium audit.
function packReport() {
  const pairs = [[1, 2], [1, 3], [2, 3]].map(([i, j]) => ({ i, j, leader: 0, alongside: false, tow: 0 }));
  const counts = { samples: 0, queue: 0, train: 0, parallel: 0, passes: 0, falls: 0, playerFalls: 0 };
  const falling = [false, false, false, false];
  function observe({ racers, roundTime }) {
    racers.forEach((car, i) => {
      if (car.falling && !falling[i]) {
        counts[i === 0 ? 'playerFalls' : 'falls']++;
        console.log('Fall', car.id, 'at', Math.round(car.x), Math.round(car.y), 'after', roundTime.toFixed(1), 's');
      }
      falling[i] = car.falling;
    });
    if (roundTime < 4 || racers[0].finished) return;
    counts.samples++;
    let close = 0, abreast = false;
    for (const pair of pairs) {
      const a = racers[pair.i], b = racers[pair.j];
      const gap = a.progress - b.progress;
      if (a.finished || b.finished || a.recovery || b.recovery || a.falling || b.falling ||
          a.missedCheckpoint || b.missedCheckpoint || Math.abs(gap) > 240) {
        pair.leader = pair.tow = 0;
        pair.alongside = false;
        continue;
      }
      const dx = a.x - b.x, dy = a.y - b.y;
      const axis = gap > 0 ? a.heading : b.heading;
      const side = Math.abs(dy * Math.cos(axis) - dx * Math.sin(axis));
      const forward = Math.abs(dx * Math.cos(axis) + dy * Math.sin(axis));
      const moving = a.speed > 120 && b.speed > 120 &&
        Math.cos(a.heading - b.heading) > .9 && Math.abs(a.height - b.height) < .4;
      // A body is about 60 long and 36 wide. Require ten consecutive
      // samples within three lengths, excluding brief approaches.
      const following = moving && side < 24 && forward >= 45 && forward <= 180 && Math.abs(gap) <= 180;
      pair.tow = following ? pair.tow + 1 : 0;
      if (pair.tow >= 10) close++;
      if (moving && forward < 35 && side >= 34 && side < 105) {
        abreast = pair.alongside = true;
      }
      // Require a full length ahead, a side-by-side moment and a full length behind.
      if (Math.abs(gap) >= 60) {
        if (pair.alongside && pair.leader === -Math.sign(gap)) counts.passes++;
        pair.leader = Math.sign(gap);
        pair.alongside = false;
      }
    }
    if (close) counts.queue++;
    if (close >= 2) counts.train++;
    if (abreast) counts.parallel++;
  }
  return { counts, observe };
}

function finish(config, hz, pack) {
  engine.start(config);
  let official;
  for (let frame = 0; frame < hz * 180; frame++) {
    const s = engine.step(1 / hz, {}, 1.65, true, true);
    if (pack && frame % 6 === 0 && s.phase === 'racing') pack.observe(s);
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
        const pack = packReport();
        const results = finish(config, 60, pack);
        assert.deepEqual(results, finish(config, 4), JSON.stringify(config));
        const {rank, finishTime} = results.find(result => result.id === driver);
        const dnf = results.filter(result => result.isDNF).length;
        verified.push({ ...config, rank, finishTime, dnf, ...pack.counts });
      }
    }
  }
  for (const d of ['picnic', 'spicy']) {
    const group = verified.filter(r => r.track === track && r.difficulty === d);
    const totals = { track, d, wins: group.filter(r => r.rank === 1).length };
    for (const key of ['dnf', ...Object.keys(packReport().counts)]) {
      totals[key] = group.reduce((sum, r) => sum + r[key], 0);
    }
    console.log('PACK', JSON.stringify(totals));
    assert.ok(totals.passes > 0, `No completed pass between rivals on ${track} (${d})`);
  }
  console.log(track, '·', verified.length, 'configurations verified so far');
}
assert.equal(verified.length, 960);
// On the original 480 easy grids the pack spent 54% of the time in line
// and completed 331 passes. Require both separation and real overtakes.
const easy = verified.filter(r => r.difficulty === 'picnic');
const total = key => easy.reduce((sum, r) => sum + r[key], 0);
assert.ok(total('queue') < total('samples') / 2, 'Rivals should spend less than half the race in line');
assert.ok(total('passes') >= easy.length, 'Average at least one full rival pass per easy race');
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify({rates:[60,4], verified}) + '\n');
console.log(verified.length, 'stable ranks from finish to podium at 60 and 4 Hz');
