import {tr} from './i18n.js';
import {makeDriftFeedback} from './drift-feedback.js';

const labels={ready:'Prêt',active:'Actif',charging:'Recharge',release:'Relâcher',unavailable:'En attente'};
const bonuses={drafting:'Aspiration ×2',bridge:'Pont ×2',jump:'Saut ×2'};

// Releasing an exhausted turbo and banking a brake drift are different
// actions. After brake release the engine briefly waits for the tyres to grip.
export function turboGaugeText(player,duel,percent,state,braking,driftReady,language,bonus) {
  const label=tr(duel ? 'Réserve de turbo J'+(player+1) : 'Réserve de turbo',language);
  const normal=driftReady ? tr(braking?'Relâche le frein':'Redresse',language) : tr(labels[state],language);
  const status=bonus ? tr(bonuses[bonus],language) : normal;
  const action=!driftReady && state==='release' ? tr('Relâche le turbo',language) : normal;
  const description=(bonus ? status+', ' : '')+action+(braking && !driftReady ? ', '+tr('Frein',language) : '');
  return {label,status,description,value:percent+' %'};
}

export function makeTurboGauge(panel,index) {
  const meter=panel.querySelector('meter'), fill=panel.querySelector('.boost-track span');
  const status=panel.querySelector('.boost-title + span'), amount=panel.querySelector('b');
  const feedback=makeDriftFeedback(panel,index);
  let lastPercent,lastState,lastBrake,lastDrift,lastBonus,lastDuel,lastLanguage,lastThreshold;
  return (s,car,language=document.documentElement.lang)=>{
    // Read the same mapped controls as the rear lamps, including swapped buttons.
    const controls=index ? s.input?.second : s.input;
    const driving=!s.demo && s.phase==='racing' && !car.finished && !car.eliminated && !car.falling && !car.recovery;
    const braking=driving && !!controls?.brake;
    const drift=driving && car.driftChargeReady;
    const bonus=driving && !drift && (car.turboState==='ready' || car.turboState==='charging')
      ? car.rechargeBonus : undefined;
    const percent=Math.round(car.boost*100);
    if (meter.value!==car.boost) {
      meter.value=car.boost;
      fill.style.transform='scaleX('+car.boost+')';
    }
    if (car.boostStartCharge!==lastThreshold) {
      lastThreshold=car.boostStartCharge;
      panel.style.setProperty('--boost-start',(lastThreshold*100)+'%');
    }
    // The meter is read on demand. Keep the live region for earned points.
    if (percent!==lastPercent || car.turboState!==lastState || braking!==lastBrake ||
        drift!==lastDrift || bonus!==lastBonus || s.duel!==lastDuel || language!==lastLanguage) {
      const text=turboGaugeText(index,s.duel,percent,car.turboState,braking,drift,language,bonus);
      if (meter.getAttribute('aria-label')!==text.label) meter.setAttribute('aria-label',text.label);
      // Chromium exposes numeric meter values but can omit aria-valuetext.
      // Keep the action in the accessible description, separate from charge.
      if (meter.getAttribute('aria-description')!==text.description) meter.setAttribute('aria-description',text.description);
      if (percent!==lastPercent) meter.setAttribute('aria-valuetext',text.value);
      if (status.textContent!==text.status) status.textContent=text.status;
      if (percent!==lastPercent) amount.textContent=text.value;
      if (car.turboState!==lastState) panel.dataset.state=car.turboState;
      panel.classList.toggle('braking',braking);
      panel.classList.toggle('drifting',drift);
      panel.classList.toggle('bonus',!!bonus);
      lastPercent=percent; lastState=car.turboState; lastBrake=braking;
      lastDrift=drift; lastBonus=bonus; lastDuel=s.duel; lastLanguage=language;
    }
    feedback(s,car);
  };
}
