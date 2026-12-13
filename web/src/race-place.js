import {tr} from './i18n.js';

// A plate is read on demand. Only the next gate owns a live announcement.
export function racePlace(car, count, trial, language) {
  const rank = trial || car.eliminated ? null : car.rank;
  const seat = car.playerIndex == null ? '' : ', ' + tr('Joueur ' + (car.playerIndex + 1),language);
  const status = trial ? 'Chrono' : rank == null ? 'non classé' : 'position ' + rank + ' sur ' + count;
  const badge = trial ? 'Chrono' : rank == null ? '—' : rank === 1 ? '1ᵉʳ' : rank + 'ᵉ';
  return {rank, badge:tr(badge,language), spoken:car.name + seat + ', ' + tr(status,language)};
}

export function makeRacePlace(badge, description) {
  let name, seat, number, total, timeTrial, eliminated, locale;
  return (car, count, trial, language = document.documentElement.lang) => {
    if (car.name === name && car.playerIndex === seat && car.rank === number && car.eliminated === eliminated
        && count === total && trial === timeTrial && language === locale) return;
    name = car.name;
    seat = car.playerIndex;
    number = car.rank;
    eliminated = car.eliminated;
    total = count;
    timeTrial = trial;
    locale = language;
    const place = racePlace(car,count,trial,language);
    badge.dataset.place = String(place.rank ?? '');
    badge.textContent = place.badge;
    description.textContent = place.spoken;
  };
}
