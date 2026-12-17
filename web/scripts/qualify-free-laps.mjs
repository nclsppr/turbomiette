// Run against the Vite dev server to compare the production renderer on identical grids.
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [site, destination] = process.argv.slice(2);
if (!site || !destination) throw new Error('Usage: node scripts/qualify-free-laps.mjs <dev-server-url> <output-directory>');
const base = new URL(site);
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:process.env.BROWSER_QA_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]
});
try {
  await mkdir(destination, {recursive:true});
  const page = await browser.newPage({viewport:{width:960,height:600}, deviceScaleFactor:1});
  const entry = new URL('__free-laps-review', base).href;
  await page.route(entry, route => route.fulfill({contentType:'text/html', body:
    '<meta charset="utf-8"><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'}));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
  await page.goto(entry);
  const {backend, tracks} = await page.evaluate(async () => {
    const {createEngine} = await import('./src/engine.js');
    const {makeRaceRenderer} = await import('./src/scene.js');
    const engine = await createEngine(await fetch('./runtime/race.wasm'));
    const renderer = await makeRaceRenderer(document.querySelector('canvas'));
    window.showGrid = async (track, mode) => {
      engine.start({track, mode, driver:'lola', difficulty:'picnic', seed:3});
      const state = engine.step(0, {}, 1.6, true);
      await renderer.load(state,engine.catalog);
      renderer.draw(state, 0, true, {});
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return state.racers.map(car => [car.id,car.x,car.y,car.heading]);
    };
    return {backend:renderer.backend,tracks:engine.catalog.tracks.map(t=>t.id)};
  });
  const results = [];
  for (const track of tracks) {
    const captures = [];
    let grid;
    for (const mode of ['championship','freeLaps','championship']) {
      const current = await page.evaluate(([t,m]) => window.showGrid(t,m), [track,mode]);
      if (grid) assert.deepEqual(current,grid); else grid=current;
      captures.push(await page.screenshot());
    }
    const [changed, restored] = await page.evaluate(async buffers => {
      const pixels = await Promise.all(buffers.map(async buffer => {
        const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + buffer)).blob());
        const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = surface.getContext('2d');
        context.drawImage(bitmap,0,0);
        return context.getImageData(0,0,bitmap.width,bitmap.height).data;
      }));
      return pixels.slice(1).map(other => {
        let changed=0;
        for (let n=0; n<other.length; n+=4) {
          if (Math.abs(other[n]-pixels[0][n])+Math.abs(other[n+1]-pixels[0][n+1])+Math.abs(other[n+2]-pixels[0][n+2])>30) changed++;
        }
        return changed;
      });
    }, captures.map(image => image.toString('base64')));
    assert.ok(changed>200, track + ' must have visible guidance in championship');
    assert.ok(restored < changed*.02, track + ' must restore the guide layer on replay');
    await writeFile(join(destination,track+'-championship.png'),captures[0]);
    await writeFile(join(destination,track+'-free-laps.png'),captures[1]);
    results.push({track,changedPixels:changed,unstablePixelsAfterRestore:restored});
  }
  assert.deepEqual(errors,[]);
  const report={browser:await browser.version(),backend,width:960,height:600,seed:3,results};
  await writeFile(join(destination,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
} finally { await browser.close(); }
