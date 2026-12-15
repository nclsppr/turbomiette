import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {build, preview} from 'vite';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const outDir = await mkdtemp(join(tmpdir(),'turbo-language-'));
const config = {root:fileURLToPath(new URL('../',import.meta.url)),base:'./',build:{outDir},logLevel:'error'};
let browser, server;
try {
  await build(config);
  server = await preview({...config,preview:{host:'127.0.0.1',port:0}});
  browser = await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
    args:['--mute-audio','--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport:{width:1366,height:850}});
  const errors = [];
  const runtime = [];
  page.on('request', request=>{
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/runtime/')) runtime.push(path);
  });
  page.on('pageerror',error=>{console.error(error);errors.push(error.message);});
  page.on('console',message=>{if (message.type()==='error') console.error(message.text());});
  page.setDefaultTimeout(15000);
  const root = server.resolvedUrls.local[0] + '?quality=low&renderer=webgl2';
  await page.goto(root);
  await page.waitForSelector('#go:enabled');
  assert.equal(await page.textContent('#go'),'Prendre le départ');
  assert.deepEqual(runtime,['/runtime/race.wasm.gz']);
  await page.selectOption('#mode','grandPrix');
  await page.click('#language');
  assert.equal(await page.getAttribute('html','lang'),'en');
  assert.equal(await page.inputValue('#mode'),'grandPrix');
  assert.equal(await page.textContent('#go'),'Start race');
  assert.equal(await page.textContent('#track-name'),'Toast on the Run');
  assert.equal(await page.getAttribute('#tracks button','aria-label'),'Kitchen · Toast on the Run');
  assert.match(await page.textContent('#grand-prix'),/Rita’s Timer/);
  assert.match(await page.textContent('#grand-prix'),/Cross the gap on the rulers/);
  await page.click('#profile-button');
  const dialog = page.locator('dialog[open]');
  assert.match(await dialog.textContent(),/Achievements/);
  assert.match(await dialog.textContent(),/Transfer my profiles/);
  assert.equal(await dialog.locator('input[placeholder]').first().getAttribute('placeholder'),'Transfer code');
  await page.keyboard.press('Escape');
  await page.click('#workshop');
  assert.match(await dialog.textContent(),/Applause required/);
  await page.keyboard.press('Escape');
  await page.selectOption('#mode','special');
  assert.match(await page.textContent('#track-name'),/Bucket Express/);
  await page.click('#language');
  assert.equal(await page.textContent('#go'),'Prendre le départ');
  assert.equal(await page.inputValue('#mode'),'special');
  assert.match(await page.textContent('#track-name'),/Seau express/);
  await page.click('#language');
  // Exercise the original nodes before a reload can hide a stale translation.
  assert.equal(await page.textContent('#go'),'Start race');
  assert.equal(await page.textContent('#track-name'),'Bucket Express');
  assert.equal(await page.getAttribute('#tracks button','aria-label'),'Bucket Express');
  await page.reload();
  await page.waitForSelector('#go:enabled');
  assert.equal(await page.textContent('#go'),'Start race');
  await page.selectOption('#mode','championship');
  await page.evaluate(()=>{
    const reading=document.querySelector('#signal-reading'), lamp=document.querySelector('#signal');
    window.startCues=[];
    new MutationObserver(()=>{
      if (reading.textContent && (lamp.dataset.lights || reading.classList.contains('launch'))) {
        window.startCues.push([reading.textContent,lamp.dataset.lights??null,lamp.textContent]);
      }
    }).observe(reading,{childList:true});
  });
  await page.click('#go');
  await page.waitForFunction(()=>document.querySelector('#hud-lap').textContent.startsWith('Lap '));
  assert.equal(await page.textContent('#hud-lap-description'),'lap 1 of 3');
  assert.equal(await page.getAttribute('#meter','aria-label'),'Turbo gauge');
  assert.match(await page.getAttribute('#meter','aria-description'),/^(?:Standby|Ready)$/);
  await page.waitForFunction(()=>window.startCues.length>=4,null,{timeout:90000});
  assert.deepEqual(await page.evaluate(()=>window.startCues),[
    ['Starting in 3','3','3'],['2','2','2'],['1','1','1'],['Go!',null,'']
  ]);
  await page.click('#pause');
  await page.waitForSelector('#panel[open]');
  assert.equal(await dialog.getAttribute('aria-describedby'),'pause-guidance');
  assert.equal(await dialog.locator('#pause-guidance h3').textContent(),'From the driver’s seat');
  assert.match(await dialog.locator('.pause-duration').textContent(),/^Elapsed time, \d+\.\d{2} seconds?$/);
  assert.equal(await dialog.locator('#pause-guidance > div > span').textContent(),'Gate 1');
  assert.match(await dialog.locator('.pause-progress small').textContent(),/^(1st|2nd|3rd|4th) · Lap 1\/3$/);
  assert.match(await dialog.locator('.pause-reading').textContent(),/Player 1, position [1-4] of 4, lap 1 of 3, gates cleared, 0 of 3$/);
  assert.equal(await dialog.locator('.pause-gates').getAttribute('aria-hidden'),'true');
  assert.deepEqual(await dialog.locator('.pause-gates span').allTextContents(),['1','2','3']);
  assert.equal(await dialog.locator('.pause-gates [data-step=next]').textContent(),'1');
  assert.match(await dialog.locator('#pause-guidance strong').textContent(),/^(?:Straight ahead|Turn (?:left|right|around)|(?:Slight|Sharp) (?:left|right))$/);
  assert.match(await dialog.textContent(),/Resume/);
  assert.match(await dialog.textContent(),/Back to garage/);
  await page.close();

  // Use a clean browser context so the first garage's cached gzip cannot
  // satisfy the request. Only the disposable Vite build loses its .gz file.
  await rm(join(outDir,'runtime','race.wasm.gz'));
  const fallback = await browser.newPage();
  fallback.on('pageerror',error=>errors.push(error.message));
  const responses = [];
  fallback.on('response',response=>{
    const path = new URL(response.url()).pathname;
    if (path.startsWith('/runtime/')) responses.push([path,response.status(),response.headers()['content-type'].split(';')[0]]);
  });
  await fallback.goto(root + '&lang=en');
  await fallback.waitForSelector('#go:enabled');
  assert.deepEqual(responses,[
    ['/runtime/race.wasm.gz',200,'text/html'],
    ['/runtime/race.wasm',200,'application/wasm']
  ]);
  assert.equal(await fallback.textContent('#go'),'Start race');
  assert.deepEqual(errors,[]);
  console.log('Missing gzip in a fresh context: real HTML response and raw WebAssembly startup passed');
  console.log('FR/EN: garage, ARIA, profiles, transfers, car kits, Grand Prix, stages, in-place switch, persistence, HUD and pause passed');
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir,{recursive:true,force:true});
}
