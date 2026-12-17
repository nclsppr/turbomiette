import { chooseMode, readMode } from './choose-mode.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

// Keep the intercepted requests and saved mode out of the collection's career.
export async function qualifyGarageLoading(browser,site) {
  const url = new URL(site);
  url.searchParams.delete('special');
  url.searchParams.delete('demo');
  url.searchParams.set('lang','fr');
  const page = await browser.newPage();
  try { await checkDelayedCatalog(page,url.href); }
  finally { await page.close(); }
}

// Keep the real Wasm request pending while the user switches modes and visits the special stages.
async function checkDelayedCatalog(page,site) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let resumeDownload;
  const download = new Promise(resolve => { resumeDownload = resolve; });
  await page.route('**/runtime/race.wasm*', async route => { await download; await route.continue(); });
  try {
    await Promise.all([
      page.waitForRequest('**/runtime/race.wasm*'),
      page.goto(site, {waitUntil:'domcontentloaded'})
    ]);
    // Seat rules are known before the list of drivers. A solo event must
    // drop the optional second seat, even when chosen during the download.
    await page.check('#duel');
    assert.ok(await page.isVisible('#track-duel'));
    assert.ok(await page.isDisabled('#view'));
    await chooseMode(page,'timeTrial');
    assert.ok(await page.isDisabled('#duel') && !await page.isChecked('#duel'));
    assert.ok(await page.isHidden('#duel-option') && await page.isHidden('#track-duel'));
    assert.ok(await page.isEnabled('#view'));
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
    await chooseMode(page,'sprint');
    assert.ok(await page.isDisabled('#duel') && await page.isChecked('#duel'));
    assert.ok(await page.isVisible('#track-duel') && await page.isHidden('#duel-setup'));
    assert.ok(await page.isDisabled('#view'));
    await chooseMode(page,'promenadeCup');
    assert.ok(await page.isEnabled('#duel') && !await page.isChecked('#duel'));
    await page.click('#race-options summary');
    assert.ok(await page.isHidden('#online-board'), 'No standings for the loading poster');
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
  assert.ok(!await page.isChecked('#duel'));
  assert.ok(await page.isVisible('#online-board'));
  assert.equal(await page.locator('#track-name').textContent(), 'Pelle Position');
  assert.ok(await page.getByRole('button',{name:'Square · Pelle Position',exact:true}).isDisabled());
  await page.route('**/api/leaderboard?*', route => route.fulfill({json:{
    track:'sandbox-square',difficulty:'picnic',rules:3,entries:[],updatedAt:0
  }}));
  await page.click('#online-board');
  await page.getByText('Le premier chrono reste à établir.').waitFor();
  assert.match(await page.textContent('#panel-title'), /Pelle Position/);
  await page.keyboard.press('Escape');
  await page.click('#enlarge-circuit');
  assert.match(await page.textContent('#panel-title'), /Pelle Position/);
  assert.equal(await page.locator('.map-step').count(), 2);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log('Delayed catalog: duel rules, specials shortcut, selected cup and standings passed.');
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [site] = process.argv.slice(2);
  if (!site) throw new Error('Expected the garage URL');
  const browser = await chromium.launch({
    ...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}),
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  try { await qualifyGarageLoading(browser,site); }
  finally { await browser.close(); }
}
