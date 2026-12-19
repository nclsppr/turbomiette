import {tr} from './i18n.js';

export function timeText(seconds, precision = 1) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const scale = 10 ** precision, ticks = Math.floor(Math.max(0, seconds) * scale);
  return Math.floor(ticks / (60 * scale)) + ':' + ((ticks % (60 * scale)) / scale).toFixed(precision).padStart(3 + precision, '0');
}

// Same rounding as SpecialRaceResult.swift. Preserve the first displayed
// time and derive the second from the total in integer milliseconds.
export function sprintTimes(total,second) {
  const seconds=ms=>(ms/1000).toFixed(3);
  const sum=Math.round(total*1000);
  const time=seconds(sum)+' s';
  if (second==null) return {time};
  const first=Math.round((total-second)*1000);
  return {time,split:seconds(first)+' +\u00a0'+seconds(sum-first)+'\u00a0s'};
}

function secondsText(ticks,language) {
  const number=(ticks/100).toFixed(2).replace('.',language==='en'?'.':',');
  const singular=language==='en' ? ticks===100 : ticks<200;
  return {number,spoken:number+' '+tr(singular?'seconde':'secondes',language)};
}

// Compare the two local seats, even when both chose the same driver and
// a rival took gold. Subtract the displayed clocks, not the raw seconds.
export function duelGap(state,language) {
  if (!state.duel || !state.racerIDs || !state.results) return null;
  const [one,two]=state.racerIDs.slice(0,2).map(id=>state.results.find(r=>r.id===id));
  if (![one,two].every(r=>r && !r.isDNF && r.rank>0 &&
      Number.isFinite(r.finishTime) && r.finishTime>=0) || one.rank===two.rank) return null;
  const [a,b]=one.rank<two.rank ? [1,2] : [2,1];
  const ticks=Math.abs(Math.floor(one.finishTime*100)-Math.floor(two.finishTime*100));
  const ahead=tr('devant',language);
  const order=tr('J'+a,language)+' '+ahead+' '+tr('J'+b,language);
  const spokenOrder=tr('Joueur '+a,language)+' '+ahead+' '+tr('Joueur '+b,language);
  const seconds=secondsText(ticks,language);
  const amount=ticks ? seconds.number+' s' : tr('Même centième',language);
  const gap=ticks ? tr('Écart de',language)+' '+seconds.spoken : amount;
  return {order,amount,spoken:'Duel. '+spokenOrder+'. '+gap+'.'};
}

// Speak durations in minutes and seconds so a stopwatch is never read
// as a time of day. Use the same hundredth as the finish line and podium.
function raceDuration(seconds,language) {
  if (!Number.isFinite(seconds) || seconds<0) return null;
  const ticks=Math.floor(seconds*100);
  const minutes=Math.floor(ticks/6000);
  const part=ticks%6000;
  const prefix=minutes ? minutes+(minutes===1?' minute':' minutes') : '';
  const tail=minutes && !part ? '' : secondsText(part,language).spoken;
  return {time:timeText(seconds,2),spoken:[prefix,tail].filter(Boolean).join(' ')};
}

// In pause and between two human finishes, read the same hundredths.
// The shared clock becomes misleading during the AI grace
// period, when every human has a frozen result but the race is still running.
export function pauseClock(state,language) {
  if (state.phase!=='racing' || !state.racers.some(car=>car.playerIndex!=null && !car.finished && !car.eliminated)) return null;
  const clock=raceDuration(state.roundTime,language);
  return clock && {time:clock.time,spoken:tr('Temps écoulé',language)+', '+clock.spoken};
}

export function raceFinish(isDNF,seconds,language) {
  const title=tr(isDNF?'Abandon':'Arrivé',language);
  const duration=isDNF ? null : raceDuration(seconds,language);
  if (!duration) return {title,time:'—',spoken:isDNF?tr('Course non terminée',language):title};
  return {title,time:duration.time,spoken:tr('arrivé en',language)+' '+duration.spoken};
}

export function driverFinish(state,car,language) {
  if (!car.finished && !car.eliminated) return null;
  const result=state.results.find(item=>item.id===car.id);
  return raceFinish(car.eliminated || result?.isDNF, result?.finishTime, language);
}

// The camera follows the remaining drivers once a player crosses the line.
// Describe it on the first finisher's plate, outside the live time announcement.
export function finishWatch(state,language) {
  if (state.phase!=='racing' && state.phase!=='finishing') return null;
  let first, player, remaining=0;
  for (const car of state.racers) {
    if (car.eliminated) continue;
    if (car.finished) {
      if (car.playerIndex!=null && (!first || car.rank<first.rank)) first=car;
    } else {
      remaining++;
      // A fall or a recovery does not end a player's race.
      if (car.playerIndex!=null) player=car.playerIndex;
    }
  }
  if (!first) return null;
  const seat=first.playerIndex;
  if (state.phase==='finishing') {
    // The flag is already on screen. Preview the podium's official gap
    // only when both human seats are classified, including a dead heat.
    if (state.mode==='sprint') {
      const badge=tr('Arrivée à la porte 1',language);
      return {seat,badge,spoken:badge};
    }
    const gap=duelGap(state,language);
    if (gap) return {seat,badge:gap.order+' · '+gap.amount,spoken:gap.spoken};
    const badge=tr('Course terminée',language);
    return {seat,badge,spoken:badge};
  }
  if (!remaining) return null;
  const badge=player!=null ? tr('J'+(player+1),language)+' '+tr('en piste',language)
    : remaining+' '+tr(remaining===1?'pilote en piste':'pilotes en piste',language);
  const spoken=player!=null ? tr('Joueur '+(player+1),language)+' '+tr('encore en piste',language)
    : remaining+' '+tr(remaining===1?'pilote encore en piste':'pilotes encore en piste',language);
  return {seat,badge,spoken};
}

// The finish cue reads the frozen time in its live region. Keep the moving
// clock in ordinary text outside that region so it can be read on demand.
export function makeRaceClock(clock,badge,reading) {
  function show(element,text) {
    if (element.textContent!==text) element.textContent=text;
  }
  return (state,seat,finish,watch,language)=>{
    const active=watch && !finish ? pauseClock(state,language) : null;
    const hidden=!!(finish || active);
    const wasHidden=clock.hasAttribute('aria-hidden');
    if (hidden || wasHidden) {
      const banner=watch?.seat===seat ? watch : null;
      show(badge,banner?.badge ?? '');
      show(reading,banner?.spoken ?? active?.spoken ?? '');
    }
    show(clock,finish?.time ?? active?.time ?? timeText(state.roundTime));
    if (hidden!==wasHidden) {
      if (hidden) clock.setAttribute('aria-hidden','true');
      else clock.removeAttribute('aria-hidden');
    }
  };
}
