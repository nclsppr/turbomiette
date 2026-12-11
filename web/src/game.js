import { createEngine } from './engine.js';
import { makeRaceRenderer } from './scene.js';
import { raceAudio } from './audio.js';

export async function initializeGame(canvas, { onState = () => {}, onError = () => {} } = {}) {
  const wasm = createEngine(await fetch(new URL('./runtime/race.wasm', document.baseURI)));
  const [engine, view] = await Promise.all([wasm, makeRaceRenderer(canvas)]);
  const demo = new URLSearchParams(location.search).get('demo') === '1';
  const audio = raceAudio(), motion = matchMedia('(prefers-reduced-motion: reduce)');
  const emptyInput = () => ({ steering: 0, brake: false, boost: false });
  let input = emptyInput(), running = false, paused = false, generation = 0, raf = 0;
  let previous, notified = 0, lastPhase, options = {}, state, ghostSaved = false;
  function aspect() { return Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight); }
  function ghostKey() {
    return 'turbo-miette.ghost.v1.' + options.track + '.' + options.driver + '.' + (options.difficulty === 'picnic' ? 'picnic' : 'spicy');
  }
  function notify() { onState({ ...state, backend: view.backend, demo }); }
  function saveRecord() {
    if (!demo && !ghostSaved && state.mode === 'timeTrial' && state.improvedRecord) {
      ghostSaved = true;
      const record = engine.ghostJSON();
      try { if (record) localStorage.setItem(ghostKey(), record); } catch { /* Quota or private browsing. */ }
    }
  }
  function frame(now) {
    if (!running || paused || document.hidden) { previous = undefined; return; }
    try {
      const dt = previous === undefined ? 0 : Math.min(.25, (now - previous) / 1000);
      previous = now;
      state = engine.step(dt, input, aspect(), motion.matches, demo);
      view.draw(state, dt, motion.matches, input);
      audio.update(state);
      if (state.phase === 'finished' || state.phase === 'roundOver') { saveRecord(); audio.stop(); running = false; }
      if (!running || state.phase !== lastPhase || now - notified > 75 || state.events) {
        notified = now; lastPhase = state.phase; notify();
      }
      if (running) raf = requestAnimationFrame(frame);
    } catch (error) {
      running = false; audio.stop(); onError(error);
    }
  }
  async function loadRace(token) {
    state = engine.step(0, emptyInput(), aspect(), motion.matches);
    await view.load(state);
    if (token !== generation) return;
    previous = undefined; lastPhase = null; notified = 0;
    audio.play(); void audio.setTrack(state.track);
    running = true; paused = false; ghostSaved = false;
    notify(); raf = requestAnimationFrame(frame);
  }
  function stop() {
    generation++; running = false; paused = false; previous = undefined; input = emptyInput();
    cancelAnimationFrame(raf); audio.stop(); view.clear();
  }
  async function start(config = {}) {
    stop(); audio.open();
    options = { track: 'breakfast', driver: 'lola', difficulty: 'picnic', mode: 'championship', ...config };
    let ghost;
    try { if (!demo && options.mode === 'timeTrial') ghost = localStorage.getItem(ghostKey()); } catch { /* Private storage. */ }
    engine.start({ ...options, seed: demo ? 42 : options.seed, ghost });
    await loadRace(generation);
  }
  async function nextRound() {
    stop(); audio.open(); engine.nextRound(); await loadRace(generation);
  }
  function setPaused(value) {
    paused = !!value; previous = undefined;
    cancelAnimationFrame(raf); input = emptyInput();
    if (paused || !running || document.hidden) audio.pause();
    else { audio.open(); audio.play(); void audio.setTrack(state.track); raf = requestAnimationFrame(frame); }
  }
  function visibility() {
    previous = undefined; input = emptyInput(); cancelAnimationFrame(raf);
    if (document.hidden) audio.pause();
    else if (running && !paused) { audio.play(); void audio.setTrack(state.track); raf = requestAnimationFrame(frame); }
  }
  document.addEventListener('visibilitychange', visibility);
  return { catalog: engine.catalog, backend: view.backend, start, nextRound, stop, setPaused,
    setCamera(value) { const result = view.setCamera(value); result?.catch(onError); },
    setInput(value) { input = { ...emptyInput(), ...value }; },
    setSound(value) { audio.setEnabled(value); if (value && running && !paused) void audio.setTrack(state.track); },
    setGhost(value) { view.setGhost(value); },
    dispose() { stop(); document.removeEventListener('visibilitychange', visibility); view.dispose(); audio.dispose(); } };
}
