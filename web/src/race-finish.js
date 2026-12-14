import {tr} from './i18n.js';

export function timeText(seconds, precision = 1) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const scale = 10 ** precision, ticks = Math.floor(Math.max(0, seconds) * scale);
  return Math.floor(ticks / (60 * scale)) + ':' + ((ticks % (60 * scale)) / scale).toFixed(precision).padStart(3 + precision, '0');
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
  const singular=language==='en' ? part===100 : part<200;
  const number=(part/100).toFixed(2).replace('.',language==='en'?'.':',');
  const prefix=minutes ? minutes+(minutes===1?' minute':' minutes') : '';
  const tail=minutes && !part ? '' : number+' '+tr(singular?'seconde':'secondes',language);
  const duration=[prefix,tail].filter(Boolean).join(' ');
  return {title,time:timeText(seconds,2),spoken:tr('arrivé en',language)+' '+duration};
}
