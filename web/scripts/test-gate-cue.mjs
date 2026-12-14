import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {raceFinish} from '../src/race-finish.js';
import {gateStep,gripWarning,makeGateCue,pauseGuide,pauseProgress} from '../src/gate-cue.js';

// A fixed turn loops over the line without passing gate 1. Then use only
// the displayed bearing to drive back to it, including across both tables.
const starts = {
  breakfast:[.8,.4], 'unicorn-bedroom':[-.55,0], 'garage-workshop':[.55,.4],
  'sandbox-square':[-.55,.6], 'forest-picnic':[.55,.4], 'christmas-garden':[.55,.4],
  'seau-express':[.55,0], 'grand-detour':[.55,.4], 'etoile-polaire':[-.55,.8]
};
const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));
const courses=[...engine.catalog.tracks,...engine.catalog.season.stages];
assert.equal(courses.length,9);
for (const course of courses) {
  const [steer,delay]=starts[course.id];
  engine.start({track:course.trackID??course.id,mode:course.trackID?'special':'freeLaps',
    specialStageID:course.trackID?course.id:undefined,driver:'lola',seed:42});
  let state=engine.step(0), missed=false;
  const steps=[];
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
    assert.ok(!car.returningToGate || car.missedCheckpoint);
    assert.ok(state.racers.slice(1).every(r=>!r.returningToGate));
    if (car.missedCheckpoint) missed=true;
    if (!missed) continue;
    assert.equal(car.laps,0);
    // An early crossing cannot advance the paused lap either. Read the
    // driver's current place even when the course is re-used for a special.
    const progress=pauseProgress(state,car,'fr');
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
  const label={dataset:{},writes:0,set textContent(value){this.writes++;this.value=value;},get textContent(){return this.value;}};
  const reading={writes:0,set textContent(value){this.writes++;this.value=value;},get textContent(){return this.value;}};
  const nodes={svg:arrow,'.gate-text':label,'.gate-reading':reading};
  const root={dataset:{},querySelector:selector=>nodes[selector]};
  return {draw:makeGateCue(root,index),arrow,path,reading,label,root};
}
const one=seat(0), two=seat(1);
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
assert.equal(second.label.dataset.grip,'Ça colle');
assert.equal(second.reading.value,'Joueur 2 · La confiture te ralentit · Porte 3');
assert.equal(second.reading.writes,1);
for(const flags of [{surface:undefined},{jumpHeight:.15},{jumpHeight:1},
    {surface:'snow',rearLeftSurface:'ice'},{missedCheckpoint:true},{rescueMark:{}},
    {recovery:.5},{falling:true},{finished:true},{eliminated:true}]) {
  first.draw(patch,'overhead',true);
  first.draw({...patch,...flags},'overhead',true);
  assert.equal(first.label.dataset.grip,undefined);
  assert.doesNotMatch(first.reading.value,/glisse/);
  assert.equal(pauseGuide({...patch,...flags},true,'fr').warning,'');
  assert.equal(second.label.dataset.grip,'Ça colle');
}
console.log('Grip and missed gate cues on all nine layouts, two HUD seats and rescue states OK');
