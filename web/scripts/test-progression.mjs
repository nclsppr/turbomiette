import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {progressBook, titleOf, decodeGrid, cupNames} from '../src/progress-book.js';
import {parseChallenge} from '../src/time-challenge.js';
import {createEngine} from '../src/engine.js';
import {championshipTarget,championshipWins,cupRound} from '../src/cup-route.js';

assert.deepEqual([0,1,2,3].map(n=>championshipWins(n,'fr')),[
  '0 manche gagnée sur 3','1 manche gagnée sur 3','2 manches gagnées sur 3','3 manches gagnées sur 3'
]);
assert.deepEqual([0,1,2,3].map(n=>championshipWins(n,'en')),[
  '0 rounds won out of 3','1 round won out of 3','2 rounds won out of 3','3 rounds won out of 3'
]);

const bytes=await readFile(new URL('../public/runtime/race.wasm',import.meta.url));
const engine=await createEngine(bytes), resumed=await createEngine(bytes);
const chapters=engine.catalog.grandPrix;
const key='turbo-miette.progress.v1';
assert.equal(chapters.length,6);
assert.equal(new Set(chapters.flatMap(c=>c.objectives.map(o=>o.id))).size,18);
const entries=new Map();
const storage={getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)};
const open=()=>progressBook(chapters,storage);
let book=open();

function finish(game) {
  for (let i=0;i<1200;i++) {
    const s=game.step(.25,{},1.65,true,true);
    if (['finished','roundOver'].includes(s.phase)) return s;
  }
  assert.fail('No podium within five minutes');
}
for (const mode of Object.keys(cupNames)) {
  const session={id:mode,owner:0,duel:true,previous:null};
  engine.start({driver:'rita',secondDriver:'rita',mode,seed:42,difficulty:'spicy'});
  let s=finish(engine);
  const old=structuredClone(session);
  assert.equal(s.racerIDs[1],'rita-p2');
  while (true) {
    const round=cupRound(engine.catalog,s);
    if (mode==='championship') {
      const lead=s.standings[0].points;
      if (s.phase==='finished') {
        assert.equal(lead,championshipTarget);
        assert.equal(round.champion.id,s.standings[0].id);
        assert.equal(round.champion.id,s.winnerID);
        assert.ok(s.round>championshipTarget,'the trophy requires three wins, even after round three');
      } else {
        assert.ok(lead<championshipTarget);
        assert.equal(round,undefined);
      }
      for (const {id,points} of s.standings) assert.equal(s.scores[id],points);
    } else {
      assert.equal(round.label,'Manche '+s.round+'/3');
      assert.deepEqual([round.number,round.total],[s.round,engine.catalog.cups[mode].length]);
      assert.equal(round.champion?.id,s.winnerID);
    }
    const before=[book.player(0).cups,book.player(1).cups];
    book.podium(session,s);
    const saved=entries.get(key);
    book=open();
    book.podium(session,s);
    assert.equal(entries.get(key),saved,'duplicate receipt');
    const entry=book.player(0).series[mode];
    if (s.phase==='finished') {
      assert.equal(round?.next,undefined);
      assert.equal(entry,undefined);
      for(const i of [0,1]) assert.equal(book.player(i).cups,before[i]+Number(s.winnerID===s.racerIDs[i]));
      break;
    }
    const grid=decodeGrid(entry.raw);
    if (mode!=='championship') assert.equal(round.next.id,grid.nextTrackID);
    assert.equal(grid.roundNumber,s.round);
    assert.equal(grid.humanCount,2);
    assert.equal(grid.mode,mode);
    assert.equal(grid.difficulty,'spicy');
    const corrupt=JSON.stringify({...grid,scores:{rita:555}});
    assert.throws(()=>resumed.start({resume:corrupt}));
    resumed.start({resume:entry.raw});
    engine.nextRound();
    const previous=s;
    s=finish(engine);
    const after=finish(resumed);
    assert.equal(after.round,previous.round+1);
    assert.deepEqual(after.results,s.results);
    assert.deepEqual(after.scores,s.scores);
    assert.deepEqual(after.winnerID,s.winnerID);
    assert.equal(after.track,grid.nextTrackID);
    assert.deepEqual(cupRound(engine.catalog,after),cupRound(engine.catalog,s));
    open().podium({...old,id:'stale'},previous);
    assert.equal(entries.get(key),saved,'stale tab');
  }
  console.log(mode,s.round,'rounds · correct winner and deterministic restarts');
}
assert.ok(book.player(1).podiums>0);
const beforeDuel=book.snapshot();
engine.start({mode:'sprint',driver:'rita',secondDriver:'rita',seed:42});
for (const phase of ['roundOver','finished']) {
  const state=finish(engine);
  assert.equal(state.phase,phase);
  book.podium({id:'sprint',owner:1,duel:true},state);
  assert.equal(book.snapshot(),beforeDuel,'a quick duel leaves both careers untouched');
  if (phase==='roundOver') engine.nextRound();
}
const stickers=[];
for (const [i,chapter] of chapters.entries()) {
  const session={id:'chapter-'+i,owner:1};
  engine.start({mode:'grandPrix',track:chapter.trackID,seed:42});
  const s=finish(engine);
  assert.equal(s.phase,'finished');
  assert.equal(s.grandPrixStatus.trackID,chapter.trackID);
  const before=entries.get(key);
  book.podium({...session,owner:2},s);
  book.podium(session,{...s,demo:true});
  assert.equal(entries.get(key),before,'neither demo nor guest can alter a profile');
  book.podium(session,s);
  const rival=s.results.find(r=>r.id===chapter.rivalID);
  if (rival.isDNF || s.results.find(r=>r.id==='lola').rank<rival.rank) stickers.push(chapter.rivalID);
  assert.deepEqual(open().player(1).rivals,stickers);
  const goals=chapter.objectives.map(o=>o.id);
  for (const id of s.grandPrixStatus.earned) assert.ok(goals.includes(id) && book.player(1).medals.includes(id));
  // Award a synthetic perfect podium to test filtering, unique medals and title thresholds.
  book.podium({...session,id:'perfect-'+i},{...s,grandPrixStatus:{trackID:s.track,earned:[...goals,'unknown']}});
  assert.equal(open().player(1).medals.length,(i+1)*3);
  assert.deepEqual(book.player(1).rivals,stickers,'a replay never duplicates a sticker');
}
assert.ok(stickers.length);
engine.start({mode:'grandPrix',track:'breakfast',driver:'rita',seed:42});
const substitute=finish(engine);
assert.notEqual(substitute.rivalFinish.driverID,'rita');
book.podium({id:'substitute',owner:0},{...substitute,rivalFinish:{...substitute.rivalFinish,won:true},
  grandPrixStatus:{trackID:substitute.track,earned:[]}});
