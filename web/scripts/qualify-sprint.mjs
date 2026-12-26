import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {chooseMode} from './choose-mode.mjs';
import {garagePad} from './garage-pad.mjs';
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
const finishes=safari ? ['Raspberry','Mint'] : ['Framboise','Menthe'];
async function checkCars(rows) {
  assert.equal(await rows.count(),2);
  assert.deepEqual(await rows.locator('img').evaluateAll(imgs=>imgs.map(img=>new URL(img.src).pathname)),
    ['/art/malia.webp','/art/malia.webp']);
  assert.deepEqual(await rows.locator('canvas').evaluateAll(toys=>toys.map((canvas,i)=>{
    const ctx=canvas.getContext('2d');
    const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
    const paint=i ? 0x0cd399 : 0xfd2466;
    let count=0;
    for(let k=0;k<data.length;k+=4) {
      if (data[k+3]===255 && (data[k]<<16|data[k+1]<<8|data[k+2])===paint) count++;
    }
    return count>canvas.width*canvas.height*.02;
  })),[true,true]);
}
try {
  const url=new URL(site);
  url.searchParams.set('demo','1');
  url.searchParams.set('quality','low');
  url.searchParams.set('lang',safari?'en':'fr');
  await page.addInitScript(()=>{
    localStorage.setItem('turbo-ui-paint-0',JSON.stringify({malia:0xfd2466}));
    localStorage.setItem('turbo-ui-paint-1',JSON.stringify({malia:0x0cd399}));
  });
  // Hold back only the kitchen poster. The grid must use the short
  // sprint layout even if the garage opened on a full lap.
  if (!safari) await page.route('**/art/breakfast.webp*',route=>route.abort());
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  await page.uncheck('#sound');
  await page.click('#mode');
  await capture('modes');
  await page.click('[data-mode=sprint]');
  assert.ok(await page.isChecked('#duel') && await page.isDisabled('#duel'));
  assert.ok(await page.isHidden('#tracks'));
  await page.click('#drivers [data-id=malia]');
  await page.selectOption('#second-driver','malia');
  await page.setViewportSize({width:390,height:844});
  await page.locator('#go:disabled').waitFor();
  await capture('portrait');
  await page.setViewportSize({width:844,height:390});
  await page.locator('#go:enabled').waitFor();
  await capture('garage');
  const pad=await garagePad(page);
  await page.evaluate(()=>Object.assign(navigator.getGamepads()[0],{index:0,id:'Sprint pad'}));
  await page.selectOption('#controls-1','pad');
  // Keep the actual first grid on screen until both painted cars are inspected.
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  await page.route('**/models/tracks/breakfast.glb*',async route=>{
    await held;
    await route.continue();
  },{times:1});
  await page.setViewportSize({width:560,height:320});
  await page.click('#go');
  try {
    await page.locator('#grid-intro').waitFor();
    const poster=await page.locator('#intro-art img').evaluate(async img=>{await img.decode();return img.currentSrc;});
    assert.ok(poster.startsWith('data:image/svg+xml'));
    assert.equal(decodeURIComponent(poster).match(/<text /g).length,1);
    assert.equal(poster,await page.getAttribute('#track-image','src'));
    await checkCars(page.locator('#intro-crew > span'));
    assert.deepEqual(await page.locator('#intro-crew small').allTextContents(),finishes.map(f=>'La Bricabrac · '+f));
    const announcement=await page.textContent('#grid-status');
    assert.ok(finishes.every(f=>announcement.includes(f)) && announcement.includes('Pampy'));
    await capture('grid');
  } finally {release();}
  await page.setViewportSize({width:844,height:390});
  await page.locator('#panel[open][data-kind=pause]').waitFor();
  await pad(9);
  const results=page.locator('#panel[open][data-kind=results]');
  const finish=safari?'Finish at gate 1':'Arrivée à la porte 1';
  for (const heat of [1,2]) {
    await page.waitForFunction(heat=>document.querySelector('#hud-lap').textContent.endsWith(heat+'/2'),heat);
    assert.deepEqual(await page.locator('.player-hud .gate-reading').allTextContents(),
      [1,2].map(seat=>(safari?'Player ':'Joueur ')+seat+' · '+finish));
    assert.equal(await page.locator('.gate-progress i').count(),0);
    assert.deepEqual(await page.locator('.gate-count').allTextContents(),['','']);
    const flags=await page.locator('.player-hud .gate-text[data-sprint]').evaluateAll(labels=>labels.map(label=>{
      const flag=getComputedStyle(label,'::after');
      return label.querySelector('.gate-number').textContent==='1' &&
        flag.backgroundImage.includes('conic-gradient') && parseFloat(flag.height)>0;
    }));
    assert.deepEqual(flags,[true,true]);
    if (heat===1) await capture('race');
    await results.waitFor();
    const entries=results.locator('.sprint-times li');
    await checkCars(entries);
    assert.deepEqual(await entries.evaluateAll(rows=>rows.map(r=>r.getAttribute('aria-description'))),
      finishes.map(f=>'La Bricabrac · '+f));
    const rows=await results.locator('.sprint-times strong').allTextContents();
    const tags=entries.locator('.podium-seat');
    assert.deepEqual(await tags.allTextContents(),safari?['P1','P2']:['J1','J2']);
    assert.deepEqual(await tags.evaluateAll(els=>els.map(el=>[
      getComputedStyle(el).backgroundColor,getComputedStyle(el,'::before').boxShadow!=='none'
    ])),[['rgb(98, 245, 242)',false],['rgb(255, 228, 59)',true]]);
    assert.ok(rows.every(x=>x.includes(safari?'Malia Doux and Pampy':'Malia Doux et Pampy')));
    assert.equal(await results.locator('.sprint-times small').count(),heat===2?2:0);
    assert.ok(!await results.locator('#cup-heading').count());
    assert.match(await results.locator('#panel-title').textContent(),new RegExp(heat+'/2'));
    const times=await results.locator('.sprint-times b').allTextContents();
    console.log(browserName,'heat',heat,times,await results.locator('#duel-gap').textContent());
    await page.setViewportSize({width:560,height:320});
    assert.ok(await results.locator('#panel-body').evaluate(el=>
      el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1 &&
      [...el.querySelectorAll('li')].every(row=>row.scrollWidth<=row.clientWidth+1)),
    'both times, splits and the recap must fit above the buttons');
    await capture('heat-'+heat);
    // A narrow column used to push the last digits beyond the results dialog.
    const podium=results.locator('.sprint-times');
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    for (const [width,height] of [[560,320],[320,650]]) {
      await page.setViewportSize({width,height});
      await podium.focus();
      assert.ok(await podium.evaluate(list=>{
        const body=list.parentElement;
        return document.activeElement===list && body.scrollWidth<=body.clientWidth+1 &&
          [...list.children].every(row=>{
            const clock=row.querySelector('b');
            return row.scrollWidth<=row.clientWidth+1 &&
              clock.offsetHeight<=parseFloat(getComputedStyle(clock).lineHeight)+1;
          });
      }),'read both results at '+width+'px and double text size');
      // At 200% the sprint note can sit entirely below the times. Reach
      // it, then read back to the winner without leaving the list.
      await podium.evaluate(list=>{list.parentElement.scrollTop=0;});
      for (const key of [13,12]) {
        const atEdge=()=>podium.evaluate((list,down)=>{
          const body=list.parentElement;
          return down ? body.scrollHeight-body.clientHeight-body.scrollTop<=1 : body.scrollTop<=1;
        },key===13);
        for (let n=0;n<10 && !await atEdge();n++) {
          await pad(key);
          assert.ok(await podium.evaluate(list=>list.matches('.pad-focus:focus')),
            'keep focus while reading the full sprint recap');
        }
        assert.ok(await atEdge(),key===13?'reach the note below the times':'return to the winner');
      }
      await pad(12);
      assert.ok(await results.locator('#panel-actions button').last().evaluate(el=>el===document.activeElement),
        'leave the recap at its top edge');
    }
    if (heat===2) {
      const splits=await entries.locator('small').allTextContents();
      for (const [i,split] of splits.entries()) {
        const [a,b]=split.split('+').map(part=>Math.round(parseFloat(part)*1000));
        assert.equal(a+b,Math.round(parseFloat(times[i])*1000));
      }
      await capture('results-large');
    }
    await page.evaluate(()=>{document.documentElement.style.fontSize='';});
    await page.setViewportSize({width:844,height:390});
    await results.locator('#panel-actions button').first().tap();
  }
  await page.waitForFunction(()=>document.querySelector('#hud-lap').textContent.endsWith('1/2'));
  await page.click('#pause');
  await page.locator('#pause-guidance').waitFor();
  const maps=page.locator('#pause-guidance > div > canvas.pause-map');
  const label=safari?'Minimap · Player ':'Mini-carte · Joueur ';
  assert.deepEqual(await maps.evaluateAll(nodes=>nodes.map(c=>c.getAttribute('aria-label'))),[label+'1',label+'2']);
  await checkCars(page.locator('#pause-guidance .pause-crew'));
  const readings=await page.locator('#pause-guidance .pause-reading').allTextContents();
  for (const [seat,paint] of finishes.entries()) {
    assert.ok(readings[seat].includes('Pampy, La Bricabrac · '+paint),readings[seat]);
    assert.ok(readings[seat].includes((safari?'Player ':'Joueur ')+(seat+1)));
  }
  await capture('pause');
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
