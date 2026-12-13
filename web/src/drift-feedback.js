import {tr} from './i18n.js';

// One timer per seat. Race time freezes with pause, unlike a CSS animation.
// The still badge survives reduced motion. The old mint pulse does not.
export function makeDriftFeedback(panel, index) {
  const title=panel.querySelector('.boost-title');
  const announcement=panel.querySelector('.boost-reward');
  let earnedAt=null;
  return (state, car) => {
    const now=state.roundTime;
    const active=(state.phase==='racing' || state.phase==='finishing') && !car.finished && !car.falling;
    if (active && (car.events & 16) && earnedAt!==now) {
      earnedAt=now;
      const points=Math.round(car.driftGain*100);
      const gain=car.driftGain>0 ? '+'+(points||'<1')+' %' : '+';
      title.textContent=gain;
      title.classList.add('gained');
      const player=state.duel ? 'J'+(index+1)+' · ' : '';
      const spoken=car.driftGain>0 && !points ? 'moins de 1 %' : gain;
      announcement.textContent=tr(player+'DÉRAPAGE · TURBO '+spoken);
    }
    if (earnedAt===null) return;
    const age=now-earnedAt;
    if (!active || age<0 || age>=1.1) {
      title.textContent='Turbo';
      title.classList.remove('gained');
      announcement.textContent='';
      earnedAt=null;
    }
    panel.classList.toggle('earned',earnedAt!==null && !state.reduced && age<.55);
  };
}
