import { gameAssetURL } from './asset-url.js';
import { preferences } from './race-settings.js';

// One engine, one filtered road surface and one cue bus for each local player.
// Keep a stable left/right identity even when both cars cross paths.
function vehicle(context, noise, output, index) {
  const pan = context.createStereoPanner?.() ?? context.createGain();
  pan.connect(output);
  const motor = context.createOscillator(), filter = context.createBiquadFilter(), motorGain = context.createGain();
  motor.type = 'sawtooth'; motor.frequency.value = 42;
  filter.type = 'lowpass'; filter.frequency.value = index ? 560 : 420;
  motorGain.gain.value = 0;
  motor.connect(filter).connect(motorGain).connect(pan); motor.start();
  const tires = context.createBufferSource(), tireFilter = context.createBiquadFilter(), tireGain = context.createGain();
  tires.buffer = noise; tires.loop = true;
  tireFilter.type = 'lowpass'; tireFilter.frequency.value = 400;
  tireGain.gain.value = 0;
  tires.connect(tireFilter).connect(tireGain).connect(pan); tires.start(0, index * .29);
  return {pan, motor, motorGain, tires, tireFilter, tireGain, lastCue:-1};
}

export function raceAudio() {
  let context, output, effects, soundtrack, noise;
  let music, requestedScore, pending, lastTrack, arrangement = false;
  let playing = false, enabled = true, countdown = 0, sequence = 0, lastMix = '';
  const cars = [], cues = new Set();

  function open() {
    if (!enabled) return;
    if (!context) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      try { context = new Audio(); } catch { return; }
      output = context.createGain(); output.gain.value = 0; output.connect(context.destination);
      effects = context.createGain(); effects.connect(output);
      soundtrack = context.createGain(); soundtrack.connect(output);
      noise = context.createBuffer(1, Math.round(context.sampleRate * .75), context.sampleRate);
      const samples = noise.getChannelData(0);
      let seed = 0x7ab1;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = (seed >>> 16) / 32768 - 1;
      }
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  }
  function volume() {
    if (!context) return;
    const t = context.currentTime;
    output.gain.setTargetAtTime(playing && enabled ? .65 : 0, t, .02);
    effects.gain.setTargetAtTime(preferences.effects / 100, t, .025);
    soundtrack.gain.setTargetAtTime(preferences.music / 100 * (preferences.night ? .64 : 1), t, .025);
  }
  function cancelLoad() {
    sequence++; pending?.abort(); pending = null; requestedScore = null;
  }
  async function setTrack(id, finalLap = id === lastTrack && arrangement) {
    lastTrack = id; arrangement = finalLap;
    if (!context || !enabled || !playing || !preferences.music) return;
    const name = id + (finalLap ? '-final' : '');
    if (name === requestedScore && pending) return;
    if (music?.name === name) { if (pending) cancelLoad(); return; }
    cancelLoad();
    requestedScore = name;
    const token = sequence, audioContext = context;
    pending = new AbortController();
    try {
      const url = new URL('./audio/' + name + '.m4a', document.baseURI);
      const response = await fetch(gameAssetURL(url.href), {signal:pending.signal, priority:'low'});
      if (!response.ok) return;
      const data = await response.arrayBuffer();
      if (token !== sequence) return;
      const buffer = await audioContext.decodeAudioData(data);
      if (token !== sequence || !playing || !enabled) return;
      const now = context.currentTime;
      const offset = music?.id === id ? (now - music.started) % buffer.duration : 0;
      const source = context.createBufferSource(); source.buffer = buffer; source.loop = true;
      const gain = context.createGain(); gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(.22, now + .10);
      source.connect(gain).connect(soundtrack);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      if (music) { music.gain.gain.cancelScheduledValues(now); music.gain.gain.setTargetAtTime(0, now, .025); music.source.stop(now + .12); }
      source.start(now, offset);
      // The first arrangement is released after the crossfade, not retained through the final lap.
      music = {name, id, source, gain, started:now - offset};
    } catch { /* An interrupted download must never stop driving. */ }
    finally { if (sequence === token) pending = null; }
  }
  function cue(bus, from, to, duration, wave = 'sine') {
    if (!preferences.effects || context.state !== 'running' || cues.size >= 5) return;
    const t = context.currentTime, tone = context.createOscillator(), gain = context.createGain();
    tone.type = wave; tone.frequency.setValueAtTime(from, t); tone.frequency.exponentialRampToValueAtTime(to, t + duration);
    const peak = preferences.night ? .031 : .095;
    gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(peak, t + .008); gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    tone.connect(gain).connect(bus); tone.start(t); tone.stop(t + duration);
    cues.add(tone);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); cues.delete(tone); };
  }
  function updateCar(state, i, t) {
    const p = state.racers[i], car = cars[i] ??= vehicle(context, noise, effects, i);
    const tires = p.tires ?? (i === 0 ? state.tires : null);
    const bits = p.events ?? (i === 0 ? state.events : 0);
    const racing = state.phase === 'racing' && !p.finished && !p.falling;
    const level = (state.duel ? .78 : 1) * (preferences.night ? .76 : 1);
    const position = state.duel ? (i ? .52 : -.52) : 0;
    if (car.position !== position) {
      car.pan.pan?.setTargetAtTime(position,t,.02);
      car.position = position;
    }
    car.tireFilter.frequency.setTargetAtTime(tires?.cutoff ?? 400, t, .055);
    car.tireGain.gain.setTargetAtTime(racing ? (tires?.volume ?? 0) * level : 0, t, .04);
    car.motor.frequency.setTargetAtTime(38 + i * 7 + Math.min(110, p.speed * .16) + (p.boosting ? 20 : 0), t, .055);
    car.motorGain.gain.setTargetAtTime((racing ? .016 : .003) * level, t, .05);
    const finalStretch = state.laps && p.laps === state.laps - 1 && p.gates === state.totalCheckpoints;
    if (bits & 32) cue(car.pan,650,1450,.36);
    else if (p.missedCheckpoint && !car.missed) cue(car.pan,430,155,.22,'triangle');
    else if (finalStretch && !car.finalStretch) cue(car.pan,560,1140,.28,'triangle');
    else if (bits & 16) cue(car.pan,650,1320,.17);
    else if (bits & 1) cue(car.pan,180,820,.24,'sawtooth');
    else if (car.previous === 'charging' && p.turboState === 'ready') cue(car.pan,780,1040,.11);
    else if ((bits & 2) && t - car.lastCue > .14) { cue(car.pan,115,32,.12,'triangle'); car.lastCue=t; }
    car.missed = p.missedCheckpoint; car.previous = p.turboState; car.finalStretch = finalStretch;
  }
  function update(state) {
    if (!context || !enabled || !playing) return;
    const t = context.currentTime;
    const finalLap = state.phase !== 'countdown' && (state.lap >= state.laps || (state.duel && state.racers[1].laps >= state.laps - 1));
    const mix = preferences.music + '/' + preferences.effects + '/' + preferences.night;
    const changed = mix !== lastMix;
    if (changed) {
      volume(); lastMix = mix;
      if (!preferences.music) { cancelLoad(); music?.source.stop(); music = null; }
    }
    if (changed || state.track !== lastTrack || arrangement !== finalLap) void setTrack(state.track, finalLap);
    if (state.phase === 'countdown' && countdown !== state.countdown) cue(effects,540,420,.09,'square');
    countdown = state.phase === 'countdown' ? state.countdown : 0;
    if (state.events & 64) cue(effects,700,1100,.28);
    updateCar(state,0,t);
    if (state.duel) updateCar(state,1,t);
  }
  function stop() {
    playing = false; cancelLoad(); volume(); music?.source.stop(); music = null;
    lastTrack = null; arrangement = false; countdown = 0; lastMix = '';
    for (const tone of cues) tone.stop();
    cues.clear();
    for (const car of cars) { car.motor.stop(); car.tires.stop(); car.pan.disconnect(); }
    cars.length = 0;
    context?.suspend().catch(() => {});
  }
  return { open, setTrack, update, stop, play() { playing = true; if (enabled) open(); volume(); },
    pause() { playing = false; cancelLoad(); volume(); context?.suspend().catch(() => {}); },
    setEnabled(value) {
      enabled = !!value;
      if (enabled) open();
      else { cancelLoad(); context?.suspend().catch(() => {}); }
      volume();
    },
    dispose() { stop(); context?.close().catch(() => {}); context = null; noise = null; } };
}
