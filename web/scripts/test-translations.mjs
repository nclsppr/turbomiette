import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createEngine} from '../src/engine.js';
import {tr} from '../src/i18n.js';
import {garageSeats} from '../src/studio.js';
import {gateMessage,gateStep,gripWarning,pauseGuide,pauseProgress} from '../src/gate-cue.js';
import {makeStartSignal, startSignal} from '../src/start-signal.js';
import {driverFinish,duelGap,finishWatch,lapTime,makeRaceClock,pauseClock,raceFinish,trialFinish} from '../src/race-finish.js';
import {makeRaceLap, raceLap} from '../src/race-lap.js';
import {makeRacePlace, racePlace} from '../src/race-place.js';
import {turboGaugeText} from '../src/turbo-gauge.js';
import {makeTrialGap, trialDelta, trialGap} from '../src/trial-gap.js';
import messages from '../../Sources/TurboMiette/Translations.json' with {type:'json'};

const root = fileURLToPath(new URL('../../',import.meta.url));
const app = join(root,'Sources/TurboMiette');
const dictionary = {...messages.exact,...messages.phrases};
assert.equal(Object.keys(dictionary).length,Object.keys(messages.exact).length+Object.keys(messages.phrases).length);
const lines = Object.entries(dictionary);
for (const [source,english] of lines) {
  assert.ok(source && english.trim(),source);
  assert.equal(tr(source),source,'French by default');
  assert.equal(tr(source,'en'),english,source);
}

