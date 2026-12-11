import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createEngine } from '../src/engine.js';

const [site, output, wasmPath] = process.argv.slice(2);
if (!site || !output) throw new Error('Usage: qualify-bedroom-visibility.mjs VITE_URL OUTPUT [WASM]');
const wasm = await readFile(wasmPath || new URL('../public/runtime/race.wasm', import.meta.url));
const engine = await createEngine(wasm);
const dt = 1 / 60, aspect = 1.65, seed = 3;
const race = (frames, input = {}, demo = true) => engine.step(frames * dt, input, aspect, false, demo);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function startBedroomCup() {
  engine.start({ track:'breakfast', driver:'lola', mode:'houseCup', difficulty:'picnic', seed });
  let state;
  for (let n = 0; n < 600; n++) {
    state = race(15);
    if (state.phase === 'roundOver') break;
  }
  assert.equal(state.phase, 'roundOver');
  engine.nextRound();
  state = race(0);
  assert.equal(state.track, 'unicorn-bedroom');
  assert.ok(state.racerIDs.includes('papi'));
  return state;
}

function separation(state) {
  const [lola] = state.racers, papi = state.racers.find(r => r.id === 'papi');
  const dx = (papi.x - lola.x) / 100, dz = (lola.y - papi.y) / 100;
  const [fx, fy, fz] = state.camera.forward;
  return {
    distance: Math.hypot(dx, dz),
    depth: fx * dx + fy * (papi.height + .21 - state.camera.eye[1]) + fz * dz,
    lateral: -Math.sin(lola.heading) * dx - Math.cos(lola.heading) * dz,
  };
}

function linePassage() {
  let state = startBedroomCup();
  // Lola releases the accelerator and brakes on the return ramp so Papi passes
  // her before the line. All other inputs are the regular demonstration driver.
  const brakeStart = 21, brakeDuration = 4.7;
  const frames = [];
  let papiLine, lolaLine;
  for (let n = 0; n < 3000; n++) {
    const brake = state.roundTime >= brakeStart && state.roundTime < brakeStart + brakeDuration;
    state = race(1, {brake}, !brake);
    if (state.phase !== 'racing') continue;
    frames.push(state);
    const papi = state.racers.find(r => r.id === 'papi');
    if (papiLine === undefined && papi.laps === 1) papiLine = frames.length - 1;
    if (lolaLine === undefined && state.racers[0].laps === 1) lolaLine = frames.length - 1;
    if (lolaLine !== undefined && frames.length > lolaLine + 8) break;
  }
  assert.ok(papiLine > 6 && lolaLine >= papiLine && lolaLine - papiLine < 70, 'Expected Papi to cross first');
  const sequence = frames.slice(papiLine - 6, lolaLine + 9);
  for (const sample of sequence) {
    const papi = sample.racers.find(r => r.id === 'papi');
    const lola = sample.racers[0], gap = separation(sample);
    assert.ok(!papi.eliminated && !papi.falling && !papi.recovery && !lola.falling);
    assert.equal(papi.rescueScale, 1);
    assert.ok(!papi.rescueMark && Math.abs(papi.height - lola.height) < .04);
    assert.ok(gap.depth > .25 && gap.depth < 2.8 && Math.abs(gap.lateral) < gap.depth * .88,
      'Expected Papi ahead in the cockpit view throughout the first lap crossing');
  }
  return {
    brakeStart, brakeDuration, before: sequence[0], after: sequence.at(-1), continuousFrames: sequence.length,
    minGap: Math.min(...sequence.map(sample => separation(sample).distance)),
    papiCrossedAt: frames[papiLine].roundTime, lolaCrossedAt: frames[lolaLine].roundTime,
  };
}

