import {tr} from './i18n.js';

// Match the precision of recorded splits. A tie is neither a gain nor a loss.
export function trialGap(delta, friend, language = document.documentElement.lang) {
  if (!Number.isFinite(delta)) return null;
  const ms = Math.round(Math.abs(delta) * 1000);
  const label = key => tr(key, language);
  if (!ms) {
    const summary = label(friend ? 'Égalité avec le fantôme ami.' : 'Égalité avec ton record.');
    return {step:'tie', badge:label('Égalité'), summary, spoken:summary};
  }
  const ahead = delta < 0;
  const reference = friend
    ? label(ahead ? 'Avance sur le fantôme ami ·' : 'Retard sur le fantôme ami ·')
    : label(ahead ? 'Avance sur ton record ·' : 'Retard sur ton record ·');
  const small = ms < 1000;
  const value = small ? String(ms) : (ms / 1000).toFixed(3).replace('.',language === 'en' ? '.' : ',');
  const unit = small ? (ms === 1 ? 'milliseconde' : 'millisecondes')
    : (ms === 1000 || (language === 'fr' && ms < 2000) ? 'seconde' : 'secondes');
  const amount = value + (small ? ' ms' : ' s');
  return {
    step:ahead ? 'ahead' : 'behind',
    badge:label(ahead ? 'Avance' : 'Retard') + ' ' + amount,
    summary:reference + ' ' + amount,
    spoken:reference + ' ' + value + ' ' + label(unit)
  };
}

// TimeTrialAttempt rounds each split before subtracting. Do the same
// at the line, keeping the live checkpoint delta until the run is complete.
export function trialDelta(state) {
  const finish=state.trial?.splitsMs?.at(-1);
  if (Number.isSafeInteger(finish) && Number.isFinite(state.referenceTime)) {
    return (finish-Math.round(state.referenceTime*1000))/1000;
  }
  return state.checkpointDelta;
}

// The next gate already owns the live announcement. Keep the gap readable
// on demand, with no repeated mutations while the clock is running.
export function makeTrialGap(badge, description) {
  let previous, opponent, locale;
  return (state, language = document.documentElement.lang) => {
    const delta = state.mode === 'timeTrial' ? trialDelta(state) : null;
    if (Object.is(previous,delta) && opponent === state.friendChallenge && locale === language) return;
    previous = delta;
    opponent = state.friendChallenge;
    locale = language;
    const gap = trialGap(delta,opponent,locale);
    badge.textContent = gap?.badge ?? '';
    if (gap) badge.dataset.step = gap.step;
    else delete badge.dataset.step;
    description.textContent = gap?.spoken ?? '';
  };
}
