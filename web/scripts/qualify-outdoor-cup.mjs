import { chooseMode } from './choose-mode.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, directory] = process.argv.slice(2);
if (!site || !directory) throw new Error('Usage: qualify-outdoor-cup.mjs URL OUTPUT');
const url = new URL(site);
url.searchParams.set('demo', '1');
const tracks = ['sandbox-square', 'forest-picnic', 'christmas-garden'];
const names = ['Pelle Position', 'Miettes en sous-bois', 'Mon beau dérapage'];
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: {width: 960, height: 620} });
const errors = [], audio = new Set(), stages = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => {
  const path = new URL(r.url()).pathname;
  if (r.status() >= 400) errors.push(r.status() + ' ' + path);
  if (path.includes('/audio/')) audio.add(path);
});
try {
  await page.goto(url.href);
  await page.getByRole('button', {name:'Prendre le départ'}).waitFor();
  await page.locator('#sound').check();
  await chooseMode(page,'promenadeCup');
  assert.equal(await page.locator('#track-name').textContent(), names[0]);
  await page.getByRole('button', {name:'Prendre le départ'}).click();
  for (const [index, track] of tracks.entries()) {
    await page.waitForFunction(() => /^Tour 1/.test(document.querySelector('#hud-lap').textContent)
      && !document.querySelector('#signal').textContent, null, {timeout: 90000});
    await page.getByRole('button', {name:'Changer de caméra'}).click();
    await page.waitForFunction(() => document.getElementById('race').dataset.camera === 'cockpit');
    await page.screenshot({path:join(directory, track + '-cockpit.png')});
    await page.getByRole('button', {name:'Changer de caméra'}).click();
    await page.screenshot({path:join(directory, track + '-overhead.png')});
    await page.locator('.race-podium').waitFor({timeout:240000});
    await page.getByRole('heading', {name:names[index], exact:true}).waitFor();
    assert.equal(await page.locator('#hud-lap').textContent(), 'Tour 3/3');
    const order = await page.locator('.race-podium li').allTextContents();
    assert.equal(order.length,4);
    assert.equal(await page.locator('.race-podium li').first().getAttribute('data-medal'),track + '-gold');
    assert.equal(await page.locator('.cup-title use').getAttribute('href'),'#event-promenadeCup');
    if (index < tracks.length-1) {
      assert.equal(await page.locator('.next-course strong').textContent(),names[index+1]);
      assert.ok((await page.locator('.next-course img').getAttribute('src')).includes('/'+tracks[index+1]+'.webp'));
    } else {
      assert.equal(await page.locator('.next-course').count(),0);
      const champion=await page.locator('#cup-heading + p').textContent();
      assert.ok((await page.locator('.cup-victory strong span').textContent()).startsWith(champion.split(' remporte')[0]));
    }
    await page.screenshot({path:join(directory,track + '-podium.png')});
    stages.push({track,order});
    console.log(track + ' · trois tours, caméra et podium');
    if (index < tracks.length - 1) await page.getByRole('button', {name:'Manche suivante'}).click();
  }
  assert.match(await page.locator('#panel-body').textContent(), /remporte la Coupe en promenade/);
  assert.deepEqual(errors,[]);
  for (const track of tracks) {
    for (const suffix of ['', '-final']) assert.ok(audio.has('/audio/' + track + suffix + '.m4a'), 'Missing soundtrack ' + track + suffix);
  }
  await writeFile(join(directory,'race.json'),JSON.stringify({browser:browser.version(),url:url.href,stages,audio:[...audio]},null,2));
} finally { await browser.close(); }
