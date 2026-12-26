import { chromium, firefox, webkit } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const [site, engineName = 'chrome', directory = '../.build/browser-qa', track = 'breakfast'] = process.argv.slice(2);
if (!site) throw new Error('Usage: node scripts/qualify-browser.mjs URL chrome|edge|firefox|webkit OUTPUT [trackID]');
const names = { breakfast: 'Cuisine · Tartines en cavale', 'unicorn-bedroom': 'Chambre · Dodo Rodéo', 'garage-workshop': 'Garage · Boucan au garage',
  'sandbox-square': 'Square · Pelle Position', 'forest-picnic': 'Forêt · Miettes en sous-bois', 'christmas-garden': 'Jardin de Noël · Mon beau dérapage' };
const web = {chrome:chromium,edge:chromium,firefox,webkit}[engineName];
if (!web || !names[track]) throw new Error('Unknown browser or track');
await mkdir(directory,{recursive:true});
const launch = { headless: !process.env.BROWSER_QA_DISPLAY };
if (web === chromium) {
  if (process.env.CHROME_BIN && engineName==='chrome') launch.executablePath=process.env.CHROME_BIN;
  else launch.channel = engineName === 'edge' ? 'msedge' : 'chrome';
  if (process.env.BROWSER_QA_SOFTWARE) launch.args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
}
if (engineName === 'firefox' && process.env.BROWSER_QA_SOFTWARE) {
  launch.firefoxUserPrefs = {'webgl.force-enabled':true,'webgl.disabled':false};
}
const browser = await web.launch(launch);
const viewport = process.env.BROWSER_QA_SOFTWARE ? {width:640,height:420} : {width:960,height:620};
const page = await browser.newPage({viewport,deviceScaleFactor:1});
const faults=[],responses=[],graphicsMessages=[];
page.on('console',message=>{
  if (['error','warning'].includes(message.type()) && /webgl|webgpu|swiftshader|context lost|shader/i.test(message.text())
      && graphicsMessages.length<12) graphicsMessages.push(message.text().slice(0,350));
});
page.on('pageerror',error=>faults.push(error.message));
page.on('response',response=>{if(response.status()>=400)responses.push([response.status(),new URL(response.url()).pathname]);});
const url=new URL(site); url.searchParams.set('demo','1');
if (process.env.BROWSER_QA_SOFTWARE) url.searchParams.set('quality','low');
// Resource Timing omits in-flight downloads. Keep only public artwork paths,
// never request parameters, and distinguish concurrent loads of the same file.
const pending=new Map(), root=new URL('.',url).pathname;
page.on('request',request=>{
  const asset=new URL(request.url());
  if(asset.origin!==url.origin || !asset.pathname.startsWith(root))return;
  const path=asset.pathname.slice(root.length);
  if(/^(?:models|studio|lighting|art)\/(?:[\w-]+\/)?[\w-]+\.(?:glb|jpe?g|png|webp)$/i.test(path))
    pending.set(request,{path,started:performance.now()});
});
page.on('requestfinished',request=>pending.delete(request));
page.on('requestfailed',request=>pending.delete(request));

const prefix=engineName+'-'+track+(url.searchParams.get('renderer') ? '-'+url.searchParams.get('renderer') : '');
const report = {url:url.href, browser:engineName, platform:process.platform, version:browser.version(),track,autopilot:true,viewport:page.viewportSize(),softwareRequested:!!process.env.BROWSER_QA_SOFTWARE};

async function captureRaceView(camera, name) {
  await page.waitForFunction(view => document.getElementById('race').dataset.camera === view, camera);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const png = await page.screenshot({path:join(directory,prefix+'-'+name+'.png')});
  const colors = await page.evaluate(async encoded => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    // Sample the central track surface, excluding the timing, minimap and turbo HUD.
    const canvas = document.createElement('canvas');
    canvas.width = 48; canvas.height = 32;
    const context = canvas.getContext('2d');
    context.drawImage(image,image.width*.15,image.height*.25,image.width*.7,image.height*.5,0,0,48,32);
    const {data} = context.getImageData(0,0,48,32);
    const palette = new Set();
    for (let i=0; i<data.length; i+=4) {
      palette.add(((data[i] >> 4) << 8) | ((data[i+1] >> 4) << 4) | (data[i+2] >> 4));
    }
    return palette.size;
  },png.toString('base64'));
  report.sceneColors ??= {};
  report.sceneColors[camera] = colors;
  assert.ok(colors >= 12, camera+' camera captured an empty or uniform track ('+colors+' colors)');
}

