import assert from 'node:assert/strict';

// Break only the compiled entry, then let the real garage and Wasm start.
// Each case gets a fresh module map, HTTP cache and language preference.
export async function qualifyStartup(browser, site) {
  for (const {failures, english, offline} of [
    {failures:0}, {failures:1}, {failures:2}, {failures:2, english:true}, {failures:1, offline:true}
  ]) {
    const page = await browser.newPage({viewport:{width:844, height:390}});
    const url = new URL(site);
    const requests = [], errors = [];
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
      await page.route(/\/assets\/index-[^/]+\.js(?:\?.*)?$/, route => {
        const entry = new URL(route.request().url());
        requests.push(entry.href);
        if (requests.length <= failures) return route.fulfill({status:404, contentType:'text/plain', body:'Not found'});
        return route.continue();
      });
      await page.goto(url.href, {waitUntil:'domcontentloaded'});
      if (failures === 2 || offline) {
        const retry = page.getByRole('button', {name:english ? 'Try again' : 'Réessayer', exact:true});
        await retry.waitFor();
        assert.equal(await retry.getAttribute('type'), 'button');
        assert.equal(await retry.getAttribute('aria-describedby'), 'status');
        assert.ok(await page.locator('#status').isVisible());
        assert.equal(await page.locator('#status').textContent(),
          english ? 'The garage could not load.' : 'Le garage n’a pas pu se charger.');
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
      assert.equal(page.url(), url.href);
      assert.equal(documents, failures + 1);
      assert.equal(requests.length, documents);
      assert.equal(new Set(requests).size, 1);
      assert.equal(engines, 1);
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  }
  console.log('Garage entry recovery OK (missing image, one retry, manual reload, offline signal, FR and EN).');
}
