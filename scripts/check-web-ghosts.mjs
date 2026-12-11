// Exercise the production IndexedDB store with two complete WASM replays and a browser restart.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createEngine } from '../web/src/engine.js';

const requireWeb = createRequire(new URL('../web/package.json', import.meta.url));
const { chromium } = requireWeb('playwright');
const wasm = await readFile(new URL('../web/public/runtime/race.wasm', import.meta.url));
const storageModule = await readFile(new URL('../web/src/ghost-records.js', import.meta.url));
const engine = await createEngine(wasm);
const config = {track: 'breakfast', driver: 'lola', difficulty: 'picnic', mode: 'timeTrial', seed: 42};

function finishTrial(delayedStart) {
  engine.start(config);
  for (let tick = 0; tick < 60000; tick++) {
    const braking = delayedStart && tick < 380;
    const state = engine.step(1/60, {brake: braking}, 1.65, true, !braking);
    if (state.phase === 'finished') {
      assert.ok(state.improvedRecord);
      return engine.ghostJSON();
    }
  }
  throw Error('The trial did not finish.');
}

const records = [finishTrial(false), finishTrial(true)].sort((a,b) => JSON.parse(a).finishTime - JSON.parse(b).finishTime);
const [best, slower] = records;
const {key, finishTime} = JSON.parse(best);
assert.ok(finishTime < JSON.parse(slower).finishTime);
const serve = createServer((request, response) => {
  if (request.url === '/ghost-records.js') {
    response.setHeader('Content-Type', 'text/javascript'); response.end(storageModule);
  } else {
    response.setHeader('Content-Type', 'text/html'); response.end('<!doctype html><title>Chronos</title>');
  }
});
await new Promise(resolve => serve.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:'+serve.address().port;
const profile = await mkdtemp(join(tmpdir(), 'turbo-miette-replay-'));
let browser;
async function openPage() {
  const page = await browser.newPage();
  await page.goto(url);
  return page;
}
const load = (page, k) => page.evaluate(async k => (await import('/ghost-records.js')).readGhost(k), k);
const save = (page, record) => page.evaluate(async r => (await import('/ghost-records.js')).saveGhostIfFaster(r), record);
try {
  const options = {channel: 'chrome', headless: true};
  browser = await chromium.launchPersistentContext(profile, options);
  const a = await openPage(), b = await openPage();
  assert.equal(await load(a,key), null);
  const outcomes = await Promise.all([save(a,slower), save(b,best)]);
  assert.ok(outcomes.includes('saved'));
  assert.equal(await load(a,key), best);
  assert.equal(await save(a,slower), 'existing');
  assert.equal(await load(b,engine.ghostKey(config.track, 'malia', config.difficulty)), null);
  await browser.close();
  browser = await chromium.launchPersistentContext(profile, options);
  const reopened = await load(await openPage(),key);
  assert.equal(reopened, best);
  engine.start({...config, ghost: reopened});
  let state;
  for (let tick = 0; tick < 600 && !state?.ghost; tick++) state = engine.step(1/60);
  assert.equal(state.referenceTime, finishTime);
  assert.equal(state.phase, 'racing');
  assert.ok(state.ghost);
  const report = {pass:true, course:config.track, driver:config.driver, finishTime,
    otherFinishTime:JSON.parse(slower).finishTime, bestSurvivesTwoTabs:true,
    bestSurvivesRestart:true, separateDriverKey:true, playbackFromPersistedGhost:true};
  const json = JSON.stringify(report,null,2);
  if (process.argv[2]) await writeFile(process.argv[2], json + '\n');
  console.log(json);
} finally {
  await browser?.close();
  await new Promise(resolve=>serve.close(resolve));
  await rm(profile,{recursive:true,force:true});
}
