import {garagePad} from './garage-pad.mjs';
import { chooseMode, readMode } from './choose-mode.mjs';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createEngine} from '../src/engine.js';
import {progressBook} from '../src/progress-book.js';

// Create a real podium using the exact binary served by the site. Relaunch the
// application with its primary save damaged and only the backup still readable.
const url=new URL(process.argv[2]), output=process.argv[3];
url.searchParams.set('quality','low');
url.searchParams.delete('demo');
url.hash='defi=4.garage-workshop.rita.spicy.44128';
const game=await createEngine(await fetch(new URL('./runtime/race.wasm',url)));
function finishRound() {
  for(let i=0;i<800;i++) {
    const state=game.step(.25,{},1.65,true,true);
    if(state.phase==='roundOver' && state.cupResume)return state;
  }
  assert.fail('Missing starting grid for the next round');
}
game.start({driver:'lola',mode:'houseCup',seed:42});
const data={};
const book=progressBook(game.catalog.grandPrix,{getItem:k=>data[k],setItem:(k,v)=>data[k]=v});
book.podium({id:'recovery',owner:1,duel:false,previous:null},finishRound());
const key='turbo-miette.progress.v1';
// Give the restored second profile a different record on each course.
// A single earned goal need not be the first objective.
const saved=JSON.parse(data[key+'.backup']);
const counts=[2,1,3,0,1,3];
saved.players[1].medals=game.catalog.grandPrix.flatMap((chapter,i)=>
  chapter.objectives.slice(3-counts[i]).map(o=>o.id));
