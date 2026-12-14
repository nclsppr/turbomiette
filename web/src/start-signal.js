import {tr} from './i18n.js';

// Read the race clock, including after a pause or a new grid. The lamps
// count down with the digit so the signal never depends on colour alone.
export function startSignal({phase,countdown,roundTime},language) {
  if (phase==='countdown') {
    const lights=Math.max(1,Math.min(3,Math.ceil(countdown)));
    const digit=String(lights);
    return {lights,digit,spoken:lights===3 ? tr('Départ dans 3',language) : digit};
  }
  if (phase==='racing' && roundTime<.9) return {lights:0,digit:'',spoken:tr('Partez !',language)};
  return null;
}

export function makeStartSignal(signal,reading) {
  let previous,locale;
  return (state,language=document.documentElement.lang)=>{
    const {phase}=state;
    const start=startSignal(state,language);
    const step=start?.lights ?? phase;
    if (previous===step && language===locale) return;
    previous=step;
    locale=language;
    // Keep #signal empty while driving. The live region shows the same
    // launch cue that it reads, without a second copy in the AX tree.
    const message=phase==='loading' ? tr('Préparation du circuit…',language)
      : phase==='finishing' ? tr('Arrivée !',language) : '';
    signal.textContent=start?.digit ?? message;
    if (start?.lights) signal.dataset.lights=String(start.lights);
    else delete signal.dataset.lights;
    reading.classList.toggle('launch',start?.lights===0);
    // Each driver's live gate cue already announced the official result.
    reading.textContent=phase==='finishing' ? '' : start?.spoken ?? message;
  };
}
