import {garagePad} from './garage-pad.mjs';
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

// Lose the first engine request, then keep the retry pending while choosing a race.
async function checkDelayedCatalog(page,site) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const wasm = '**/runtime/race.wasm*';
  await page.route(wasm, route=>route.abort());
  await page.goto(site, {waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Réessayer'}).waitFor();
  const retryPad=await garagePad(page);
  await page.locator('#race-options summary').focus();
  await retryPad(13);
  assert.ok(await page.locator('#go.pad-focus:focus').count());
  await page.unroute(wasm);
  let resumeDownload;
  const download = new Promise(resolve => { resumeDownload = resolve; });
  await page.route(wasm, async route => { await download; await route.continue(); });
  try {
    // Retry reloads the page, so the old gamepad disappears on confirmation.
    await Promise.all([
      page.waitForRequest(wasm),
      page.evaluate(()=>{navigator.getGamepads()[0].buttons[0]={pressed:true};})
    ]);
    // The controller must reach the mode picker before any driver data.
    // Disabled catalog actions must not trap the focus along the way.
    const pressPad=await garagePad(page);
    await pressPad(13);
    assert.ok(await page.locator('#help.pad-focus:focus').count());
    assert.ok(await page.isDisabled('#profile-button') && await page.isDisabled('#workshop'));
    await pressPad(13); // Language
    await pressPad(13); // Special stages shortcut
    await pressPad(13); // Game mode
    assert.ok(await page.locator('#mode.pad-focus:focus').count());
    await pressPad(0);
    await pressPad(13);
    assert.ok(await page.locator('[data-mode=cups].pad-focus:focus').count());
    await pressPad(0);
    await pressPad(13);
    await pressPad(0);
    assert.equal(await readMode(page),'promenadeCup');
    assert.ok(await page.locator('#mode.pad-focus:focus').count());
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
    // Before the catalog arrives, solo modes still work directly.
    await page.locator('#mode').press('Enter');
    for (const mode of ['championship','freeLaps','timeTrial']) {
      assert.equal(await page.locator('[data-mode="'+mode+'"]').getAttribute('data-submenu'),null);
    }
    const grandPrix=page.locator('[data-mode=grandPrix]');
    assert.equal(await grandPrix.getAttribute('data-submenu'),null);
    await grandPrix.press('Enter');
    assert.equal(await readMode(page),'grandPrix');
    await chooseMode(page,'timeTrial');
    await page.locator('#mode').press('Enter');
    const special=page.locator('[data-mode=special]');
    assert.equal(await special.getAttribute('data-submenu'),null);
    await special.press('Enter');
    assert.equal(await readMode(page),'special');
    await page.click('#switch-tracks');
    assert.equal(await readMode(page),'timeTrial');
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
    assert.equal(await page.locator('.cup-stop-name').count(),0);
    assert.equal(await page.locator('.event-distance').count(),0);
    assert.equal(await page.locator('[data-mode=season]').getAttribute('aria-description'),null);
    assert.deepEqual(errors, []);
  } finally { resumeDownload(); }
  await page.locator('#go:enabled').waitFor();
  assert.ok(await page.isEnabled('#profile-button') && await page.isEnabled('#workshop'));
  assert.equal(await page.locator('.cup-itinerary img').count(),9);
  assert.equal(await page.locator('.cup-stop-name').count(),9);
  assert.deepEqual(await page.locator('.event-distance').allTextContents(),['3 × 3 tours','3 × 3 tours','3 × 2 tours']);
  assert.deepEqual(await page.locator('[data-mode=season] .cup-stop-name').allTextContents(),
    ['Seau express','Le grand détour','Étoile polaire']);
  assert.equal(await page.locator('[data-mode=season]').getAttribute('aria-description'),
    '1. Seau express, 2. Le grand détour, 3. Étoile polaire');
  assert.equal(await page.locator('#mode use').getAttribute('href'),'#event-promenadeCup');
  assert.ok(await page.locator('[data-mode=promenadeCup]').evaluate(node=>document.activeElement===node));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Prendre le départ'}).waitFor();
  assert.equal(await readMode(page), 'promenadeCup');
  assert.ok(!await page.isChecked('#duel'));
  assert.ok(await page.isVisible('#online-board'));
  assert.equal(await page.locator('#track-name').textContent(), 'Pelle Position');
  const start=page.getByRole('button',{name:'Square · Pelle Position · Manche 1/3 · Mini-carte',exact:true});
  assert.equal(await start.getAttribute('aria-current'),'step');
  await start.press('End');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#panel-title'),/Mon beau dérapage/);
  assert.equal(await page.locator('.map-choose').count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await page.textContent('#track-name'),'Pelle Position');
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
  console.log('Garage loading: gamepad retry and cup selection, duel rules, specials and standings passed.');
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
