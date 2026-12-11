import { gameAssetURL } from './asset-url.js';

export function raceAudio() {
  let context, output, motor, motorGain, filter, tireFilter, tireGain;
  let music, requestedScore, pending, lastTrack, arrangement = false;
  let playing = false, enabled = true, sequence = 0;
  const tracks = new Map();
  function open() {
    if (!context) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      output = context.createGain(); output.gain.value = 0; output.connect(context.destination);
      filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      motor = context.createOscillator(); motor.type = 'sawtooth'; motor.frequency.value = 42;
      motorGain = context.createGain(); motorGain.gain.value = .014;
      motor.connect(filter).connect(motorGain).connect(output); motor.start();
      const noise = context.createBuffer(1, Math.round(context.sampleRate * .75), context.sampleRate);
      const samples = noise.getChannelData(0);
      let seed = 0x7ab1;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = (seed >>> 16) / 32768 - 1;
      }
      const tires = context.createBufferSource(); tires.buffer = noise; tires.loop = true;
      tireFilter = context.createBiquadFilter(); tireFilter.type = 'lowpass'; tireFilter.frequency.value = 400;
      tireGain = context.createGain(); tireGain.gain.value = 0;
      tires.connect(tireFilter).connect(tireGain).connect(output); tires.start();
    }
    if (enabled && context.state !== 'running') context.resume().catch(() => {});
  }
  function volume() { if (context) output.gain.setTargetAtTime(playing && enabled ? .65 : 0, context.currentTime, .02); }
  async function setTrack(id, finalLap = id === lastTrack && arrangement) {
    if (id !== lastTrack) tracks.clear();
    lastTrack = id; arrangement = finalLap;
    if (!context || !enabled || !playing) return;
    const name = id + (finalLap ? '-final' : '');
    if (name === requestedScore && (pending || music?.name === name)) return;
    requestedScore = name;
    const token = ++sequence;
    const audioContext = context;
    pending = true;
    try {
      let buffer = tracks.get(name);
      if (!buffer) {
        const url = new URL('./audio/' + name + '.m4a', document.baseURI);
        const response = await fetch(gameAssetURL(url.href));
        if (!response.ok) throw new Error('Musique indisponible');
        buffer = await audioContext.decodeAudioData(await response.arrayBuffer());
      }
      if (token !== sequence || !playing || !enabled) return;
      tracks.set(name, buffer);
      const now = context.currentTime;
      const offset = music?.id === id ? (now - music.started) % buffer.duration : 0;
      const source = context.createBufferSource(); source.buffer = buffer; source.loop = true;
      const gain = context.createGain(); gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(.22, now + .10);
      source.connect(gain).connect(output);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      if (music) { music.gain.gain.cancelScheduledValues(now); music.gain.gain.setTargetAtTime(0, now, .025); music.source.stop(now + .12); }
      source.start(now, offset);
      music = {name, id, source, gain, started:now - offset};
    } catch { /* Driving and effects remain available when a music asset cannot load. */ }
    finally { if (sequence === token) pending = false; }
  }
  function cue(from, to, duration, wave = 'sine') {
    if (!playing || !enabled || !context || context.state !== 'running') return;
    const t = context.currentTime, tone = context.createOscillator(), gain = context.createGain();
    tone.type = wave; tone.frequency.setValueAtTime(from, t); tone.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(.095, t + .008); gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    tone.connect(gain).connect(output); tone.start(t); tone.stop(t + duration);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  }
  let countdown = 0;
  function update(state) {
    if (!context || !enabled || !playing) return;
    const p = state.racers[0], t = context.currentTime;
    const finalLap = state.phase !== 'countdown' && state.lap >= state.laps;
    if (state.track !== lastTrack || arrangement !== finalLap) void setTrack(state.track, finalLap);
    if (state.tires) {
      tireFilter.frequency.setTargetAtTime(state.tires.cutoff, t, .055);
      tireGain.gain.setTargetAtTime(state.tires.volume, t, .04);
    }
    motor.frequency.setTargetAtTime(38 + Math.min(110, p.speed * .16) + (p.boosting ? 20 : 0), t, .055);
    motorGain.gain.setTargetAtTime(state.phase === 'racing' ? .016 : .003, t, .05);
    if (state.phase === 'countdown' && countdown !== state.countdown) cue(540, 420, .09, 'square');
    countdown = state.phase === 'countdown' ? state.countdown : 0;
    if (state.events & 64) cue(700, 1100, .28);
    if (state.events & 1) cue(180, 820, .24, 'sawtooth');
    if (state.events & 2) cue(115, 32, .12, 'triangle');
    if (state.events & 16) cue(650, 1320, .17);
    if (state.events & 32) cue(650, 1450, .36);
  }
  function stop() {
    sequence++; playing = false; pending = false; volume(); music?.source.stop(); music = null;
    requestedScore = null; lastTrack = null; arrangement = false; tracks.clear();
  }
  return { open, setTrack, update, stop, play() { playing = true; if (enabled) open(); volume(); },
    pause() { playing = false; volume(); context?.suspend().catch(() => {}); }, setEnabled(value) { enabled = !!value; if (enabled) open(); volume(); },
    dispose() { stop(); context?.close().catch(() => {}); context = null; } };
}
