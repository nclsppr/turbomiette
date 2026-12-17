import {tr} from './i18n.js';

// The gate status already announces the finish or DNF. Keep the final
// fraction visible as a record, without reading it as a lap still to drive.
export function raceLap(number,total,free,done,language) {
  const current=Math.min(number,total);
  const final=!done && current===total;
  const badge=tr(free?'Tour libre':'Tour',language)+' '+current+'/'+total;
  const spoken=done ? '' : tr(free?'tour libre':'tour',language)+' '+current+' '+tr('sur',language)+' '+total
    + (final ? ', '+tr('dernier tour',language) : '');
  return {badge,spoken,final};
}

export function heatLabel(round,language) {
  return tr('Manche',language)+' '+round+'/2';
}

export function makeRaceLap(badge,description) {
  let lastNumber,lastTotal,lastFree,lastDone,lastLanguage;
  return (s,car,language=document.documentElement.lang)=>{
    if (s.mode==='sprint') {
      lastNumber=undefined;
      const label=heatLabel(s.round,language);
      if (badge.textContent!==label) {
        badge.textContent=label;
        badge.dataset.final='false';
        description.textContent=label;
      }
      return;
    }
    const free=s.mode==='freeLaps' && !s.duel;
    const done=car.finished || car.eliminated;
    if (lastNumber===car.lap && lastTotal===s.laps && lastFree===free && lastDone===done && lastLanguage===language) return;
    lastNumber=car.lap;
    lastTotal=s.laps;
    lastFree=free;
    lastDone=done;
    lastLanguage=language;
    const lap=raceLap(car.lap,s.laps,free,done,language);
    badge.textContent=lap.badge;
    badge.dataset.final=String(lap.final);
    description.textContent=lap.spoken;
  };
}
