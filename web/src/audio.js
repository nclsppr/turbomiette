export function raceAudio() {
  let context, output, motor, motorGain, filter, music, track, playing = false, enabled = true, sequence = 0;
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
    }
    if (enabled && context.state !== 'running') context.resume().catch(() => {});
  }
  function volume() { if (context) output.gain.setTargetAtTime(playing && enabled ? .65 : 0, context.currentTime, .02); }
  async function setTrack(id) {
    if (!context || !enabled) return;
    const loop = id === 'unicorn-bedroom' ? 'bedroom' : 'arcade';
    if (track === loop && music) return;
    const token = ++sequence;
    if (!tracks.has(loop)) tracks.set(loop, fetch(new URL('./audio/' + loop + '.m4a', document.baseURI))
      .then(r => { if (!r.ok) throw new Error('Musique indisponible'); return r.arrayBuffer(); }).then(bytes => context.decodeAudioData(bytes))
      .catch(() => { tracks.delete(loop); return null; }));
    const buffer = await tracks.get(loop);
    if (!buffer || token !== sequence || !context || !playing || !enabled) return;
    music?.stop(); music?.disconnect();
    music = context.createBufferSource(); music.buffer = buffer; music.loop = true; track = loop;
    const gain = context.createGain(); gain.gain.value = .2; music.connect(gain).connect(output);
    music.onended = () => gain.disconnect(); music.start();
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
    sequence++; playing = false; volume(); music?.stop(); music?.disconnect(); music = null; track = null;
  }
  return { open, setTrack, update, stop, play() { playing = true; volume(); },
    pause() { playing = false; volume(); }, setEnabled(value) { enabled = !!value; if (enabled) open(); volume(); },
    dispose() { stop(); context?.close().catch(() => {}); context = null; } };
}
