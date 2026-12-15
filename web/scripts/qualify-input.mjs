import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// Exercise the player's inputs with the demo driver disabled.
const [site, dir] = process.argv.slice(2);
if (!site || !dir) throw new Error('Expected site URL and evidence directory');
const url=new URL(site);url.searchParams.delete('demo');
if (process.env.BROWSER_QA_SOFTWARE) url.searchParams.set('quality','low');
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}), args:process.env.BROWSER_QA_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
await mkdir(dir,{recursive:true});
try {
  const viewport = process.env.BROWSER_QA_SOFTWARE ? {width:640,height:420} : {width:844,height:390};
  const page=await browser.newPage({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1});
  await page.goto(url.href);
  await page.getByRole('button',{name:'Malia Doux',exact:true}).click();
  await page.getByRole('button',{name:'Chambre · Dodo Rodéo',exact:true}).click();
  await page.locator('#mode').selectOption('timeTrial');
  await page.locator('#sound').uncheck();
  await page.getByRole('button',{name:'Prendre le départ'}).click();
  await page.waitForFunction(()=>document.querySelector('#hud-time')?.textContent==='0:01.0' || Number(document.querySelector('#hud-time')?.textContent?.split(':')[1])>1,null,{timeout:90000});
  const session=await page.context().newCDPSession(page);
  const buttons={};
  for (const [i,key] of ['left','boost','brake'].entries()) {
    const box=await page.locator('[data-input="'+key+'"]').boundingBox();
    assert(box && box.width>=44 && box.height>=44,key+' target');
    buttons[key]={id:i+1,x:box.x+box.width/2,y:box.y+box.height/2};
  }
  async function touch(names, type='touchStart') {
    await session.send('Input.dispatchTouchEvent',{type,touchPoints:names.map(name=>buttons[name])});
  }
  await touch(['left']); await touch(['left','brake']);
  await page.waitForFunction(()=>['left','brake'].every(name=>document.querySelector('[data-input="'+name+'"]').classList.contains('is-held')));
  await touch([], 'touchEnd');
  await page.waitForFunction(()=>document.querySelectorAll('.is-held').length===0);
  await touch(['left']); await touch(['left','boost']);
  await page.waitForFunction(()=>document.querySelectorAll('.is-held').length===2 && document.getElementById('meter').value<.82,null,{timeout:15000});
  const chargeAfterTouch=await page.locator('#meter').evaluate(el=>el.value);
  await touch([], 'touchEnd');
  await page.waitForFunction(()=>document.querySelectorAll('.is-held').length===0);
  await page.keyboard.down('Space');
  await page.waitForFunction(charge=>document.getElementById('meter').value < charge-.08,chargeAfterTouch,{timeout:15000});
  await page.keyboard.up('Space');
  const visual = await page.evaluate(() => {
    const meter = document.querySelector('#meter');
    const track = document.querySelector('.boost-track').getBoundingClientRect();
    return { value: meter.value, visible: document.querySelector('#boost-fill').getBoundingClientRect().width / track.width,
      percent: document.querySelector('#boost-percent').textContent, accessible: meter.getAttribute('aria-valuetext') };
  });
  assert.ok(Math.abs(visual.value - visual.visible) < .01, 'painted turbo width tracks the simulated charge');
  assert.equal(visual.percent, Math.round(100 * visual.value) + ' %');
  assert.ok(visual.accessible.startsWith(visual.percent));
  await page.keyboard.press('KeyP');
  await page.getByRole('heading',{name:'En pause'}).waitFor();
  const frozen=await page.locator('#hud-time').textContent();
  await page.waitForTimeout(650);
  assert.equal(await page.locator('#hud-time').textContent(),frozen);
  await page.getByRole('button',{name:'Reprendre'}).click();
  await page.keyboard.press('KeyC');
  await page.locator('#minimap').waitFor({state:'visible'});
  await page.screenshot({path:join(dir,'mobile-input-cockpit.png')});
  // Narrow layouts wrap the race clock below the lap counter. Keep the
  // clock readable and the map clear of both controls and the turbo bar.
  for (const size of [viewport,{width:390,height:844},{width:320,height:568}]) {
    await page.setViewportSize(size);
    const [map,boost,clock,actions]=await Promise.all(['#minimap','#first-hud .boost-meter','#first-hud .timing','.race-actions']
      .map(selector=>page.locator(selector).boundingBox()));
    assert.ok(map.width>=100 && map.x+map.width<=size.width,'compact map fits');
    assert.ok(map.x>=boost.x+boost.width && map.y>=actions.y+actions.height,'no overlap with map');
    assert.ok(boost.y>=clock.y+clock.height,'turbo below the entire clock');
    assert.ok(await page.locator('#first-hud .boost-meter').evaluate(node=>node.scrollWidth<=node.clientWidth),
      'brake lamp, turbo label and percent fit together');
  }
  await page.setViewportSize(viewport);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.getByRole('button',{name:'Retour au garage'}).click();
  assert.equal(await page.locator('#pilot-name').textContent(),'Malia Doux');
  const result={version:browser.version(),url:url.href,viewport,track:'unicorn-bedroom',driver:'malia',demo:false,steerAndBrake:true,chargeAfterTouch,keyboardBoost:true,pauseFrozen:true,cockpitVisible:true};
  await writeFile(join(dir,'mobile-input.json'),JSON.stringify(result,null,2)+'\n'); console.log(result);
} finally { await browser.close(); }