function uninterruptedCup() {
  let state = startBedroomCup(), previousPapi;
  let samples = 0, maximumStep = 0;
  for (let tick = 0; tick < 120 * 180; tick++) {
    state = race(.5);
    if (state.phase === 'racing') {
      const papi = state.racers.find(r => r.id === 'papi');
      assert.ok(!papi.eliminated && !papi.recovery && !papi.falling, 'Papi unexpectedly left this flat-out bedroom replay');
      if (previousPapi) maximumStep = Math.max(maximumStep, Math.hypot(papi.x - previousPapi.x, papi.y - previousPapi.y));
      previousPapi = papi;
      samples++;
    }
    if (state.phase === 'roundOver') break;
  }
  assert.equal(state.phase, 'roundOver');
  assert.ok(state.results.length === 4 && state.results.every(r => !r.isDNF));
  assert.ok(maximumStep < 25, 'An unexpected position jump occurred between two 120 Hz physics ticks');
  return {samplingHz:120, samples, maximumPapiStepCoreUnits:maximumStep,
    results:state.results.map(({id, rank, finishTime}) => ({id, rank, finishTime}))};
}

function bedFall() {
  engine.start({ track:'unicorn-bedroom', driver:'lola', mode:'timeTrial', difficulty:'espresso', seed });
  let state = race(0), began, falling, returned, settled;
  const frames = [];
  for (let n = 0; n < 1200; n++) {
    state = race(1, {steering: state.roundTime < .1 ? 1 : 0}, false);
    if (state.phase !== 'racing') continue;
    frames.push(state);
    const player = state.racers[0];
    if (began === undefined && player.falling) began = state.roundTime;
    if (began !== undefined && !falling && player.falling && state.roundTime - began >= .22) {
      assert.ok(player.rescueScale < 1 && player.rescueRoll > 0 && player.rescueMark);
      falling = state;
    }
    if (falling && !returned && !player.falling && player.rescueScale > .48 && player.rescueScale < .8 && player.rescueLift > 0) {
      assert.ok(player.rescueMark);
      returned = state;
    }
    if (returned && !settled && player.rescueScale === 1 && !player.rescueMark && !player.falling) settled = state;
    if (settled && state.roundTime - settled.roundTime >= .2) break;
  }
  assert.ok(falling && returned && settled, 'Expected an actual fall, its marked re-entry and normal racing afterwards');
  // One image for each two ticks gives the clip 30 distinct simulation poses per second.
  const sequence = frames.filter(s => s.roundTime >= began - .35).filter((_, i) => i % 2 === 0);
  return { began, falling, returned, settled, sequence };
}

