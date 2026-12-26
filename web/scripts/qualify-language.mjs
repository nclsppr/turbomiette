import { chooseMode, readMode } from './choose-mode.mjs';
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
  await chooseMode(page,'grandPrix');
  await page.click('#language');
  assert.equal(await page.getAttribute('html','lang'),'en');
  assert.equal(await readMode(page),'grandPrix');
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
  for (const [kit,description] of [['raid','Tangerine orange · rally lights'],['sprint','Cobalt blue · track spoiler']]) {
    const row=dialog.locator('.kit-choice[data-kit='+kit+']');
    assert.ok(await row.isDisabled());
    assert.equal(await row.getAttribute('aria-description'),description);
  }
  await page.keyboard.press('Escape');
  await chooseMode(page,'special');
  assert.match(await page.textContent('#track-name'),/Bucket Express/);
  await page.click('#language');
  assert.equal(await page.textContent('#go'),'Prendre le départ');
  assert.equal(await readMode(page),'special');
  assert.match(await page.textContent('#track-name'),/Seau express/);
  await page.click('#language');
  // Exercise the original nodes before a reload can hide a stale translation.
  assert.equal(await page.textContent('#go'),'Start race');
  assert.equal(await page.textContent('#track-name'),'Bucket Express');
  assert.equal(await page.getAttribute('#tracks button','aria-label'),'Bucket Express');
  await page.reload();
  await page.waitForSelector('#go:enabled');
  assert.equal(await page.textContent('#go'),'Start race');
  await chooseMode(page,'championship');
  // One binding can move between seats. Both summaries must refresh while
  // the dialog stays open, without remapping the menu buttons.
  await page.check('#duel');
  await page.selectOption('#controls-1','pad');
  await page.click('#help');
  await page.click('.bindings summary');
  await page.locator('.key-grid button').nth(4).click();
  assert.match(await page.textContent('.bindings [role=status]'),/Press the new key/);
  await page.keyboard.press('Space');
  const swaps=page.locator('.bindings input[type=checkbox]');
  await swaps.first().check();
  assert.equal(await swaps.first().getAttribute('aria-description'),'Brake ✕/A · Turbo ○/B');
  assert.equal(await swaps.last().getAttribute('aria-description'),'Brake ○/B · Turbo ✕/A');
  const guide=dialog.locator('.control-guide');
  const rows=()=>guide.locator('tbody tr').evaluateAll(list=>list.map(r=>Array.from(r.cells,c=>c.textContent)));
  assert.deepEqual(await guide.locator('thead th').allTextContents(),['Keyboard','Controller','P1','P2','P1','P2']);
  assert.deepEqual(await rows(),[
    ['Left','←','Space','Left stick or D-pad'],['Right','→','L'],
    ['Brake','Left Shift','M','✕/A','○/B'],['Turbo','J','N','○/B','✕/A']
  ]);
  assert.match(await dialog.textContent(),/✕ or A to confirm, ○ or B to go back/);
  assert.match(await dialog.textContent(),/L1 and R1 or LB and RB to rotate the car/);
  assert.match(await page.textContent('#duel-help'),/P1 · Brake ✕\/A · Turbo ○\/B.*\nP2 · Space · L/);
  await page.keyboard.press('Escape');
  await page.click('#language');
  assert.match(await page.textContent('#duel-help'),/J1 · Frein ✕\/A · Turbo ○\/B.*\nJ2 · Espace · L/);
  await page.click('#help');
  await page.click('.bindings summary');
  await swaps.last().check();
  await swaps.first().uncheck();
  assert.deepEqual((await rows()).slice(2),[
    ['Frein','Maj gauche','M','○/B','✕/A'],['Turbo','J','N','✕/A','○/B']
  ]);
  await page.click('.bindings .gp-button');
  assert.equal(await swaps.last().getAttribute('aria-description'),'Frein ○/B · Turbo ✕/A');
  assert.deepEqual((await rows()).slice(2),[
    ['Frein','Maj gauche','M','○/B','○/B'],['Turbo','Espace','N','✕/A','✕/A']
  ]);
  await page.keyboard.press('Escape');
  await page.selectOption('#controls-1','local');
  await page.uncheck('#duel');
  await page.click('#tracks button[data-course=breakfast]');
  await page.click('#language');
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
  const cleared=page.locator('#first-hud .gate-count');
  assert.equal(await cleared.textContent(),'gates cleared, 0 of 3');
  assert.equal(await cleared.evaluate(n=>n.closest('[role=status]')),null);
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
  const map=dialog.locator('canvas.pause-map');
  assert.equal(await map.getAttribute('aria-label'),'Minimap');
  assert.equal(await map.getAttribute('aria-description'),'Jam slows you down · Slippery coffee');
  assert.equal(await dialog.locator('#pause-guidance h4').textContent(),'Toast on the Run');
  const crew=dialog.locator('.pause-crew');
  assert.equal(await crew.locator('img').count(),1);
  assert.match(await crew.locator('span').first().innerText(),/Lola Pop/);
  const model=await crew.locator('span span').textContent();
  assert.ok(model && (await dialog.locator('.pause-reading').textContent()).includes(model+', Player 1'));
  // Opening help detaches the frozen map before the language change.
  // Reusing it on the same track must refresh even the non-live hints.
  await dialog.getByRole('button',{name:'Back to garage'}).click();
  await page.click('#help');
  await page.keyboard.press('Escape');
  await page.click('#language');
  await page.click('#go');
  await page.waitForSelector('#race:not([hidden],[data-loading])');
  await page.click('#pause');
  assert.equal(await map.getAttribute('aria-label'),'Mini-carte');
  assert.equal(await map.getAttribute('aria-description'),'La confiture te ralentit · Café, ça glisse');
  assert.equal(await dialog.locator('#pause-guidance h4').textContent(),'Tartines en cavale');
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
