import { chromium, firefox, webkit } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const [site, engineName = 'chrome', directory = '../.build/browser-qa', track = 'breakfast'] = process.argv.slice(2);
if (!site) throw new Error('Usage: node scripts/qualify-browser.mjs URL chrome|firefox|webkit OUTPUT [trackID]');
const names = { breakfast: 'Tartines en cavale', 'unicorn-bedroom': 'Dodo Rodéo', 'garage-workshop': 'Boucan au garage' };
const web = {chrome:chromium,firefox,webkit}[engineName];
if (!web || !names[track]) throw new Error('Unknown browser or track');
await mkdir(directory,{recursive:true});
const launch = { headless: !process.env.BROWSER_QA_DISPLAY };
if (engineName === 'chrome') {
  launch.channel = 'chrome';
  if (process.env.BROWSER_QA_SOFTWARE) launch.args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
}
if (engineName === 'firefox' && process.env.BROWSER_QA_SOFTWARE) {
  launch.firefoxUserPrefs = {'webgl.force-enabled':true,'webgl.disabled':false};
}
const browser = await web.launch(launch);
const page = await browser.newPage({viewport:{width:960,height:620},deviceScaleFactor:1});
const faults=[],responses=[];
page.on('pageerror',error=>faults.push(error.message));
page.on('response',response=>{if(response.status()>=400)responses.push([response.status(),new URL(response.url()).pathname]);});
const url=new URL(site); url.searchParams.set('demo','1');
const prefix=engineName+'-'+track+(url.searchParams.get('renderer') ? '-'+url.searchParams.get('renderer') : '');
const report = {url:url.href, browser:engineName, version:browser.version(),track,autopilot:true};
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
  await page.locator('#sound').uncheck();
  await page.screenshot({path:join(directory,prefix+'-garage.png')});
  const departure=performance.now();
  await go.click();
  await page.waitForFunction(()=>!document.getElementById('race').hidden && /^Tour /.test(document.getElementById('hud-lap').textContent) && !document.getElementById('signal').textContent,{},{timeout:120000});
  report.clickToGoMs=Math.round(performance.now()-departure);
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('Shift'); await page.waitForTimeout(125);
  await page.keyboard.up('Shift'); await page.keyboard.up('ArrowLeft');
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  const stopped=await page.locator('#hud-time').textContent(); await page.waitForTimeout(450);
  assert.equal(await page.locator('#hud-time').textContent(),stopped);
  await page.getByRole('button',{name:'Reprendre'}).click();
  await page.getByRole('button',{name:'Changer de caméra'}).click();
  await page.locator('#minimap').waitFor({state:'visible'});
  await page.waitForTimeout(1200);
  await page.screenshot({path:join(directory,prefix+'-cockpit.png')});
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
  await page.screenshot({path:join(directory,prefix+'-race.png')});
  await page.getByRole('heading',{name:'Résultat de la manche',exact:true}).waitFor({timeout:240000});
  const rows=await page.locator('#panel-body ol').first().locator('li').allTextContents();
  assert.equal(rows.length,4); assert(rows.some(row=>row.startsWith('Lola Pop') && !row.includes('Abandon')));
  assert.equal(await page.locator('#hud-lap').textContent(),'Tour 3/3');
  report.results=rows;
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
  if(!report.pass) {report.errors=faults;report.failedResponses=responses;report.status=await page.locator('body').innerText().catch(()=>null);await page.screenshot({path:join(directory,prefix+'-failure.png')}).catch(()=>{});}
  await writeFile(join(directory,prefix+'.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
