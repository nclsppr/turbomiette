import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createEngine} from '../src/engine.js';
import {progressBook} from '../src/progress-book.js';
import {exportProfiles, importProfiles, sealProfiles, openProfiles} from '../src/profile-transfer.js';
import {parseFriendGhost,maxGhostSize} from '../src/friend-ghost.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const {catalog,validResume}=engine;
const key='turbo-miette.progress.v1';
const items=new Map();
let denied;
const storage={
  getItem:k=>items.get(k), removeItem:k=>items.delete(k),
  setItem(k,v) { if (denied===k) throw Error('Quota exhausted'); items.set(k,v); }
};
const book=progressBook(catalog.grandPrix,storage);
function finish() {
  for (let i=0;i<1200;i++) {
    const s=engine.step(.25,{},1.65,true,true);
    if (['finished','roundOver'].includes(s.phase)) return s;
  }
  assert.fail('No podium within five minutes');
}

const trial={mode:'timeTrial',track:'garage-workshop',driver:'rita',difficulty:'spicy',seed:42};
engine.start(trial);
const first=finish();
const shared=parseFriendGhost(engine.lastTrialJSON(),catalog);
assert.equal(shared.ms,first.trial.splitsMs.at(-1));
assert.equal(shared.key,engine.ghostKey(trial.track,trial.driver,trial.difficulty));
engine.start({...trial,ghost:shared.raw});
const start=engine.step(0);
assert.equal(start.referenceTime,first.results[0].finishTime);
for(let i=0;i<30;i++) engine.step(.25,{brake:true});
assert.ok(engine.step(.25).ghost);
const second=finish();
assert.equal(second.improvedRecord,false);
assert.ok(parseFriendGhost(engine.lastTrialJSON(),catalog).ms>shared.ms,'share my slower run, never my friend’s');
const pristine=book.snapshot();
book.podium({id:'friend',owner:1},{...second,friendChallenge:true});
assert.equal(book.snapshot(),pristine);
assert.equal(parseFriendGhost('x'.repeat(maxGhostSize+1),catalog),null);
for(const corrupt of [
  g=>g.key=g.key.replace('.v4.','.v3.'), g=>g.identity='unexpected',
  g=>g.frames[1].time=0, g=>g.frames[1].pose.position.x=1e40,
  g=>g.frames[1].pose.position.extra='unexpected', g=>g.frames[0].recovery=-1,
  g=>g.splits[2]=0, g=>g.finishTime=0
]) {
  const damaged=JSON.parse(shared.raw);corrupt(damaged);
  assert.equal(parseFriendGhost(JSON.stringify(damaged),catalog),null);
}
const before=book.snapshot();
const season={owner:1,id:'season-test'};
engine.start({mode:'season',seed:42});
for (const stage of catalog.season.stages) {
  const state=finish();
  assert.equal(state.seasonStatus.stageID,stage.id);
  book.podium(season,{...state,winnerID:state.racerIDs[0]});
  if (state.phase!=='finished') engine.nextRound();
}
assert.deepEqual(book.player(1).stages,catalog.season.stages.map(s=>s.id));
assert.deepEqual(book.player(1).seasons,[catalog.season.id]);
assert.deepEqual(book.player(1).champions,[catalog.season.id]);
engine.start({mode:'special',specialStageID:catalog.season.stages[0].id,seed:42});
book.podium({owner:0,id:'solo'},finish());
assert.equal(book.player(0).stages.length,1);
assert.deepEqual(book.player(0).seasons,[]);
engine.start({mode:'grandPrix',track:'unicorn-bedroom',driver:'prune',seed:42});
book.podium({owner:0,id:'papi'},finish());
assert.deepEqual(book.player(0).rivals,['papi']);
for (const owner of [0,1]) {
  engine.start({mode:'houseCup',driver:'lola',secondDriver:'lola',seed:42});
  book.podium({owner,duel:true,id:'private-session-'+owner,previous:null},finish());
}
const raw=exportProfiles(book,catalog,validResume);
assert.deepEqual(JSON.parse(raw).players[0].rivals,['papi']);
const legacy=JSON.parse(raw);
for (const player of legacy.players) delete player.rivals;
const restored=JSON.parse(importProfiles(JSON.stringify(legacy),catalog,validResume));
assert.deepEqual(restored.players[0].rivals,[]);
assert.deepEqual(restored.players[0].medals,book.player(0).medals);
assert.doesNotMatch(raw,/private-session|season-test|receipts|identity|ticket/);
const sealed=await sealProfiles(raw);
assert.equal(await openProfiles(sealed.code,sealed.payload),raw);
const other=await sealProfiles(raw);
assert.notEqual(sealed.address,other.address);
await assert.rejects(openProfiles(other.code,sealed.payload));
await assert.rejects(openProfiles(sealed.code,(sealed.payload[0]==='a'?'b':'a')+sealed.payload.slice(1)));
for (const corrupt of [
  data=>data.players.pop(),data=>data.players[1].identity='unexpected',data=>data.players[0].cups=-2,
  data=>data.players[0].medals.push('unknown'),data=>data.players[0].stages.push('unknown'),
  data=>data.players[0].rivals.push('unknown'),data=>data.players[0].rivals.push('papi'),
  data=>data.players[0].series.houseCup=data.players[0].series.houseCup.replace('"lola":4','"lola":999').replace('"rules":1','"rules":3')
]) {
  const bad=JSON.parse(raw); corrupt(bad);
  assert.throws(()=>importProfiles(JSON.stringify(bad),catalog,validResume));
}
const recovered=importProfiles(raw,catalog,validResume);
const current=book.snapshot();
assert.equal(book.replace(recovered,before),false,'a different tab advanced');
for (denied of [key+'.before-transfer',key]) {
  assert.equal(book.replace(recovered,current),false);
  assert.equal(book.snapshot(),current);
}
denied=null;
assert.ok(book.replace(recovered,current));
assert.equal(exportProfiles(book,catalog,validResume),raw);
assert.equal(book.undoSnapshot(),current);
assert.ok(book.replace(book.undoSnapshot(),book.snapshot()));
assert.equal(book.snapshot(),current);
console.log('Friend ghost and slower return run, seasons, J1/J2 cup validation, authenticated encryption, quota and local rollback passed.');
