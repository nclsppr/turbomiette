import assert from 'node:assert/strict';
import {chooseMode, readMode} from './choose-mode.mjs';

// Block a module per document, including any speculative modulepreload.
// Each case gets a fresh module map, HTTP cache and language preference.
export async function qualifyStartup(browser, site) {
  for (const {missing, english, offline, chooseCup, viaSpecial} of [
    {missing:[]}, {missing:['index']}, {missing:['index','index']},
    {missing:['index','index'], english:true}, {missing:['index'], offline:true},
    {missing:['game'], chooseCup:true}, {missing:['game','game'], english:true, chooseCup:true, viaSpecial:true},
    {missing:['index','game']}, {missing:['game'], offline:true}
  ]) {
    const page = await browser.newPage({viewport:{width:844, height:390}});
    const url = new URL(site);
    const failures = missing.length;
    const requests = [], errors = [];
    const selection = Promise.withResolvers();
    let documents = 0, engines = 0;
    try {
      // An explicit French URL must win over the saved English preference.
      await page.addInitScript(() => localStorage.setItem('turbo-ui-language', 'en'));
      if (english) url.searchParams.delete('lang');
      else url.searchParams.set('lang', 'fr');
      if (offline) await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', {value:false}));
      if (!failures) await page.route('**/art/title.webp', route => route.fulfill({status:404}));
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', req => {
        if (req.isNavigationRequest() && req.frame() === page.mainFrame()) documents++;
        if (new URL(req.url()).pathname === '/runtime/race.wasm.gz') engines++;
      });
      await page.route(/\/assets\/(index|game)-[^/]+\.js(?:\?.*)?$/, async route => {
        const entry = new URL(route.request().url());
        const module = entry.pathname.includes('/index-') ? 'index' : 'game';
        if (module === 'index') requests.push(entry.href);
        if (module === missing[documents - 1]) {
          if (chooseCup) await selection.promise;
          return route.fulfill({status:404, contentType:'text/plain', body:'Not found'});
        }
        return route.continue();
      });
      await page.goto(url.href, {waitUntil:'domcontentloaded'});
      if (chooseCup) {
        try {
          await page.evaluate(() => history.replaceState({source:'garage'}, ''));
          await chooseMode(page, 'promenadeCup');
          await page.check('#duel');
          assert.ok(await page.isVisible('#track-duel'));
          if (viaSpecial) await page.click('#switch-tracks');
        } finally { selection.resolve(); }
      }
      if (failures === 2 || offline) {
        const retry = page.getByRole('button', {name:english ? 'Try again' : 'Réessayer', exact:true});
        await retry.waitFor();
        assert.equal(await retry.getAttribute('type'), 'button');
        assert.equal(await retry.getAttribute('aria-describedby'), 'status');
        assert.ok(await page.locator('#status').isVisible());
        const message = missing.at(-1) === 'game'
          ? (english ? 'Couldn’t start the race.' : 'Impossible de lancer la course.')
          : (english ? 'The garage could not load.' : 'Le garage n’a pas pu se charger.');
        assert.equal(await page.locator('#status').textContent(), message);
        assert.equal(requests.length, failures);
        assert.equal(documents, failures);
        assert.equal(engines, 0);
        assert.ok(await retry.evaluate(el => el === document.activeElement));
        if (offline) await retry.click();
        else await page.keyboard.press('Enter');
      }
      await page.getByRole('button', {name:english ? 'Start race' : 'Prendre le départ', exact:true}).waitFor();
      assert.equal(await page.locator('#drivers button[data-id]').count(), 8);
      assert.ok(await page.locator('#go').isEnabled());
      if (chooseCup) {
        if (viaSpecial) {
          assert.equal(await readMode(page), 'special');
          assert.ok(!await page.isChecked('#duel') && await page.isDisabled('#duel'));
          await page.click('#switch-tracks');
        }
        assert.equal(await readMode(page), 'promenadeCup');
        assert.ok(await page.isChecked('#duel'), 'keep both players after the module retry');
        assert.ok(await page.isVisible('#track-duel') && await page.isVisible('#duel-setup'));
        assert.ok(await page.isDisabled('#view'));
        assert.deepEqual(await page.evaluate(() => history.state), {source:'garage'});
        await chooseMode(page, 'timeTrial');
        assert.ok(!await page.isChecked('#duel') && await page.isEnabled('#view'));
      }
      assert.equal(page.url(), url.href);
      assert.equal(documents, failures + 1);
      assert.equal(requests.length, documents);
      assert.equal(new Set(requests).size, 1);
      assert.equal(engines, 1);
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  }
  console.log('Garage and game recovery OK (one shared retry, two-player cup and return from specials, manual reload, offline signal, FR and EN).');
}
