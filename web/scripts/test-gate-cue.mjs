import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {raceFinish} from '../src/race-finish.js';
import {gateStep,gripWarning,makeCockpitGuide,makeGateCue,makeGateProgress,pauseGuide,pauseProgress} from '../src/gate-cue.js';

// A fixed turn loops over the line without passing gate 1. Then use only
// the displayed bearing to drive back to it, including across both tables.
const starts = {
  breakfast:[.8,.4], 'unicorn-bedroom':[-.55,0], 'garage-workshop':[.55,.4],
  'sandbox-square':[-.55,.6], 'forest-picnic':[.55,.4], 'christmas-garden':[.55,.4],
  'seau-express':[.55,0], 'grand-detour':[.55,.4], 'etoile-polaire':[-.55,.8]
};
// The cockpit sign uses the HUD's guide heading, not the direct line to
// the gate. Small changes at the edge of a sector must not flip the arrow.
function signFixture(catalog) {
  const style={writes:0,set transform(value){this.value=value;this.writes++;}};
  const label={}, badge={}, nodes={svg:{style},span:label,b:badge};
  const root={dataset:{},hidden:true,querySelector:selector=>nodes[selector],
    style:{setProperty(key,value){this[key]=value;}}};
  return {draw:makeCockpitGuide(root,catalog),root,label,badge,style};
}
{
  const track={id:'fixture',checkpoints:[{x:0,y:-100},{x:0,y:100},{x:100,y:0}],finish:{x:-100,y:0}};
  const {draw,root,label,badge,style}=signFixture({tracks:[track]});
  const p={x:0,y:0,heading:0,gates:0,nextGate:1,guideHeading:Math.PI/2,missedCheckpoint:true,
    returningToGate:true,speed:145};
  const state={cameraMode:'cockpit',phase:'racing',roundTime:.89,racers:[p],track:track.id};
  draw(state,true,'fr');
  assert.ok(root.hidden,'leave the launch cue clear');
  assert.equal(root.dataset.enabled,'true');
  state.roundTime=.9;
  draw(state,true,'fr');
  assert.ok(!root.hidden);
  assert.equal(style.value,'rotate(270deg)');
  assert.deepEqual([label.textContent,badge.textContent],['Reviens','1']);
  assert.equal(root.style['--enamel'],'#fff035');
  p.guideHeading=Math.PI;
  p.returningToGate=false;
  const aim=degrees=>{p.guideHeading=degrees*Math.PI/180;draw(state,true,'en');};
  aim(180);
  assert.equal(style.value,'rotate(180deg)');
  assert.deepEqual([label.textContent,badge.textContent],['Drive through','1']);
  const rear=style.writes;
  aim(-179);
  assert.equal(style.writes,rear,'no switch across ±π');
  for(const gates of [1,2]) {
    p.gates=gates; p.nextGate=gates+1;
    draw(state,true,'en');
    assert.equal(badge.textContent,String(p.nextGate));
    assert.equal(root.dataset.gate,badge.textContent);
    assert.equal(root.style['--enamel'],gates===1?'#00dcec':'#ff329b');
  }
  p.missedCheckpoint=false;
  draw(state,true,'en');
  assert.deepEqual([label.textContent,badge.textContent],['Brake','3']);
  p.gates=3; p.nextGate=0;
  draw(state,true,'en');
  assert.deepEqual([label.textContent,root.dataset.gate,badge.textContent],['Brake','0','']);
  p.speed=60;
  draw(state,true,'en');
  assert.equal(label.textContent,'FINISH');
  p.gates=1; p.nextGate=2;
  aim(21);
  const first=style.writes;
  for(let n=0;n<40;n++) aim(n%2 ? 22 : 23);
  assert.equal(style.writes,first);
  assert.equal(style.value,'rotate(0deg)');
  aim(26);
  assert.equal(style.value,'rotate(315deg)');
  aim(21);
  assert.equal(style.writes,first+1);
  aim(19);
  assert.equal(style.writes,first+2);
  aim(24);
  for(const key of ['rescueMark','falling','recovery','finished','eliminated']) {
    p[key]=1;
    draw(state,true,'fr');
    assert.ok(root.hidden,key);
    assert.equal(root.dataset.enabled,'true');
    delete p[key];
    draw(state,true,'fr');
    assert.equal(style.value,'rotate(315deg)','fresh bearing on re-entry');
    assert.ok(!root.hidden);
  }
  draw(state,false,'fr');
  assert.ok(root.hidden);
  assert.equal(root.dataset.enabled,'false');
  for(const patch of [{phase:'countdown'},{phase:'roundOver'},{duel:true},{cameraMode:'overhead'}]) {
    draw({...state,...patch},true,'fr');
    assert.ok(root.hidden);
  }
}

