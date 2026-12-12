import assert from 'node:assert/strict';
import { renderQuality } from '../src/render-quality.js';

function drive(options) {
  const q = renderQuality(options);
  q.startRace();
  let now = 0;
  const play = (seconds, hz, {actualHz = hz, visible = true} = {}) => {
    const changes = [];
    for (let i = 0; i < seconds * hz; i++) {
      const before = q.ratio;
      now += 1000 / actualHz;
      q.sample(1 / hz, now, visible);
      if (q.ratio !== before) changes.push(q.ratio);
    }
    return changes;
  };
  return {q, play};
}

// A temporary hitch cannot lower quality. Sustained load must give up pixel
// density before shadows. Recover the exact same steps under a stable rate.
const {q, play} = drive({deviceRatio:3, mobile:true});
assert.equal(q.ratio, 1.45);
assert.deepEqual(play(.5, 10), []);
play(2, 60);
const drops = play(9, 20);
assert.equal(drops.length, 4);
assert.equal(q.ratio, .8);
assert.equal(q.light, false);
play(2, 20);
assert.equal(q.light, true);
assert.deepEqual(play(5, 60), []);
assert.deepEqual(play(20, 60), [...drops.slice(0, -1).reverse(), 1.45]);
assert.equal(q.light, true);
play(13, 60);
assert.equal(q.light, true, 'no material or shadow reactivation during a race');
q.startRace();
assert.equal(q.light, false);
play(12, 20);
play(40, 60);
q.startRace();
assert.equal(q.light, true, 'a failed shadow trial must skip the next circuit');

const mobile = drive({deviceRatio:1});
mobile.play(10, 30);
assert.equal(mobile.q.ratio, .8);
assert.equal(mobile.q.light, false);
assert.deepEqual(mobile.play(10, 30), []);
assert.deepEqual(mobile.play(10, 60, {visible:false}), []);
assert.deepEqual(mobile.play(10, 60, {actualHz:20}), []);
assert.deepEqual(mobile.play(10, 60, {actualHz:1200}), []);
mobile.q.sample(0, 0, true);
assert.deepEqual(mobile.play(5, 120), []);
assert.deepEqual(mobile.play(2, 120), [.85]);
assert.deepEqual(mobile.play(3, 30), [.8]);
assert.deepEqual(mobile.play(30, 60), [], 'reject a failed resolution step for this race');
mobile.q.startRace();
assert.deepEqual(mobile.play(14, 60), [.85, 1]);

for (const [options, ceiling, light] of [
  [{deviceRatio:2}, 1.7, false],
  [{deviceRatio:1.25, mobile:true}, 1.25, false],
  [{deviceRatio:2, low:true}, 1, true],
  [{deviceRatio:3, software:true}, .6, true],
  [{deviceRatio:.5, low:true}, .5, true],
]) {
  const {q, play} = drive(options);
  assert.equal(q.ratio, ceiling);
  play(15, 15);
  assert.equal(q.ratio, Math.min(.8, ceiling));
  play(50, 60);
  q.startRace();
  assert.equal(q.ratio, ceiling);
  assert.equal(q.light, light);
}
console.log('Adaptive rendering, gradual recovery, profile limits and retry guards passed');
