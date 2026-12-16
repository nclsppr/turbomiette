// Run repeated House Cups on the published game and measure the browser's own processes.
import { chooseMode } from '../web/scripts/choose-mode.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const requireWeb = createRequire(new URL('../web/package.json', import.meta.url));
const { chromium } = requireWeb('playwright');
const [site, output, duration = '905'] = process.argv.slice(2);
if (!site || !output || !Number.isFinite(Number(duration)) || Number(duration) <= 0) {
  throw Error('Usage: node scripts/profile-web.mjs URL OUTPUT [SECONDS]');
}
if (process.platform !== 'darwin') throw Error('This collector measures macOS thermal state and process RSS.');
await mkdir(dirname(output), { recursive: true });
const url = new URL(site);
url.searchParams.set('demo', '1');
url.searchParams.set('quality', 'low');
const revision = await (await fetch(new URL('revision.txt', url), { cache: 'no-store' })).text();
if (process.env.EXPECTED_REVISION) assert.equal(revision.trim(), process.env.EXPECTED_REVISION);
const browser = await chromium.launch({channel: 'chrome'});
const cdp = await browser.newBrowserCDPSession();
const page = await browser.newPage({viewport: {width: 960, height: 620}, deviceScaleFactor: 1});
const samples = [], completedRounds = [], errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
let track;
page.on('response', r => {
  const match = new URL(r.url()).pathname.match(/\/models\/tracks\/([^/]+)\.glb$/);
  if (match) track = match[1];
});
const report = {url: url.href, revision: revision.trim(), version: browser.version(), viewport: page.viewportSize(),
  durationRequestedSeconds: Number(duration), completedRounds, samples, errors,
  memoryMethod: 'Sampled sum of RSS for processes belonging to this dedicated Chrome instance. Shared pages can be counted more than once.'};
try {
  await page.goto(url.href);
  await page.getByRole('button', {name:'Lola Pop', exact:true}).click();
  await chooseMode(page,'houseCup');
  await page.locator('#sound').uncheck();
  await page.getByRole('button', {name:'Prendre le départ'}).click();
  await page.waitForFunction(() => document.getElementById('race').dataset.backend);
  report.backend = await page.locator('#race').getAttribute('data-backend');
  await page.evaluate(() => {
    window.raceFrameTimes = [];
    let last;
    function frame(t) {
      const driving = !document.hidden && !document.getElementById('panel').open
        && !document.getElementById('signal').textContent && /^Tour /.test(document.getElementById('hud-lap').textContent);
      if (driving && last !== undefined) window.raceFrameTimes.push(t-last);
      last = driving ? t : undefined;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  const began = performance.now();
  let nextSample = began;
  while (performance.now() - began < Number(duration)*1000) {
    if (await page.locator('#panel').evaluate(p => p.open)) {
      const ranks = await page.locator('#panel-body ol').first().locator('li').allTextContents();
      assert.equal(ranks.length, 4);
      completedRounds.push({track, ranks});
      await page.getByRole('button', {name: /^(Manche suivante|Rejouer)$/}).click();
    }
    if (performance.now() >= nextSample) {
      const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
      const pids = processInfo.map(p => p.id).join(',');
      const rss = execFileSync('ps',['-o','rss=','-p',pids],{encoding:'utf8'}).trim().split(/\s+/).map(Number);
      const thermalState = Number(execFileSync('osascript',['-l','JavaScript','-e',"ObjC.import('Foundation'); Number($.NSProcessInfo.processInfo.thermalState)"], {encoding:'utf8'}));
      samples.push({seconds: +( (performance.now()-began)/1000 ).toFixed(2), track, thermalState,
        processCount: rss.length, totalResidentMiB: Math.round(rss.reduce((a,b)=>a+b,0)/1024)});
      nextSample += 10000;
    }
    await delay(400);
  }
  report.durationSeconds = +((performance.now()-began)/1000).toFixed(2);
  report.raceFrames = await page.evaluate(() => {
    const times = window.raceFrameTimes.sort((a,b)=>a-b);
    return {intervals: times.length, meanFPS: 1000*times.length/times.reduce((a,b)=>a+b,0),
      p95ms: times[Math.floor(.95*times.length)]};
  });
  report.peakResidentMiB = Math.max(...samples.map(s=>s.totalResidentMiB));
  report.worstThermalState = Math.max(...samples.map(s=>s.thermalState));
  assert.deepEqual(errors, []);
  if (Number(duration) >= 900) assert.equal(new Set(completedRounds.map(r=>r.track)).size, 3);
  assert.ok(report.raceFrames.intervals > 0);
  report.pass = true;
} finally {
  await writeFile(output, JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