const automaticCup = uninterruptedCup(), line = linePassage(), fall = bedFall();
const frames = [
  ['line-before', 'cockpit', line.before], ['line-after', 'cockpit', line.after],
  ['bed-fall', 'overhead', fall.falling], ['bed-return', 'overhead', fall.returned], ['bed-resumed', 'overhead', fall.settled],
];
const report = {
  track: 'unicorn-bedroom', seed, wasmSHA256: sha256(wasm),
  input: {
    line: { mode:'houseCup', difficulty:'picnic', brakeStartSeconds: line.brakeStart, brakeDurationSeconds: line.brakeDuration },
    fall: { mode:'timeTrial', difficulty:'espresso', steering:1, steerUntilSeconds:.1 },
  },
  papiCrossedAt: line.papiCrossedAt, lolaCrossedAt: line.lolaCrossedAt, continuouslyVisibleStates: line.continuousFrames,
  samplingHz: 60, minimumCenterSeparationSceneUnits: line.minGap, fallStartedAt: fall.began, frames: [],
  automaticCup,
};
await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:'chrome', headless:true});
try {
  const page = await browser.newPage({viewport:{width:1188, height:720}, deviceScaleFactor:1});
  const base = new URL(site), entry = new URL('__bedroom-replay', base);
  // Only the canvas host is supplied here. Geometry, lighting, transforms and
  // cameras are the game's Three.js renderer, driven by real Swift simulation frames.
  await page.route(entry.href, route => route.fulfill({ contentType:'text/html', body:
    '<meta charset="utf-8"><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>' }));
  const failed = [];
  page.on('pageerror', err => failed.push(err.message));
  page.on('response', resp => { if (resp.status() >= 400) failed.push(resp.status() + ' ' + new URL(resp.url()).pathname); });
  await page.goto(entry.href);
  report.backend = await page.evaluate(async url => {
    const {makeRaceRenderer} = await import(url);
    window.reviewRenderer = await makeRaceRenderer(document.querySelector('canvas'));
    return window.reviewRenderer.backend;
  }, new URL('src/scene.js', base).href);
  const cdp = await page.context().newCDPSession(page);
  let currentMode;
  async function draw(camera, state, elapsed = dt, restart = false) {
    await page.evaluate(async ({camera, state, reload, elapsed}) => {
      const view = window.reviewRenderer;
      if (reload) {
        view.clear();
        await view.setCamera(camera);
        await view.load(state);
      }
      view.draw(state, elapsed, false, {});
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, {camera, state, elapsed, reload: restart || state.mode !== currentMode});
    currentMode = state.mode;
  }
  for (const [file, camera, state] of frames) {
    await draw(camera, state);
    const screenshot = await cdp.send('Page.captureScreenshot', {format:'webp', quality:87});
    await writeFile(join(output, file + '.webp'), Buffer.from(screenshot.data, 'base64'));
    const frame = {file: file + '.webp', camera, time: state.roundTime, racers: state.racers.map(r => ({
      id:r.id, x:r.x, y:r.y, height:r.height, lap:r.laps + 1, finished:r.finished, falling:r.falling, recovery:r.recovery,
      scale:r.rescueScale, lift:r.rescueLift, roll:r.rescueRoll, mark:r.rescueMark,
    }))};
    if (camera === 'cockpit') {
      // Check real visibility against the very same frame with only Papi concealed.
      // Only the original frame is saved; this control image is discarded immediately.
      const control = {...state, racers: state.racers.map(r => r.id === 'papi' ? {...r, eliminated:true} : r)};
      await draw(camera, control, 0);
      const masked = await cdp.send('Page.captureScreenshot', {format:'webp', quality:87});
      frame.papiVisiblePixels = await page.evaluate(async buffers => {
        const samples = await Promise.all(buffers.map(async data => {
          const bitmap = await createImageBitmap(await (await fetch('data:image/webp;base64,' + data)).blob());
          const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
          const context = surface.getContext('2d');
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        }));
        let changed = 0;
        const [a, b] = samples;
        for (let i = 0; i < a.length; i += 4) {
          const difference = Math.abs(a[i]-b[i]) + Math.abs(a[i+1]-b[i+1]) + Math.abs(a[i+2]-b[i+2]);
          if (difference > 100) changed++;
        }
        return changed;
      }, [screenshot.data, masked.data]);
      assert.ok(frame.papiVisiblePixels > 1000, 'Papi must contribute visible pixels to the cockpit view');
      await draw(camera, state, 0);
    }
    report.frames.push(frame);
  }
  const tmp = await mkdtemp(join(tmpdir(), 'turbo-miette-bedroom-'));
  try {
    for (const [i, state] of fall.sequence.entries()) {
      await draw('overhead', state, 1 / 30, i === 0);
      await page.screenshot({path:join(tmp, String(i).padStart(3, '0') + '.png')});
    }
    const file = 'bed-recovery.mp4';
    execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-framerate', '30',
      '-i', join(tmp, '%03d.png'), '-threads', '2', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', join(output, file)]);
    report.clip = {file, fps:30, frames:fall.sequence.length, from:fall.sequence[0].roundTime, to:fall.sequence.at(-1).roundTime};
  } finally {
    await rm(tmp, {recursive:true, force:true});
  }
  const glb = await fetch(new URL('models/tracks/unicorn-bedroom.glb', base));
  assert.ok(glb.ok);
  report.trackGLBSHA256 = sha256(Buffer.from(await glb.arrayBuffer()));
  assert.deepEqual(failed, []);
  report.browser = browser.version();
  await writeFile(join(output, 'bedroom-visibility.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('Captured both intermediate line crossings and the complete bed recovery in ' + output);
} finally {
  await browser.close();
}
