import { qualifyStartup } from './qualify-startup.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Use the bundled game and real Wasm. Only the controllers, visibility changes,
// failing/slow asset responses and a final banner layout are synthetic.
const url = new URL(process.argv[2]);
url.searchParams.set('quality', 'low');
url.searchParams.set('demo', '1');
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? {executablePath: process.env.CHROME_BIN} : {channel: 'chrome'}),
  args: process.env.BROWSER_QA_SOFTWARE ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] : []
});
const page = await browser.newPage({viewport: {width: 640, height: 420}});
page.setDefaultTimeout(90000);
const errors = [];
page.on('requestfailed', request => console.warn('Request failed', request.url(), request.failure()?.errorText));
page.on('pageerror', error => errors.push(error.message));
const click = name => page.getByRole('button', {name, exact:true}).click();
const paused = () => page.getByRole('heading', {name:'En pause'}).waitFor();
const waitForResume = () => page.locator('#panel').waitFor({state:'hidden'});
const waitCamera = camera => page.waitForFunction(mode =>
  document.querySelector('#race:not([data-loading])')?.dataset.camera === mode, camera);
const cameraName = 'Vue · Changer de caméra';
async function checkCamera(mode,description,english=false) {
  const button=page.getByRole('button',{name:english ? 'View · Switch camera' : cameraName,exact:true});
  assert.equal(await button.textContent(),english ? 'View' : 'Vue');
  assert.equal(await button.getAttribute('aria-keyshortcuts'),'C');
  assert.equal(await button.getAttribute('aria-description'),description);
  if (mode==='overhead') assert.ok(await page.locator('#cockpit-guide').isHidden());
  assert.ok(await button.locator('svg .'+mode).isVisible());
  assert.ok(await button.locator('svg g:not(.'+mode+')').isHidden());
  const box=await button.boundingBox();
  assert.ok(box.width>=44 && box.height===44,'camera fits its original touch target');
}
// Both the compact View label and the longer retry must leave Pause
// inside the safe area. Check the real touch targets, including the icon.
async function checkLargeControls() {
  const initialViewport = page.viewportSize();
  const largeText = await page.addStyleTag({content:'html { font-size:32px }'});
  for (const [width,height] of [[320,568],[390,844]]) {
    await page.setViewportSize({width,height});
    for (const id of ['camera','pause']) {
      const reachable = await page.locator('#'+id).evaluate(button => {
        const box = button.getBoundingClientRect();
        const hud = button.closest('.hud').getBoundingClientRect();
        const timing = document.querySelector('#first-hud .timing').getBoundingClientRect();
        const map = document.querySelector('#minimap').getBoundingClientRect();
        const center = document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
        return box.left>=timing.right && box.right<=hud.right && box.top>=0 && box.bottom<=innerHeight &&
          (!map.width || box.bottom<=map.top) &&
          box.width>=44 && box.height>=44 && button.contains(center);
      });
      assert.ok(reachable, id+' must be reachable with 200% text at '+width);
    }
  }
  await largeText.evaluate(style => style.remove());
  await page.setViewportSize(initialViewport);
}
const pollInput = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function padPress(index,seat=1) {
  for (const pressed of [true,false]) {
    await page.evaluate(([key,down,pad])=>{window.pads[pad].buttons[key].pressed=down;},[index,pressed,seat]);
    await pollInput();
  }
}
const dashboard = '**/models/cockpits/*.glb*';
async function hold(pattern) {
  const response = Promise.withResolvers();
  await page.route(pattern, async route => {
    if (await response.promise) await route.continue();
    else await route.fulfill({status:404});
  }, {times:1});
  return {requested:page.waitForRequest(pattern), release:response.resolve};
}
// The live clock uses tenths. The crossing switches to the same hundredths
// as the podium, frozen while the other cars finish.
function watchFinish() {
  const gate = document.querySelector('#hud-gate');
  const rank = document.querySelector('#hud-rank');
  const time = document.querySelector('#hud-time');
  window.afterFinish = new Set();
  window.earlyFinish = false;
  const observer = new MutationObserver(() => {
    if (gate.textContent !== 'Arrivé') return;
    if (!document.querySelector('#signal').textContent && !document.querySelector('#panel').open) window.earlyFinish = true;
    window.afterFinish.add(rank.textContent + ' ' + time.textContent);
  });
  for (const node of [gate,rank,time]) observer.observe(node, {childList:true,characterData:true,subtree:true});
}

