import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {chooseMode} from './choose-mode.mjs';
import {mkdir} from 'node:fs/promises';

const [site,browserName='chrome',output]=process.argv.slice(2);
const safari=browserName==='webkit';
const browser=safari ? await webkit.launch() : await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
page.setDefaultTimeout(90000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
async function capture(name) {
  if (!output) return;
  await mkdir(output,{recursive:true});
  await page.screenshot({path:output+'/'+browserName+'-'+name+'.png',fullPage:true});
}
try {
  const url=new URL(site);
  url.searchParams.set('demo','1');
  url.searchParams.set('quality','low');
  url.searchParams.set('lang',safari?'en':'fr');
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  await page.uncheck('#sound');
  await page.click('#mode');
  await capture('modes');
  await page.click('[data-mode=sprint]');
  assert.ok(await page.isChecked('#duel') && await page.isDisabled('#duel'));
  assert.ok(await page.isHidden('#tracks'));
  await page.click('#drivers [data-id=lola]');
  await page.selectOption('#second-driver','lola');
  await page.setViewportSize({width:390,height:844});
  await page.locator('#go:disabled').waitFor();
  await capture('portrait');
  await page.setViewportSize({width:844,height:390});
  await page.locator('#go:enabled').waitFor();
  await capture('garage');
  await page.click('#go');
  const results=page.locator('#panel[open][data-kind=results]');
  const finish=safari?'Finish at gate 1':'Arrivée à la porte 1';
  for (const heat of [1,2]) {
    await page.waitForFunction(heat=>document.querySelector('#hud-lap').textContent.endsWith(heat+'/2'),heat);
    assert.deepEqual(await page.locator('.player-hud .gate-reading').allTextContents(),
      [1,2].map(seat=>(safari?'Player ':'Joueur ')+seat+' · '+finish));
    const flags=await page.locator('.player-hud .gate-text[data-sprint]').evaluateAll(labels=>labels.map(label=>{
      const flag=getComputedStyle(label,'::after');
      return label.querySelector('.gate-number').textContent==='1' &&
        flag.backgroundImage.includes('conic-gradient') && parseFloat(flag.height)>0;
    }));
    assert.deepEqual(flags,[true,true]);
    if (heat===1) await capture('race');
    await results.waitFor();
    assert.equal(await results.locator('.sprint-times li').count(),2);
    const rows=await results.locator('.sprint-times strong').allTextContents();
    assert.deepEqual(rows.map(x=>x.slice(0,2)),safari?['P1','P2']:['J1','J2']);
    assert.ok(rows.every(x=>x.includes('Lola')));
    assert.equal(await results.locator('.sprint-times small').count(),heat===2?2:0);
    assert.ok(!await results.locator('#cup-heading').count());
    assert.match(await results.locator('#panel-title').textContent(),new RegExp(heat+'/2'));
    const times=await results.locator('.sprint-times b').allTextContents();
    console.log(browserName,'heat',heat,times,await results.locator('#duel-gap').textContent());
    await capture('heat-'+heat);
    await results.locator('#panel-actions button').first().tap();
  }
  await page.waitForFunction(()=>document.querySelector('#hud-lap').textContent.endsWith('1/2'));
  await page.click('#pause');
  await page.locator('#pause-guidance').waitFor();
  assert.deepEqual(await page.locator('#pause-guidance > div > span').allTextContents(),[finish,finish]);
  await page.locator('#panel-actions button').last().click();
  await chooseMode(page,'championship');
  assert.ok(!await page.isChecked('#duel'));
  assert.equal(await page.locator('#tracks button').count(),6);
  assert.deepEqual(errors,[]);
  console.log('Both heats, same driver, rematch and return to normal races passed');
} catch(error) {
  await capture('failure');
  console.error(errors,await page.locator('body').innerText());
  throw error;
} finally { await browser.close(); }
