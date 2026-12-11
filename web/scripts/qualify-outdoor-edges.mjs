// Look through the racing camera at each corner using the largest duel framing.
// The reference frame, positioned beyond every mesh, gives the renderer's exact
// empty background colour for this track and quality setting.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, output] = process.argv.slice(2);
if (!site || !output) throw new Error('Usage: qualify-outdoor-edges.mjs VITE_URL OUTPUT');
await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:'chrome'});
const results = [];
try {
  for (const viewport of [{width:1360, height:626}, {width:1600, height:450}]) {
    const page = await browser.newPage({viewport, deviceScaleFactor:1});
    await page.route('**/scenery-fixture.html*', route => route.fulfill({
      contentType:'text/html', body:'<style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'
    }));
    for (const quality of ['auto','low']) {
      await page.goto(new URL('scenery-fixture.html?quality=' + quality, site).href);
      await page.evaluate(async () => {
        const [{createEngine}, {makeRaceRenderer}, bytes] = await Promise.all([
          import('/src/engine.js'), import('/src/scene.js'), fetch('/runtime/race.wasm')]);
        const [engine, view] = await Promise.all([createEngine(bytes), makeRaceRenderer(document.querySelector('canvas'))]);
        window.frameCorners = async function(track) {
          const aspect = innerWidth / innerHeight;
          engine.start({track, mode:'championship', driver:'lola', difficulty:'picnic', seed:42});
          const state = engine.step(0,{},aspect);
          const {size} = engine.catalog.tracks.find(item => item.id === track);
          await view.load(state);
          const w = size.x / 100, d = size.y / 100;
          const height = Math.max(8.4, (w + .8)/(aspect * .76), (d + .8)*Math.cos(Math.PI/12)/.66);
          const positions = {empty:[3000,3000], 'west-south':[0,0], 'east-south':[w,0], 'east-north':[w,-d], 'west-north':[0,-d]};
          window.drawCorner = async function(key) {
            const [x,z] = positions[key];
            view.draw({...state, camera:{...state.camera, x,y:0,z,height}},1/60,true,{});
            await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
          };
        };
        window.readPixels = async function(base64, clear) {
          const blob = await (await fetch('data:image/png;base64,' + base64)).blob();
          const bitmap = await createImageBitmap(blob);
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
          context.drawImage(bitmap, 0, 0);
          const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
          if (!clear) return Array.from(pixels.slice(0,3));
          let empty = 0;
          for (let i=0; i<pixels.length; i+=4) {
            if (pixels[i] === clear[0] && pixels[i+1] === clear[1] && pixels[i+2] === clear[2]) empty++;
          }
          return empty;
        };
      });
      for (const track of ['sandbox-square','forest-picnic','christmas-garden']) {
        await page.evaluate(id=>window.frameCorners(id),track);
        let clear;
        for (const corner of ['empty','east-south','east-north','west-north','west-south']) {
          await page.evaluate(key=>window.drawCorner(key),corner);
          const name = [track,quality,viewport.width,corner].join('-') + '.png';
          const bytes = await page.screenshot(corner === 'empty' ? {} : {path:join(output,name)});
          const pixels = await page.evaluate(([data,color])=>window.readPixels(data,color),[bytes.toString('base64'),clear]);
          if (corner === 'empty') { clear = pixels; continue; }
          results.push({track, quality, viewport, corner, clear, backgroundPixels:pixels});
          // Single matching snow or grass texels can have the same exact RGB
          // as the sky. A strip like the original defect spans many rows.
          assert.ok(pixels <= 10, name + ': ' + pixels + ' exposed background pixels');
        }
      }
    }
    await page.close();
  }
  await writeFile(join(output,'report.json'),JSON.stringify(results,null,2)+'\n');
  console.log(results.length + ' corner views, ' + Math.max(...results.map(row=>row.backgroundPixels)) + ' background pixels maximum per view.');
} finally { await browser.close(); }