// Exercise the observer in isolation, independently of the renderer's frame rate.
async function checkFinishObserver() {
  const fixture = await browser.newPage();
  try {
    await fixture.setContent('<span id="hud-gate">Arrivée</span><b id="hud-rank">1ᵉʳ</b>' +
      '<time id="hud-time">0:36.2</time><span id="signal"></span><dialog id="panel"></dialog>');
    await fixture.evaluate(watchFinish);
    await fixture.locator('#hud-gate').evaluate(el => { el.textContent = 'Arrivé'; });
    assert.ok(await fixture.evaluate(() => window.earlyFinish), 'finish within one clock tick');
    await fixture.locator('#hud-rank').evaluate(el => { el.textContent = '2ᵉ'; });
    await fixture.locator('#hud-time').evaluate(el => { el.textContent = '0:36.3'; });
    assert.deepEqual(await fixture.evaluate(() => [...window.afterFinish]), ['1ᵉʳ 0:36.2','2ᵉ 0:36.2','2ᵉ 0:36.3']);
  } finally { await fixture.close(); }
}
try {
  await qualifyStartup(browser, url);
  await checkFinishObserver();
  await page.addInitScript(() => {
    window.pads = [0,1].map(index => ({
      id:'DualSense', index, connected:true, axes:[0], buttons:Array.from({length:16}, () => ({pressed:false}))
    }));
    Object.defineProperty(navigator, 'getGamepads', {value: () => window.pads});
  });
  await page.route('**/art/medals/*.webp*',route=>route.fulfill({status:404}));
  await page.route('**/art/vehicles/lola.webp*',route=>route.fulfill({status:404}));
  await page.goto(url.href);
  await page.locator('#sound').uncheck();
  await page.locator('#mode').click();
  await page.locator('[data-mode=cups]').click();
  const house=page.locator('[data-mode=houseCup]');
  const nextPlan=await house.locator('[data-order="2"] svg path').getAttribute('d');
  assert.ok(nextPlan);
  await house.click();
  const lola = await hold('**/models/cars/lola.glb*');
  const first = await hold('**/models/tracks/breakfast.glb*');
  await click('Prendre le départ');
  await Promise.all([first.requested,lola.requested]);
  try {
    await page.keyboard.press('Escape');
    await paused();
    assert.ok(await page.getByRole('button',{name:'Changer de vue'}).isHidden());
    const loading=page.getByRole('dialog',{name:'En pause'});
    const meter=loading.getByRole('progressbar',{name:'Préparation du circuit…'});
    await meter.waitFor();
    assert.equal(await loading.getAttribute('aria-describedby'),'pause-load-title');
    assert.equal(await loading.locator('#pause-load-title').textContent(),await page.locator('#intro-name').textContent());
    const pending=steps=>page.waitForFunction(left=>{
      const p=document.querySelector('#pause-load-progress');
      const grid=document.getElementById('grid-progress');
      return p && p.value===p.max-left && p.max===grid.max && p.value===grid.value &&
        document.querySelector('#pause-load span').textContent===p.value+' / '+p.max;
    },steps);
    await pending(3);
    // The entry animation briefly scales a 44px button below its final size.
    await loading.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));
    const large=await page.addStyleTag({content:'html {font-size:200%}'});
    for (const [width,height] of [[560,320],[320,480]]) {
      await page.setViewportSize({width,height});
      assert.ok(await loading.evaluate((el,narrow)=>{
        const gauge=el.querySelector('progress').getBoundingClientRect();
        const [resume,exit]=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
        return el.scrollWidth===el.clientWidth && gauge.height>0 && gauge.top>=0 &&
          (!narrow || exit.top>=resume.bottom) &&
          [resume,exit].every(b=>b.top>=gauge.bottom && b.bottom<=innerHeight && b.height>=44);
      },width===320));
    }
    await large.evaluate(el=>el.remove());
    await page.setViewportSize({width:640,height:420});
    lola.release(true);
    await pending(2);
    assert.ok(await loading.getByRole('button',{name:'Reprendre'}).evaluate(b=>b===document.activeElement));
    assert.ok(await page.getByRole('button',{name:'Retour au garage'}).isVisible());
    await click('Reprendre');
    assert.ok(await page.locator('#pause:focus').isVisible());
    assert.ok(await page.locator('#race[data-loading]').isVisible());
    await padPress(9,0);
    await paused();
    await page.getByRole('button',{name:'Retour au garage'}).focus();
  } finally {
    lola.release(true);
    first.release(true);
  }
  await waitCamera('overhead');
  await page.locator('#pause-guidance').waitFor();
  assert.equal(await page.locator('#pause-load').count(),0);
  assert.equal(await page.locator('#panel-actions :focus').textContent(),'Retour au garage');
  assert.ok(await page.getByRole('button',{name:'Changer de vue'}).isVisible());
  await click('Reprendre');
  await checkCamera('overhead','Vue aérienne');

  // Both controllers have the same model name. Lose the active slot while
  // another controller is holding Menu. Only a fresh, neutral press can resume.
  await page.evaluate(() => { window.pads[0].buttons[9].pressed = true; });
  await paused();
  await page.evaluate(() => { window.pads[0].buttons[9].pressed = false; });
  await pollInput();
  await click('Reprendre');
  await page.evaluate(() => { window.pads[0] = null; window.pads[1].buttons[9].pressed = true; });
  await paused();
  await page.getByText(/Manette déconnectée/).waitFor();
  const clock = await page.locator('#hud-time').textContent();
  await page.evaluate(() => { window.pads[1].buttons[9].pressed = false; window.pads[1].axes[0] = .8; });
  await pollInput();
  await page.evaluate(() => { window.pads[1].buttons[9].pressed = true; });
  await pollInput();
  assert.equal(await page.locator('#hud-time').textContent(),clock);
  assert.ok(await page.locator('#panel').isVisible());
  await page.evaluate(() => { window.pads[1].buttons[9].pressed = false; window.pads[1].axes[0] = 0; });
  await pollInput();
  await page.evaluate(() => { window.pads[1].buttons[9].pressed = true; });
  await waitForResume();
  await page.evaluate(() => { window.pads[1].buttons[9].pressed = false; });
  console.log('Active controller lost and explicitly reassigned');

  // Lola wins the first round with seed 42. Check the actual HUD while
  // the other cars finish, including when a 404 occurs on the last lap.
  await page.evaluate(watchFinish);
  await page.waitForFunction(() => document.querySelector('#hud-lap').textContent === 'Tour 3/3',
    null, {timeout:process.env.BROWSER_QA_SOFTWARE ? 540000 : 240000});
  const failed = await hold(dashboard);
  await click(cameraName);
  await failed.requested;
  assert.equal(await page.locator('#race').getAttribute('data-camera'), 'overhead');
  await checkCamera('overhead','Vue aérienne');
  failed.release(false);
  await page.getByText('Réessayer', {exact:true}).waitFor();
  assert.ok(await page.locator('#camera svg').isHidden());
  assert.equal(await page.locator('#camera').getAttribute('aria-description'),'Vue aérienne · Vue pilote indisponible. Réessayer.');
  const initialViewport = page.viewportSize();
  await checkLargeControls();
  // A cached 404 can reject the next attempt before another frame sees
  // the pending load. Exercise that race without relying on network speed.
  const rejected=await page.evaluate(async()=>{
    const request=window.fetch;
    let failed=false;
    try {
      window.fetch=(file,options)=>{
        if (!String(file.url ?? file).includes('/cockpits/')) return request(file,options);
        failed=true;
        return Promise.resolve(new Response(null,{status:404}));
      };
      document.querySelector('#camera').click();
      await new Promise(requestAnimationFrame);
      return failed;
    } finally { window.fetch=request; }
  });
  assert.ok(rejected);
  await click('Réessayer');
  assert.equal(await page.inputValue('#view'),'cockpit','one click retries after both failures');
  await waitCamera('cockpit');
  await checkCamera('cockpit','Vue pilote');
  await checkLargeControls();
  assert.equal(await page.locator('#camera').getAttribute('title'),null);
  // Restoring the cockpit also restores the single row of controls.
  await page.setViewportSize({width:320,height:480});
  await page.locator('#minimap').waitFor({state:'visible'});
  assert.ok(await page.evaluate(() => {
    const box = id => document.getElementById(id).getBoundingClientRect();
    return box('camera').top===box('pause').top && box('pause').bottom<=box('minimap').top;
  }), 'camera and pause clear the minimap after retry');
  await page.setViewportSize(initialViewport);
  // The cockpit is now cached. The HUD must switch on the next race frame,
  // even when its normal update interval (75 ms) has not elapsed.
  const modes = await page.evaluate(async () => {
    const samples = [];
    for (let i = 0; i < 3; i++) {
      document.querySelector('#camera').click();
      await new Promise(requestAnimationFrame);
      samples.push([document.querySelector('#race').dataset.camera,document.querySelector('#camera').getAttribute('aria-description')]);
    }
    return samples;
  });
  assert.deepEqual(modes, [['overhead','Vue aérienne'], ['cockpit','Vue pilote'], ['overhead','Vue aérienne']]);
  console.log('Cockpit failure, fallback, retry and first-frame HUD passed');

  // Reduced motion keeps the full finish path accessible without autoplay.
  await page.emulateMedia({reducedMotion:'reduce'});
  const advance = page.getByRole('button',{name:'Manche suivante'});
  await advance.waitFor({timeout:process.env.BROWSER_QA_SOFTWARE ? 540000 : 240000});
  assert.equal(await page.locator('.cup-title use').getAttribute('href'),'#event-houseCup');
  assert.equal(await page.locator('.cup-title small').textContent(),'Manche 1/3');
  assert.deepEqual(await page.locator('.cup-stages i').evaluateAll(marks=>
    marks.map(mark=>mark.classList.contains('done'))),[true,false,false]);
  const stamp=advance.locator('.next-course svg');
  assert.ok(await stamp.isVisible());
  assert.equal(await stamp.locator('path').getAttribute('d'),nextPlan);
  assert.equal(await advance.locator('strong').textContent(),'Dodo Rodéo');
  assert.match(await advance.locator('img').getAttribute('src'),/unicorn-bedroom\.webp/);
  assert.ok(await page.evaluate(() => window.earlyFinish), 'No official result before the AI grace period ended');
  const places = await page.evaluate(() => [...window.afterFinish]);
  assert.equal(places.length, 1, JSON.stringify(places));
  const winner = page.locator('.race-podium li:first-child');
  await page.locator('.victory-lane img[src^="data:image/png"]').evaluate(img=>img.decode());
  assert.equal(await winner.locator('strong').textContent(), 'Lola Pop');
  const official = await winner.locator('.podium-time').textContent();
  assert.match(official, /^0:(\d{2})\.(\d{2})$/);
  assert.equal(places[0], '1ᵉʳ ' + official);
  assert.equal(await page.locator('#first-hud .gate-reading').textContent(),
    'arrivé en ' + official.slice(2).replace('.', ',') + ' secondes');
  assert.equal(await page.locator('#hud-time').getAttribute('aria-hidden'),'true');
  assert.ok(await page.locator('#first-hud .boost-meter').isHidden());
  console.log('Official rank and clock unchanged until the podium', places[0]);
  const summary = page.getByText('Revoir mon arrivée',{exact:true});
  // At this size the old solo panel showed only one complete podium row.
  // The replay and the two fixed buttons used to form a loop on the pad.
  const viewport=page.viewportSize();
  await page.setViewportSize({width:560,height:320});
  await page.evaluate(()=>document.fonts.ready);
  const podium=page.locator('.race-podium');
  const standings=page.getByRole('list',{name:'Classement général'});
  // A DNF earns no medal. The other rows retain the number of the actual
  // finishing place, including when the browser removes gradients.
  const rows=podium.locator('li');
  const medals=['breakfast-gold','silver','bronze'];
  const labels=['Médaille d’or','Médaille d’argent','Médaille de bronze'];
  for (const [i,time] of (await rows.locator('.podium-time').allTextContents()).entries()) {
    const row=rows.nth(i), prize=row.locator('.podium-prize');
    if (i>=3 || time==='Abandon') {
      assert.equal(await row.getAttribute('data-medal'),null);
      assert.equal(await prize.getAttribute('data-place'),time==='Abandon'?'—':'4ᵉ');
      continue;
    }
    assert.equal(await row.getAttribute('data-medal'),medals[i]);
    await row.getByRole('img',{name:labels[i],exact:true}).and(prize).waitFor();
    assert.equal(await prize.getAttribute('data-place'),String(i+1));
    assert.equal(await prize.locator('img').count(),0);
  }
  assert.equal(await winner.getAttribute('aria-label'),
    'Lola Pop, Position 1, Médaille d’or, arrivé en '+official.slice(2).replace('.',',')+' secondes');
  await page.emulateMedia({forcedColors:'active'});
  assert.ok(await podium.locator('[data-medal] .podium-prize').evaluateAll(prizes=>prizes.length>0 && prizes.every(el=>{
    const style=getComputedStyle(el), box=el.getBoundingClientRect();
    return getComputedStyle(el,'::before').content===JSON.stringify(el.dataset.place) &&
      style.color!==style.backgroundColor && style.borderStyle==='solid' &&
      box.width>=35 && box.width===box.height && el.scrollWidth<=el.clientWidth;
  })));
  await page.emulateMedia({forcedColors:'none'});
  assert.equal(await podium.evaluate(list=>{
    const panel=list.parentElement.getBoundingClientRect();
    const winner=list.previousElementSibling.getBoundingClientRect();
    return [...list.children].filter(row=>{
      const box=row.getBoundingClientRect();
      return box.top>=panel.top-1 && box.bottom<=panel.bottom+1 && box.left>=winner.right && box.right<=panel.right+1;
    }).length;
  }),4);
  // Opening a dialog deliberately consumes the first pad sample, lest
  // a button held across the finish activate it. Layout and fonts can
  // finish before that frame. Let the menu see neutral before pressing.
  await pollInput();
  assert.ok(await advance.evaluate(el=>el===document.activeElement));
  await padPress(12);
  assert.ok(await summary.evaluate(el=>el===document.activeElement));
  await padPress(12);
  assert.ok(await standings.evaluate(list=>{
    const body=list.parentElement.getBoundingClientRect(), box=list.getBoundingClientRect();
    return list.matches('.pad-focus:focus') && box.top>=body.top-1 && box.bottom<=body.bottom+1;
  }));
  await padPress(12);
  assert.ok(await podium.evaluate(el=>el.matches('.pad-focus:focus')));
  await page.keyboard.press('Tab');
  assert.ok(await standings.evaluate(el=>el===document.activeElement));
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
  await padPress(12);
  const clipped=()=>podium.evaluate(list=>list.parentElement.getBoundingClientRect().top-list.getBoundingClientRect().top>1);
  assert.ok(await clipped());
  for (let n=0;n<8 && await clipped();n++) await padPress(12);
  assert.ok(await podium.evaluate(el=>el.matches('.pad-focus:focus')));
  assert.equal(await clipped(),false);
  // At double text size, two long button labels must not squeeze the
  // results to zero height or push the way back to the garage off screen.
  async function checkCupSize() {
    for (const [width,height,final=false] of [
      [480,320],[320,480],[320,568],[430,568],[320,320],[390,360],[414,340],[568,320],[660,320],
      [421,541,true],[320,701,true]
    ]) {
      await page.setViewportSize({width,height});
      assert.ok(await page.evaluate(final=>{
        const body=document.querySelector('#panel-body');
        const panel=document.querySelector('#panel');
        // Measure a final with a long name and the width of the painted crew.
        // Restore the actual title and next round before the game sees input.
        const title=panel.querySelector('.cup-title'), ticket=panel.querySelector('.next-course');
        const banner=title.cloneNode(true), replay=document.createTextNode('Rejouer');
        if (final) {
          const winner=document.createElement('span'), crew=document.createElement('span');
          winner.textContent='Joueur 2 · Prune Panique remporte la coupe\u00a0!';
          crew.className='crew-badge';
          banner.classList.add('cup-victory');
          banner.querySelector('strong').append(winner);
          banner.querySelector('small').replaceWith(crew);
          title.replaceWith(banner);
          ticket.replaceWith(replay);
        }
        const fits=panel.scrollHeight<=panel.clientHeight+1 && panel.scrollWidth<=panel.clientWidth+1 &&
          body.clientHeight>=80 && body.scrollWidth<=body.clientWidth+1 &&
          [...document.querySelectorAll('#panel-actions button')].every(button=>{
            const r=button.getBoundingClientRect();
            return r.height>=44 && r.top>=0 && r.bottom<=innerHeight &&
              r.left>=0 && r.right<=innerWidth && button.scrollWidth<=button.clientWidth+1;
          });
        if (final) {
          banner.replaceWith(title);
          replay.replaceWith(ticket);
        }
        return fits;
      },final), 'Cup podium at '+width+'×'+height);
    }
  }
  await checkCupSize();
  // Align the last score with the viewport edge. Down must reveal the
  // save notice before focus moves to the replay.
  await standings.focus();
  await standings.evaluate(list=>list.scrollIntoView({block:'end'}));
  await padPress(13);
  assert.ok(await standings.evaluate(list=>{
    const note=list.nextElementSibling;
    return list.matches('.pad-focus:focus') && note.textContent.includes('aucun résultat enregistré') &&
      note.getBoundingClientRect().bottom<=list.parentElement.getBoundingClientRect().bottom+1;
  }),'read the status after the last score at double text size');
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.setViewportSize(viewport);
  console.log('Solo podium, overall standings and gamepad scrolling at 200% passed');
  const card=page.locator('.gp-replay .gp-solo');
  assert.equal(await card.count(),0,'no extra portrait until opening the replay');
  await summary.click();
  const seek = page.getByRole('slider',{name:'Position dans l’extrait'});
  await seek.waitFor();
  const last = Number(await seek.getAttribute('max'));
  assert.ok(last >= 2 && last < 95);
  await page.waitForFunction(()=>{
    const range=document.querySelector('.gp-transport input');
    return range?.hasAttribute('aria-valuetext') && range.valueAsNumber===Number(range.max);
  });
  assert.ok(await seek.evaluate(el=>el===document.activeElement));
  assert.equal(await card.locator('.gp-driver').textContent(),'Lola Pop');
  assert.equal(await card.locator('strong').textContent(),official);
  assert.ok(await card.locator('.crew-badge canvas').isVisible());
  assert.match(await card.getAttribute('aria-label'),/Lola Pop, arrivé en/);
  const portraitNode=await card.elementHandle();
  const playback=page.locator('.gp-transport button');
  const driverFits=()=>card.evaluate(el=>{
    const area=el.closest('#panel-body').getBoundingClientRect();
    return [el,el.querySelector('.gp-driver'),el.querySelector('strong')].every(part=>{
      const r=part.getBoundingClientRect();
      return r.width>0 && r.height>0 && r.top>=area.top-1 && r.bottom<=area.bottom+1;
    });
  });
  const replayFits=()=>seek.evaluate(input=>{
    const body=input.closest('#panel-body'), area=body.getBoundingClientRect();
    const map=body.querySelector('.gp-replay canvas[role=img]');
    const rail=input.closest('.gp-transport');
    return input===document.activeElement && body.scrollWidth<=body.clientWidth+1 && [map,rail].every(el=>{
      const r=el.getBoundingClientRect();
      return r.height>0 && r.top>=area.top-1 && r.bottom<=area.bottom+1;
    });
  });
  for (const [width,height,size,showButton=false] of [
    [560,320,100],[760,541,100],[680,541,100],[680,541,200,true],[390,601,200],[320,541,200],
    [560,320,200,true],[320,568,200],[390,360,200],[320,320,200],[320,721,200,true]
  ]) {
    await page.keyboard.press('Escape');
    await seek.waitFor({state:'hidden'});
    assert.ok(await summary.evaluate(el=>el.matches(':focus') && el.closest('dialog[open]')!==null),
      'Escape closes only the replay and returns focus to its summary');
    await page.setViewportSize({width,height});
    await page.evaluate(size=>{document.documentElement.style.fontSize=size+'%';},size);
    if (width===680) {
      // The cup title and next-course label take more room than the
      // championship actions just above the short-screen breakpoint.
      await summary.focus();
      await padPress(0);
    } else await summary.press('Enter');
    await page.waitForFunction(()=>document.activeElement===document.querySelector('.gp-replay input'));
    if (showButton) {
      await page.emulateMedia({reducedMotion:'no-preference'});
      await playback.waitFor({state:'visible'});
      assert.equal(await playback.textContent(),'Relire l’extrait');
      await playback.focus();
      await padPress(12);
      assert.ok(await seek.evaluate(el=>el.matches('.pad-focus:focus')));
    }
    assert.ok(await replayFits(),'map, slider and clock at '+width+' × '+height+' and '+size+'%');
    if ((width===320 && height===541) || (width===560 && height===320)) {
      assert.ok(await driverFits(),'driver and official time above the controls at '+width+' × '+height+' and '+size+'%');
    }
    if (showButton) {
      await page.emulateMedia({reducedMotion:'reduce'});
      await playback.waitFor({state:'hidden'});
    }
  }
  assert.ok(await portraitNode.evaluate(el=>el.isConnected),'reuse the painted car');
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.setViewportSize(viewport);
  assert.ok(await playback.isHidden());
  await seek.press('Home');
  await seek.press('ArrowRight');
  await pollInput();
  assert.equal(await seek.inputValue(),'1');
  assert.equal(await card.locator('strong').textContent(),official,'scrubbing keeps the finish time');
  assert.match(await seek.getAttribute('aria-valuetext'),
    /^\d,\d{2} secondes? sur \d,\d{2} secondes?(?: · Frein)?(?: · Turbo)?(?: · (?:Saut|Atterrissage))?$/);
  // A rotation or a text-size change does not fire focus a second time.
  // Keep the same frame visible without closing the replay or seeking again.
  for (const [width,height,size] of [[560,320,100],[320,560,100],[320,560,200],[560,320,200]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(size=>{document.documentElement.style.fontSize=size+'%';},size);
    await pollInput();
    assert.ok(await replayFits(),'open replay after resize to '+width+' × '+height+' at '+size+'%');
    assert.ok(await driverFits(),'driver and finish time after rotation to '+width+' × '+height+' at '+size+'%');
    assert.equal(await seek.inputValue(),'1');
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.setViewportSize(viewport);
  await seek.press('End');
  assert.equal(Number(await seek.inputValue()),last);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await playback.waitFor({state:'visible'});
  assert.equal(await playback.textContent(),'Relire l’extrait');
  await page.emulateMedia({reducedMotion:'reduce'});
  await playback.waitFor({state:'hidden'});
  assert.ok(await seek.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Escape');
  await seek.waitFor({state:'hidden'});
  assert.ok(await summary.evaluate(el=>el===document.activeElement));
  assert.ok(await advance.isVisible());
  await page.emulateMedia({reducedMotion:'no-preference'});
  await summary.click();
  await page.locator('.gp-transport').getByRole('button',{name:'Pause',exact:true}).waitFor();
  await page.waitForFunction(()=>{
    const range=document.querySelector('.gp-transport input');
    return range.valueAsNumber>0 && range.valueAsNumber<Number(range.max);
  });
  // The OS preference can change without closing the replay. Freeze in
  // place and leave the slider usable. Turning motion back on is opt-in.
  await page.keyboard.press('Tab');
  assert.ok(await playback.evaluate(el=>el===document.activeElement));
  await page.emulateMedia({reducedMotion:'reduce'});
  await playback.waitFor({state:'hidden'});
  await pollInput();
  assert.ok(await seek.evaluate(el=>el===document.activeElement));
  const frozen=await seek.inputValue();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await playback.waitFor({state:'visible'});
  assert.equal(await seek.inputValue(),frozen);
  assert.notEqual(await playback.textContent(),'Pause');
  await playback.click();
  await seek.press('End');
  await seek.press('Home');
  await pollInput();
  assert.equal(await seek.inputValue(),'0');
  // While paused there is no animation frame to recover controller focus.
  await padPress(13);
  assert.ok(await playback.evaluate(el=>el.matches('.pad-focus:focus')));
  await page.emulateMedia({reducedMotion:'reduce'});
  await playback.waitFor({state:'hidden'});
  assert.ok(await seek.evaluate(el=>el.matches('.pad-focus:focus')));
  await padPress(15);
  assert.equal(await seek.inputValue(),'1');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await playback.waitFor({state:'visible'});
  assert.equal(await seek.inputValue(),'1');
  assert.equal(await playback.textContent(),'Reprendre');
  await summary.click();
  console.log('Static finish path, keyboard seeking and playback interruption passed');
  const disconnectAtPodium = process.env.DISCONNECT_AT_PODIUM === '1';
  if (disconnectAtPodium) {
    await advance.focus();
    await page.evaluate(() => {
      window.pads[0] = {...window.pads[1],index:0};
      window.pads[1] = null;
    });
    await pollInput();
    const reconnect=page.locator('#podium-pad');
    assert.match(await reconnect.innerText(),/J1.*Manette déconnectée.*Options ou Menu/s);
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    await checkCupSize();
    await page.evaluate(()=>{document.documentElement.style.fontSize='';});
    await page.setViewportSize(viewport);
    await padPress(12,0);
    assert.ok(await advance.evaluate(el=>el===document.activeElement));
    await padPress(9,0);
    assert.ok(await reconnect.isHidden());
    assert.ok(await advance.evaluate(el=>el===document.activeElement));
    await padPress(12,0);
    assert.ok(await summary.evaluate(el=>el.matches('.pad-focus:focus')));
    await page.evaluate(() => { window.pads[0] = null; });
    await pollInput();
    assert.ok(await advance.isVisible());
  }
  const next = await hold('**/models/tracks/unicorn-bedroom.glb*');
  await advance.click();
  await next.requested;
  // The garage still has the first room selected. A slow second grid
  // should show the actual next circuit and no clock from the last race.
  const grid = page.locator('#grid-intro');
  assert.ok(await grid.isVisible());
  // The model of the second room is still in flight. Other models and
  // decals can finish, but neither the track nor assembly may be counted.
  const gauge=grid.getByRole('progressbar',{name:'Préparation du circuit…'});
  assert.ok(await gauge.isVisible());
  await page.waitForFunction(()=>{
    const bar=document.getElementById('grid-progress');
    return bar.value===bar.max-2;
  });
  assert.ok(await gauge.evaluate(bar=>{
    const box=bar.getBoundingClientRect();
    return bar.value>0 && box.top>=document.getElementById('signal').getBoundingClientRect().bottom &&
      box.bottom<=innerHeight && box.left>=0 && box.right<=innerWidth;
  }));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.ok(await gauge.evaluate(bar=>bar.value===bar.max-2),'No timer advances a stalled load');
  const announcement = page.locator('#grid-status');
  assert.equal(await announcement.getAttribute('role'),'status');
  assert.equal(await page.locator('#intro-class').textContent(),'Manche 2/3');
  assert.equal(await announcement.textContent(),'Dodo Rodéo, Manche 2/3, '+await page.locator('#intro-crew span').textContent());
  assert.equal(await page.locator('#intro-name').textContent(),'Dodo Rodéo');
  assert.match(await page.locator('#intro-art img').getAttribute('src'),/unicorn-bedroom\.webp/);
  assert.equal(await page.locator('#intro-crew span').count(),1);
  assert.equal(await page.locator('#intro-crew small').textContent(),'La Popcornette');
  assert.ok(await page.locator('#intro-crew canvas').isVisible());
  assert.ok(await page.locator('#hud-time').isHidden());
  assert.ok(await page.locator('#pause').isVisible());
  if (!disconnectAtPodium) await page.evaluate(() => {
    for (const hidden of [true,false]) {
      Object.defineProperty(document, 'hidden', {configurable:true, value:hidden});
      document.dispatchEvent(new Event('visibilitychange'));
    }
    delete document.hidden;
  });
  next.release(true);
  await grid.waitFor({state:'hidden'});
  await paused();
  assert.ok(await grid.isHidden());
  assert.equal(await page.locator('#grid-progress').evaluate(bar=>bar.value),0);
  assert.equal(await announcement.textContent(),'');
  assert.ok(await page.locator('#hud-time').isVisible());
  assert.equal(await page.locator('#hud-time').getAttribute('aria-hidden'),null);
  assert.ok(await page.locator('#first-hud .boost-meter').isVisible());
  if (disconnectAtPodium) await page.getByText(/Manette déconnectée/).waitFor();
  await page.waitForTimeout(650);
  assert.equal(await page.locator('#signal').textContent(),'3');
  if (disconnectAtPodium) {
    // The next grid cannot resume with J1 unassigned. Pick the fallback
    // explicitly, just as a player without a spare controller would.
    assert.ok(await page.getByRole('button',{name:'Reprendre',exact:true}).isHidden());
    await click('J1 · Utiliser le clavier ou le tactile');
  } else await click('Reprendre');
  await waitForResume();
  await page.waitForFunction(() => document.querySelector('#hud-time').textContent !== '0:00.0');
  console.log(disconnectAtPodium ? 'Losing a pad on the podium preserved the next countdown'
    : 'Interruption during the second track load preserved the countdown');

  const stale = await hold(dashboard);
  await click(cameraName);
  await stale.requested;
  await click('Pause');
  await click('Retour au garage');
  await page.click('#race-options summary');
  await page.locator('#view').selectOption('overhead');
  await page.locator('#language').click();
  await click('Start race');
  await waitCamera('overhead');
  const missing = page.waitForResponse(r => r.url().includes('/cockpits/') && r.status() === 404);
  stale.release(false);
  await missing;
  await page.waitForFunction(() => document.querySelector('#hud-time').textContent !== '0:00.0');
  assert.ok(await page.locator('#race').isVisible());
  await checkCamera('overhead','Overhead view',true);
  await checkLargeControls();
  await page.keyboard.press('KeyC');
  await waitCamera('cockpit');
  await checkCamera('cockpit','Cockpit view',true);
  await checkLargeControls();
  // Check the guide in actual race layouts. A low-resolution 3D canvas
  // must not change its size, cover the turbo meter or double the live cue.
  const sign=page.locator('#cockpit-guide');
  await sign.waitFor();
  assert.equal(await sign.getAttribute('aria-hidden'),'true');
  for(const [width,height,compact=false] of [
    [568,320],[320,480,true],[360,540,true],[320,568,true],[390,844,true],[480,320],[640,360],[1024,768],[844,390]
  ]) {
    await page.setViewportSize({width,height});
    const hits=await sign.evaluate((el,narrow)=>{
      const box=el.getBoundingClientRect();
      const overlaps=selector=>{
        const other=document.querySelector(selector).getBoundingClientRect();
        return box.right>other.left && box.left<other.right && box.bottom>other.top && box.top<other.bottom;
      };
      const turbo=document.querySelector('#first-hud .boost-meter').getBoundingClientRect();
      if (narrow ? box.width<112 || box.width!==turbo.width : box.width!==172) return ['guide width'];
      if (box.height<36 || box.left<0 || box.right>innerWidth || box.bottom>innerHeight ||
          el.scrollWidth>el.clientWidth || turbo.width<=0) return ['guide'];
      // Protect the full width of an outdoor numeral seen head-on at
      // 4.20 units. Even one overlap can hide it behind the 2D guide.
      const halfSign=innerHeight*(.55*160/128)/2 / (2*(4.20-.04)*Math.tan(36*Math.PI/180));
      if (Math.max(turbo.right,box.right)>innerWidth/2-halfSign) return ['arch number'];
      if (narrow) {
        // The English finish plate spans twice the width of a numeral.
        // In portrait all three instruments must clear the road ahead.
        const map=document.querySelector('#minimap').getBoundingClientRect();
        for (const dial of [map,box,turbo]) {
          if (dial.top<innerHeight/2 || dial.bottom>innerHeight || dial.left<0 ||
              dial.right>innerWidth || !dial.width) return ['portrait finish'];
        }
        if (map.left<turbo.right) return ['map & turbo'];
      }
      return ['#first-hud .timing','#first-hud .boost-meter','#minimap','.race-actions'].filter(overlaps);
    },compact);
    assert.deepEqual(hits,[], 'cockpit guide at '+width);
  }
  // Read all three cues in one frame, after the first real crossing.
  const second=await page.waitForFunction(()=>{
    const sign=document.querySelector('#cockpit-guide[data-gate="2"]:not([hidden])');
    const label=document.querySelector('#first-hud .next-gate[data-step=route]');
    if (!sign || !label) return;
    const fill=node=>getComputedStyle(node).backgroundColor;
    return [label.querySelector('.gate-text').textContent,document.querySelector('#minimap').getAttribute('aria-label'),
      fill(label.querySelector('.gate-number')),fill(sign.querySelector('b'))];
  });
  assert.deepEqual(await second.jsonValue(),['Gate 2','Minimap · Gate 2','rgb(0, 220, 236)','rgb(0, 220, 236)']);
  assert.deepEqual(errors,[]);
  console.log('An old dashboard failure cannot abort a new race, cockpit and minimap match Gate 2');
} catch (error) {
  console.error('Page errors', errors, 'visible game text', await page.locator('body').innerText());
  throw error;
} finally {
  await browser.close();
}