// Completing the same special twice or an obsolete route must not inflate the score.
const stages=game.catalog.season.stages.map(stage=>stage.id);
saved.players[1].stages=[stages[0],stages[0],stages[2],'old-stage'];
data[key+'.backup']=JSON.stringify(saved);
data[key]='{truncated';
const browser=await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:process.env.BROWSER_QA_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]
});
const page=await browser.newPage({viewport:{width:1120,height:840}});
page.setDefaultTimeout(90000);
const errors=[],requests=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('request',req=>requests.push(req.url()));
const click=label=>page.getByRole('button',{name:label,exact:true}).click();
async function updateProgress(value) {
  await page.evaluate(([key,value])=>{
    localStorage.setItem(key,value);
    window.dispatchEvent(new StorageEvent('storage',{key,newValue:value}));
  },[key,value]);
}
async function capture(name) {
  if(!output)return;
  await mkdir(output,{recursive:true});
  await page.screenshot({path:join(output,name+'.png'),fullPage:true});
}
async function back() {
  await page.locator('#pause').click();
  await click('Retour au garage');
}
async function startGuidedRace(page,{gates=true,lesson=false}={}) {
  // Sample both states inside the page, even on a slow first frame.
  const selector=lesson ? '#coach' : '#grand-prix-hud';
  await page.evaluate(selector=>{
    window.launchWord=window.launchHint=null;
    const cue=document.querySelector('#signal-reading'), hint=document.querySelector(selector);
    const observer=new MutationObserver(()=>{
      if (!cue.classList.contains('launch') || hint.hidden) return;
      window.launchHint=hint.getBoundingClientRect().toJSON();
      window.launchWord=cue.getBoundingClientRect().toJSON();
      observer.disconnect();
    });
    observer.observe(cue,{attributes:true,attributeFilter:['class']});
  },selector);
  if (lesson) {
    await page.locator('#help').click();
    await page.getByRole('button',{name:'Leçon de Lola',exact:true}).click();
  } else await page.locator('#go').click();
  if(gates)await page.locator('#cockpit-guide').waitFor();
  else await page.waitForFunction(()=>window.launchWord && !document.querySelector('#signal-reading.launch'));
  const launch=await page.evaluate(()=>window.launchHint);
  const hint=await page.locator(selector).boundingBox();
  assert.ok(launch && hint && hint.y>=launch.y-1 && hint.y<=launch.y+1 && hint.x===launch.x,
    'Driving instructions stay in place when the launch word disappears');
  return {hint,launch,word:await page.evaluate(()=>window.launchWord)};
}
async function checkLargeText(gates) {
  const phone=await browser.newPage({viewport:{width:320,height:480},hasTouch:true});
  phone.setDefaultTimeout(90000);
  phone.on('pageerror',error=>errors.push(error.message));
  const start=new URL(url);
  start.hash='';
  if(!gates)await phone.addInitScript(()=>localStorage.setItem('turbo-ui-race-settings',JSON.stringify({gates:false})));
  await phone.goto(start.href);
  await phone.locator('#sound').uncheck();
  await chooseMode(phone,'grandPrix');
  await phone.locator('#race-options summary').click();
  await phone.selectOption('#view','cockpit');
  await phone.addStyleTag({content:'html{font-size:32px}'});
  const {launch,word}=await startGuidedRace(phone,{gates});
  assert.equal(await phone.locator('#cockpit-guide').isVisible(),gates);
  const boost=await phone.locator('#first-hud .boost-meter').boundingBox();
  assert.ok(word.height>0 && launch.bottom<=word.top && word.bottom<=boost.y,
    'Launch word fits between the Grand Prix objective and turbo');
  for(const [width,height] of [[320,320],[320,450],[437,320],[320,480],[320,568],[360,540],[480,320],[568,320],[640,360]]) {
    await phone.setViewportSize({width,height});
    const objective=phone.locator('#grand-prix-hud');
    assert.match(await objective.innerText(),/★ [0-3]\/3 .+Lola/);
    const collisions=await objective.evaluate((el,gates)=>{
      const a=el.getBoundingClientRect();
      const obstacles=['.timing','.race-actions','#first-hud .boost-meter','#minimap','.touch'];
      if(gates)obstacles.push('#cockpit-guide');
      return obstacles.filter(selector=>{
        const b=document.querySelector(selector).getBoundingClientRect();
        return !b.width || (a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom);
      });
    },gates);
    assert.deepEqual(collisions,[],`Missing or covered controls at ${width}×${height} (gates=${gates})`);
    assert.ok(await objective.evaluate(el=>el.scrollWidth<=el.clientWidth &&
      el.getBoundingClientRect().right<=innerWidth && el.getBoundingClientRect().left>=0));
  }
  await phone.setViewportSize({width:320,height:480});
  const press=await garagePad(phone);
  await press(9);
  const goals=phone.locator('#pause-grand-prix');
  await goals.waitFor();
  assert.equal(await phone.locator('#panel').getAttribute('aria-describedby'),'pause-goal-hint pause-guidance');
  assert.match(await goals.locator('#pause-goal-hint').innerText(),/^Lola · /);
  assert.equal(await goals.locator('li').count(),3);
  const meter=await goals.locator('h3 span').textContent();
  assert.equal(meter,'★ '+await goals.locator('.earned').count()+'/3');
  assert.ok(await goals.evaluate(el=>el.scrollWidth<=el.clientWidth && el.parentElement.scrollWidth<=el.parentElement.clientWidth));

  // Move past the three fixed actions and read the entire list using only the pad.
  for(let i=0;i<3;i++)await press(13);
  assert.ok(await goals.evaluate(el=>el.matches(':focus.pad-focus')));
  const endVisible=()=>goals.evaluate(el=>{
    const box=el.parentElement.getBoundingClientRect();
    return el.lastElementChild.lastElementChild.getBoundingClientRect().bottom<=box.bottom+1;
  });
  for(let i=0;i<16 && !await endVisible();i++)await press(13);
  assert.ok(await endVisible(),'Last objective reachable at 200%');
  await phone.getByRole('button',{name:'Reprendre',exact:true}).click();
  await phone.locator('#panel').waitFor({state:'hidden'});
  // A square viewport must leave room for the objective during the
  // launch as well as afterwards, when the arrow takes the word's place.
  async function returnToGarage() {
    await phone.locator('#pause').click();
    await phone.getByRole('button',{name:'Retour au garage',exact:true}).click();
  }
  await returnToGarage();
  await phone.setViewportSize({width:320,height:320});
  const square=await startGuidedRace(phone,{gates});
  const buttons=await phone.locator('#touch-1 [data-input=left]').boundingBox();
  const turbo=await phone.locator('#first-hud .boost-meter').boundingBox();
  assert.ok(square.word.height>0 && turbo.y+turbo.height<=square.word.top &&
    square.word.right<=square.launch.left && square.word.bottom<=buttons.y && square.launch.bottom<=buttons.y,
    'The launch word and Grand Prix hint fit between the turbo and steering buttons');
  if (gates) {
    const arrow=await phone.locator('#cockpit-guide').boundingBox();
    assert.ok(turbo.y+turbo.height<=arrow.y && arrow.y+arrow.height<=buttons.y,
      'The guide clears the turbo and steering buttons on a square display');
  }

  // The lesson replaces the Grand Prix hint on the same dashboard.
  await returnToGarage();
  await phone.setViewportSize({width:320,height:gates?320:450});
  const lesson=await startGuidedRace(phone,{gates,lesson:true});
  assert.equal(await phone.getAttribute('#race','data-camera'),'cockpit');
  const gauge=await phone.locator('#first-hud .boost-meter').boundingBox();
  const controls=await phone.locator('#touch-1 [data-input=left]').boundingBox();
  assert.ok(lesson.word.height>0 && gauge.y+gauge.height<=lesson.word.top && lesson.launch.bottom<=controls.y,
    'The turbo, launch word and steering buttons leave room for the lesson');
  if (gates) {
    const arrow=await phone.locator('#cockpit-guide').boundingBox();
    const map=await phone.locator('#minimap').boundingBox();
    assert.ok(lesson.word.right<=lesson.launch.left && arrow.x+arrow.width<=lesson.hint.x &&
      arrow.y+arrow.height<=controls.y && map.y+map.height<=lesson.hint.y && lesson.launch.right<=320,
      'Launch word and guide share a column next to Lola’s instructions below the map');
  } else {
    assert.ok(lesson.word.bottom<=lesson.launch.top,
      'With the guide off the launch word fits above Lola’s first lesson');
    await phone.setViewportSize({width:320,height:320});
    const prompt=await phone.locator('#coach').boundingBox();
    const steering=await phone.locator('#touch-1 [data-input=left]').boundingBox();
    assert.ok(prompt.y+prompt.height<=steering.y,'Lola still clears the buttons on a shorter screen');
  }

  // From above the touch turbo sits below the start word. Sample the
  // real launch, before the word disappears and the objective changes.
  await returnToGarage();
  await phone.setViewportSize(gates ? {width:320,height:480} : {width:568,height:320});
  if (!await phone.locator('#view').isVisible()) await phone.locator('#race-options summary').click();
  await phone.selectOption('#view','overhead');
  for (const lesson of [false,true]) {
    if (lesson) {
      await returnToGarage();
      if (!gates) await phone.setViewportSize({width:320,height:320});
    }
    const above=await startGuidedRace(phone,{gates:false,lesson});
    assert.equal(await phone.getAttribute('#race','data-camera'),'overhead');
    const meterTop=await phone.locator('#first-hud .boost-meter').boundingBox();
    const touch=await phone.locator('#touch-1').boundingBox();
    assert.ok(above.word.height>0 && above.launch.bottom<=above.word.top &&
      above.word.bottom<=meterTop.y && meterTop.y+meterTop.height<=touch.y,
      'The hint, launch word, turbo and touch controls stay separate from above');
    if (lesson) {
      assert.ok(await phone.locator('#grand-prix-hud').isHidden());
      const coach=phone.locator('#coach');
      assert.ok(await coach.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=17 &&
        el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth),
        'The lesson follows text enlargement even on a square screen');
      await phone.keyboard.down('ArrowLeft');
      await coach.filter({hasText:'Freine'}).waitFor();
      await phone.keyboard.up('ArrowLeft');
      assert.ok(await coach.evaluate((el,meter)=>el.getBoundingClientRect().bottom<=meter,meterTop.y),
        'The second instruction fits above the turbo');
    }
  }
  await phone.close();
}
async function checkResumeMenu({available=false,english=false,progress=available}={}) {
  const list=page.locator('#panel[open] .event-list');
  const badges=list.locator('.event-resume');
  const cups=list.locator('[data-mode=cups]');
  const house=list.locator('[data-mode=houseCup]');
  const driver=page.locator('#drivers [aria-pressed=true]');
  const before=await driver.getAttribute('data-id');
  await page.locator('#mode').click();
  assert.equal(await list.locator('.cup-itinerary,.event-distance,.event-crew').count(),0);
  assert.equal(await badges.count(),Number(available));
  assert.deepEqual(await list.locator('.event-score').allTextContents(),progress ? ['★10/18','✓2/3'] : []);
  if (progress) {
    assert.equal(await list.locator('[data-mode=grandPrix]').getAttribute('aria-description'),
      english?'10 stars out of 18':'10 étoiles sur 18');
    assert.equal(await list.locator('[data-mode=special]').getAttribute('aria-description'),
      english?'Done · 2 out of 3':'Terminé · 2 sur 3');
    assert.ok(await list.locator('.event-score').evaluateAll(badges=>badges.every(b=>
      b.offsetHeight>0 && b.scrollWidth<=b.clientWidth+1 && b.closest('button').scrollWidth<=b.closest('button').clientWidth+1)));
  }
  if (available) assert.equal(await cups.locator('.event-resume').textContent(),
    english?'Resume event':'Reprendre une épreuve');
  await cups.click();
  assert.equal(await badges.count(),Number(available));
  assert.equal(await list.locator('.completed').count(),Number(available));
  assert.equal(await list.locator('.upcoming').count(),Number(available));
  assert.equal(await list.locator('.event-crew').count(),Number(available));
  if (!available) {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    return;
  }
  const badge=house.locator('.event-resume');
  assert.equal(await badge.locator(':scope > span:not(.event-crew)').textContent(),english?'Resume · round 2':'Reprendre · manche 2');
  assert.equal(await badge.locator('.event-crew [role=img]').getAttribute('aria-label'),'Lola Pop');
  assert.ok((await badge.locator('img').getAttribute('src')).endsWith('/lola.webp'));
  assert.equal(await house.locator('.completed').getAttribute('data-order'),'1');
  const next=house.locator('.upcoming');
  assert.equal(await next.getAttribute('data-order'),'2');
  const nextTitle=await next.locator('.cup-stop-name').textContent();
  assert.equal(await badge.locator('b').textContent(),nextTitle);
  assert.ok(await list.evaluate(row=>row.scrollWidth<=row.clientWidth+1));
  await house.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter'); // the repeated press now targets Resume
  await page.keyboard.up('Enter');
  assert.equal(await readMode(page),'houseCup');
  const resume=page.locator('#grand-prix .resume-cup:focus');
  assert.ok(await resume.isVisible());
  assert.equal(await resume.locator('strong').textContent(),nextTitle);
  assert.equal(await resume.locator('small').textContent(),english?'Resume · round 2':'Reprendre · manche 2');
  assert.deepEqual(await resume.locator('.resume-drivers span').allTextContents(),['Lola Pop']);
  assert.equal(await driver.getAttribute('data-id'),before);
  assert.ok(await page.locator('#race').isHidden());
}
async function checkCupReading() {
  const viewport=page.viewportSize();
  const progress=structuredClone(saved);
  const series=progress.players[1].series;
  game.start({driver:'rita',secondDriver:'bob',mode:'promenadeCup',seed:42});
  series.promenadeCup={id:'outdoor',raw:finishRound().cupResume};
  await updateProgress(JSON.stringify(progress));
  await page.locator('#mode').press('Enter');
  await page.locator('[data-mode=cups]').press('Enter');
  const card=page.locator('[data-mode=promenadeCup]');
  const large=await page.addStyleTag({content:'html {font-size:200%} #panel-body {overflow-anchor:none}'});
  await page.setViewportSize({width:580,height:414});
  assert.ok(await card.locator('.event-resume > :is(b,span):not(.event-crew)').evaluateAll(labels=>
    labels.length===2 && labels.every(el=>[...el.textContent.matchAll(/\p{L}+/gu)].every(({0:word,index})=>{
      const range=new Range();
      range.setStart(el.firstChild,index);
      range.setEnd(el.firstChild,index+word.length);
      return range.getClientRects().length===1;
    }))), 'Duel resume and track names wrap between words');
  await page.setViewportSize({width:320,height:320});
  const pad=await garagePad(page);
  await card.focus();
  await pad(13);
  await pad(13);
  const line=()=>card.evaluate(async el=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return el.getBoundingClientRect().top-el.closest('#panel-body').getBoundingClientRect().top;
  });
  const offset=await line();
  assert.ok(offset<0);
  const house=series.houseCup;
  for(const replacement of [undefined,house]) {
    series.houseCup=replacement;
    await updateProgress(JSON.stringify(progress));
    assert.equal(await page.locator('[data-mode=houseCup] .event-resume').count(),Number(!!replacement));
    assert.ok(await card.evaluate(el=>document.activeElement===el));
    assert.ok(Math.abs(await line()-offset)<=1,'Keep the reading position when the other cup changes');
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.evaluate(()=>delete navigator.getGamepads);
  await large.evaluate(style=>style.remove());
  await page.setViewportSize(viewport);
  await updateProgress(data[key]);
}
async function checkSavedRaces() {
  const viewport=page.viewportSize();
  const drawer=page.locator('.gp-drawer[open]');
  const resumes=drawer.locator('.resume-cup');
  await click('Profils et options');
  await resumes.focus();
  const original=await resumes.elementHandle();
  const progress=structuredClone(saved);
  const series=progress.players[1].series;
  game.start({driver:'lola',mode:'championship',seed:42});
  const championship={id:'indoor',raw:finishRound().cupResume};
  game.start({driver:'rita',secondDriver:'bob',mode:'promenadeCup',seed:42});
  series.promenadeCup={id:'outdoor',raw:finishRound().cupResume};
  await updateProgress(JSON.stringify(progress));
  assert.ok(await original.evaluate(el=>el===document.activeElement));
  assert.equal(await resumes.count(),2);
  const outdoor=resumes.last();
  assert.equal(await outdoor.locator('small').textContent(),'Reprendre · manche 2 · duel');
  assert.equal(await outdoor.locator('strong').textContent(),'Miettes en sous-bois');
  assert.deepEqual(await outdoor.locator('.resume-drivers span').allTextContents(),['Rita Piment','Bob Myrtille']);
  assert.deepEqual(await outdoor.locator('img').evaluateAll(images=>
    images.map(img=>new URL(img.src).pathname.split('/').pop())),['forest-picnic.webp','rita.webp','bob.webp']);
  for (const [width,height,scale] of [[390,844,100],[320,480,200],[568,320,200]]) {
    await page.setViewportSize({width,height});
    const large=await page.addStyleTag({content:'html {font-size:'+scale+'%}'});
    assert.ok(await resumes.evaluateAll(rows=>rows.every(b=>
      b.scrollWidth<=b.clientWidth+1 && b.scrollHeight<=b.clientHeight+1 &&
      b.querySelector('strong').offsetHeight && b.querySelector('.resume-drivers').offsetHeight)));
    await large.evaluate(style=>style.remove());
  }
  // Adding a saved championship above the focused cup or chapter must
  // not push the active control out of sight, even without scroll anchoring.
  const large=await page.addStyleTag({content:'html {font-size:200%} .gp-drawer {overflow-anchor:none}'});
  const press=await garagePad(page);
  await resumes.first().focus();
  for (const target of [outdoor,drawer.locator('.gp-courses button').first()]) {
    await press(13);
    await target.evaluate(el=>el.scrollIntoView({block:'center'}));
    for (const entry of [championship,undefined]) {
      series.championship=entry;
      await updateProgress(JSON.stringify(progress));
      assert.ok(await target.evaluate(el=>{
        const dialog=el.closest('dialog'), box=el.getBoundingClientRect();
        const top=dialog.getBoundingClientRect().top+dialog.clientTop;
        return el.matches(':focus.pad-focus') && box.top>=top-1 && box.bottom<=top+dialog.clientHeight+1;
      }),'Keep the pad selection visible while another grid changes');
    }
  }
  // A player can scroll up to read their score while a chapter still has focus.
  await drawer.evaluate(el=>el.scrollTop=0);
  series.championship=championship;
  await updateProgress(JSON.stringify(progress));
  assert.equal(await drawer.evaluate(el=>el.scrollTop),0);
  delete series.championship;
  await page.evaluate(()=>delete navigator.getGamepads);
  await large.evaluate(style=>style.remove());
  await page.setViewportSize(viewport);
  // A different grid must never launch under a pending key press.
  await outdoor.focus();
  game.nextRound();
  series.promenadeCup.raw=finishRound().cupResume;
  await updateProgress(JSON.stringify(progress));
  assert.equal(await outdoor.locator('strong').textContent(),'Mon beau dérapage');
  assert.ok(await drawer.locator('.gp-tabs [aria-pressed=true]:focus').isVisible());
  await outdoor.focus();
  await updateProgress(data[key]);
  assert.ok(await drawer.locator('.gp-tabs [aria-pressed=true]:focus').isVisible());
  assert.ok(await original.evaluate(el=>el.isConnected));
  assert.equal(await resumes.count(),1);
  assert.ok(await page.locator('#race').isHidden());
  await page.keyboard.press('Escape');
}
async function checkProfileRefresh() {
  const drawer=page.locator('.gp-drawer[open]');
  const cards=drawer.locator('.gp-courses button');
  const totals=()=>cards.evaluateAll(rows=>rows.map(b=>b.querySelectorAll('.gp-stars .earned').length));
  const full=structuredClone(saved);
  const p=full.players[1];
  p.medals=game.catalog.grandPrix.flatMap(c=>c.objectives.map(o=>o.id));
  p.rivals=game.catalog.grandPrix.map(c=>c.rivalID);
  p.stages=stages;
  p.cups=1;
  const specials=drawer.locator('.gp-specials .completed');
  assert.equal(await specials.count(),2);
  await drawer.locator('.honours summary').press('Enter');
  await drawer.locator('.honours ul').focus();
  await updateProgress(JSON.stringify(full));
  assert.match(await drawer.locator('.gp-score').innerText(),/18\/18.*1 coupe/);
  assert.match(await drawer.locator('.gp-score').innerText(),/Coupe des flocons · 3 \/ 3/);
  assert.doesNotMatch(await drawer.innerText(),/restauré|Bats chaque pilote/);
  assert.equal(await drawer.locator('.honours[open] ul:focus .unlocked').count(),6);
  assert.equal(await specials.count(),3);
  assert.deepEqual(await totals(),[3,3,3,3,3,3]);
  assert.equal(await cards.locator('.gp-sticker').count(),6);
  assert.match(await cards.first().getAttribute('aria-description'),/^Autocollant · /);
  const art=cards.locator('.gp-poster');
  assert.deepEqual(await art.evaluateAll(images=>images.map(img=>img.src)),
    await page.locator('#tracks button img').evaluateAll(images=>images.map(img=>img.src)));
  const viewport=page.viewportSize();
  await page.setViewportSize({width:320,height:480});
  for (const scale of [100,200]) {
    const large=await page.addStyleTag({content:'html {font-size:'+scale+'%}'});
    assert.ok(await cards.evaluateAll(rows=>rows.every(b=>{
      const boxes=[...b.children].map(n=>n.getBoundingClientRect());
      return b.clientWidth>=b.scrollWidth && b.clientHeight>=b.scrollHeight &&
        b.offsetWidth<=b.closest('dialog').clientWidth && boxes.every((r,i)=>r.width>0 &&
          boxes.slice(i+1).every(t=>r.right<=t.left || t.right<=r.left || r.bottom<=t.top || t.bottom<=r.top));
    })),'poster, title, sticker and stars fit at '+scale+'%');
    await large.evaluate(style=>style.remove());
  }
  await page.setViewportSize(viewport);
  await cards.first().focus();
  await updateProgress(data[key]);
  assert.ok(await cards.first().evaluate(b=>b===document.activeElement));
  assert.match(await cards.first().getAttribute('aria-label'),/2 étoiles sur 3$/);
  assert.equal(await cards.first().getAttribute('aria-description'),null);
  assert.equal(await specials.count(),2);
  assert.equal(await cards.locator('.gp-sticker').count(),0);
  assert.deepEqual(await totals(),counts);
  assert.match(await drawer.innerText(),/restauré/);
  assert.match(await drawer.innerText(),/Bats chaque pilote/);
  await drawer.locator('.honours summary').press('Enter');
}
async function checkSpecialPreview() {
  const updated=structuredClone(saved);
  updated.players[1].stages=[stages[1]];
  for (const mode of ['special','season']) {
    await chooseMode(page,mode);
    await page.locator('#quick-map').press('Enter');
    await page.keyboard.press('ArrowRight');
    const badge=page.locator('#map-brief strong');
    const zoom=page.locator('.map-zoom');
    const title=await page.locator('#panel-title').textContent();
    assert.ok(title.includes(game.catalog.season.stages[1].title));
    assert.equal(await page.locator('.map-choose').count(),Number(mode==='special'));
    await zoom.press('Enter');
    assert.doesNotMatch(await badge.textContent(),/Terminé/);
    await updateProgress(JSON.stringify(updated));
    assert.match(await badge.textContent(),/Terminé/);
    assert.equal(await zoom.getAttribute('aria-pressed'),'true');
    assert.ok(await zoom.evaluate(el=>el===document.activeElement));
    await updateProgress(data[key]);
    assert.doesNotMatch(await badge.textContent(),/Terminé/);
    assert.equal(await page.locator('#panel-title').textContent(),title);
    await page.keyboard.press('Escape');
  }
  await chooseMode(page,'grandPrix');
}
async function checkWorkshopRefresh() {
  const panel=page.locator('.workshop[open]');
  const raid=panel.locator('.kit-choice[data-kit=raid]');
  const open=()=>page.click('#workshop');
  const reset=structuredClone(saved);
  reset.players[1].medals=[];
  reset.players[1].stages=[];
  const locked=JSON.stringify(reset);
  await open();
  const poster=await raid.locator('img').elementHandle();
  await raid.focus();
  await updateProgress(locked);
  assert.equal(await raid.getAttribute('aria-disabled'),'true');
  assert.equal(await raid.locator('b').textContent(),'Verrouillé');
  assert.ok(await raid.evaluate(b=>b===document.activeElement));
  await page.keyboard.press('Enter');
  assert.ok(await panel.isVisible());
  assert.equal(await page.evaluate(()=>localStorage.getItem('turbo-ui-kit-1')),null);
  await updateProgress(data[key]);
  assert.ok(await poster.evaluate(img=>img.isConnected));
  assert.equal(await raid.getAttribute('aria-disabled'),null);
  await page.keyboard.press('Enter');
  assert.equal(await page.getAttribute('#workshop','data-kit'),'raid');
  await open();
  const swatch=panel.locator('.paint-actions canvas');
  const before=await swatch.evaluate(c=>c.toDataURL());
  await updateProgress(locked);
  assert.equal(await raid.getAttribute('aria-pressed'),'false');
  assert.notEqual(await swatch.evaluate(c=>c.toDataURL()),before);
  await swatch.click();
  await page.keyboard.press('ArrowRight');
  const trial=panel.locator('.paint-chip:focus');
  const colour=await trial.getAttribute('aria-label');
  await updateProgress(data[key]);
  assert.equal(await trial.getAttribute('aria-label'),colour);
  assert.ok(await panel.locator('.paint-preview').isVisible());
  await page.keyboard.press('Escape');
  await open();
  await panel.locator('.kit-choice[data-kit=classic]').click();
}
async function checkGarageStars() {
  const tracks=page.locator('#tracks button');
  const totals=()=>tracks.evaluateAll(buttons=>buttons.map(b=>b.querySelectorAll('.gp-stars .earned').length));
  const kitchen=tracks.first();
  const description='2 étoiles sur 3 · '+game.catalog.artworkDescriptions.breakfast;
  const chapter=page.locator('#garage-grand-prix');
  async function checkChapter(label,total) {
    assert.ok(await chapter.getByRole('img',{name:label,exact:true}).isVisible());
    assert.equal(await chapter.locator('.gp-stars .earned').count(),total);
    assert.equal(await chapter.locator('.gp-objectives .earned').count(),total);
  }
  async function checkPreview(two,one) {
    await checkChapter(two,2);
    await page.locator('#enlarge-circuit').click();
    const title=page.locator('#panel-title');
    assert.equal(await page.locator('#map-brief').count(),0);
    assert.ok(await title.getByRole('img',{name:two,exact:true}).isVisible());
    assert.equal(await title.locator('.gp-stars .earned').count(),2);
    const viewport=page.viewportSize();
    await page.setViewportSize({width:451,height:415});
    const large=await page.addStyleTag({content:'html {font-size:200%}'});
    await page.locator('.map-view').click();
    await page.keyboard.press('ArrowRight');
    assert.ok(await title.getByRole('img',{name:one,exact:true}).isVisible());
    assert.equal(await title.locator('.gp-stars .earned').count(),1);
    // J2 earns another star on the map being inspected, not on the selected course.
    const more=structuredClone(saved);
    more.players[1].medals.push(game.catalog.grandPrix[1].objectives[0].id);
    const zoom=page.locator('.map-zoom');
    await zoom.press('Enter');
    await updateProgress(JSON.stringify(more));
    assert.ok(await title.getByRole('img',{name:two,exact:true}).isVisible());
    assert.equal(await title.locator('.gp-stars .earned').count(),2);
    assert.equal(await zoom.getAttribute('aria-pressed'),'true');
    assert.ok(await zoom.evaluate(el=>el===document.activeElement));
    await updateProgress(data[key]);
    assert.ok(await title.getByRole('img',{name:one,exact:true}).isVisible());
    await zoom.press('Enter');
    await checkChapter(two,2); // Previewing another map leaves the chapter unchanged.
    assert.equal(await kitchen.getAttribute('aria-pressed'),'true');
    await page.keyboard.press('ArrowLeft');
    assert.ok(await title.getByRole('img',{name:two,exact:true}).isVisible());
    await page.keyboard.press('ArrowRight');
    assert.ok(await title.evaluate(el=>{
      const panel=el.closest('dialog'), body=panel.querySelector('#panel-body');
      const box=el.getBoundingClientRect(), map=body.getBoundingClientRect();
      return box.width>=panel.clientWidth-32 && box.bottom<=map.top &&
        map.bottom<=panel.querySelector('#panel-actions').getBoundingClientRect().top &&
        [panel,body].every(node=>node.scrollWidth<=node.clientWidth+1 && node.scrollHeight<=node.clientHeight+1);
    }),'Grand Prix preview fits with stars, map and controls at 200%');
    // On a square screen, wrapping the stars below the course name used
    // to push Choose and Close out of the dialog even before zooming.
    await page.setViewportSize({width:320,height:320});
    for (let i=0;i<game.catalog.grandPrix.length;i++) {
      await page.keyboard.press('ArrowRight');
      for (const enlarged of [true,false]) {
        await zoom.press('Enter');
        assert.equal(await zoom.getAttribute('aria-pressed'),String(enlarged));
        assert.ok(await title.evaluate(el=>{
          const panel=el.closest('dialog'), map=panel.querySelector('#panel-body').getBoundingClientRect();
          const actions=panel.querySelector('#panel-actions').getBoundingClientRect();
          return el.getBoundingClientRect().bottom<=map.top && map.height>=100 &&
            map.bottom<=actions.top && actions.bottom<=panel.getBoundingClientRect().bottom &&
            panel.scrollHeight<=panel.clientHeight+1 && panel.scrollWidth<=panel.clientWidth+1;
        }),'All Grand Prix map controls fit at 320×320 and 200% text');
      }
    }
    await large.evaluate(el=>el.remove());
    await page.setViewportSize(viewport);
    await page.keyboard.press('Escape');
    assert.equal(await kitchen.getAttribute('aria-pressed'),'true');
    assert.deepEqual(await totals(),counts);
  }
  assert.deepEqual(await totals(),counts);
  assert.equal(await kitchen.getAttribute('aria-description'),description);
  await checkPreview('2 étoiles sur 3','1 étoile sur 3');
  await page.locator('#language').click();
  assert.equal(await kitchen.getAttribute('aria-label'),'Kitchen · Toast on the Run');
  assert.match(await kitchen.getAttribute('aria-description'),/^2 stars out of 3 · .+gate/i);
  assert.match(await tracks.nth(1).getAttribute('aria-description'),/^1 star out of 3 · /);
  await checkPreview('2 stars out of 3','1 star out of 3');
  const chapters=page.locator('#panel[open] button[data-chapter]');
  const scores=()=>chapters.evaluateAll(rows=>rows.map(row=>row.querySelectorAll('.gp-stars .earned').length));
  const openChapters=async()=>{
    await page.locator('#mode').press('Enter');
    await page.locator('[data-mode=grandPrix]').press('Enter');
  };
  await openChapters();
  assert.deepEqual(await scores(),counts);
  assert.match(await chapters.first().getAttribute('aria-description'),/^2 stars out of 3 · Rita Piment · .+gate/i);
  const bedroom=chapters.nth(1);
  await bedroom.focus();
  const partial=structuredClone(saved);
  partial.players[1].medals=[];
  await updateProgress(JSON.stringify(partial));
  assert.deepEqual(await scores(),counts.map(()=>0));
  await updateProgress(data[key]);
  assert.deepEqual(await scores(),counts);
  assert.ok(await bedroom.evaluate(b=>b===document.activeElement));
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('#mode').evaluate(b=>b===document.activeElement));
  assert.equal(await tracks.nth(1).getAttribute('aria-pressed'),'true');
  await checkChapter('1 star out of 3',1);
  await page.locator('#language').click();
  assert.equal(await kitchen.getAttribute('aria-description'),description);
  await click('Profils et options');
  await click('Invité');
  assert.deepEqual(await totals(),counts.map(()=>0));
  await checkChapter('0 étoiles sur 3',0);
  await click('Fermer');
  await openChapters();
  assert.deepEqual(await scores(),counts.map(()=>0));
  assert.ok(await bedroom.evaluate(b=>b===document.activeElement && b.getAttribute('aria-pressed')==='true'));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await click('Profils et options');
  await click('J2');
  await click('Fermer');
  await kitchen.click();
  assert.deepEqual(await totals(),counts);
  assert.equal(await tracks.locator('.gp-stars[aria-hidden=true]').count(),6);
  assert.equal(await tracks.locator('.gp-stars path').count(),18);
  for (const [width,height,size] of [[320,480,16],[360,800,32],[568,320,32],[1180,820,16]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(size=>document.documentElement.style.fontSize=size+'px',size);
    assert.ok(await tracks.evaluateAll(buttons=>buttons.every(button=>{
      const stars=button.querySelector('.gp-stars').getBoundingClientRect();
      const tile=button.getBoundingClientRect();
      const clear=[...button.querySelectorAll('img,span')].every(element=>{
        const box=element.getBoundingClientRect();
        return !box.width || box.bottom<=stars.top+.1 || box.right<=stars.left+.1;
      });
      return clear && tile.width>=43.99 && tile.height>=43.99 && stars.width>=34 &&
        stars.left>=tile.left && stars.right<=tile.right && stars.bottom<=tile.bottom &&
        button.scrollWidth<=button.clientWidth+1;
    })), 'Stars, artwork and names fit at '+width+'px with '+size+'px text');
  }
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  // J1 saves in another tab while J2 is reading the chapter with a pad.
  const press=await garagePad(page);
  await page.locator('#sound').focus();
  await press(13);
  assert.ok(await chapter.evaluate(el=>el.matches(':focus.pad-focus')));
  await page.evaluate(()=>delete navigator.getGamepads);
  const other=structuredClone(saved);
  other.players[0].podiums++;
  await updateProgress(JSON.stringify(other));
  assert.ok(await chapter.evaluate(el=>el.matches(':focus.pad-focus')),'Keep pad focus on the chapter when J1 saves');
  await chooseMode(page,'houseCup');
  assert.ok(await page.locator('#grand-prix .resume-cup:focus').isVisible());
  await updateProgress(data[key]);
  assert.ok(await page.locator('#grand-prix .resume-cup:focus').isVisible(),'Keep keyboard focus on the same grid');
  // The same session can now lead to a different round. Require a new choice.
  game.nextRound();
  other.players[1].series.houseCup.raw=finishRound().cupResume;
  await updateProgress(JSON.stringify(other));
  assert.match(await page.locator('#grand-prix .resume-cup').innerText(),/manche 3/);
  assert.ok(await page.locator('#mode:focus').isVisible());
  await page.locator('#grand-prix .resume-cup').focus();
  other.players[1].series={};
  await updateProgress(JSON.stringify(other));
  assert.equal(await page.locator('#grand-prix .resume-cup').count(),0);
  assert.ok(await page.locator('#mode:focus').isVisible());
  assert.ok(await page.locator('#race').isHidden());
  await updateProgress(data[key]);
  assert.equal(await tracks.locator('.gp-stars').count(),0);
  assert.equal(await kitchen.getAttribute('aria-description'),game.catalog.artworkDescriptions.breakfast);
  await kitchen.click();
  assert.equal(await page.locator('#panel-title .gp-stars').count(),0);
  await page.keyboard.press('Escape');
}
async function checkEarnedGoals() {
  const english=await browser.newPage({viewport:{width:880,height:610}});
  english.on('pageerror',error=>errors.push(error.message));
  english.setDefaultTimeout(90000);
  const start=new URL(url);
  start.hash='';
  start.searchParams.set('demo','1');
  start.searchParams.set('lang','en');
  await english.goto(start.href);
  await english.locator('#sound').uncheck();
  await chooseMode(english,'grandPrix');
  await english.locator('#tracks [data-id=forest-picnic]').click();
  await english.locator('#go').click();
  await english.locator('#grand-prix-hud').filter({hasText:'★ 1/3'}).waitFor();
  await english.locator('#pause').click();
  const goals=english.locator('#pause-grand-prix');
  await goals.waitFor();
  assert.match(await goals.locator('h3').innerText(),/Prune’s Shortcut/);
  assert.equal(await goals.locator('h3 span').textContent(),'★ 1/3');
  assert.equal(await goals.getByRole('img',{name:'Earned'}).count(),1);
  assert.equal(await goals.getByRole('img',{name:'To earn'}).count(),2);
  assert.match(await goals.locator('.earned').textContent(),/Drive on the tablecloth/);
  assert.match(await goals.locator('li[aria-current=true]#pause-goal-hint').textContent(),/Drive over the top of the root/);
  assert.equal(await goals.locator('p').count(),0,'The current goal is not repeated');
  assert.ok(await goals.evaluate(el=>el.getBoundingClientRect().right<=
    document.querySelector('#pause-guidance').getBoundingClientRect().left));
  await english.close();
}
try {
  await page.addInitScript(data=>{
    if(localStorage.getItem('turbo-miette.progress.v1')===null)
      for(const [k,v] of Object.entries(data))localStorage.setItem(k,v);
  },data);
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  await page.locator('#sound').uncheck();
  await checkResumeMenu(); // J1 has no saved event.
  await click('Profils et options');
  await click('J2');
  assert.equal(await page.locator('.gp-courses button').count(),6);
  assert.match(await page.locator('.gp-drawer').innerText(),/restauré/);
  await capture('profils');
  await checkProfileRefresh();
  await page.locator('.gp-drawer .race-settings summary').click();
  await page.locator('.gp-drawer [data-setting=night]').check();
  await page.locator('.gp-drawer .race-settings summary').click();
  await click('Invité');
  assert.equal(await page.locator('.gp-drawer .resume-cup').count(),0);
  await page.locator('.gp-week button').last().click();
  assert.equal(await readMode(page),'timeTrial');
  await checkResumeMenu(); // Guest must not see J2's progress.
  assert.equal(await page.locator('#difficulty').inputValue(),'espresso');
  assert.equal(await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id'),'rita');
  assert.equal(await page.locator('#tracks [aria-pressed=true]').getAttribute('data-id'),'garage-workshop');
  await page.locator('#go').click();
  await page.waitForFunction(()=>document.querySelector('#signal').textContent==='');
  assert.ok(!requests.some(r=>r.includes('/api/runs')),'Guest cannot start a published attempt');
  await back();
  await page.setViewportSize({width:360,height:800});
  await click('Profils et options');
  await click('J2');
  await page.locator('.gp-courses button').first().click();
  assert.equal(await readMode(page),'grandPrix');
  assert.equal(await page.locator('.gp-objectives li').count(),3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await capture('chapitre-mobile');
  await page.setViewportSize({width:1080,height:790});
  await capture('chapitre');
  await checkGarageStars();
  await checkCupReading();
  await checkSavedRaces();
  await checkWorkshopRefresh();
  await checkSpecialPreview();
  await page.setViewportSize({width:360,height:800});
  await checkResumeMenu({available:true}); // Re-select the current mode from J2's backup.
  // A save in another tab must update existing rows without moving focus.
  await page.setViewportSize({width:820,height:590});
  await page.click('#mode');
  assert.ok(await page.locator('#panel-body').evaluate(b=>b.scrollHeight<=b.clientHeight+1));
  const special=page.locator('[data-mode=special]');
  await special.focus();
  const partial=structuredClone(saved);
  partial.players[1].medals=partial.players[1].medals.slice(0,1);
  partial.players[1].stages=[];
  await updateProgress(JSON.stringify(partial));
  assert.equal(await page.getAttribute('[data-mode=grandPrix]','aria-description'),'1 étoile sur 18');
  assert.equal(await special.getAttribute('aria-description'),null);
  assert.equal(await special.locator('.event-score').count(),0);
  await updateProgress(data[key]);
  assert.ok(await special.evaluate(row=>row===document.activeElement));
  assert.equal(await special.locator('.event-score').textContent(),'✓2/3');
  await special.press('Enter');
  const finished=()=>page.locator('[data-stage]:has(.event-award:visible)').evaluateAll(rows=>rows.map(row=>row.dataset.stage));
  assert.deepEqual(await finished(),[stages[0],stages[2]]);
  const secondStage=page.locator('[data-stage="'+stages[1]+'"]');
  await secondStage.focus();
  await updateProgress(JSON.stringify(partial));
  assert.deepEqual(await finished(),[]);
  await updateProgress(data[key]);
  assert.deepEqual(await finished(),[stages[0],stages[2]]);
  assert.ok(await secondStage.evaluate(row=>row===document.activeElement));
  // Touch scrolling leaves the first choice focused but off screen.
  // Its taller finish badge must not take the reader back to the top.
  const portrait=page.viewportSize();
  await page.setViewportSize({width:320,height:320});
  const large=await page.addStyleTag({content:'html {font-size:200%}'});
  const choices=page.locator('#panel button[data-stage]');
  const lastPosition=()=>choices.last().evaluate(async el=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return el.getBoundingClientRect().top-el.closest('#panel-body').getBoundingClientRect().top;
  });
  await choices.first().focus();
  await lastPosition();
  await page.locator('#panel-body').evaluate(body=>body.scrollTop=body.scrollHeight);
  const initial=await lastPosition();
  assert.ok(await choices.first().evaluate(el=>el.getBoundingClientRect().bottom<=
    el.closest('#panel-body').getBoundingClientRect().top));
  const progress=structuredClone(saved);
  for (const arrivals of [[stages[2]],[stages[0],stages[2]]]) {
    progress.players[1].stages=arrivals;
    await updateProgress(JSON.stringify(progress));
    assert.deepEqual(await finished(),arrivals);
    assert.ok(Math.abs(await lastPosition()-initial)<=1,'Keep the last stage in view when the first finish changes');
    assert.ok(await choices.first().evaluate(row=>row===document.activeElement));
  }
  await large.evaluate(style=>style.remove());
  await page.setViewportSize(portrait);
  await updateProgress(data[key]);
  await page.keyboard.press('Escape');
  assert.ok(await special.evaluate(row=>row===document.activeElement));
  await page.click('[data-mode=cups]');
  const house=page.locator('[data-mode=houseCup]');
  assert.ok(await house.evaluate(row=>row===document.activeElement));
  // Single finishes, a full season and a win are distinct. None is a resume.
  const updated=structuredClone(saved);
  updated.players[1].stages=stages;
  const award=page.locator('[data-mode=season] .event-award');
  for (const [field,label] of [[null,null],['seasons','Saison terminée'],['champions','Champion de saison']]) {
    if (field) updated.players[1][field].push(game.catalog.season.id);
    await updateProgress(JSON.stringify(updated));
    assert.deepEqual(await award.allTextContents(),label?[label]:[]);
    assert.equal(await page.locator('[data-mode=season] .event-resume').count(),0);
    assert.ok(await house.evaluate(row=>row===document.activeElement));
  }
  // A new two-player save must show its own drivers, even when the garage
  // still has different seats. Keep a readable fallback if the art fails.
  game.start({driver:'rita',secondDriver:'bob',mode:'promenadeCup',seed:42});
  updated.players[1].series.promenadeCup={id:'duel',raw:finishRound().cupResume};
  await updateProgress(JSON.stringify(updated));
  const outdoor=page.locator('[data-mode=promenadeCup] .event-resume');
  const crew=outdoor.locator('.event-crew [role=img]');
  assert.deepEqual(await crew.evaluateAll(nodes=>nodes.map(n=>[n.getAttribute('aria-label'),
    n.querySelector('img').getAttribute('src').split('/').pop()])),[['Rita Piment','rita.webp'],['Bob Myrtille','bob.webp']]);
  assert.equal(await outdoor.locator('b').textContent(),'Miettes en sous-bois');
  await crew.last().locator('img').dispatchEvent('error');
  assert.equal(await crew.last().evaluate(n=>getComputedStyle(n,'::before').content),'"BM"');
  assert.ok(await house.evaluate(row=>row===document.activeElement));
  const empty=JSON.parse(data[key+'.backup']);
  empty.players[1].series={};
  for (const [value,count] of [[JSON.stringify(empty),0],[data[key],1]]) {
    await updateProgress(value);
    assert.ok(await house.evaluate(row=>row===document.activeElement));
    assert.equal(await award.count(),0);
    assert.equal(await house.locator('.event-resume').count(),count);
    assert.equal(await outdoor.count(),0);
    assert.equal(await page.locator('.event-distance').count(),3);
    assert.equal(await house.locator('.upcoming').count(),count);
    assert.equal(await house.locator('.cup-stop-photo').count(),3);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:360,height:800});
  await page.click('#language');
  await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  await checkResumeMenu({available:true,english:true});
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  await page.click('#language');
  await page.setViewportSize({width:720,height:450});
  // A failed restore must keep both the shared special and the current
  // driver. The saved House Cup starts Lola on the bedroom grid instead.
  url.searchParams.set('special','etoile-polaire');
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  await page.locator('#drivers [data-id=rita]').click();
  const setPrimary=value=>page.evaluate(([key,value])=>localStorage.setItem(key,value),[key,value]);
  const resume=page.locator('.gp-drawer .resume-cup');
  async function refused(message) {
    await resume.click();
    assert.match(await page.locator('#status').textContent(),message);
    assert.ok(await page.locator('#race').isHidden());
    assert.equal(await readMode(page),'special');
    assert.equal(await page.locator('#tracks [aria-pressed=true]').getAttribute('data-course'),'etoile-polaire');
    assert.equal(await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id'),'rita');
    assert.equal(await page.evaluate(()=>localStorage.getItem('turbo-ui-driver')),'rita');
    assert.equal(page.url(),url.href);
  }
  // Replace the grid while the drawer still shows the previous one.
  const changed=JSON.parse(data[key+'.backup']);
  const entry=changed.players[1].series.houseCup;
  entry.id='new-session';
  await click('Profils et options');
  await setPrimary(JSON.stringify(changed));
  await refused(/autre onglet/);
  // A structurally readable grid can still violate the Swift scoring rules.
  entry.raw=JSON.stringify({...JSON.parse(entry.raw),scores:{lola:555}});
  assert.ok(!game.validResume(entry.raw));
  await setPrimary(JSON.stringify(changed));
  await click('Profils et options');
  await refused(/invalide ou incompatible/);
  await checkResumeMenu({progress:true}); // Invalid grid, independent awards still visible.
  await setPrimary(data[key]);
  await click('Profils et options');
  // Keep interception active through cancellation. A one-shot route can
  // release the transfer when Playwright removes the last handler.
  const bedroom='**/models/tracks/unicorn-bedroom.glb*';
  const release=Promise.withResolvers();
  await page.route(bedroom,async route=>{
    await release.promise;
    await route.continue();
  });
  const retry=page.locator('#grand-prix .resume-cup');
  try {
    await Promise.all([page.waitForRequest(bedroom),resume.click()]);
    assert.equal(await page.locator('#intro-name').textContent(),'Dodo Rodéo');
    await page.locator('#pause').click();
    const pause=page.getByRole('dialog',{name:'En pause',exact:true});
    await pause.waitFor({timeout:5000});
    assert.ok(await page.locator('#race[data-loading]').isVisible());
    await pause.getByRole('button',{name:'Retour au garage',exact:true}).click();
    assert.ok(await page.locator('#race').isHidden());
    assert.ok(await page.locator('#go:enabled').isVisible());
    assert.ok(await retry.isVisible() && await retry.isEnabled());
    assert.doesNotMatch(await page.locator('#status').textContent(),/Reprise indisponible/);
    assert.equal(page.url(),url.href,'Cancelling a resume preserves the shared special');
    assert.equal(await page.evaluate(()=>localStorage.getItem('turbo-ui-profile')),'1');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k+'.backup'),key),data[key+'.backup']);
  } finally {
    release.resolve();
  }
  await retry.click();
  await page.waitForFunction(()=>document.querySelector('#race:not([hidden],[data-loading])') && document.querySelector('#signal').textContent==='');
  url.searchParams.delete('special');
  assert.equal(page.url(),url.href);
  assert.ok(requests.some(r=>r.includes('/tracks/unicorn-bedroom.glb')));
  await capture('reprise');
  await page.locator('#pause').click();
  await page.locator('#pause-guidance').waitFor();
  assert.equal(await page.locator('#pause-grand-prix').count(),0,'A resumed cup has no Grand Prix goals');
  await click('Retour au garage');
  await chooseMode(page,'grandPrix');
  await page.setViewportSize({width:844,height:390});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#race-options summary').click();
  await page.selectOption('#view','cockpit');
  const {hint}=await startGuidedRace(page);
  const sign=await page.locator('#cockpit-guide').boundingBox();
  assert.ok(hint.y>=sign.y+sign.height,'objectives below the guide');
  assert.match(await page.locator('#grand-prix-hud').innerText(),/★ [0-3]\/3/);
  await capture('lola');
  await back();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k+'.backup'),key),data[key+'.backup']);
  for(const gates of [true,false])await checkLargeText(gates);
  await checkEarnedGoals();
  assert.deepEqual(errors,[]);
  console.log('Profile stars on six tracks, guest privacy, challenge, 360px, resume menu with storage updates, stale and invalid grids, special link, cancelled load and round two from backup, Lola’s lesson with both guide settings, live hint and paused goals at 200% in French and earned stars in English passed.');
} catch(err) {
  console.error(errors,await page.locator('body').innerText());
  throw err;
} finally { await browser.close(); }