function gateStrip() {
  const strip={
    children:[],
    ownerDocument:{createElement:()=>({dataset:{},style:{setProperty(k,v){this[k]=v;}}})},
    replaceChildren(){this.children.length=0;},
    append(node){this.children.push(node);}
  };
  const readings=[];
  const draw=makeGateProgress(strip,{set textContent(value){readings.push(value);}});
  return {draw,readings,marks:strip.children,steps:()=>strip.children.map(mark=>mark.dataset.step)};
}

// Match actual crossings, including a gate owed after driving the wrong
// way. The inactive seat and the live steering announcement stay separate.
{
  const board=gateStrip(), state={totalCheckpoints:3};
  board.draw(state,{gates:2},'en');
  assert.deepEqual(board.steps(),['passed','passed','next']);
  assert.deepEqual(board.marks.map(m=>m.style['--enamel']),['#fff035','#00dcec','#ff329b']);
  const first=board.marks[0];
  for(let i=0;i<60;i++)board.draw(state,{gates:2,heading:i},'en');
  assert.deepEqual(board.readings,['gates cleared, 2 of 3']);
  board.draw(state,{gates:3},'fr');
  assert.deepEqual(board.steps(),['passed','passed','passed']);
  board.draw(state,{gates:0},'fr');
  assert.equal(board.marks[0],first);
  assert.deepEqual(board.steps(),['next','later','later']);
  assert.equal(board.readings.at(-1),'portes validées, 0 sur 3');
  for(const car of [{finished:true},{eliminated:true},{gates:4}]) {
    board.draw(state,{gates:0,...car},'fr');
    assert.equal(board.marks.length,0);
    assert.equal(board.readings.at(-1),'');
    board.draw(state,{gates:0},'fr');
  }
  board.draw({mode:'sprint',totalCheckpoints:1},{gates:0},'fr');
  assert.equal(board.marks.length,0);
  assert.equal(board.readings.at(-1),'');
}

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const courses=[...engine.catalog.tracks,...engine.catalog.season.stages];
assert.equal(courses.length,9);
for (const course of courses) {
  const board=gateStrip();
  const [steer,delay]=starts[course.id];
  engine.start({track:course.trackID??course.id,mode:course.trackID?'special':'freeLaps',
    specialStageID:course.trackID?course.id:undefined,driver:'lola',seed:42});
  let state=engine.step(0), missed=false;
  const steps=[];
  const sign=signFixture(engine.catalog);
  for (let tick=0;tick<365;tick++) {
    const player=state.racers[0], angle=player.guideHeading-player.heading;
    const guide=pauseGuide(player,false,'fr');
    if (player.falling || player.recovery>0) {
      assert.equal(guide.sector,null);
    } else {
      // The frozen cue can round by half a sector. Check the sign and wrap
      // against the actual steering target, independent of camera framing.
      assert.notEqual(guide.sector,null);
      assert.ok(Math.cos(angle+guide.sector*Math.PI/4)>=Math.cos(Math.PI/8)-1e-10,course.id);
    }
    const steering=missed ? Math.max(-1,Math.min(1,2.3*Math.atan2(Math.sin(angle),Math.cos(angle))))
      : state.roundTime<delay?0:steer;
    state=engine.step(.1,{steering});
    const car=state.racers[0];
    sign.draw({...state,cameraMode:'cockpit'},true,'fr');
    if (!sign.root.hidden) {
      assert.equal(sign.root.dataset.gate,String(car.nextGate),course.id);
      const angle=parseFloat(sign.style.value.slice(7))*Math.PI/180;
      assert.ok(Math.cos(car.guideHeading-car.heading+angle)>=Math.cos(25.5*Math.PI/180)-1e-9,course.id);
      if (car.missedCheckpoint) assert.equal(sign.label.textContent,car.returningToGate?'Reviens':'Traverse');
    }
    assert.ok(!car.returningToGate || car.missedCheckpoint);
    assert.ok(state.racers.slice(1).every(r=>!r.returningToGate));
    if (car.missedCheckpoint) missed=true;
    if (!missed) continue;
    assert.equal(car.laps,0);
    // An early crossing cannot advance the paused lap either. Read the
    // driver's current place even when the course is re-used for a special.
    board.draw(state,car,'fr');
    assert.deepEqual(board.steps(),car.gates===1 ? ['passed','next','later'] : ['next','later','later'],course.id);
    const progress=pauseProgress(state,car,'fr');
    assert.ok(progress.spoken.endsWith(board.readings.at(-1)));
    assert.ok(progress.badge.endsWith(course.trackID?'Tour 1/2':'Tour libre 1/3'),course.id);
    assert.ok(progress.spoken.includes('position '+car.rank+' sur 4'),progress.spoken);
    const total=course.gateGeometry.length-1;
    assert.deepEqual(progress.gates,{passed:car.gates,total});
    assert.ok(progress.spoken.endsWith('portes validées, '+car.gates+' sur '+total));
    const step=car.returningToGate?'return':car.missedCheckpoint?'cross':'done';
    if (step!==steps.at(-1)) steps.push(step);
    if (step==='done') {
      assert.equal(car.gates,1);
      break;
    }
    assert.equal(car.gates,0);
  }
  assert.deepEqual(steps,['return','cross','done'],course.id);
}

