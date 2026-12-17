import {garagePad} from './garage-pad.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium,webkit} from 'playwright';
import {createEngine} from '../src/engine.js';
import {chooseMode} from './choose-mode.mjs';

const modes=['championship','grandPrix','cups','special','timeTrial','freeLaps','sprint'];
const cups=['houseCup','promenadeCup','season'];

// Run in a fresh browser context so the language, two seats and stored cup
// leave the collection's own career and controls unchanged.
export async function qualifyModeMenu(browser,site,catalog) {
  const url=new URL(site);
  url.searchParams.delete('special');
  url.searchParams.delete('demo');
  url.searchParams.set('lang','fr');
  url.searchParams.set('quality','low');
  catalog??=(await createEngine(await fetch(new URL('./runtime/race.wasm',url)))).catalog;
  const routes={...catalog.cups,season:catalog.season.stages.map(stage=>stage.id)};
  const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const trigger=page.locator('button#mode');
  const panel=page.locator('#panel[open]');
  const card=id=>panel.locator('button[data-mode="'+id+'"]');
  const focus=id=>card(id).evaluate(el=>el===document.activeElement);
  const onAction=()=>panel.locator('#panel-actions button').evaluate(el=>el===document.activeElement);
  async function rotateOnLastChoice(id) {
    await page.setViewportSize({width:844,height:390});
    await page.keyboard.press('End');
    assert.ok(await focus(id));
    await page.setViewportSize({width:390,height:844});
    await checkLastChoice(id);
  }
  async function checkLastChoice(id) {
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.ok(await card(id).evaluate(el=>{
      const box=el.getBoundingClientRect(), body=el.closest('#panel-body').getBoundingClientRect();
      return document.activeElement===el && box.top>=body.top+5 && box.bottom<=body.bottom-5;
    }),id+' and its focus ring must stay visible after rotation');
  }
  async function wholeWords(selector) {
    assert.ok(await panel.locator(selector).evaluate(el=>{
      const range=document.createRange();
      return [...el.textContent.matchAll(/\S+/g)].every(word=>{
        range.setStart(el.firstChild,word.index);
        range.setEnd(el.firstChild,word.index+word[0].length);
        return range.getClientRects().length===1;
      });
    }),selector+' should wrap between words, not split them');
  }
  async function menu(kind,active) {
    assert.equal(await panel.getAttribute('data-kind'),kind);
    assert.deepEqual(await panel.locator('button[data-mode]').evaluateAll(choices=>
      choices.map(el=>[el.dataset.mode,el.getAttribute('aria-pressed')])),
      (kind==='modes'?modes:cups).map(id=>[id,String(id===active)]));
    assert.ok(await panel.evaluate(el=>[el,el.querySelector('#panel-body'),...el.querySelectorAll('[data-mode]')]
      .every(row=>row.scrollWidth<=row.clientWidth+1)),'mode choices should fit without horizontal scrolling');
  }
  const state=()=>page.evaluate(()=>({
    mode:document.querySelector('#mode').value,saved:localStorage.getItem('turbo-ui-mode'),
    duel:document.querySelector('#duel').checked,
    courses:Array.from(document.querySelectorAll('#tracks [data-course]'),button=>button.dataset.course)
  }));
  async function garage() {
    assert.equal(await panel.count(),0);
    assert.ok(await trigger.evaluate(el=>el===document.activeElement),'return focus to the mode button');
  }
  try {
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.locator('#go:enabled').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await page.check('#duel');
    const original=await state();
    await trigger.press('Enter');
    await menu('modes','championship');
    assert.ok(await focus('championship'));
    assert.match(await card('championship').textContent(),/Championnat/i);
    // Leaving either column at a vertical edge must reach the header,
    // then the opposite arrow must return to that same column.
    await page.keyboard.press('ArrowRight');
    assert.ok(await focus('grandPrix'));
    await page.keyboard.press('ArrowUp');
    assert.ok(await onAction());
    await page.keyboard.press('ArrowDown');
    assert.ok(await focus('grandPrix'));
    // The last row spans both columns. Down from Free Laps must land
    // on Quick Duel, and reversing direction must recover Free Laps.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    assert.ok(await focus('freeLaps'));
    await page.keyboard.press('ArrowDown');
    assert.ok(await focus('sprint'),'reach Quick Duel from the right column');
    await page.keyboard.press('ArrowUp');
    assert.ok(await focus('freeLaps'));
    await card('cups').click();
    await menu('cups',null);
    assert.ok(await focus('houseCup'));
    for (const id of cups) {
      const art=await card(id).locator('img').evaluateAll(images=>Promise.all(images.map(async image=>{
        await image.decode();
        return new URL(image.currentSrc).pathname;
      })));
      assert.deepEqual(art,routes[id].map(track=>new URL('./art/'+track+'.webp',url).pathname),id);
    }
    // Follow the displayed rows, including the one-column phone layout.
    const key=await card('promenadeCup').evaluate(el=>
      el.offsetTop===document.querySelector('[data-mode="houseCup"]').offsetTop?'ArrowRight':'ArrowDown');
    await page.keyboard.press(key);
    assert.ok(await focus('promenadeCup'));
    await page.keyboard.press('Escape');
    await menu('modes','championship');
    assert.ok(await focus('cups'));
    await page.keyboard.press('Enter');
    await panel.locator('#panel-actions button').click();
    assert.ok(await focus('cups'));
    await page.keyboard.press('Escape');
    await garage();
    assert.deepEqual(await state(),original);

    const pressPad=await garagePad(page);
    await pressPad(0);
    await menu('modes','championship');
    await pressPad(13);
    await pressPad(13);
    assert.ok(await focus('timeTrial'));
    await pressPad(13);
    assert.ok(await focus('sprint'));
    await pressPad(13);
    assert.ok(await onAction());
    await pressPad(12);
    assert.ok(await focus('sprint'));
    await pressPad(12);
    assert.ok(await focus('timeTrial'));
    await pressPad(15);
    await pressPad(13);
    assert.ok(await focus('sprint'));
    await pressPad(13);
    assert.ok(await onAction());
    await pressPad(12);
    assert.ok(await focus('sprint'));
    await pressPad(12);
    assert.ok(await focus('freeLaps'));
    await pressPad(14);
    await pressPad(12);
    assert.ok(await focus('cups'));
    await pressPad(0);
    await pressPad(12);
    assert.ok(await onAction());
    await pressPad(13);
    assert.ok(await focus('houseCup'));
    await pressPad(key==='ArrowRight'?15:13);
    assert.ok(await focus('promenadeCup'));
    await pressPad(1);
    await menu('modes','championship');
    assert.ok(await focus('cups'));
    await pressPad(1);
    await garage();
    assert.deepEqual(await state(),original,'backing out must preserve the duel and selected mode');

    await trigger.tap();
    await card('cups').tap();
    await card('promenadeCup').tap();
    await garage();
    assert.deepEqual(await state(),{mode:'promenadeCup',saved:'promenadeCup',duel:true,courses:routes.promenadeCup});
    // Going back via Modes > Cups should restore the same duel as the map shortcut.
    await page.selectOption('#second-driver','rita');
    await chooseMode(page,'special');
    assert.ok(await page.isDisabled('#duel'));
    await page.locator('#drivers [data-id=malia]').press('Enter');
    await chooseMode(page,'promenadeCup');
    assert.ok(await page.isChecked('#duel'));
    assert.equal(await page.inputValue('#second-driver'),'rita');
    assert.equal(await page.textContent('#drivers [data-id=malia] .crew-seats'),'J1');
    assert.equal(await page.textContent('#drivers [data-id=rita] .crew-seats'),'J2');
    assert.match(await page.locator('.track-caption').ariaSnapshot(),/À deux sur cet écran/);
    await chooseMode(page,'special');
    await chooseMode(page,'houseCup');
    assert.ok(!await page.isChecked('#duel'),'another cup must not inherit the old duel');
    await chooseMode(page,'promenadeCup');
    assert.ok(!await page.isChecked('#duel'),'the former duel has expired');
    await page.check('#duel');
    await page.uncheck('#duel');
    await chooseMode(page,'special');
    await chooseMode(page,'promenadeCup');
    assert.ok(!await page.isChecked('#duel'),'respect the explicit switch to solo');
    await page.check('#duel');
    await page.addStyleTag({content:'html {font-size:200%}'});
    await trigger.press('Enter');
    await wholeWords('[data-mode=championship] strong');
    await rotateOnLastChoice('sprint');
    await page.keyboard.press('Escape');
    await trigger.press('Enter');
    await page.keyboard.press('Enter');
    await rotateOnLastChoice('season');
    // Force a compact layout and its reversal in one frame, so the two
    // resize notifications can coalesce regardless of the CI frame rate.
    await page.keyboard.press('Home');
    assert.ok(await focus('houseCup'));
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await page.evaluate(()=>{
      const root=document.documentElement;
      root.style.fontSize='100%';
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));
      root.style.removeProperty('font-size');
    });
    await checkLastChoice('season');
    assert.equal(await card('promenadeCup').getAttribute('aria-pressed'),'true');
    await page.keyboard.press('ArrowUp');
    await page.setViewportSize({width:320,height:480});
    await wholeWords('#panel-title');
    await page.keyboard.press('ArrowUp');
    assert.ok(await focus('houseCup'));
    await page.keyboard.press('ArrowUp');
    assert.ok(await onAction());
    await page.keyboard.press('Enter');
    assert.ok(await focus('cups'));
    await page.keyboard.press('Escape');
    await page.click('#language');
    await trigger.press('Enter');
    await menu('modes','cups');
    assert.ok(await focus('cups'));
    assert.match(await card('championship').textContent(),/Championship/i);
    await page.keyboard.press('Enter');
    await menu('cups','promenadeCup');
    assert.ok(await focus('promenadeCup'));
    assert.match(await card('season').textContent(),/Snowflake Cup/i);
    await card('season').tap();
    await garage();
    assert.deepEqual(await state(),{mode:'season',saved:'season',duel:false,courses:routes.season});
    // At 200% text, landscape can push the course strip below the fold.
    // Follow the pending choice, leaving the confirmed start unchanged.
    const tracks=page.locator('#tracks button');
    for (const mode of ['championship','special']) {
      await page.setViewportSize({width:320,height:568});
      await chooseMode(page,mode);
      await page.evaluate(()=>scrollTo(0,0));
      await tracks.first().focus();
      if (mode==='special') await pressPad(14); // Wrap to the last stage.
      else await page.keyboard.press('End');
      await page.setViewportSize({width:568,height:320});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.ok(await tracks.last().evaluate(el=>{
        const box=el.getBoundingClientRect();
        return document.activeElement===el && box.top>=4 && box.bottom<=innerHeight-4;
      }),mode+' and its focus ring must stay visible after rotation');
      assert.equal(await tracks.first().getAttribute('aria-pressed'),'true');
    }
    await chooseMode(page,'sprint');
    await page.locator('#switch-tracks').press('Enter');
    assert.equal(await page.textContent('#stage-number'),'Quick duel');
    await page.locator('#switch-tracks').press('Enter');
    assert.equal((await state()).mode,'sprint');
    assert.ok(await page.isChecked('#duel') && await page.isDisabled('#duel'));
    // Rotating while Start has focus disables it. Both a mandatory duel
    // and an optional one need a reachable way back to solo play.
    for (const mode of ['sprint','promenadeCup']) {
      const sprint=mode==='sprint';
      if (!sprint) {
        await chooseMode(page,mode);
        await page.check('#duel');
      }
      const choice=sprint ? trigger : page.locator('#duel');
      const before=await state();
      await page.locator('#race-options summary').focus();
      if (sprint) await pressPad(13);
      else await page.keyboard.press('Tab');
      assert.ok(await page.locator('#go:focus').count());
      await page.setViewportSize({width:320,height:568});
      await page.locator('#go:disabled').waitFor();
      assert.ok(await choice.evaluate((el,pad)=>{
        const box=el.getBoundingClientRect(), hint=document.querySelector('#duel-size').getBoundingClientRect();
        return el===document.activeElement && el.matches(pad ? '.pad-focus' : ':focus-visible') &&
          box.top>=7 && box.bottom<=hint.top && hint.height>0 && hint.bottom<=innerHeight;
      },sprint),mode+' must keep the focus ring and size warning visible');
      assert.equal(await choice.getAttribute('aria-describedby'),sprint ? 'mode-rule duel-size' : 'duel-size');
      await page.setViewportSize({width:568,height:320});
      await page.locator('#go:enabled').waitFor();
      assert.ok(await choice.evaluate(el=>{
        const box=el.getBoundingClientRect();
        return el===document.activeElement && box.top>=7 && box.bottom<=innerHeight-7;
      }));
      assert.equal(await choice.getAttribute('aria-describedby'),sprint ? 'mode-rule' : null);
      assert.deepEqual(await state(),before);
    }
    await page.locator('#second-driver').focus();
    await page.setViewportSize({width:320,height:568});
    await page.locator('#go:disabled').waitFor();
    assert.ok(await page.locator('#second-driver:focus').count(),'leave the second driver in focus');
    assert.deepEqual(errors,[]);
    console.log('Mode menu: nine cup illustrations, focus, duel, gamepad, keyboard, touch and large text in FR/EN passed');
  } finally {await page.close();}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [site,engine='chrome']=process.argv.slice(2);
  if (!site || !['chrome','webkit'].includes(engine)) throw new Error('Expected garage URL [chrome|webkit]');
  const browser=engine==='webkit' ? await webkit.launch() : await chromium.launch({
    ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  try {await qualifyModeMenu(browser,site);} finally {await browser.close();}
}