assert.deepEqual(open().player(0).rivals,[],'no sticker for beating a stand-in');
assert.equal(titleOf(book.player(1).medals.length),'Légende des Miettes');
assert.equal(book.player(0).medals.length,0);
entries.set(key,'{broken');
const fallback=open();
assert.ok(fallback.restored);
assert.deepEqual(fallback.player(1),book.player(1));
const memory=progressBook(chapters,{getItem(){throw Error('Storage disabled');}});
assert.ok(memory.memoryOnly);
memory.podium({id:'j2',owner:0,duel:true,previous:null},{mode:'houseCup',round:3,phase:'finished',winnerID:'b',
  results:[{id:'a',rank:4},{id:'b',rank:1}],racers:[{id:'a'},{id:'b'}]});
assert.equal(memory.player(1).cups,1);
assert.equal(memory.player(0).podiums,0);
assert.deepEqual(parseChallenge('#defi=4.garage-workshop.lola.spicy.56789',engine.catalog),
  {driver:'lola',track:'garage-workshop',difficulty:'spicy',ms:56789});
for(const rejected of ['3.garage-workshop.lola.spicy.56789','2.breakfast.lola.spicy.56789','3.breakfast.lola.spicy.0',
  '3.breakfast.lola.spicy.4444.extra','3.breakfast.nobody.spicy.45678','3.breakfast.lola.pro.45678']) {
  assert.equal(parseChallenge('#defi='+rejected,engine.catalog),null);
}
console.log('6 chapters, 18 award slots, guest, titles, recovery, J2 and voluntary challenges passed.');
