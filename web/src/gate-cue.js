import {ghostIcon} from './ghost-marker.js';
import {tr} from './i18n.js';
import {gateColour} from './gate-palette.js';
import {startSignal} from './start-signal.js';
import {driverFinish,finishWatch,pauseClock} from './race-finish.js';
import {heatLabel,raceLap} from './race-lap.js';
import {racePlace} from './race-place.js';

// A missed gate is still owed until Core registers a forward crossing.
// The return flag changes the instruction, never the lap or checkpoint count.
export function gateStep(car) {
  if (car.finished || car.eliminated) return 'done';
  if (car.falling || car.recovery > 0) return 'fall';
  if (car.rescueMark) return 'land';
  if (!car.nextGate || !car.missedCheckpoint) return 'route';
  return car.returningToGate ? 'return' : 'cross';
}

function sprintFinish(car,step,mode) {
  return mode==='sprint' && step==='route' && car.nextGate===1;
}

export function gateMessage(car,step,mode) {
  if (step==='done') return car.finished ? 'Arrivé' : 'Abandon';
  if (step==='fall') return 'Chute !';
  if (step==='land') return 'Retour en piste';
  if (sprintFinish(car,step,mode)) return 'Arrivée à la porte 1';
  if (!car.nextGate) return 'Arrivée';
  const gate='Porte '+car.nextGate;
  if (step==='return') return gate+' · Reviens';
  if (step==='cross') return gate+' · Traverse';
  return gate;
}

// Draw at HUD resolution. The live timing cue owns the announcement, so
// this larger, optional cockpit sign never adds a second spoken instruction.
export function makeCockpitGuide(root,catalog) {
  const arrow=root.querySelector('svg'), label=root.querySelector('span'), badge=root.querySelector('b');
  const tracks=new Map(catalog.tracks.map(track=>[track.id,track]));
  let sector;
  return (state,enabled,language=document.documentElement.lang)=>{
    const p=state.racers[0], step=gateStep(p);
    // Reserve the sign's place during the launch and recovery as well.
    if (root.dataset.enabled!==String(enabled)) root.dataset.enabled=String(enabled);
    if (!enabled || state.duel || state.cameraMode!=='cockpit' || state.phase!=='racing' ||
        startSignal(state,language) || step==='done' || step==='fall' || step==='land') {
      if (!root.hidden) root.hidden=true;
      sector=undefined;
      return;
    }
    if (root.hidden) root.hidden=false;

    const track=state.seasonTrack ?? tracks.get(state.track);
    const target=track.checkpoints[p.gates] ?? track.finish;
    const dx=target.x-p.x, dy=target.y-p.y;
    const bearing=Number.isFinite(p.guideHeading) ? p.guideHeading : Math.atan2(dy,dx);
    const error=p.heading-bearing;
    const turn=Math.atan2(Math.sin(error),Math.cos(error));
    const brake=p.speed>115 && Math.abs(turn)>.66 && Math.hypot(dx,dy)<p.speed*1.35;
    const action=step==='route' && brake ? 'brake' : step;
    const number=target===track.finish ? '0' : String(p.gates+1);
    const text=action==='cross' && language==='en' ? 'Drive through' :
      tr(action==='return' ? 'Reviens' : action==='cross' ? 'Traverse' :
        action==='brake' ? 'Frein' : number==='0' ? 'LIGNE' : 'Porte',language);
    // Three degrees of hysteresis either side of a 45° sector boundary.
    // Reset on a new target or instruction, including returns from a rescue.
    const angle=(turn*4/Math.PI+8)%8;
    const delta=Math.abs(angle-(sector ?? angle));
    if (sector===undefined || root.dataset.gate!==number || root.dataset.action!==action ||
        Math.min(delta,8-delta)>.5+3/45) {
      const next=Math.round(angle)%8;
      if (next!==sector) arrow.style.transform='rotate('+next*45+'deg)';
      sector=next;
    }
    if (root.dataset.gate!==number) {
      root.dataset.gate=number;
      root.style.setProperty('--enamel',gateColour(number));
      badge.textContent=number==='0' ? '' : number;
    }
    if (root.dataset.action!==action) root.dataset.action=action;
    if (label.textContent!==text) label.textContent=text;
  };
}