if (process.env.EXPECTED_REVISION) {
  const check=new URL('revision.txt',url); check.searchParams.set('run',process.env.EXPECTED_REVISION);
  for (let attempt=0; attempt<12; attempt++) {
    const response=await fetch(check); report.revision=(await response.text()).trim();
    if (response.ok && report.revision===process.env.EXPECTED_REVISION)break;
    await new Promise(resolve=>setTimeout(resolve,3000));
  }
  assert.equal(report.revision,process.env.EXPECTED_REVISION,'Expected deployment revision');
}
try {
  const opening=performance.now();
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000});
  const go=page.getByRole('button',{name:'Prendre le départ'});
  await go.waitFor({timeout:90000});
  report.garageReadyMs=Math.round(performance.now()-opening);
  await page.getByRole('button',{name:'Commandes',exact:true}).click();
  await page.getByRole('button',{name:'Retour au garage'}).click();
  await page.getByRole('button',{name:'Lola Pop',exact:true}).click();
  await page.getByRole('button',{name:names[track],exact:true}).click();
  // Check the published garage as a player would, before driving the original course.
  const shortcut=page.locator('#switch-tracks');
  await shortcut.click();
  const cards=page.locator('#tracks button:enabled');
  report.specials=await cards.evaluateAll(async buttons=>Promise.all(buttons.map(async b=>{
    await b.querySelector('img').decode();
    return b.dataset.course;
  })));
  assert.deepEqual(report.specials,['seau-express','grand-detour','etoile-polaire']);
  await cards.last().click();
  await page.locator('#track-image').evaluate(img=>img.decode());
  await page.screenshot({path:join(directory,prefix+'-specials.png')});
  await shortcut.click();
  assert.equal(await cards.count(),6);
  assert.equal(await page.getAttribute('#tracks [aria-pressed=true]','data-course'),track);
  await page.locator('#track-image').evaluate(img=>img.decode());
  await page.locator('#sound').uncheck();
  await page.screenshot({path:join(directory,prefix+'-garage.png')});
  const departure=performance.now();
  await page.evaluate(()=>{
    const lap=document.getElementById('hud-lap');
    window.observedLaps=new Set();
    // Sample the real HUD throughout the finish, including the interval
    // where the local time has frozen and the other racers are still moving.
    const badge=document.getElementById('hud-watch');
    const spoken=document.getElementById('hud-watch-reading');
    const timer=document.getElementById('hud-time');
    window.finishBanner=[];
    new MutationObserver(()=>{
      if (!badge.textContent) return;
      window.finishBanner.push({badge:badge.textContent,spoken:spoken.textContent,
        time:timer.textContent,visible:badge.getBoundingClientRect().width>0});
    }).observe(badge,{childList:true,subtree:true,characterData:true});
    new MutationObserver(()=>{if (lap.textContent) window.observedLaps.add(lap.textContent);})
      .observe(lap,{childList:true});
  });
  await go.click();
  await page.waitForFunction(()=>!document.getElementById('race').hidden && /^Tour /.test(document.getElementById('hud-lap').textContent) && !document.getElementById('signal').textContent,{},{timeout:120000});
  report.clickToGoMs=Math.round(performance.now()-departure);
  report.graphics=await page.evaluate(async()=>{
    const backend=document.getElementById('race').dataset.backend;
    if (backend==='WebGL 2') {
      const gl=document.getElementById('screen').getContext('webgl2');
      const info=gl?.getExtension('WEBGL_debug_renderer_info');
      return {backend,renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER)};
    }
    const adapter=await navigator.gpu?.requestAdapter();
    return {backend,renderer:adapter?.info?.description||adapter?.info?.architecture||adapter?.info?.vendor};
  });
  console.log('Active race:',JSON.stringify(report.graphics),'first driving frame',report.clickToGoMs,'ms');
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('Shift'); await page.waitForTimeout(125);
  await page.keyboard.up('Shift'); await page.keyboard.up('ArrowLeft');
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  const stopped=await page.locator('#hud-time').textContent(); await page.waitForTimeout(450);
  assert.equal(await page.locator('#hud-time').textContent(),stopped);
  await page.getByRole('button',{name:'Reprendre'}).click();
  await page.getByRole('button',{name:'Changer de caméra'}).click();
  await page.locator('#minimap').waitFor({state:'visible'});
  await page.waitForTimeout(1200);
  await captureRaceView('cockpit','cockpit');
  await page.keyboard.press('KeyC');
  await page.evaluate(()=>{
    let before; const dt=[]; window.raceIntervals=dt;
    function frame(n) {
      if(document.getElementById('panel').open || document.hidden)return;
      if(before)dt.push(n-before);
      before=n;requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  await captureRaceView('overhead','race');
  const finishTimeout = process.env.BROWSER_QA_SOFTWARE ? 540000 : 240000;
  const podium=page.locator('#panel[open][data-kind="results"] .race-podium');
  await podium.waitFor({state:'visible',timeout:finishTimeout});
  assert.equal(await page.locator('#panel-title').textContent(),'Résultat de la manche');
  assert.ok(await page.getByRole('heading',{name:'Résultat de la manche',exact:true}).isVisible());
  const rows=await podium.locator('li').allTextContents();
  assert.equal(rows.length,4); assert(rows.some(row=>row.startsWith('Lola Pop') && !row.includes('Abandon')));
  assert.equal(await podium.locator('.podium-seat').count(),0);
  assert.match(await podium.locator('li').first().getAttribute('aria-label'),/Manches gagnées, 1 sur 3/);
  assert.equal(await podium.locator('.round-wins .won').count(),1);
  assert.deepEqual(await page.locator('.cup-standings .cup-score').allTextContents(),['1/3','0/3','0/3','0/3']);
  assert.equal(await podium.locator('.podium-car[aria-hidden="true"]').count(),4);
  assert.ok(await podium.locator('.podium-car').evaluateAll(cars=>
    cars.every(car=>car.width===96 && car.height===72)));
  const medals = await page.locator('.race-podium li').evaluateAll(async items => Promise.all(items.map(async item => {
    const image = item.querySelector('img');
    if (!image) return null;
    await image.decode();
    return item.dataset.medal;
  })));
  const podiumMedals = [track + '-gold', 'silver', 'bronze'];
  assert.deepEqual(medals, rows.map((row, i) => row.includes('Abandon') ? null : podiumMedals[i] ?? null));
  assert.equal(await page.locator('#hud-lap').textContent(),'Tour 3/3');
  await page.locator('.victory-lane img').evaluate(image=>image.decode());
  report.watch=await page.evaluate(()=>window.finishBanner);
  const official=await podium.locator('li').filter({hasText:'Lola Pop'}).locator('.podium-time').textContent();
  assert.equal(report.watch.at(-1)?.badge,'Course terminée');
  for (const sample of report.watch) {
    assert.ok(sample.visible,'hidden finish banner');
    assert.equal(sample.time,official,'finish clock changed before the podium');
    assert.match(sample.badge,/^(?:1 pilote en piste|[23] pilotes en piste|Course terminée)$/);
    assert.equal(sample.spoken,sample.badge.replace(' en piste',' encore en piste'));
  }
  report.results=rows;
  report.medals=medals;
  report.laps=await page.evaluate(()=>[...window.observedLaps]);
  assert.deepEqual(report.laps,['Tour 1/3','Tour 2/3','Tour 3/3']);
  Object.assign(report,await page.evaluate(()=>{
    const dt=[...window.raceIntervals].sort((a,b)=>a-b);
    const resources=performance.getEntriesByType('resource');
    return {frames:dt.length,frameIntervalP95Ms:dt[Math.floor(dt.length*.95)],meanFps:1000*dt.length/dt.reduce((a,b)=>a+b,0),
      transferredBytes:resources.reduce((tot,r)=>tot+r.transferSize,0), backend:document.getElementById('race').dataset.backend};
  }));
  await page.screenshot({path:join(directory,prefix+'-results.png')});
  assert.deepEqual(faults,[]); assert.deepEqual(responses,[]);
  report.pass=true; console.log(JSON.stringify(report));
} finally {
  if(!report.pass) {
    report.graphicsMessages=graphicsMessages; report.errors=faults; report.failedResponses=responses;
    const now=performance.now();
    report.pendingAssetCount=pending.size;
    report.pendingAssets=[...pending.values()].slice(0,12).map(({path,started})=>({path,elapsedMs:Math.round(now-started)}));
    Object.assign(report,await page.locator('body').evaluate(body=>{
      const progress=body.querySelector('#grid-intro:not([hidden]) #grid-progress');
      return {status:body.innerText,loading:!!body.querySelector('#race[data-loading]'),
        progress:progress ? {value:progress.value,max:progress.max} : null};
    }).catch(()=>({status:null,loading:null,progress:null})));
    await page.screenshot({path:join(directory,prefix+'-failure.png')}).catch(()=>{});
  }
  await writeFile(join(directory,prefix+'.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
