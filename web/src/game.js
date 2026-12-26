import './sharing.css';
import { gameAssetURL } from './asset-url.js';
import { createEngine } from './engine.js';
import { makeRaceRenderer } from './scene.js';
import { beginTrial } from './online-records.js';
import { raceAudio } from './audio.js';
import { parseFriendGhost } from './friend-ghost.js';
import { readGhost, saveGhostIfFaster } from './ghost-records.js';
import { preferences } from './race-settings.js';

async function fetchRaceEngine() {
  const root = new URL('./runtime/', document.baseURI);
  if (typeof DecompressionStream === 'function') {
    // Serve a small, streamable payload even on static hosts that do not compress Wasm.
    const response = await fetch(gameAssetURL('race.wasm.gz', root));
    if (response.ok && response.body) {
      // Some static servers mark .gz as Content-Encoding: gzip. Fetch already
      // unwraps that transport encoding, while others serve the gzip file itself.
      const [probe, body] = response.body.tee();
      const reader = probe.getReader();
      let firstByte;
      while (firstByte === undefined) {
        const {done, value} = await reader.read();
        if (done) break;
        firstByte = value[0];
      }
      void reader.cancel();
      if (firstByte === 0x1f || firstByte === 0x00) {
        const stream = firstByte === 0x1f ? body.pipeThrough(new DecompressionStream('gzip')) : body;
        return new Response(stream, {headers: {'Content-Type': 'application/wasm'}});
      }
      // Some SPA hosts return index.html with HTTP 200 for a missing .gz file.
      // Discard it and request the uncompressed engine below.
      void body.cancel();
    }
  }
  return fetch(gameAssetURL('race.wasm', root));
}