// The handling model samples the centre, not the rear tyre effects. At a
// jump height of .15 both the speed penalty and reduced traction stop.
const grip = {
  ice:    {badge:'Ça glisse', detail:'Glace, ça glisse'},
  oil:    {badge:'Ça glisse', detail:'Huile, ça glisse'},
  coffee: {badge:'Ça glisse', detail:'Café, ça glisse'},
  jam:    {badge:'Ça colle', detail:'La confiture te ralentit'}
};

export function surfaceHint(surface) {
  return Object.hasOwn(grip,surface) ? grip[surface] : null;
}

export function gripWarning(car,step) {
  if (step!=='route' || !Number.isFinite(car.jumpHeight) || car.jumpHeight>=.15) return null;
  return surfaceHint(car.surface);
}

// Read the route from the driver's seat, even in overhead view. Keep this
// snapshot in the pause dialog so turning doesn't retrigger a live region.
const turns=['Tout droit','Un peu à droite','À droite','À droite toute',
  'Demi-tour','À gauche toute','À gauche','Un peu à gauche'];

export function pauseGuide(car,duel,language,mode) {
  const step=gateStep(car);
  const player=duel ? tr('Joueur '+(car.playerIndex+1),language) : '';
  const goal=tr(gateMessage(car,step,mode),language);
  const warning=tr(gripWarning(car,step)?.detail ?? '',language);
  if (step==='done' || step==='fall' || !Number.isFinite(car.guideHeading) || !Number.isFinite(car.heading)) {
    return {player,goal,sector:null,direction:'',warning};
  }
  const delta=car.heading-car.guideHeading;
  const bearing=Math.atan2(Math.sin(delta),Math.cos(delta));
  const sector=(8+Math.sign(bearing)*Math.round(Math.abs(bearing)/(Math.PI/4)))%8;
  return {player,goal,sector,direction:tr(turns[sector],language),warning};
}

function gateCount(state,car) {
  const total=state.totalCheckpoints;
  return state.mode!=='sprint' && !car.finished && !car.eliminated &&
    Number.isInteger(total) && total>0 && Number.isInteger(car.gates) && car.gates>=0 && car.gates<=total
    ? total : 0;
}

function gatesReading(passed,total,language) {
  return tr('portes validées',language)+', '+passed+' '+tr('sur',language)+' '+total;
}

// Keep the tally outside the live announcement. The gate number, steering
// arrow and grip warnings still use the exact same space and priority.
export function makeGateProgress(strip,description) {
  let lastPassed,lastTotal,lastLanguage;
  return (state,car,language)=>{
    const total=gateCount(state,car), passed=car.gates;
    if (total===lastTotal && passed===lastPassed && language===lastLanguage) return;
    if (total!==lastTotal) {
      strip.replaceChildren();
      for (let i=0;i<total;i++) {
        const mark=strip.ownerDocument.createElement('i');
        mark.style.setProperty('--enamel',gateColour(i+1));
        strip.append(mark);
      }
    }
    for (let i=0;i<total;i++) {
      const mark=strip.children[i];
      const step=i<passed?'passed':i===passed?'next':'later';
      if (mark.dataset.step!==step) mark.dataset.step=step;
    }
    description.textContent=total ? gatesReading(passed,total,language) : '';
    lastPassed=passed;
    lastTotal=total;
    lastLanguage=language;
  };
}

// Read the exact paused frame, not the last (throttled) HUD update.
// A driver who has finished can still be waiting for the other player.
export function pauseProgress(state,car,language) {
  const place=racePlace(car,state.racers.length,state.mode==='timeTrial',language);
  if (state.mode==='sprint') {
    const heat=heatLabel(state.round,language);
    return {badge:heat,spoken:place.spoken+', '+heat,gates:null};
  }
  const lap=raceLap(car.lap,state.laps,state.mode==='freeLaps' && !state.duel,car.finished || car.eliminated,language);
  const badge=[place.rank==null ? '' : place.badge,lap.spoken ? lap.badge : ''].filter(Boolean).join(' · ');
  // The finish line is separate. A missed gate, a fall or a rescue
  // keeps the count actually earned on this lap by this driver.
  const passed=car.gates, total=gateCount(state,car);
  const gates=total ? {passed,total} : null;
  const cleared=gates ? gatesReading(passed,total,language) : '';
  const spoken=[place.spoken,lap.spoken,cleared].filter(Boolean).join(', ');
  return {badge,spoken,gates};
}