// Follow real tyre contacts on every layout, including the winter special.
// The seat's centre surface controls handling, not the visible spray.
const hazards={
  breakfast:['coffee','jam'], 'garage-workshop':['oil'],
  'christmas-garden':['ice'], 'etoile-polaire':['ice']
};
for(const course of courses) {
  engine.start({track:course.trackID??course.id,mode:course.trackID?'special':'championship',
    specialStageID:course.trackID?course.id:undefined,driver:'lola',seed:42});
  const seen=new Set();
  for(let i=0;i<200;i++) {
    const {racers:[driver]}=engine.step(.1,{},1.6,true,true);
    if(gripWarning(driver,gateStep(driver))) seen.add(driver.surface);
  }
  assert.deepEqual([...seen],hazards[course.id]??[],course.id);
}

// A live region must not repeat the same instruction every time the car turns.
function seat(index) {
  const path={getAttribute:()=>'needle', setAttribute(name,value){this[name]=value;}};
  const arrow={style:{},querySelector:()=>path};
  const word={writes:0,set textContent(value){this.writes++;this.value=value;},get textContent(){return this.value;}};
  const disc={style:{},textContent:''};
  const label={dataset:{},get value(){return word.textContent+disc.textContent;},get writes(){return word.writes;}};
  const reading={writes:0,set textContent(value){this.writes++;this.value=value;},get textContent(){return this.value;}};
  const nodes={svg:arrow,'.gate-text':label,'.gate-reading':reading,'.gate-word':word,'.gate-number':disc};
  const root={dataset:{},querySelector:selector=>nodes[selector]};
  return {draw:makeGateCue(root,index),arrow,path,reading,label,disc,root};
}
const one=seat(0), two=seat(1);
// The lone sprint gate is a finish for both seats. Rescue and missed-gate
// instructions still take priority, even when the player is very close.
engine.start({mode:'sprint',driver:'lola',secondDriver:'malia',seed:42});
const sprint=engine.step(0);
assert.equal(sprint.totalCheckpoints,1);
for (const [i,driver] of sprint.racers.entries()) {
  const hud=seat(i);
  const show=(car,mode=sprint.mode)=>hud.draw(car,'overhead',sprint.duel,undefined,mode);
  show(driver);
  show({...driver,heading:1});
  assert.equal(hud.label.value,'Porte 1');
  assert.equal(hud.label.dataset.sprint,'true');
  assert.equal(hud.reading.value,'Joueur '+(i+1)+' · Arrivée à la porte 1');
  assert.equal(hud.reading.writes,1);
  assert.equal(pauseGuide(driver,true,'en',sprint.mode).goal,'Finish at gate 1');
  for (const [flags,message] of [[{falling:true},'Chute !'],[{rescueMark:{}},'Retour en piste'],
    [{missedCheckpoint:true},'Porte 1 · Traverse'],[{missedCheckpoint:true,returningToGate:true},'Porte 1 · Reviens'],
    [{finished:true},'Arrivé'],[{eliminated:true},'Abandon']]) {
    show({...driver,...flags});
    assert.equal(hud.label.dataset.sprint,undefined);
    assert.equal(hud.label.value,message);
    assert.equal(pauseGuide({...driver,...flags},true,'fr',sprint.mode).goal,message);
    show(driver);
  }
  show(driver,'championship');
  assert.equal(hud.label.dataset.sprint,undefined);
  assert.equal(hud.reading.value,'Joueur '+(i+1)+' · Porte 1');
}
const car={nextGate:2,missedCheckpoint:true,returningToGate:true,heading:1,guideHeading:.75};
one.draw(car,'overhead',true);
two.draw({...car,returningToGate:false},'overhead',true);
assert.deepEqual([one.reading.textContent,one.label.value],['Joueur 1 · Porte 2 · Reviens','Porte 2 · Reviens']);
assert.deepEqual([two.reading.textContent,two.label.value],['Joueur 2 · Porte 2 · Traverse','Porte 2 · Traverse']);
assert.equal(one.arrow.style.transform,'rotate('+(Math.PI/2-.75)+'rad)');
one.draw(car,'cockpit',true);
assert.equal(one.arrow.style.transform,'rotate(0.25rad)');
assert.equal(one.label.writes,1);
one.draw({...car,falling:true,rescueMark:{}},'cockpit',false);
assert.equal(one.label.value,'Chute !');
assert.notEqual(one.path.d,'needle');
assert.equal(one.arrow.style.transform,'');
one.draw({...car,recovery:.1},'cockpit',false);
assert.equal(one.label.writes,2);
one.draw({...car,rescueMark:{}},'cockpit',false);
assert.equal(one.path.d,'needle');
assert.equal(one.label.value,'Retour en piste');
assert.equal(one.reading.textContent,'Retour en piste');
one.draw({nextGate:0},'overhead',false);
assert.equal(one.label.value,'Arrivée');
assert.equal(one.arrow.style.display,'none');
for(const [status,word] of [['finished','Arrivé'],['eliminated','Abandon']]) {
  const dnf=status==='eliminated';
  const finish=raceFinish(dnf,36.273,'fr');
  const before=one.reading.writes;
  for(let i=0;i<60;i++) one.draw({...car,[status]:true,rescueMark:{}},'overhead',true,finish);
  assert.equal(one.label.value,word);
  assert.equal(one.reading.textContent,'Joueur 1 · '+(dnf?'Course non terminée':'arrivé en 36,27 secondes'));
  assert.equal(one.reading.writes,before+1);
  assert.equal(one.root.dataset.step,dnf?'dnf':'finished');
  assert.equal(one.arrow.style.display,'');
  assert.equal(one.arrow.style.transform,'');
  assert.notEqual(one.path.d,'needle');
}
one.draw(car,'overhead',false);
assert.equal(one.path.d,'needle');
assert.equal(one.reading.textContent,'Porte 2 · Reviens');
assert.equal(two.reading.writes,1);
// The number and colour are independent of the seat, camera and player colour.
for(const [nextGate,colour] of [[1,'#fff035'],[2,'#00dcec'],[3,'#ff329b'],[0,'']]) {
  one.draw({...car,nextGate,missedCheckpoint:false},'overhead',true);
  assert.equal(one.label.value,nextGate?'Porte '+nextGate:'Arrivée');
  assert.equal(one.disc.style.backgroundColor,colour);
  assert.equal(two.disc.textContent,'');
}
one.draw({...car,missedCheckpoint:false},'cockpit',false);
one.draw(car,'cockpit',false);
assert.equal(one.label.value,'Porte 2 · Reviens');
assert.equal(one.disc.textContent,'');
assert.equal(one.disc.style.backgroundColor,'');
// Two drivers can lose grip independently. Rotating the pointer, switching
// cameras or changing the rear spray must not retrigger either announcement.
const first=seat(0), second=seat(1);
const patch={surface:'ice',jumpHeight:0,nextGate:3,heading:0,guideHeading:.75};
for(let tick=0;tick<90;tick++) {
  first.draw({...patch,heading:tick/90},tick%2?'cockpit':'overhead',true);
  second.draw({...patch,surface:'jam'},'overhead',true);
}
assert.equal(first.label.dataset.grip,'Ça glisse');
assert.equal(first.label.value,'Porte 3');
assert.equal(first.reading.value,'Joueur 1 · Glace, ça glisse · Porte 3');
assert.equal(first.reading.writes,1);
assert.equal(first.label.dataset.surface,'ice');
assert.equal(second.label.dataset.surface,'jam');
for (const [surface,name] of [['coffee','Café'],['oil','Huile'],['ice','Glace']]) {
  const before=first.reading.writes;
  for (const camera of ['overhead','cockpit']) first.draw({...patch,surface},camera,true);
  assert.equal(first.label.dataset.surface,surface);
  assert.equal(first.label.dataset.grip,'Ça glisse');
  assert.equal(first.reading.value,'Joueur 1 · '+name+', ça glisse · Porte 3');
  assert.equal(first.reading.writes,before+1);
}
assert.equal(second.label.dataset.grip,'Ça colle');
assert.equal(second.reading.value,'Joueur 2 · La confiture te ralentit · Porte 3');
assert.equal(second.reading.writes,1);
for(const flags of [{surface:undefined},{jumpHeight:.15},{jumpHeight:1},
    {surface:'snow',rearLeftSurface:'ice'},{missedCheckpoint:true},{rescueMark:{}},
    {recovery:.5},{falling:true},{finished:true},{eliminated:true}]) {
  first.draw(patch,'overhead',true);
  first.draw({...patch,...flags},'overhead',true);
  assert.equal(first.label.dataset.grip,undefined);
  assert.equal(first.label.dataset.surface,undefined);
  assert.doesNotMatch(first.reading.value,/glisse/);
  assert.equal(pauseGuide({...patch,...flags},true,'fr').warning,'');
  assert.equal(second.label.dataset.grip,'Ça colle');
}
console.log('Grip and missed gate cues on all nine layouts, two HUD seats and rescue states OK');
