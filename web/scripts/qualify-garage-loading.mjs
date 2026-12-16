import { chooseMode, readMode } from './choose-mode.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// Keep the real Wasm request pending while the user switches modes and visits the special stages.
const [site] = process.argv.slice(2);
if (!site) throw new Error('Expected the garage URL');
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let resumeDownload;
  const download = new Promise(resolve => { resumeDownload = resolve; });
  await page.route('**/runtime/race.wasm*', async route => { await download; await route.continue(); });
  const requested = page.waitForRequest(request => new URL(request.url()).pathname.includes('/runtime/race.wasm'));
  try {
    await page.goto(site, {waitUntil:'domcontentloaded'});
    await requested;
    await chooseMode(page,'timeTrial');
    assert.ok(await page.locator('#ghost-option').isVisible());
    await page.click('#switch-tracks');
    assert.equal(await readMode(page), 'special');
    // The kitchen is only a loading poster. Opening it here would leave
    // a stale, non-navigable dialog even once the catalog had arrived.
    const zoom = page.locator('#enlarge-circuit');
    assert.ok(await zoom.isDisabled(), 'The placeholder is not the selected special');
    await zoom.evaluate(button => button.click());
    assert.equal(await page.locator('#panel[open]').count(), 0);
    await page.click('#switch-tracks');
    assert.equal(await readMode(page), 'timeTrial');
    await chooseMode(page,'promenadeCup');
    assert.ok(await page.locator('#ghost-option').isHidden());
    assert.ok(await page.locator('#go').isDisabled());
    await page.click('#mode');
    await page.click('[data-mode=cups]');
    assert.equal(await page.locator('.cup-itinerary img').count(),0);
    assert.deepEqual(errors, []);
  } finally { resumeDownload(); }
  await page.locator('#go:enabled').waitFor();
  assert.equal(await page.locator('.cup-itinerary img').count(),9);
  assert.ok(await page.locator('[data-mode=promenadeCup]').evaluate(node=>document.activeElement===node));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Prendre le départ'}).waitFor();
  assert.equal(await readMode(page), 'promenadeCup');
  assert.equal(await page.locator('#track-name').textContent(), 'Pelle Position');
  assert.ok(await page.getByRole('button',{name:'Square · Pelle Position',exact:true}).isDisabled());
  await page.click('#enlarge-circuit');
  assert.match(await page.textContent('#panel-title'), /Pelle Position/);
  assert.equal(await page.locator('.map-step').count(), 2);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log('Delayed catalog: specials shortcut, selected cup and first course retained.');
} finally { await browser.close(); }
