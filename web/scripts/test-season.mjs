import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createEngine} from '../src/engine.js';
import {raceLap} from '../src/race-lap.js';
import {progressBook} from '../src/progress-book.js';
import {cupRound} from '../src/cup-route.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const {season,grandPrix}=engine.catalog;
const store=new Map();
const open=()=>progressBook(grandPrix,{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)});
const ids=season.stages.map(stage=>stage.id);
assert.deepEqual(ids,['seau-express','grand-detour','etoile-polaire']);
assert.equal(new Set(season.stages.map(s=>s.signature)).size,3);
for (const mode of ['season','special']) assert.throws(()=>engine.start({mode,secondDriver:'rita'}));
assert.throws(()=>engine.start({mode:'special',specialStageID:'not-a-stage'}));
assert.throws(()=>engine.start({mode:'special',track:'breakfast',seed:42}));

function podium(stage,standalone,kit) {
  const laps=new Set();
  for(let i=0;i<1200;i++) {
    const s=engine.step(.25,{},1.65,true,true);
    const car=s.racers[0];
    const lap=raceLap(car.lap,s.laps,false,car.finished || car.eliminated,'fr');
    laps.add(lap.spoken);
    assert.equal(lap.final,car.laps===1 && !car.eliminated);
    if(!['roundOver','finished'].includes(s.phase))continue;
    assert.deepEqual([...laps],['tour 1 sur 2','tour 2 sur 2, dernier tour','']);
    assert.equal(s.seasonStatus.stageID,stage.id);
    assert.equal(s.seasonStatus.signature,stage.signature);
    assert.equal(s.seasonStatus.standalone,standalone);
    const round=cupRound(engine.catalog,s);
    if (standalone) assert.equal(round,undefined);
    else {
      assert.equal(round.label,'Manche '+s.round+'/3');
      assert.deepEqual([round.number,round.total],[s.round,ids.length]);
      assert.equal(round.next?.id,ids[s.round]);
      assert.equal(round.champion?.id,s.winnerID);
    }
    assert.equal(s.seasonTrack.checkpoints.length,3);
    assert.equal(s.seasonTrack.trackID,stage.trackID);
    assert.equal(s.laps,2);
    assert.equal(s.racers[0].bodyKit,kit);
    assert.ok(s.racers.slice(1).every(car=>!car.bodyKit));
    assert.ok(!s.cupResume && !s.duel);
    return s;
  }
  assert.fail('Season did not finish in time');
}
for(const stage of season.stages) {
  engine.start({mode:'special',specialStageID:stage.id,seed:42,bodyKit:'raid'});
  const single=podium(stage,true,'raid');
  assert.equal(single.phase,'finished');
  const retired={...single,results:single.results.map(r=>r.id===single.racerIDs[0]?{...r,rank:null,isDNF:true}:r)};
  open().podium({id:'retired-'+stage.id,owner:0},retired);
  assert.deepEqual(open().player(0).stages,[],'A DNF cannot unlock a body kit');
  open().podium({id:stage.id,owner:1},single);
}
assert.deepEqual(open().player(1).stages,ids);
assert.equal(open().player(1).cups,0);
assert.deepEqual(open().player(1).seasons,[]);
engine.start({mode:'season',driver:'lola',seed:42,bodyKit:'sprint'});
const session={id:'season-test',owner:0};
for(const [i,stage] of season.stages.entries()) {
  const state=podium(stage,false,'sprint');
  assert.equal(state.seasonStatus.index,i);
  assert.equal(state.seasonResults.length,i+1);
  assert.equal(state.phase,i===2?'finished':'roundOver');
  const before=open().snapshot();
  open().podium({...session,owner:2},state);
  open().podium(session,{...state,demo:true});
  assert.equal(open().snapshot(),before);
  open().podium(session,state);
  const once=open().snapshot();
  open().podium(session,state);
  assert.equal(open().snapshot(),once);
  const p=open().player(0);
  assert.deepEqual(p.stages,ids.slice(0,i+1));
  assert.deepEqual(p.seasons,i===2?[season.id]:[]);
  if(i<2)engine.nextRound();
  else {
    assert.equal(state.winnerID,'lola');
    assert.equal(p.cups,1);
    assert.deepEqual(p.champions,[season.id]);
  }
}
// The best time on Polar Star does not always win the series.
engine.start({mode:'season',driver:'lola',seed:2});
for (const stage of season.stages) {
  const s=podium(stage,false,undefined);
  if (s.phase==='roundOver') engine.nextRound();
  else {
    assert.equal(s.results[0].id,'papi');
    assert.equal(cupRound(engine.catalog,s).champion.driverID,'lola');
    assert.deepEqual(s.standings.slice(0,2).map(r=>r.points),[10,9]);
  }
}
console.log('Single stages, both season outcomes, next grids, kits, guest and champion verified.');
