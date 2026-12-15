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
    await page.locator('#mode').selectOption('timeTrial');
    assert.ok(await page.locator('#ghost-option').isVisible());
    await page.click('#switch-tracks');
    assert.equal(await page.inputValue('#mode'), 'special');
    // The kitchen is only a loading poster. Opening it here would leave
    // a stale, non-navigable dialog even once the catalog had arrived.
    const zoom = page.locator('#enlarge-circuit');
    assert.ok(await zoom.isDisabled(), 'The placeholder is not the selected special');
    await zoom.evaluate(button => button.click());
    assert.equal(await page.locator('#panel[open]').count(), 0);
    await page.click('#switch-tracks');
    assert.equal(await page.inputValue('#mode'), 'timeTrial');
    await page.locator('#mode').selectOption('promenadeCup');
    assert.ok(await page.locator('#ghost-option').isHidden());
    assert.ok(await page.locator('#go').isDisabled());
    assert.deepEqual(errors, []);
  } finally { resumeDownload(); }
  await page.getByRole('button',{name:'Prendre le départ'}).waitFor();
  assert.equal(await page.locator('#mode').inputValue(), 'promenadeCup');
  assert.equal(await page.locator('#track-name').textContent(), 'Pelle Position');
  assert.ok(await page.getByRole('button',{name:'Square · Pelle Position',exact:true}).isDisabled());
  await page.click('#enlarge-circuit');
  assert.match(await page.textContent('#panel-title'), /Pelle Position/);
  assert.equal(await page.locator('.map-step').count(), 2);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log('Delayed catalog: specials shortcut, selected cup and first course retained.');
} finally { await browser.close(); }