export function pauseGuidance(state,plan,crewFor) {
  const group=document.createElement('div');
  group.id='pause-guidance';
  group.tabIndex=0;
  group.setAttribute('role','group');
  const language=document.documentElement.lang;
  const header=document.createElement('header');
  const caption=document.createElement('h3');
  caption.id='pause-guidance-title';
  group.setAttribute('aria-labelledby',caption.id);
  caption.textContent=tr('Guidage au volant');
  header.append(caption);
  if (plan?.seats) {
    group.classList.add('duel-plan');
    const track=document.createElement('span');
    track.className='pause-track';
    track.textContent=tr(plan.title);
    header.append(track);
  }
  const clock=pauseClock(state,language);
  const watch=clock ? null : finishWatch(state,language);
  if (clock || watch) {
    const status=document.createElement('span');
    status.className=clock ? 'pause-clock' : 'finish-watch';
    status.setAttribute('aria-hidden','true');
    status.textContent=clock ? clock.time : watch.badge;
    const reading=document.createElement('span');
    reading.className=clock ? 'pause-duration' : 'watch-reading';
    reading.textContent=(clock || watch).spoken;
    header.append(status,reading);
  }
  group.append(header);
  const drivers=state.racers.filter(car=>car.playerIndex!=null);
  for (const car of drivers) {
    const {player,goal,sector,direction,warning}=pauseGuide(car,drivers.length>1,language,state.mode);
    // Read the saved grid, including each player's own paint after a lane swap.
    const crew=crewFor(car);
    const name=tr(crew.name);
    const model=[tr(crew.vehicle),tr(crew.paint)].filter(Boolean).join(' · ');
    const progress=pauseProgress(state,{...car,name:name+', '+model},language);
    const finish=driverFinish(state,car,language);
    const row=document.createElement('div');
    const summary=document.createElement('div');
    summary.className='pause-progress';
    const identity=document.createElement('span');
    identity.className='pause-crew';
    identity.setAttribute('aria-hidden','true');
    const label=document.createElement('span');
    label.textContent=name;
    const vehicle=document.createElement('span');
    vehicle.textContent=model;
    label.append(vehicle);
    identity.append(crew.badge,label);
    summary.append(identity);
    if (player) {
      const seat=document.createElement('b');
      seat.setAttribute('aria-hidden','true');
      seat.textContent=player;
      summary.append(seat);
    }
    if (progress.badge) {
      const badge=document.createElement('small');
      badge.setAttribute('aria-hidden','true');
      badge.textContent=progress.badge;
      summary.append(badge);
    }
    if (progress.gates) {
      const {passed,total}=progress.gates;
      const strip=document.createElement('span');
      strip.className='pause-gates';
      strip.setAttribute('aria-hidden','true');
      for (let i=0;i<total;i++) {
        const dot=document.createElement('span');
        dot.dataset.step=i<passed?'passed':i===passed?'next':'later';
        if (i===passed) dot.style.backgroundColor=gateColour(i+1);
        dot.textContent=i<passed?'✓':String(i+1);
        strip.append(dot);
      }
      summary.append(strip);
    }
    // The full reading names the driver and seat once, even for two
    // identical cars. Leave the arrows and the fraction out of speech.
    const reading=document.createElement('span');
    reading.className='pause-reading';
    reading.textContent=finish ? progress.spoken+', '+finish.spoken : progress.spoken;
    summary.append(reading);
    if (warning) {
      const detail=document.createElement('span');
      detail.className='grip-detail';
      detail.dataset.surface=car.surface;
      detail.textContent=warning;
      summary.append(detail);
    }
    row.append(summary);
    const target=document.createElement('span');
    if (finish) {
      target.setAttribute('aria-hidden','true');
      target.textContent=finish.title;
      if (finish.time!=='—') {
        const time=document.createElement('span');
        time.className='pause-finish';
        time.textContent=finish.time;
        target.append(' ',time);
      }
    } else target.textContent=goal;
    row.append(target);
    if (direction) {
      const turn=document.createElement('strong');
      const arrow=document.createElement('i');
      arrow.setAttribute('aria-hidden','true');
      arrow.style.transform='rotate('+sector*45+'deg)';
      turn.append(arrow,direction);
      row.append(turn);
    }
    if (plan?.seats) {
      row.append(plan.seats[car.playerIndex]);
    } else if (plan) {
      const course=document.createElement('h4');
      course.textContent=tr(plan.title);
      row.prepend(course);
      if (plan.leader || plan.replay) {
        const key=document.createElement('p');
        key.className='pause-key';
        if (plan.leader) {
          key.classList.add('pause-leader');
          key.style.setProperty('--paint',plan.leader.color);
          key.textContent=tr('En tête')+' · '+tr(plan.leader.name);
        } else key.append(ghostIcon(),tr(plan.replay));
        row.append(key);
      }
    }
    group.append(row);
  }
  if (plan?.map) group.append(plan.map);
  return group;
}

