// Reproduce the 960 audit configurations without a renderer or a network.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createEngine } from '../src/engine.js';

const wasm = await readFile(new URL('../public/runtime/race.wasm', import.meta.url));
const engine = await createEngine(wasm);
// Sample the same races used to check the podium. Ignore the grid and
// distinguish a sustained tow from a pass completed alongside another car.
function packReport() {
  const following = [0,0,0];
  const pairs = [[1,2],[1,3],[2,3]].map(([i,j])=>({i,j,leader:0,alongside:false}));
  let samples=0, queue=0, train=0, parallel=0, passes=0, falls=0, playerFalls=0;
  let previousFalls=0;
  return {
    observe({racers,roundTime}) {
      const current=racers.reduce((mask,r,i)=>r.falling ? mask | (1<<i) : mask,0);
      for(let i=0;i<4;i++) if((current & ~previousFalls) & (1<<i)) {
        if(i===0) playerFalls++; else falls++;
      }
      previousFalls=current;
      if(roundTime<4 || racers[0].finished) return;
      samples++;
      let close=0, abreast=false;
      pairs.forEach((pair,k)=>{
        const a=racers[pair.i], b=racers[pair.j];
        const gap=a.progress-b.progress;
        if(a.finished || b.finished || a.recovery || b.recovery || a.falling || b.falling ||
           a.missedCheckpoint || b.missedCheckpoint || Math.abs(gap)>240) {
          pair.leader=0;
          pair.alongside=false;
          following[k]=0;
          return;
        }
        const dx=a.x-b.x, dy=a.y-b.y;
        const axis=gap>0 ? a.heading : b.heading;
        const side=Math.abs(dy*Math.cos(axis)-dx*Math.sin(axis));
        const forward=Math.abs(dx*Math.cos(axis)+dy*Math.sin(axis));
        const moving=a.speed>120 && b.speed>120 && Math.cos(a.heading-b.heading)>.9 && Math.abs(a.height-b.height)<.4;
        // A body is about 60 long and 36 wide. At 10 Hz a full second
        // inside three lengths counts as a queue, not a brief approach.
        const tail=moving && side<24 && forward>=45 && forward<=180 && Math.abs(gap)<=180;
        following[k]=tail ? following[k]+1 : 0;
        if(following[k]>=10) close++;
        if(moving && forward<35 && side>=34 && side<105) {
          abreast=true;
          pair.alongside=true;
        }
        if(Math.abs(gap)>=60) {
          if(pair.alongside && pair.leader===-Math.sign(gap)) passes++;
          pair.leader=Math.sign(gap);
          pair.alongside=false;
        }
      });
      if(close) queue++;
      if(close>=2) train++;
      if(abreast) parallel++;
    },
    result:()=>({samples,queue,train,parallel,passes,falls,playerFalls})
  };
}
function finish(config, hz, pack) {
  engine.start(config);
  let official;
  for (let frame = 0; frame < hz * 180; frame++) {
    const s = engine.step(1 / hz, {}, 1.65, true, true);
    if(pack && frame%6===0 && s.phase==='racing') pack.observe(s);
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
        const pack=packReport();
        const results = finish(config, 60, pack);
        assert.deepEqual(results, finish(config, 4), JSON.stringify(config));
        const {rank, finishTime} = results.find(result => result.id === driver);
        verified.push({...config, rank, finishTime,...pack.result(), dnf:results.filter(result => result.isDNF).length});
      }
    }
  }
  for(const d of ['picnic','spicy']) {
    const group=verified.filter(r=>r.track===track && r.difficulty===d);
    const sum=k=>group.reduce((n,r)=>n+r[k],0);
    console.log("PACK",JSON.stringify({track,d,samples:sum('samples'),queue:sum('queue'),train:sum('train'),parallel:sum('parallel'),passes:sum('passes'),falls:sum('falls'),playerFalls:sum('playerFalls'),dnf:sum('dnf'),wins:group.filter(r=>r.rank===1).length}));
  }
  console.log(track, '·', verified.length, 'configurations verified so far');
}
assert.equal(verified.length, 960);
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify({rates:[60,4], verified}) + '\n');
console.log(verified.length, 'stable ranks from finish to podium at 60 and 4 Hz');