// Test the actual content passed from the shared Swift engine to the browser.
const engine = await createEngine(await readFile(join(root,'web/public/runtime/race.wasm')));
const {catalog}=engine;
const required = new Set(Object.values(catalog.artworkDescriptions));
for (const item of [...catalog.tracks, ...catalog.drivers, ...catalog.grandPrix,
  ...catalog.grandPrix.flatMap(c=>c.objectives), catalog.season, ...catalog.season.stages]) {
  for (const key of ['name','vehicleName','title','subtitle','quote','bio','brief']) {
    if (item[key]) required.add(item[key]);
  }
}
const html = await readFile(join(root,'web/index.html'),'utf8');
for (const match of html.matchAll(/>([^<>\n]+)<|(?:aria-label|alt|placeholder|title)="([^"]+)"/g)) {
  const value = (match[1]??match[2]).trim();
  if (/\p{L}/u.test(value)) required.add(value);
}
for (const file of (await readdir(app)).filter(x=>x.endsWith('.swift'))) {
  const source = await readFile(join(app,file),'utf8');
  for (const match of source.matchAll(/\bL\(("(?:\\n|[^"\\\n])*")\)/g)) required.add(JSON.parse(match[1]));
}
const known = new Set([...Object.keys(dictionary), ...Object.keys(dictionary).map(s=>s.toUpperCase())]);
assert.deepEqual([...required].filter(t=>!known.has(t)),[],'Missing English text');

const examples = [
  ['Fantôme ami · Lola Pop','Friend’s ghost · Lola Pop'],
  ['Fantôme du record','Personal best ghost'],
  ['Fantôme reçu','Ghost received'],
  ['La Bricabrac · Pampy · Vitesse 52 sur 100 · Tenue 96 sur 100',
    'La Bricabrac · Pampy · Speed 52 out of 100 · Grip 96 out of 100'],
  ['J2 · DÉRAPAGE · TURBO +13 %','P2 · DRIFT · TURBO +13 %'],
  ['DÉRAPAGE · TURBO moins de 1 %','DRIFT · TURBO less than 1 %'],
  ['Trois quarts avant droit · 0°','Front right three-quarter view · 0°'],
  ['Profil droit · 45°','Right side · 45°'],
  ['Gros plan · Vue de face · 0°','Close-up · Front view · 0°'],
  ['Vue d’ensemble','Full view'],
  ['Mini-carte · Porte 3','Minimap · Gate 3'],['Mini-carte · Arrivée','Minimap · Finish'],
  ['Mini-carte · Porte 2 · Reviens','Minimap · Gate 2 · Go back'],
  ['Mini-carte · Porte 2 · Traverse','Minimap · Gate 2 · Cross'],
  ['Mini-carte · Chute !','Minimap · Falling!'],
  ['Mini-carte · Retour en piste','Minimap · Back on track'],
  ['J1 · Tartines en cavale · Tour 2/3','P1 · Toast on the Run · Lap 2/3'],
  ['Porte 2 oubliée','Gate 2 missed'],
  ['Chapitre 1 · Le minuteur de Rita · 2 objectifs sur 3','Chapter 1 · Rita’s Timer · 2 goals out of 3'],
  ['J2 · Choisis tes commandes','P2 · Select your controls'],
  ['Joueur 1 · Lola Pop gagne la manche !','Player 1 · Lola Pop wins the round!'],
  ['Joueur 2 · Lola Pop remporte la coupe !','Player 2 · Lola Pop wins the cup!'],
  ['M · N. Chaque manette rejoint à son tour avec Options ou Menu.',
    'M · N. Each controller joins in turn with Options or Menu.'],
  ['Porte 1 · Reviens','Gate 1 · Go back'],['Porte 2 · Traverse','Gate 2 · Cross'],
  ['PORTE 3 · REVIENS','GATE 3 · GO BACK'],['J2 · Retour en piste','P2 · Back on track'],
  ['1ᵉʳ','1st'],['2ᵉ','2nd'],['3ᵉ','3rd'],['4ᵉ','4th'],
  ['Meilleur tour · T2 en 0:34.112','Best lap · L2 in 0:34.112'],
  ['★ 0/3   ·   Lola · Tout droit, turbo maintenant !','★ 0/3   ·   Lola · Straight ahead, turbo now!'],
  ['3 TOURS · PORTES 1 → 2 → 3','3 LAPS · GATES 1 → 2 → 3'],
  ['Saison 2/3 · Étoile polaire','Season 2/3 · North Star'],
  ['Succès · Première spéciale · Champion de saison','Achievements · First special stage · Season champion'],
  ['Tournesol42 · Bob Myrtille · 0:28.211','Tournesol42 · Bob Myrtille · 0:28.211'],
];
for (const [source,english] of examples) assert.equal(tr(source,'en'),english,source);
console.log(lines.length+' translations checked, '+required.size+' labels and '+examples.length+' dynamic examples');

const seats = ['fr','en'].flatMap(language=>[
  [0,0,null,[]], [3,1,0,[]], [1,1,0,[1]], [0,1,0,[2]], [7,7,7,[1,2]]
].map(([driver,first,second,expected])=>{
  const {numbers,description}=garageSeats(driver,first,second,'Vitesse 52 sur 100');
  const spoken=tr(description,language);
  const details=language==='en'?'Speed 52 out of 100':'Vitesse 52 sur 100';
  const labels=expected.map(seat=>(language==='en'?'Player ':'Joueur ')+seat);
  assert.deepEqual(numbers,expected);
  assert.equal(spoken,[...labels,details].join(' · '));
  return {driver,first,second,numbers,language,spoken,details};
}));

const places = [
  ['Lola Pop',0,1,4,false,false,'fr','1ᵉʳ','Lola Pop, Joueur 1, position 1 sur 4'],
  ['Bob Myrtille',1,2,4,false,false,'fr','2ᵉ','Bob Myrtille, Joueur 2, position 2 sur 4'],
  ['Malia Doux',1,3,4,false,false,'en','3rd','Malia Doux, Player 2, position 3 of 4'],
  ['Gigi Boulon',null,4,4,false,false,'en','4th','Gigi Boulon, position 4 of 4'],
  ['Lola Pop',0,1,1,true,false,'fr','Chrono','Lola Pop, Joueur 1, Chrono'],
  ['Bob Myrtille',0,1,1,true,false,'en','Time','Bob Myrtille, Player 1, Time'],
  ['Malia Doux',1,4,4,false,true,'fr','—','Malia Doux, Joueur 2, non classé'],
  ['Gigi Boulon',null,null,4,false,true,'en','—','Gigi Boulon, unranked']
].map(([name,playerIndex,rank,count,trial,eliminated,language,badge,spoken]) => {
  const car = {name,playerIndex,rank,eliminated};
  const result = racePlace(car,count,trial,language);
  assert.equal(result.rank,trial || eliminated ? null : rank);
  assert.equal(result.badge,badge);
  assert.equal(result.spoken,spoken);
  return {...car,count,trial,language,badge,spoken};
});
const plate = {dataset:{}}, positionWrites = [];
const showPlace = makeRacePlace(plate,{set textContent(value) { positionWrites.push(value); }});
const car = places[0];
for (let i=0; i<60; ++i) showPlace({...car,progress:i/60},4,false,'fr');
assert.deepEqual(positionWrites,[car.spoken]);
assert.equal(plate.dataset.place,'1');
showPlace({...car,rank:2},4,false,'en');
assert.equal(plate.textContent,'2nd');
assert.equal(positionWrites.at(-1),'Lola Pop, Player 1, position 2 of 4');
showPlace({...car,rank:2,eliminated:true},4,false,'en');
assert.equal(plate.dataset.place,'');
assert.equal(positionWrites.at(-1),'Lola Pop, Player 1, unranked');
showPlace(car,1,true,'fr');
assert.equal(plate.textContent,'Chrono');
assert.equal(plate.dataset.place,'');
assert.equal(positionWrites.at(-1),places[4].spoken);

// The start is one shared signal, even for two drivers. Its speech is
// short enough to follow the lamps and does not repeat on each HUD tick.
const starts=['fr','en'].flatMap(language=>[
  [3,null,3,language==='fr'?'Départ dans 3':'Starting in 3'],
  [1.91,null,2,'2'], [1,null,1,'1'], [0,null,1,'1'],
  [null,0,0,language==='fr'?'Partez !':'Go!'],
  [null,.89,0,language==='fr'?'Partez !':'Go!'],
  [null,.9,null,null], [null,null,null,null]
].map(([countdown,racingTime,lights,spoken])=>{
  const phase=countdown!=null?'countdown':racingTime!=null?'racing':'finished';
  const cue=startSignal({phase,countdown,roundTime:racingTime},language);
  assert.deepEqual(cue,lights==null?null:{lights,spoken,digit:lights?String(lights):''});
  return {countdown,racingTime,lights,spoken,language};
}));
const lamp={dataset:{}}, readings=[];
let visible;
const updateStart=makeStartSignal(lamp,{
  set textContent(text){readings.push(text);},
  classList:{toggle(name,value){assert.equal(name,'launch');visible=value;}}
});
for(const course of [...catalog.tracks,...catalog.season.stages]) {
  const options=course.trackID ? {mode:'special',specialStageID:course.id} : {track:course.id,secondDriver:'malia'};
  engine.start({...options,driver:'lola',seed:42});
  readings.length=0;
  updateStart({phase:'loading'},'fr');
  for(let i=0;i<=17;i++) {
    const s=engine.step(i ? .25 : 0);
    assert.equal(s.track,course.trackID ?? course.id);
    assert.equal(s.duel,!course.trackID);
    if (course.trackID) assert.equal(s.seasonStatus.stageID,course.id);
    updateStart(s,'fr');
    updateStart(s,'fr'); // held or paused
    assert.equal(lamp.dataset.lights,s.phase==='countdown'?String(s.countdown):undefined);
    assert.equal(lamp.textContent,s.phase==='countdown'?String(s.countdown):'');
    assert.equal(visible,s.phase==='racing' && s.roundTime<.9);
  }
  updateStart({phase:'finishing'},'fr');
  assert.equal(lamp.textContent,'Arrivée !');
  assert.deepEqual(readings,['Préparation du circuit…','Départ dans 3','2','1','Partez !','','']);
}

const laps = [
  [1,3,false,false,'fr','Tour 1/3','tour 1 sur 3',false],
  [2,3,false,false,'en','Lap 2/3','lap 2 of 3',false],
  [1,2,false,false,'en','Lap 1/2','lap 1 of 2',false],
  [2,2,false,false,'fr','Tour 2/2','tour 2 sur 2, dernier tour',true],
  [2,2,false,false,'en','Lap 2/2','lap 2 of 2, final lap',true],
  [3,3,false,false,'fr','Tour 3/3','tour 3 sur 3, dernier tour',true],
  [3,3,true,false,'en','Free lap 3/3','free lap 3 of 3, final lap',true],
  [1,3,true,false,'fr','Tour libre 1/3','tour libre 1 sur 3',false],
  [4,3,false,true,'fr','Tour 3/3','',false],
  [2,2,false,true,'en','Lap 2/2','',false]
].map(([number,total,free,done,language,badge,spoken,final])=>{
  assert.deepEqual(raceLap(number,total,free,done,language),{badge,spoken,final});
  return {number,total,free,done,language,badge,spoken,final};
});
const lapBadge={dataset:{}}, lapReadings=[];
const showLap=makeRaceLap(lapBadge,{set textContent(value) { lapReadings.push(value); }});
const duel={mode:'freeLaps',duel:true,laps:3};
const secondLap={lap:2,finished:false,eliminated:false};
for(let i=0;i<60;i++) showLap(duel,{...secondLap,progress:i/60},'fr');
assert.deepEqual(lapReadings,['tour 2 sur 3']);
assert.equal(lapBadge.dataset.final,'false');
const special={mode:'special',duel:false,laps:2};
showLap(special,secondLap,'en');
assert.equal(lapBadge.dataset.final,'true');
assert.equal(lapReadings.at(-1),'lap 2 of 2, final lap');
for(const reason of ['finished','eliminated']) {
  showLap(special,secondLap,'fr');
  assert.equal(lapReadings.at(-1),'tour 2 sur 2, dernier tour');
  showLap(special,{...secondLap,[reason]:true},'fr');
  assert.equal(lapReadings.at(-1),'');
  assert.equal(lapBadge.dataset.final,'false');
}
showLap({...duel,duel:false},secondLap,'fr');
assert.equal(lapBadge.textContent,'Tour libre 2/3');

const finishes=[
  [false,36.273,'fr','Arrivé','0:36.27','arrivé en 36,27 secondes'],
  [false,59.9999,'en','Finished','0:59.99','finished in 59.99 seconds'],
  [false,60,'fr','Arrivé','1:00.00','arrivé en 1 minute'],
  [false,61,'en','Finished','1:01.00','finished in 1 minute 1.00 second'],
  [false,61.019,'fr','Arrivé','1:01.01','arrivé en 1 minute 1,01 seconde'],
  [false,121.807,'en','Finished','2:01.80','finished in 2 minutes 1.80 seconds'],
  [false,null,'fr','Arrivé','—','Arrivé'],
  [true,77.553,'fr','Abandon','—','Course non terminée'],
  [true,null,'en','DNF','—','Did not finish']
].map(([isDNF,seconds,language,title,time,spoken])=>{
  assert.deepEqual(raceFinish(isDNF,seconds,language),{title,time,spoken});
  return {isDNF,seconds,language,title,spoken};
});
assert.equal(raceFinish(false,NaN,'en').time,'—');
assert.equal(trialFinish(null,'fr').time,'—');
assert.deepEqual(trialFinish(32050,'fr'),{title:'Arrivé',time:'0:32.05',spoken:'arrivé en 32,05 secondes'});
assert.deepEqual(trialFinish(80070,'en'),{title:'Finished',time:'1:20.07',spoken:'finished in 1 minute 20.07 seconds'});
assert.deepEqual(lapTime(60234,'fr'),{time:'1:00.234',spoken:'1 minute 0,234 seconde'});
assert.deepEqual(lapTime(20233,'en'),{time:'0:20.233',spoken:'20.233 seconds'});
assert.equal(trialFinish(59999,'fr').time,'0:59.99');
assert.deepEqual(trialFinish(32051,'fr',3),{title:'Arrivé',time:'0:32.051',spoken:'arrivé en 32,051 secondes'});
assert.deepEqual(trialFinish(60001,'en',3),{title:'Finished',time:'1:00.001',spoken:'finished in 1 minute 0.001 seconds'});
assert.equal(trialFinish(60000,'fr').time,'1:00.00');

// A timer may still be running for the other player, even during a fall.
// Once only rivals remain, count them without predicting when they will finish.
const watches=['fr','en'].flatMap(language=>{
  const en=language==='en';
  const one={playerIndex:0},two={playerIndex:1},ai={playerIndex:null};
  const first={...one,finished:true,rank:1},second={...two,finished:true,rank:2};
  const arrived={...ai,finished:true,rank:3},dnf={...ai,eliminated:true};
  const over=en?'Race over':'Course terminée';
  return [
    ['countdown',[one,two,ai,ai]],
    ['racing',[one,two,arrived,ai]],
    ['racing',[first,{...two,falling:true},ai,ai],0,en?'P2 racing':'J2 en piste',en?'Player 2 still racing':'Joueur 2 encore en piste'],
    ['racing',[{...one,recovery:.5},second,{...arrived,rank:1},ai],1,en?'P1 racing':'J1 en piste',en?'Player 1 still racing':'Joueur 1 encore en piste'],
    ['racing',[first,ai,ai,ai],0,en?'3 drivers racing':'3 pilotes en piste',en?'3 drivers still racing':'3 pilotes encore en piste'],
    ['racing',[first,second,ai,ai],0,en?'2 drivers racing':'2 pilotes en piste',en?'2 drivers still racing':'2 pilotes encore en piste'],
    ['racing',[{...first,rank:3},second,{...arrived,rank:1},ai],1,en?'1 driver racing':'1 pilote en piste',en?'1 driver still racing':'1 pilote encore en piste'],
    ['finishing',[first,second,arrived,dnf],0,over,over],
    ['finishing',[first],0,over,over],
    ['roundOver',[first,second,arrived,dnf]],
    ['finished',[first]]
  ].map(([phase,racers,seat,badge,spoken])=>{
    const watch=finishWatch({phase,racers},language);
    assert.deepEqual(watch,badge ? {seat,badge,spoken} : null);
    const keepClock=badge ? racers.some(r=>r.playerIndex!=null && !r.finished && !r.eliminated) : null;
    return {language,phase,racers,badge,spoken,keepClock};
  });
});

// Use the live clock only while a human is racing. Solo AI grace time
// and the countdown are not a driver's time. A fall still counts.
const clocks=['fr','en'].flatMap(language=>{
  const drivers=[{playerIndex:0,finished:true},{playerIndex:1,falling:true},{playerIndex:null}];
  const en=language==='en';
  return [
    ['racing',true,61.019,'1:01.01',en?'1 minute 1.01 seconds':'1 minute 1,01 seconde'],
    ['racing',true,120,'2:00.00','2 minutes'],
    ['racing',true,59.999,'0:59.99',en?'59.99 seconds':'59,99 secondes'],
    ['racing',true,-1], ['countdown',true,0], ['racing',false,92.72], ['finishing',false,92.72]
  ].map(([phase,active,seconds,time,duration])=>{
    const racers=active ? drivers : [drivers[0],{playerIndex:1,eliminated:true},drivers[2]];
    const clock=pauseClock({phase,roundTime:seconds,racers},language);
    const spoken=time ? (en?'Elapsed time, ':'Temps écoulé, ')+duration : null;
    assert.deepEqual(clock,time ? {time,spoken} : null);
    return {racing:phase==='racing',active,seconds,language,spoken};
  });
});

// Two local cars may have identical names and sit below the gold medal.
// A sub-hundredth finish uses official rank even when the clocks match.
function duelPodium(rank1, time1, rank2, time2) {
  return {duel:true,racerIDs:['lola','lola-p2','rita','bob'], results:[
    {id:'rita',rank:1,finishTime:29},
    {id:'lola-p2',rank:rank2,finishTime:time2},
    {id:'lola',rank:rank1,finishTime:time1}
  ]};
}
const duels=['fr','en'].flatMap(language=>{
  const en=language==='en';
  return [
    [2,59.999,3,60.001, en?'0.01 s':'0,01 s', en?'Gap of 0.01 seconds':'Écart de 0,01 seconde'],
    [4,38.75,2,37.75, en?'1.00 s':'1,00 s', en?'Gap of 1.00 second':'Écart de 1,00 seconde'],
    [2,32.359,4,33.451, en?'1.10 s':'1,10 s', en?'Gap of 1.10 seconds':'Écart de 1,10 seconde'],
    [3,120,2,31.91, en?'88.09 s':'88,09 s', en?'Gap of 88.09 seconds':'Écart de 88,09 secondes'],
    [3,32.357,2,32.352, en?'Same hundredth':'Même centième',en?'Same hundredth':'Même centième'],
    [null,null,2,42],[2,32,null,null],[null,null,null,null],[4,null,3,41],[2,40,3,-1]
  ].map(([rank1,time1,rank2,time2,amount,gap])=>{
    const order=rank1<rank2 ? (en?'P1 ahead of P2':'J1 devant J2') : (en?'P2 ahead of P1':'J2 devant J1');
    const spoken='Duel. '+order.replaceAll(en?'P':'J',en?'Player ':'Joueur ')+'. '+gap+'.';
    const state=duelPodium(rank1,time1,rank2,time2);
    const result=duelGap(state,language);
    assert.deepEqual(result,amount?{order,amount,spoken}:null);
    const racers=[{playerIndex:0,finished:true,rank:rank1},{playerIndex:1,finished:true,rank:rank2}];
    const watch=finishWatch({...state,racers,phase:'finishing'},language);
    const over=en?'Race over':'Course terminée';
    assert.equal(watch.badge,amount ? order+' · '+amount : over);
    assert.equal(watch.spoken,amount ? spoken : over);
    return {rank1,time1,rank2,time2,language,...result,banner:watch.badge};
  });
});
const noComparison=duelPodium(2,31,3,32);
assert.equal(duelGap({...noComparison,duel:false},'en'),null);
assert.equal(duelGap({...noComparison,results:noComparison.results.slice(0,2)},'fr'),null);
noComparison.results[1].isDNF=true;
assert.equal(duelGap(noComparison,'fr'),null);

// At 38.18 the second player must not appear to have an earlier time
// than a driver who finished at 38.17. Keep that player's rolling reading
// out of the finish announcement, then clear it at the podium and restart.
for (const language of ['fr','en']) {
  const time={
    hidden:false, textContent:'',
    hasAttribute() { return this.hidden; },
    setAttribute() { this.hidden=true; },
    removeAttribute() { this.hidden=false; }
  };
  const label={textContent:''}, updates=[];
  const reading={get textContent(){return updates.at(-1) ?? '';},set textContent(text){updates.push(text);}};
  const display=makeRaceClock(time,label,reading);
  const racers=[{playerIndex:0,finished:true,rank:1},{playerIndex:1}];
  const state={phase:'racing',racers,roundTime:38.189};
  const watch=finishWatch(state,language);
  for(let i=0;i<30;i++) display(state,1,null,watch,language);
  assert.equal(time.textContent,'0:38.18');
  assert.equal(time.hidden,true);
  assert.equal(label.textContent,'');
  assert.deepEqual(updates,[language==='en'?'Elapsed time, 38.18 seconds':'Temps écoulé, 38,18 secondes']);
  state.roundTime=38.209;
  display(state,1,null,watch,language);
  assert.equal(time.textContent,pauseClock(state,language).time);
  assert.equal(reading.textContent,pauseClock(state,language).spoken);
  display(state,1,raceFinish(false,38.202,language),watch,language);
  assert.equal(time.textContent,'0:38.20');
  assert.equal(reading.textContent,'');
  display({roundTime:0},1,null,null,language);
  assert.equal(time.textContent,'0:00.0');
  assert.equal(time.hidden,false);
}

// Match the driver's frozen progress, including time trials with no rank,
// the second player's own lap and the time after one car has finished.
const grid={mode:'freeLaps',duel:true,laps:3,racers:Array(4),totalCheckpoints:3,checkpoints:0};
const lola={name:'Lola Pop',rank:2,lap:2,playerIndex:1,gates:1};
assert.deepEqual(pauseProgress(grid,lola,'fr'),{
  badge:'2ᵉ · Tour 2/3',gates:{passed:1,total:3},
  spoken:'Lola Pop, Joueur 2, position 2 sur 4, tour 2 sur 3, portes validées, 1 sur 3'
});
assert.deepEqual(pauseProgress(grid,{...lola,finished:true},'en'),{
  badge:'2nd',gates:null,spoken:'Lola Pop, Player 2, position 2 of 4'
});
assert.deepEqual(pauseProgress(grid,{...lola,eliminated:true},'fr'),{
  badge:'',gates:null,spoken:'Lola Pop, Joueur 2, non classé'
});
assert.deepEqual(pauseProgress({mode:'special',laps:2,racers:grid.racers,totalCheckpoints:3},{...lola,playerIndex:0,gates:3},'en'),{
  badge:'2nd · Lap 2/2',gates:{passed:3,total:3},
  spoken:'Lola Pop, Player 1, position 2 of 4, lap 2 of 2, final lap, gates cleared, 3 of 3'
});
assert.deepEqual(pauseProgress({mode:'timeTrial',laps:3,racers:[lola],totalCheckpoints:4},{...lola,playerIndex:0},'en'),{
  badge:'Lap 2/3',gates:{passed:1,total:4},spoken:'Lola Pop, Player 1, Time, lap 2 of 3, gates cleared, 1 of 4'
});
for (const gates of [null,undefined,-1,1.5,4]) {
  const status=pauseProgress(grid,{...lola,gates},'fr');
  assert.equal(status.gates,null);
  assert.doesNotMatch(status.spoken,/portes validées/);
}

// Pausing in either camera must give directions relative to the driver.
const guides=['fr','en'].flatMap(language=>{
  const en=language==='en';
  const turns=en
    ? ['Straight ahead','Slight right','Turn right','Sharp right','Turn around','Sharp left','Turn left','Slight left']
    : ['Tout droit','Un peu à droite','À droite','À droite toute','Demi-tour','À gauche toute','À gauche','Un peu à gauche'];
  return [
    ...[0,45,90,135,180,-135,-90,-45].map((degrees,i)=>[degrees,i,{},en?'Gate 1':'Porte 1']),
    [22.5,1,{nextGate:0},en?'Finish':'Arrivée'],
    [-22.5,7,{playerIndex:0,missedCheckpoint:true,returningToGate:true},en?'Gate 1 · Go back':'Porte 1 · Reviens'],
    [315,7,{playerIndex:1,missedCheckpoint:true},en?'Gate 1 · Cross':'Porte 1 · Traverse'],
    [-315,1,{nextGate:3,rescueMark:{}},en?'Back on track':'Retour en piste'],
    [90,null,{nextGate:2,falling:true},en?'Falling!':'Chute !'],
    [45,1,{nextGate:2,playerIndex:1,missedCheckpoint:true},en?'Gate 2 · Cross':'Porte 2 · Traverse'],
    [90,2,{nextGate:3,mode:'season'},en?'Gate 3':'Porte 3'],
    [90,null,{recovery:.25},en?'Falling!':'Chute !'],
    [90,null,{finished:true,playerIndex:1},en?'Finished':'Arrivé'],
    [90,null,{eliminated:true,playerIndex:0},en?'DNF':'Abandon'],
    [0,0,{surface:'ice',jumpHeight:0,mode:'special'},en?'Gate 1':'Porte 1',en?'Slippery ice':'Glace, ça glisse'],
    [45,1,{playerIndex:1,surface:'coffee',jumpHeight:.149},en?'Gate 1':'Porte 1',en?'Slippery coffee':'Café, ça glisse'],
    [-90,6,{surface:'oil',jumpHeight:0,nextGate:0,mode:'timeTrial'},en?'Finish':'Arrivée',en?'Slippery oil':'Huile, ça glisse'],
    [180,4,{playerIndex:0,surface:'jam',jumpHeight:0,mode:'freeLaps'},en?'Gate 1':'Porte 1',en?'Jam slows you down':'La confiture te ralentit'],
    [90,2,{surface:'jam',jumpHeight:.15},en?'Gate 1':'Porte 1'],
    [90,2,{surface:'snow',jumpHeight:0,mode:'freeLaps'},en?'Gate 1':'Porte 1']
  ].map(([degrees,sector,flags,goal,warning=''])=>{
    const angle=degrees*Math.PI/180;
    const car={nextGate:1,heading:angle/2,guideHeading:-angle/2,...flags};
    const playerIndex=car.playerIndex??null;
    const player=playerIndex==null ? '' : (en?'Player ':'Joueur ')+(playerIndex+1);
    const direction=turns[sector]??'';
    const badge=warning ? (car.surface==='jam' ? (en?'Sticky':'Ça colle') : (en?'Slippery':'Ça glisse')) : '';
    assert.equal(tr(gripWarning(car,gateStep(car))?.badge ?? '',language),badge);
    assert.deepEqual(pauseGuide(car,playerIndex!=null,language),{player,goal,sector,direction,warning});
    const mode=car.mode ?? 'championship';
    const state={mode,duel:playerIndex!=null,laps:mode==='special'||mode==='season'?2:3,totalCheckpoints:3,
      racers:mode==='timeTrial'?[car]:grid.racers};
    const driver={...car,name:lola.name,playerIndex:playerIndex??0,rank:mode==='timeTrial'?1:2,lap:2,
      gates:car.nextGate ? car.nextGate-1 : state.totalCheckpoints};
    const progress=pauseProgress(state,driver,language);
    driver.id=playerIndex===1 ? 'lola-p2' : 'lola';
    const results=duelPodium(3,62,2,61.019).results;
    const finish=driverFinish({...state,results},driver,language);
    const finishTime=driver.finished ? results.find(r=>r.id===driver.id).finishTime : null;
    if (driver.finished) assert.equal(finish.time,'1:01.01');
    else if (driver.eliminated) assert.equal(finish.time,'—');
    else assert.equal(finish,null);
    return {finishTime,finishReading:finish?.spoken,playerIndex,title:gateMessage(car,gateStep(car)),angle:sector===null?null:angle,
      name:driver.name,rank:driver.rank,count:state.racers.length,lap:driver.lap,total:state.laps,mode,
      passed:driver.gates,gateCount:state.totalCheckpoints,
      eliminated:!!car.eliminated,done:!!(car.finished || car.eliminated),progress:progress.badge,standing:progress.spoken,
      language,player,goal,sector,direction,warning,badge,surface:car.surface,jumpHeight:car.jumpHeight};
  });
});
assert.equal(pauseGuide({heading:0,guideHeading:null},false,'fr').sector,null);

const gauges = [
  [0,false,100,'ready',false,false,'fr','Réserve de turbo','Prêt','Prêt'],
  [0,true,35,'active',false,false,'en','P1 turbo gauge','Active','Active'],
  [1,true,17,'charging',true,false,'fr','Réserve de turbo J2','Recharge','Recharge, Frein'],
  [1,true,0,'release',false,false,'en','P2 turbo gauge','Release','Release turbo'],
  [0,true,0,'release',false,false,'fr','Réserve de turbo J1','Relâcher','Relâche le turbo'],
  [1,true,84,'unavailable',true,true,'en','P2 turbo gauge','Release brake','Release brake'],
  [0,true,74,'unavailable',true,true,'fr','Réserve de turbo J1','Relâche le frein','Relâche le frein'],
  [0,false,82,'ready',false,true,'fr','Réserve de turbo','Redresse','Redresse'],
  [0,false,82,'ready',false,true,'en','Turbo gauge','Straighten up','Straighten up'],
  [0,false,18,'charging',false,false,'fr','Réserve de turbo','Aspiration ×2','Aspiration ×2, Recharge','drafting'],
  [1,true,62,'ready',false,false,'en','P2 turbo gauge','Drafting ×2','Drafting ×2, Ready','drafting'],
  [0,false,40,'ready',false,false,'en','Turbo gauge','Bridge ×2','Bridge ×2, Ready','bridge'],
  [1,true,75,'ready',false,false,'fr','Réserve de turbo J2','Saut ×2','Saut ×2, Prêt','jump'],
  [0,false,100,'unavailable',false,false,'fr','Réserve de turbo','En attente','En attente'],
  [1,true,100,'unavailable',false,false,'en','P2 turbo gauge','Standby','Standby'],
  [0,true,100,'ready',false,false,'fr','Réserve de turbo J1','Aspiration ×2','Aspiration ×2, Prêt','drafting'],
  [0,false,51,'unavailable',false,false,'fr','Réserve de turbo','En attente','En attente']
].map(([player,duel,percent,state,braking,driftReady,language,label,status,reading,bonus])=>{
  const text=turboGaugeText(player,duel,percent,state,braking,driftReady,language,bonus);
  assert.deepEqual(text,{label,status,description:reading,value:percent+' %'});
  const value=percent+(language==='fr'?' pour cent, ':' percent, ')+reading;
  return {player,duel,percent,state:turboGaugeText(player,duel,percent,state,false,false,'fr').status,
    bonus:bonus && turboGaugeText(player,duel,percent,state,false,false,'fr',bonus).status,
    braking,driftReady,language,label,status,value};
});

const gaps = [
  [0,false,'fr','Égalité','Égalité avec ton record.'],
  [-0.0004,true,'en','Tied','Tied with your friend’s ghost.'],
  [-0.001,true,'fr','Avance 1 ms','Avance sur le fantôme ami · 1 milliseconde'],
  [0.016,false,'en','Behind 16 ms','Behind your personal best · 16 milliseconds'],
  [-1,false,'en','Ahead 1.000 s','Ahead of your personal best · 1.000 second'],
  [1.004,true,'fr','Retard 1,004 s','Retard sur le fantôme ami · 1,004 seconde'],
  [1.004,true,'en','Behind 1.004 s','Behind your friend’s ghost · 1.004 seconds'],
  [-2.1279,false,'fr','Avance 2,128 s','Avance sur ton record · 2,128 secondes']
].map(([delta,friend,language,badge,spoken]) => {
  const result = trialGap(delta,friend,language);
  assert.equal(result.badge,badge);
  assert.equal(result.spoken,spoken);
  return {delta,friend,language,...result};
});
assert.equal(trialGap(null,false,'fr'),null);
assert.equal(trialGap(NaN,false,'en'),null);
const badge = {dataset:{}}, writes = [];
const update = makeTrialGap(badge,{set textContent(value) { writes.push(value); }});
const attempt = {mode:'timeTrial',checkpointDelta:0,friendChallenge:false};
update(attempt,'fr');
for (let i=0; i<60; ++i) update({...attempt,roundTime:i/60},'fr');
assert.deepEqual(writes,['Égalité avec ton record.']);
assert.equal(badge.dataset.step,'tie');
update({...attempt,friendChallenge:true},'fr');
assert.equal(writes.at(-1),'Égalité avec le fantôme ami.');
update({...attempt,checkpointDelta:-0.001},'en');
assert.equal(badge.dataset.step,'ahead');
assert.equal(writes.at(-1),'Ahead of your personal best · 1 millisecond');
const closeFinish={...attempt,checkpointDelta:4/60,referenceTime:66+10/60,friendChallenge:true};
assert.equal(trialDelta(closeFinish),4/60);
const complete={...closeFinish,trial:{splitsMs:[66233]}};
assert.equal(trialDelta(complete),0.066);
assert.equal(trialDelta({...complete,referenceTime:null}),4/60);
update(complete,'fr');
assert.equal(badge.textContent,'Retard 66 ms');
assert.equal(writes.at(-1),'Retard sur le fantôme ami · 66 millisecondes');
update({...attempt,mode:'freeLaps'},'fr');
assert.equal(writes.at(-1),'');
assert.equal(badge.textContent,'');
assert.equal(badge.dataset.step,undefined);

if (process.argv.includes('--swift')) {
  const temp = await mkdtemp(join(tmpdir(),'turbo-catalog-'));
  const check = join(temp,'check');
  try {
    execFileSync(process.env.SWIFTC || 'swiftc',[
      '-D','CHECK_TRANSLATIONS','-module-cache-path',join(temp,'cache'),'-parse-as-library',
      join(app,'Localization.swift'),join(root,'scripts/check-translations.swift'),'-o',check
    ],{stdio:'inherit'});
    const examplesFile = join(temp,'fixtures.json');
    await writeFile(examplesFile,JSON.stringify({pairs:[...lines,...examples],gaps,seats,places,gauges,laps,starts,finishes,watches,guides,duels,clocks}));
    execFileSync(check,[join(app,'Translations.json'),examplesFile],{stdio:'inherit'});
  } finally { await rm(temp,{recursive:true,force:true}); }
}