export async function initializeGame(canvas, { onState = () => {}, onError = () => {}, onPreparing = () => {}, onProgress } = {}) {
  const wasm = fetchRaceEngine().then(createEngine);
  const [engine, view] = await Promise.all([wasm, makeRaceRenderer(canvas)]);
  const demo = new URLSearchParams(location.search).get('demo') === '1';
  const audio = raceAudio(), motion = matchMedia('(prefers-reduced-motion: reduce)');
  const emptyInput = () => ({ steering: 0, brake: false, boost: false });
  let input = emptyInput(), running = false, paused = false, generation = 0, raf = 0;
  let rankedTicket, legacyTime, displayedCamera, displayedFallback;
  let previous, notified = 0, lastPhase, options = {}, state, ghostSaved = false;
  function aspect() { return Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight); }
  // Browsing the garage must never load a replay into the race or
  // substitute a friend's challenge or an older version for a personal best.
  async function trialRecord(course, {driver, difficulty, guest}, stillOpen) {
    if (demo || guest) return;
    const key = engine.ghostKey(course.id, driver, difficulty);
    const raw = await readGhost(key);
    if (!raw || !stillOpen() || !engine.validGhost(raw, course.laps * course.gateGeometry.length)) return;
    try {
      const record = JSON.parse(raw);
      if (record?.key === key && Number.isFinite(record.finishTime) && record.finishTime > 0) return record.finishTime;
    } catch { /* An unreadable local replay leaves its course available. */ }
  }

  function ghostKey() {
    return engine.ghostKey(options.track, options.driver, options.difficulty);
  }
  // Replays can be enabled by a shared challenge independently of the
  // garage checkbox. Project the same state for the live and frozen HUD.
  function raceSnapshot() {
    return {...state, input, reduced:motion.matches || preferences.calm, backend:view.backend,
      cameraMode:view.cameraMode, cockpitUnavailable:view.cockpitUnavailable, ghostEnabled:view.ghostEnabled,
      demo, guest:!!options.guest, friendChallenge:!!options.friendGhost, rankedTicket, legacyTime};
  }
  function notify() {
    const snapshot = raceSnapshot();
    displayedCamera = snapshot.cameraMode;
    displayedFallback = snapshot.cockpitUnavailable;
    onState(snapshot);
  }
  async function finishRecord(token) {
    if (!demo && state.mode === 'timeTrial') {
      // Only offer the player's own run, including when a reference was faster.
      state.shareGhost = engine.lastTrialJSON?.() ?? (state.improvedRecord ? engine.ghostJSON() : null);
    }
    if (!demo && !options.guest && !options.friendGhost && !ghostSaved && state.mode === 'timeTrial' && state.improvedRecord) {
      ghostSaved = true;
      const record = engine.ghostJSON();
      let recordStatus;
      try { recordStatus = await saveGhostIfFaster(record, engine.validGhost); } catch { recordStatus = 'unavailable'; }
      if (generation !== token) return;
      state.recordStatus = recordStatus;
    }
    if (generation === token) notify();
  }
  function frame(now) {
    if (!running || paused || document.hidden) { previous = undefined; return; }
    try {
      const dt = previous === undefined ? 0 : Math.min(.25, (now - previous) / 1000);
      previous = now;
      const reduced = motion.matches || preferences.calm;
      state = engine.step(dt, input, aspect(), reduced, demo);
      state.brakeLights = view.draw(state, dt, reduced, input, demo);
      audio.update(state);
      if (state.phase === 'finished' || state.phase === 'roundOver') {
        audio.stop(); running = false;
        void finishRecord(generation);
        return;
      }
      // Change the guide and minimap on the first frame actually rendered in
      // the new view, including a late download or an overhead fallback.
      if (view.cameraMode !== displayedCamera || view.cockpitUnavailable !== displayedFallback ||
          state.phase !== lastPhase || now - notified > 75 || state.events || state.racers[1]?.events) {
        notified = now; lastPhase = state.phase; notify();
      }
      if (running) raf = requestAnimationFrame(frame);
    } catch (error) {
      running = false; audio.stop(); onError(error);
    }
  }
  async function loadRace(token) {
    state = engine.step(0, emptyInput(), aspect(), motion.matches || preferences.calm);
    onPreparing(state);
    if (state.duel) view.setCamera('overhead');
    try { await view.load(state, engine.catalog, onProgress); }
    catch (error) { if (token === generation) throw error; return; }
    if (token !== generation) return;
    previous = undefined; lastPhase = null; notified = 0;
    // A blur or a hidden tab during loading must survive the round transition.
    running = true; ghostSaved = false;
    setPaused(paused || document.hidden);
    notify();
  }
  function stop() {
    generation++; running = false; paused = false; previous = undefined; input = emptyInput();
    cancelAnimationFrame(raf); audio.stop(); view.clear();
  }
  async function start(config = {}) {
    stop(); audio.open();
    options = { track: 'breakfast', driver: 'lola', difficulty: 'picnic', mode: 'championship', ...config };
    view.setCamera(options.camera);
    let ghost;
    rankedTicket = null; legacyTime = null;
    const token = generation;
    if (!demo && options.friendGhost && options.mode === 'timeTrial') {
      const shared = parseFriendGhost(options.friendGhost, engine.catalog);
      if (!shared || shared.key !== ghostKey() || !engine.validGhost(shared.raw, 12)) {
        throw new Error('Ce fantôme est incompatible avec cette course.');
      }
      ghost = shared.raw;
      view.setGhost(true);
    } else if (!demo && !options.guest && options.mode === 'timeTrial') {
      void beginTrial(options).then(ticket=>{ if (generation === token) rankedTicket = ticket; });
      const currentKey = ghostKey(), oldKey = currentKey.replace(/\.ghost\.v(\d+)\./, (_, v) => '.ghost.v' + (Number(v) - 1) + '.');
      const [current, old] = await Promise.all([readGhost(currentKey), readGhost(oldKey)]);
      if (generation !== token) return;
      ghost = current;
      try {
        const previous = JSON.parse(old);
        if (previous?.key === oldKey && previous.finishTime > 0) legacyTime = previous.finishTime;
      } catch { /* An unreadable legacy record does not affect the current race. */ }
    }
    if (generation !== token) return;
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
  return { catalog: engine.catalog, trialRecord, validResume: engine.validResume, backend: view.backend, showroom: view.showroom, start, nextRound, stop, setPaused,
    // The regular HUD can trail the frozen frame by up to one 75 ms update.
    get pausedRace() { return paused && running ? raceSnapshot() : null; },
    flipCamera: view.flipCamera,
    setInput(value) { input = { ...emptyInput(), ...value }; },
    setSound(value) { audio.setEnabled(value); if (value && running && !paused) void audio.setTrack(state.track); },
    setGhost(value) { view.setGhost(value); },
    dispose() { stop(); document.removeEventListener('visibilitychange', visibility); view.dispose(); audio.dispose(); } };
}
