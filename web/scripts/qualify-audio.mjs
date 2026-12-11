import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

// Exercise the production Web Audio nodes without playing sound on the host.
const server = await createServer({server: {host: '127.0.0.1', port: 0}, logLevel: 'error'});
await server.listen();
const browser = await chromium.launch({...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}), args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required']});
try {
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  const result = await page.evaluate(async () => {
    const {raceAudio} = await import('/src/audio.js');
    const Native = window.AudioContext;
    const starts = [], decoded = [];
    window.AudioContext = class extends Native {
      async decodeAudioData(bytes) {
        const buffer = await super.decodeAudioData(bytes);
        const pcm = buffer.getChannelData(0);
        let peak = 0, power = 0;
        for (const sample of pcm) { peak = Math.max(peak, Math.abs(sample)); power += sample * sample; }
        decoded.push({seconds:buffer.duration, peak, rms:Math.sqrt(power / pcm.length)});
        return buffer;
      }
      createBufferSource() {
        const source = super.createBufferSource(), start = source.start.bind(source);
        source.start = (when, offset) => {
          if (source.buffer?.duration > 5) starts.push({when, offset, duration:source.buffer.duration});
          start(when, offset);
        };
        return source;
      }
    };
    const ids = ['breakfast','unicorn-bedroom','garage-workshop','sandbox-square','forest-picnic','christmas-garden'];
    const audio = raceAudio(); audio.open(); audio.play();
    const tracks = [];
    for (const id of ids) {
      await audio.setTrack(id, false);
      await new Promise(resolve => setTimeout(resolve, 120));
      audio.update({track:id, phase:'racing', lap:3, laps:3, tires:{cutoff:1200, volume:.05}, racers:[{speed:280}]});
      await audio.setTrack(id, true);
      const end = performance.now() + 10000;
      while (starts.length < (tracks.length + 1) * 2 && performance.now() < end) await new Promise(resolve => setTimeout(resolve, 30));
      tracks.push({id, normal:decoded[tracks.length * 2], final:decoded[tracks.length * 2 + 1], offset:starts.at(-1)?.offset});
    }
    audio.stop(); audio.dispose(); window.AudioContext = Native;
    return {tracks, starts:starts.length};
  });
  assert.equal(result.starts, 12);
  for (const {id, normal, final, offset} of result.tracks) {
    assert.ok(normal.seconds > 18 && Math.abs(normal.seconds - final.seconds) < .003, id + ' lap alignment');
    assert.ok(offset > 0 && offset < normal.seconds, id + ' playhead handoff');
    for (const track of [normal, final]) assert.ok(track.rms > .04 && track.rms < .28 && track.peak < .98, id + ' mix headroom');
  }
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); await server.close(); }
