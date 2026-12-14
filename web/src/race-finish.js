import {tr} from './i18n.js';

export function timeText(seconds, precision = 1) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const scale = 10 ** precision, ticks = Math.floor(Math.max(0, seconds) * scale);
  return Math.floor(ticks / (60 * scale)) + ':' + ((ticks % (60 * scale)) / scale).toFixed(precision).padStart(3 + precision, '0');
}

function secondsText(ticks,language) {
  const number=(ticks/100).toFixed(2).replace('.',language==='en'?'.':',');
  const singular=language==='en' ? ticks===100 : ticks<200;
  return {number,spoken:number+' '+tr(singular?'seconde':'secondes',language)};
}

// Compare the two local seats, even when both chose the same driver and
// a rival took gold. Subtract the displayed clocks, not the raw seconds.
export function duelGap(state,language) {
  if (!state.duel) return null;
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

// Keep the finish line and podium on the same hundredth. Read a duration
// rather than a clock time, including in a duel while the other car races.
export function raceFinish(isDNF,seconds,language) {
  const title=tr(isDNF?'Abandon':'Arrivé',language);
  if (isDNF || !Number.isFinite(seconds) || seconds<0) {
    return {title,time:'—',spoken:isDNF?tr('Course non terminée',language):title};
  }
  const ticks=Math.floor(seconds*100);
  const minutes=Math.floor(ticks/6000);
  const part=ticks%6000;
  const prefix=minutes ? minutes+(minutes===1?' minute':' minutes') : '';
  const tail=minutes && !part ? '' : secondsText(part,language).spoken;
  const duration=[prefix,tail].filter(Boolean).join(' ');
  return {title,time:timeText(seconds,2),spoken:tr('arrivé en',language)+' '+duration};
}
