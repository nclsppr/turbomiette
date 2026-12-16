import { chooseMode } from '../web/scripts/choose-mode.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '../web/node_modules/playwright/index.mjs';

const [site, destination] = process.argv.slice(2);
if (!site || !destination) throw new Error('Usage: qualify-web-reduced-motion.mjs URL OUTPUT');
const url = new URL(site);
url.searchParams.delete('demo');
const software = !!process.env.BROWSER_QA_SOFTWARE;
const frameStepMs = software ? 50 : null;
if (software) url.searchParams.set('quality','low');
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}),
  args: software ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] : []
});
try {
  const page = await browser.newPage({viewport: software ? {width:625,height:400} : {width:1000,height:640}, reducedMotion: 'reduce'});
  await mkdir(destination, {recursive: true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // This test stops during the first lap. Do not request a ranked run.
  await page.route('**/api/runs', route => route.abort());
  // Observe the existing race call and the exact buffer it returns to Three.js.
  // Forward every parameter unchanged and never call tm_step a second time.
  await page.addInitScript(stepMs => {
    window.raceObservation = [];
    // A single slow software frame can exceed the entire steering pulse.
    // Give all callbacks of a repaint the same timestamp. Once Lola has
    // steered for 100 ms, wait for the real key-up before advancing again.
    let started = false;
    if (stepMs) {
      const request = window.requestAnimationFrame.bind(window);
      let previous, clock;
      window.requestAnimationFrame = callback => request(now => {
        if (previous !== now) {
          previous = now;
          const last = window.raceObservation.at(-1);
          if (!started || clock === undefined) clock = now;
          else if (!(last?.steering > 0 && last.time >= .08)) clock += stepMs;
        }
        callback(clock);
      });
    }
    for (const name of ['instantiateStreaming', 'instantiate']) {
      const instantiate = WebAssembly[name].bind(WebAssembly);
      WebAssembly[name] = async (...args) => {
        const result = await instantiate(...args);
        const api = result.instance?.exports;
        if (!api?.tm_step) return result;
        const observed = {...api};
        observed.tm_step = (...input) => {
          started = true;
          const ptr = api.tm_step(...input);
          const data = new Float64Array(api.memory.buffer, ptr, api.tm_frame_count());
          // The time trial contains one racer after the 24-value header.
          if (data[0] === 1 && data.length >= 50) window.raceObservation.push({
            time: data[2], steering: input[1], reducedMotion: input[5], falling: !!data[35], x: data[24], y: data[25],
            scale: data[43], lift: data[44], roll: data[45],
            mark: Number.isFinite(data[46]) ? [data[46], data[47], data[48], data[49]] : null,
          });
          return ptr;
        };
        return {...result, instance: new Proxy(result.instance, {
          get: (target, key) => key === 'exports' ? observed : Reflect.get(target, key, target),
        })};
      };
    }
  }, frameStepMs);
  await page.goto(url.href);
  const reduce = () => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  assert.ok(await reduce());
  await page.getByRole('button', {name:'Lola Pop', exact:true}).click();
  await page.getByRole('button', {name:'Chambre · Dodo Rodéo', exact:true}).click();
  await chooseMode(page,'timeTrial');
  await page.click('#race-options summary');
  await page.locator('#difficulty').selectOption('espresso');
  await page.locator('#view').selectOption('overhead');
  await page.locator('#sound').uncheck();
  await page.getByRole('button', {name:'Prendre le départ'}).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /^[123]$/.test(document.getElementById('signal').textContent));
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => window.raceObservation.at(-1)?.time >= .08, undefined,
    {timeout: software ? 90000 : 30000});
  await page.keyboard.up('ArrowLeft');
  const shots = [];
  for (const status of ['Chute !', 'Retour en piste']) {
    await page.waitForFunction(label => document.getElementById('hud-gate').textContent === label &&
      window.raceObservation.at(-1)?.mark, status, {timeout:30000});
    const name = status === 'Chute !' ? 'fall' : 'return';
    const frame = await page.evaluate(() => window.raceObservation.at(-1));
    // #hud-gate is the painted caption, hidden from assistive technology.
    // Read the actual live region and reject repeated announcements.
    const gate = page.locator('#first-hud .next-gate[role="status"]');
    const accessibleText = await gate.ariaSnapshot();
    assert.equal(accessibleText.split(status).length-1,1,accessibleText);
    await page.screenshot({path:join(destination, 'reduced-' + name + '.png')});
    shots.push({name, frame, accessibleText});
  }
  await page.waitForFunction(() => {
    const data = window.raceObservation, last = data.at(-1);
    return data.some(f=>!f.falling && f.mark) && last && !last.falling && !last.mark;
  });
  await page.keyboard.press('KeyP');
  await page.getByRole('heading', {name:'En pause'}).waitFor();
  const frozen = await page.locator('#hud-time').textContent();
  await page.waitForTimeout(140);
  assert.equal(await page.locator('#hud-time').textContent(), frozen);
  const frames = await page.evaluate(() => window.raceObservation);
  const lastSteeringTime = frames.findLast(f=>f.steering>0)?.time;
  if (software) assert.ok(Math.abs(lastSteeringTime - .1) < .01, 'Expected a 100 ms left turn, got ' + lastSteeringTime + ' s');
  await page.getByRole('button', {name:'Reprendre', exact:true}).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(value => document.getElementById('hud-time').textContent !== value, frozen);
  const marked = frames.filter(f=>f.mark);
  for (const f of frames) assert.deepEqual([f.reducedMotion, f.scale, f.lift, f.roll], [1,1,0,0]);
  const intervals = [marked.filter(f=>f.falling), marked.filter(f=>!f.falling)].map(group => {
    assert.ok(group.length >= 3);
    const anchor = group[0].mark;
    for (const f of group) assert.deepEqual(f.mark, anchor);
    assert.equal(anchor[3], 1);
    return {from:group[0].time,to:group.at(-1).time,observedFrames:group.length,anchor};
  });
  assert.notDeepEqual(intervals[0].anchor, intervals[1].anchor);
  assert.ok(intervals[0].from < 3 && intervals[0].anchor[1] > 3, 'Expected a fall from the bed');
  assert.deepEqual(errors,[]);
  // Vite may return the application HTML for a missing revision.txt.
  const stamp = new URL('revision.txt',url);
  if (process.env.EXPECTED_REVISION) stamp.searchParams.set('run',process.env.EXPECTED_REVISION);
  const version = await page.evaluate(async href => {
    const response = await fetch(href, {cache:'no-store'});
    return response.ok ? (await response.text()).trim() : '';
  }, stamp.href);
  const revision = /^[a-f0-9]{40}$/.test(version) ? version : null;
  if (process.env.EXPECTED_REVISION) assert.equal(revision,process.env.EXPECTED_REVISION);
  const report = {url:url.href,revision,
    browser:browser.version(),renderBackend:await page.locator('#race').getAttribute('data-backend'),
    mediaQueryMatches:await reduce(),track:'unicorn-bedroom',mode:'timeTrial',driver:'lola',difficulty:'espresso',
    controls:'Start with Enter; hold left during the countdown, release after the first 0.08 seconds, then drive straight. Pause and resume with the keyboard.',
    animationClock: software ? 'fixed software step, held for key-up' : 'browser', frameStepMs, lastSteeringTime,
    observedRaceFrames:frames.length,carScale:1,recoveryLift:0,recoveryRoll:0,stationaryMarkerIntervals:intervals,
    keyboardPause: true, keyboardResume:true,shots};
  await writeFile(join(destination,'reduced-motion.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({frames:frames.length, intervals, renderer:report.renderBackend, revision:report.revision}));
} finally { await browser.close(); }
