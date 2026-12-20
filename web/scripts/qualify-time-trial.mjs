import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {garagePad} from './garage-pad.mjs';
import {chooseMode} from './choose-mode.mjs';

const [site,browserName='chrome']=process.argv.slice(2);
const en=browserName==='webkit';
const url=new URL(site);
for (const [name,value] of Object.entries({demo:1,quality:'low',lang:en?'en':'fr'})) {
  url.searchParams.set(name,value);
}
const browser=en ? await webkit.launch() : await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
const page=await browser.newPage({viewport:{width:560,height:320},reducedMotion:'reduce'});
page.setDefaultTimeout(90000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try {
  await page.addInitScript(()=>localStorage.setItem('turbo-ui-paint-0',JSON.stringify({malia:0xfd2466})));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#go:enabled').waitFor();
  await page.uncheck('#sound');
  await page.click('#drivers [data-id=malia]');
  await chooseMode(page,'timeTrial');
  await page.click('#tracks [data-course=christmas-garden]');
  const press=await garagePad(page);
  await page.click('#go');
  // Only a controller used in the race may navigate its podium.
  await page.waitForFunction(()=>document.querySelector('#hud-time').textContent.startsWith('0:0') &&
    document.querySelector('#hud-time').textContent!=='0:00.0');
  await press(14);

  const sheet=page.locator('#panel[open][data-kind=results] .trial-sheet');
  await sheet.waitFor({timeout:335000});
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#hud-time').textContent(),'1:06.20');
  assert.equal(await sheet.locator('.trial-total small').textContent(),'La Bricabrac · '+(en?'Raspberry':'Framboise'));
  assert.equal(await sheet.locator('.crew-badge canvas').count(),1);
  assert.deepEqual(await sheet.locator('time').allTextContents(),['1:06.20','0:22.400','0:21.900','0:21.900']);
  assert.equal(await sheet.locator('.trial-total time').getAttribute('aria-label'),
    en?'finished in 1 minute 6.20 seconds':'arrivé en 1 minute 6,20 secondes');
  assert.equal(await sheet.locator('.best-lap dt').textContent(),en?'Lap 2 Best lap':'Tour 2 Meilleur tour');
  assert.equal(await sheet.locator('.best-lap time').getAttribute('aria-label'),en?'21.900 seconds':'21,900 secondes');

  for (const [width,height,zoom] of [[560,320,100],[390,844,100],[320,650,200],[560,320,200]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(size=>document.documentElement.style.fontSize=size+'%',zoom);
    await sheet.focus();
    assert.ok(await sheet.evaluate(el=>{
      const body=el.closest('#panel-body');
      return document.activeElement===el && body.scrollWidth<=body.clientWidth+1 &&
        [...el.querySelectorAll('time')].every(clock=>clock.scrollWidth<=clock.clientWidth+1 &&
          clock.offsetHeight<=parseFloat(getComputedStyle(clock).lineHeight)+1);
    }),[width,height,zoom].join(' / '));
  }
  // A tall sheet must scroll before the D-pad moves on to the top 10.
  const body=page.locator('#panel-body');
  await body.evaluate(el=>el.scrollTop=0);
  await press(13);
  assert.ok(await body.evaluate(el=>el.scrollTop>0));
  assert.ok(await sheet.evaluate(el=>el===document.activeElement));
  await press(12);
  assert.ok(await body.evaluate(el=>el.scrollTop<=1));
  assert.deepEqual(errors,[]);
  console.log(browserName+' · chrono officiel, équipage et trois tours jusqu’à 200 %');
} finally {
  await browser.close();
}