const symbols={
  finished:'M1 10l3-3 4 4 8-9 3 3L8 17Z',
  dnf:'M2 5l3-3 5 5 5-5 3 3-5 5 5 5-3 3-5-5-5 5-3-3 5-5Z',
  fall:'M8 1h4v7h5l-7 7-7-7h5ZM2 17h16v2H2Z'
};

export function makeGateCue(root, seat) {
  const arrow=root.querySelector('svg'), glyph=arrow.querySelector('path');
  const label=root.querySelector('.gate-text'), reading=root.querySelector('.gate-reading');
  const word=root.querySelector('.gate-word'), disc=root.querySelector('.gate-number');
  const pointer=glyph.getAttribute('d');
  return (car,cameraMode,duel,finish,mode) => {
    const step=gateStep(car);
    const who=duel ? tr('Joueur '+(seat+1))+' · ' : '';
    const text=finish?.title ?? tr(gateMessage(car,step,mode));
    const sprint=sprintFinish(car,step,mode);
    if (sprint!==Boolean(label.dataset.sprint)) {
      if (sprint) label.dataset.sprint='true';
      else delete label.dataset.sprint;
    }
    // Update the whole announcement once, including a simultaneous seat
    // and time change. Only the arrow turns between two instructions.
    const warning=gripWarning(car,step);
    const badge=warning ? tr(warning.badge) : undefined;
    if (label.dataset.grip!==badge) {
      if (warning) label.dataset.grip=badge;
      else delete label.dataset.grip;
    }
    // Coffee, oil and ice have the same short warning in both languages.
    const surface=warning ? car.surface : undefined;
    if (label.dataset.surface!==surface) {
      if (surface) label.dataset.surface=surface;
      else delete label.dataset.surface;
    }
    const spoken=who+(warning ? tr(warning.detail)+' · ' : '')+(finish?.spoken ?? text);
    if (reading.textContent!==spoken) reading.textContent=spoken;
    // Leave room for the full instruction when a gate was missed. The
    // complete, localized status above is the only live announcement.
    const number=step==='route' && car.nextGate ? String(car.nextGate) : '';
    const caption=number ? tr('Porte')+' ' : text;
    if (word.textContent!==caption) word.textContent=caption;
    if (disc.textContent!==number) {
      disc.textContent=number;
      disc.style.backgroundColor=number ? gateColour(number) : '';
    }
    const marker=step==='done' ? (car.eliminated?'dnf':'finished') : step;
    if (root.dataset.step!==marker) {
      root.dataset.step=marker;
      glyph.setAttribute('d',symbols[marker] ?? pointer);
    }
    const bearing=(cameraMode==='cockpit' ? car.heading : Math.PI/2) - car.guideHeading;
    const direction=step!=='done' && step!=='fall' && Number.isFinite(car.guideHeading) && Number.isFinite(bearing);
    arrow.style.display=direction || step==='fall' || step==='done' ? '' : 'none';
    arrow.style.transform=direction ? 'rotate('+bearing+'rad)' : '';
  };
}
