import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,webkit} from 'playwright';
import {progressBook} from '../src/progress-book.js';
import {garagePad,holdPad} from './garage-pad.mjs';

// The CI pass compares two real cars. Add --all for the full roster, second
// seat and failed or delayed downloads. --webkit runs either pass in WebKit.
const [site,output]=process.argv.slice(2).filter(arg=>!arg.startsWith('--'));
if(!site) throw new Error('Usage: node web/scripts/qualify-showroom.mjs URL [output] [--all] [--webkit]');
const all=process.argv.includes('--all');
const url=new URL(site);
url.searchParams.set('quality','low');
url.searchParams.set('lang','fr');
url.searchParams.delete('demo');
const browser=process.argv.includes('--webkit') ? await webkit.launch() : await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:process.env.BROWSER_QA_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]
});
const page=await browser.newPage({viewport:{width:1024,height:720},reducedMotion:'reduce',hasTouch:true});
page.setDefaultTimeout(60000);
const errors=[],models=[];
let revision,screen;
page.on('pageerror',error=>errors.push(error.message));
page.on('request',request=>{
  const {pathname,searchParams}=new URL(request.url());
  if(pathname.includes('/runtime/race.wasm')) revision=searchParams.get('v');
  if(pathname.endsWith('.glb')) models.push([pathname,searchParams.get('v')]);
});
const gallery=page.locator('.crew-gallery');
const pick=id=>gallery.locator('.crew-pick[data-id="'+id+'"]');
const toggle=gallery.locator('.crew-toggle');
const canvas=gallery.locator('canvas.crew-model');
const photo=gallery.locator('.crew-photo');
const status=gallery.getByRole('status');
const firstKit=all?'raid':'classic';

const home=gallery.getByRole('button',{name:'Revenir à l’angle initial'});
const closeUp=gallery.getByRole('button',{name:'Gros plan',exact:true});
const resolution=()=>canvas.evaluate(node=>[node.width,node.height]);
async function ready(id,kit=firstKit,angle=0,near=false) {
  await gallery.locator('canvas.crew-model[role=img][data-driver="'+id+'"][data-kit="'+kit+'"]').waitFor();
  await gallery.locator('canvas[data-framing="'+(near?'crew':'car')+'"][data-angle="'+angle+'"]').waitFor();
  assert.equal(await closeUp.getAttribute('aria-pressed'),String(near));
  assert.equal(await pick(id).getAttribute('aria-pressed'),'true');
  assert.ok(await canvas.evaluate((model,screen)=>model===screen,screen),'The gallery must reuse the race canvas');
  assert.ok(await canvas.getAttribute('aria-label'));
  assert.ok(await photo.isHidden());
  const side=near ? (angle===45?'Trois quarts avant droit':'Vue de face')
    : (angle===45?'Profil droit':'Trois quarts avant droit');
  const view=side+' · '+angle+'°';
  assert.equal(await status.textContent(),(kit==='raid'?'Raid':'Série')+' · '+view);
  assert.ok((await canvas.getAttribute('aria-description')).endsWith(view));
  assert.equal(await home.getAttribute('aria-description'),await status.textContent());
}

// Sample the actual composited frame, including on WebGL implementations
// that discard the drawing buffer as soon as a frame has been presented.
const pennants=new Map();
async function sample(name,element=canvas) {
  const png=await element.screenshot({path:output&&name?join(output,'showroom-'+name+'.png'):undefined});
  const {pixels,pin}=await page.evaluate(async data=>{
    const image=new Image();
    image.src='data:image/png;base64,'+data;
    await image.decode();
    const c=document.createElement('canvas');
    c.width=48;c.height=36;
    // Use the same software resampling for both reads. Chromium can
    // change its scaling filter between identical screenshots otherwise.
    const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,image.width*.15,image.height*.15,image.width*.7,image.height*.7,0,0,48,36);
    const rgb=ctx.getImageData(0,0,48,36).data;
    const result=[];
    for(let i=0;i<rgb.length;i+=4) result.push((rgb[i]>>4)*256+(rgb[i+1]>>4)*16+(rgb[i+2]>>4));
    // At the starting angle, only the painted backdrop occupies this
    // corner. Sample it separately so the car comparison still uses
    // the central crop, without the team pennant or the controls.
    ctx.drawImage(image,22*image.width/512,10*image.height/384,48*image.width/512,42*image.height/384,0,0,16,14);
    const pin=Array.from(ctx.getImageData(0,0,16,14).data);
    return {pixels:result,pin};
  },png.toString('base64'));
  if(name) pennants.set(name,pin);
  assert.ok(new Set(pixels).size>=30,'Blank or uniform frame');
  return pixels;
}
const changed=(a,b)=>a.filter((pixel,i)=>pixel!==b[i]).length;
async function close(seat=1) {
  await page.keyboard.press('Escape');
  await page.locator('#panel').waitFor({state:'hidden'});
  await canvas.waitFor({state:'detached'});
  assert.ok(await screen.evaluate(node=>node.matches('#race #screen') && node.getAttribute('aria-label')==='Circuit 3D'),
    'Missing canvas or stale driver label');
  assert.ok(await screen.evaluate(node=>!node.hasAttribute('aria-keyshortcuts') && !node.hasAttribute('aria-description')));
  assert.equal(await screen.evaluate(node=>node.hasAttribute('data-framing')),false);
  assert.ok(await page.locator('#crew-'+seat).evaluate(node=>node===document.activeElement),'Restore the opener');
}

// Hold the crew file while a newer selection or the race takes ownership.
async function whileLoading(id,action) {
  const pattern='**/studio/'+id+'.glb*';
  const {promise,resolve}=Promise.withResolvers();
  await page.route(pattern,async route=>{await promise;await route.continue();},{times:1});
  try {
    await Promise.all([page.waitForRequest(pattern),toggle.click()]);
    assert.ok(await gallery.locator('.crew-zoom').isHidden());
    await action();
  } finally {resolve();}
}

try {
  if(output) await mkdir(output,{recursive:true});
  if(all) {
    // One earned special unlocks Raid for the first profile only.
    const book=progressBook([],{getItem:()=>null});
    book.player(0).stages.push('seau-express');
    await page.addInitScript(players=>{
      localStorage.setItem('turbo-miette.progress.v1',JSON.stringify({version:1,players}));
      localStorage.setItem('turbo-ui-kit-0','raid');
    },[book.player(0),book.player(1)]);
  }
  await page.route('**/*',route=>['GET','HEAD','OPTIONS'].includes(route.request().method())?route.continue():route.abort());
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#go:enabled').waitFor();
  screen=await page.locator('#race #screen').evaluateHandle(node=>node);
  await page.locator('#crew-1').press('Enter');
  assert.ok(await toggle.evaluate(node=>node===document.activeElement),'Start on the first control');
  assert.match(await page.locator('#drivers [data-id=malia]').getAttribute('aria-description'),/Pampy/);
  await pick('malia').click();
  assert.equal(await pick('malia').getAttribute('aria-description'),'Vitesse 52 sur 100 · Tenue 96 sur 100');
  assert.deepEqual(await gallery.locator('.crew-ratings b').allTextContents(),['52/100','96/100']);
  assert.equal(await page.locator('#speed').getAttribute('aria-valuetext'),'52 sur 100');
  assert.equal(await page.locator('#grip').getAttribute('aria-valuetext'),'96 sur 100');
  await photo.evaluate(image=>image.decode());
  assert.match(await photo.getAttribute('alt'),/Pampy/);
  assert.ok(await gallery.locator('.crew-zoom').isHidden());
  assert.deepEqual(models,[],'The illustration must not request a 3D model');
  const finish=gallery.locator('.crew-finish');
  assert.equal(await finish.textContent(),all ? 'Raid' : '');
  assert.equal(await finish.locator('canvas').isVisible(),all,'Show the kit even with factory paint');
  // A large-text player should be able to compare the two scores before
  // loading any 3D models, even on a compact phone turned sideways.
  const zoom=await page.addStyleTag({content:'html {font-size:200%}'});
  for (const [width,height] of [[320,480],[568,320]]) {
    await page.setViewportSize({width,height});
    assert.ok(await gallery.evaluate(el=>{
      const panel=el.closest('dialog');
      const size=selector=>parseFloat(getComputedStyle(panel.querySelector(selector)).fontSize);
      const header=panel.querySelector('#panel-title').getBoundingClientRect();
      const toggle=el.querySelector('.crew-toggle').getBoundingClientRect();
      return panel.scrollWidth<=panel.clientWidth && (header.right<=toggle.left || header.bottom<=toggle.top) &&
        size('.crew-toggle')>=32 && size('.crew-caption strong')>=32 && size('.crew-caption > span')>=32 &&
        [...el.querySelectorAll('.crew-ratings b')].every(score=>{
          const box=score.getBoundingClientRect(), card=panel.getBoundingClientRect();
          return parseFloat(getComputedStyle(score).fontSize)>=26 && score.getClientRects().length===1 &&
            box.left>=card.left && box.right<=card.right;
        });
    }),'Large driver, vehicle and ratings without clipping at '+width);
  }
  await zoom.evaluate(style=>style.remove());
  await page.setViewportSize({width:1024,height:720});
  await toggle.press('Enter');
  await ready('malia');
  assert.match(await canvas.getAttribute('aria-label'),/Pampy/);
  const original=await sample('malia');
  await page.waitForTimeout(1000);
  assert.ok(changed(original,await sample())<15,'Unrequested motion');
  // No extra tab or pointer action should be needed after opening the car.
  await page.keyboard.press('ArrowRight');
  await gallery.locator('canvas[data-angle="45"]').waitFor();
  assert.match(await status.textContent(),/Profil droit · 45°$/);
  assert.deepEqual(await gallery.locator('.crew-stage button').evaluateAll(nodes=>nodes.map(n=>n.className)),
    ['crew-zoom','crew-left','crew-home','crew-right'],'Keyboard and pad order must match the buttons');
  assert.ok(await home.locator('.crew-side').evaluate(n=>n.offsetWidth>1),'Name the view when space permits');
  assert.equal(await canvas.getAttribute('aria-description'),'Profil droit · 45°');
  const turn=await sample('turn');
  assert.ok(changed(original,turn)>100,'The rendered car must rotate');
  // The lens changes, not the turntable angle or the drawing buffer.
  const size=await resolution();
  await closeUp.press('Space');
  await ready('malia',firstKit,45,true);
  assert.deepEqual(await resolution(),size);
  assert.ok(changed(turn,await sample())>100,'Zoom must change the rendered frame');
  await canvas.press('ArrowRight');
  await gallery.locator('canvas[data-angle="90"]').waitFor();
  await canvas.press('Home');
  await ready('malia',firstKit,0,true);
  const front=await sample('malia-crew');
  await closeUp.tap();
  await ready('malia');
  assert.deepEqual(await resolution(),size);
  assert.ok(changed(front,original)>100 && changed(original,await sample())<15,'Home only resets rotation');
  // A portrait in the 3D gallery must still turn the car rather than
  // moving to another driver, even though the illustration grid uses arrows.
  await pick('malia').press('ArrowLeft');
  await gallery.locator('canvas[data-angle="315"]').waitFor();
  assert.ok(await pick('malia').evaluate(node=>node===document.activeElement));
  await page.keyboard.press('Home');
  await gallery.locator('canvas[data-angle="0"]').waitFor();
  await gallery.locator('.crew-right').tap();
  await gallery.locator('canvas[data-angle="45"]').waitFor();
  await gallery.locator('.crew-left').tap();
  await gallery.locator('canvas[data-angle="0"]').waitFor();
  assert.ok(changed(original,await sample())<15,'Touch must restore the same pose');
  // L1 and R1 turn the display from the portrait grid. The D-pad remains
  // available for browsing, even with a shoulder button still held.
  const press=await garagePad(page);
  await pick('malia').focus();
  await holdPad(page);
  await holdPad(page,5);
  await ready('malia',firstKit,45);
  assert.ok(await pick('malia').evaluate(el=>el===document.activeElement));
  await holdPad(page,5,14);
  assert.ok(await gallery.locator('.crew-pick:focus:not([data-id=malia])').count());
  for(const [side,keys] of [['left','L1 / LB'],['right','R1 / RB']]) {
    const control=gallery.locator('.crew-'+side);
    assert.equal(await control.getAttribute('aria-description'),keys);
    assert.ok(await control.evaluate(el=>getComputedStyle(el,'::after').content.includes(el.getAttribute('aria-description'))));
  }
  await ready('malia',firstKit,45);
  await holdPad(page);
  await holdPad(page,4);
  await ready('malia');
  await holdPad(page);
  await holdPad(page,4,5);
  await holdPad(page,5);
  await holdPad(page);
  await ready('malia');
  // Large type can push the active portrait off screen when the names
  // wrap. Check a pending choice, the same grid after rotation, and the
  // return to the model after reading both scores.
  const large=await page.addStyleTag({content:'html {font-size:200%}'});
  async function inFrame(selector) {
    await page.waitForFunction(selector=>{
      const panel=document.querySelector('#panel');
      const top=panel.getBoundingClientRect().top+panel.clientTop;
      const node=panel.querySelector(selector);
      if (!node) return false;
      const rect=node.getBoundingClientRect();
      return rect.top>=top+6 && rect.bottom<=top+panel.clientHeight-6;
    },selector,{timeout:5000});
  }
  await page.setViewportSize({width:640,height:360});
  await inFrame('.crew-pick.pad-focus:focus[aria-pressed=false]');
  await press(15);
  await inFrame('.crew-pick.pad-focus:focus[data-id=malia]');
  await page.setViewportSize({width:320,height:320});
  await inFrame('.crew-model');
  await inFrame('.drivers');
  await press(13);
  await inFrame('.crew-caption');
  await inFrame('.crew-pick:focus[data-id=malia]');
  await press(5);
  await ready('malia',firstKit,45);
  await inFrame('.crew-model');
  await page.keyboard.press('ArrowDown');
  await inFrame('.crew-caption');
  await page.keyboard.press('Home');
  await ready('malia');
  await inFrame('.crew-model');
  await press(13);
  await press(13);
  await inFrame('#panel-actions button:focus');
  // Press Down in the same task as focus, before a queued recenter.
  await pick('malia').evaluate(pick=>{
    pick.focus();
    pick.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
  });
  await inFrame('.crew-caption');
  await page.keyboard.press('ArrowDown');
  await inFrame('#panel-actions button:focus');
  await page.setViewportSize({width:640,height:220});
  assert.ok(await gallery.evaluate(el=>el.querySelector('.crew-stage').getBoundingClientRect().right<=
    el.querySelector('.drivers').getBoundingClientRect().left),'Keep landscape columns in low windows');
  await large.evaluate(style=>style.remove());
  await page.setViewportSize({width:1024,height:720});
  await page.evaluate(()=>delete navigator.getGamepads);
  const ids=all?await gallery.locator('.crew-pick').evaluateAll(nodes=>nodes.map(n=>n.dataset.id)):['malia','rita'];
  assert.equal(new Set(ids).size,all?8:2);
  const poses=[original];
  const pinDistance=(a,b)=>{
    const left=pennants.get(a),right=pennants.get(b);
    return left.reduce((total,v,i)=>total+Math.abs(v-right[i]),0)/(left.length*.75);
  };
  const seen=['malia'];
  await closeUp.tap();
  await ready('malia',firstKit,0,true);
  await gallery.locator('.crew-right').tap();
  await ready('malia',firstKit,45,true);
  for(const id of ids) if(id!=='malia') {
    await pick(id).click();
    await ready(id,firstKit,poses.length===1?45:0,true);
    let side;
    if (poses.length===1) {
      // The replacement must render the pose it announces, even if it has
      // a new canvas owner. Reset without switching back to the artwork.
      side=await sample('comparison');
      await home.tap();
      await ready(id,firstKit,0,true);
    }
    const portrait=await sample(id+'-crew');
    if(side) assert.ok(changed(side,portrait)>100,'The new driver must retain the side view');
    await closeUp.tap();
    await ready(id);
    const pose=await sample(id);
    for(const other of seen) assert.ok(pinDistance(id,other)>8,id+' repeats the pennant of '+other);
    seen.push(id);
    assert.ok(changed(portrait,pose)>100,id+' must have two distinct views');
    assert.ok(poses.every(previous=>changed(previous,pose)>100),id+' repeats another car');
    poses.push(pose);
    await closeUp.tap();
    await ready(id,firstKit,0,true);
  }
  const expected=ids.flatMap(id=>['models/cars','studio'].map(dir=>new URL(dir+'/'+id+'.glb',url).pathname));
  assert.deepEqual(models.map(([path])=>path).sort(),expected.sort());
  assert.ok(models.every(([,v])=>v===revision),'3D files must match the racing engine revision');
  await close();
  console.log('Showroom: illustration first, '+ids.length+' cars in both framings, stable pose, shoulders, keyboard and touch passed');

  // Try paint on the actual car. Hover and pad navigation are reversible
  // even when the turntable is already open and the stock chip has focus.
  await page.click('#workshop');
  await page.locator('.paint-actions button').first().click();
  const model=page.locator('.paint-shop .crew-model[data-angle="0"]');
  const chips=page.locator('.paint-chip');
  await model.waitFor();
  const fetched=models.length;
  const stock=await sample('stock',model);
  await chips.nth(2).hover();
  assert.equal(await page.textContent('.paint-name strong'),'Menthe');
  assert.ok(changed(stock,await sample('mint',model))>15,'Hover must recolour the 3D car');
  await page.mouse.move(0,0);
  assert.ok(changed(stock,await sample(null,model))<15,'Restore the exact stock finish and pose');
  const tryPaint=await garagePad(page);
  await tryPaint(15);
  assert.equal(await page.textContent('.paint-name strong'),'Framboise');
  assert.equal(await chips.first().getAttribute('aria-pressed'),'true');
  const raspberry=await sample('raspberry',model);
  assert.ok(changed(stock,raspberry)>15,'Pad preview');
  const shop=page.locator('.paint-shop');
  const angle=degrees=>shop.locator('.crew-model[data-angle="'+degrees+'"]').waitFor();
  await holdPad(page,5);
  await angle(45);
  await holdPad(page,5);
  assert.equal(await shop.locator('.crew-model').getAttribute('data-angle'),'45','One step per shoulder press');
  assert.ok(await chips.nth(1).evaluate(b=>b===document.activeElement));
  assert.ok(changed(raspberry,await sample(null,shop.locator('.crew-model')))>100,'Shoulder rotates the painted model');
  await holdPad(page);
  await tryPaint(4);
  await angle(0);
  assert.equal(await page.textContent('.paint-name strong'),'Framboise');
  for (const [width,height] of [[320,480],[480,220],[480,240],[480,320],[568,220],[568,320],[1024,720]]) {
    await page.setViewportSize({width,height});
    assert.ok(await shop.locator('.crew-stage').evaluate(stage=>{
      const {left,right,top,height}=stage.getBoundingClientRect();
      const panel=stage.closest('dialog');
      const box=panel.getBoundingClientRect();
      const compact=innerWidth===480 || innerHeight<=240;
      if (compact && [...panel.querySelectorAll('button')].some(button=>{
        const r=button.getBoundingClientRect();
        return r.top<box.top+4 || r.bottom>box.bottom-4;
      })) return false;
      const controls=Array.from(stage.querySelectorAll('button'),b=>b.getBoundingClientRect());
      return controls.length===3 && controls.every((r,i)=>r.width>=44 && r.height>=44 &&
        r.left>=left && r.right<=right && (!i || controls[i-1].right+4<=r.left) &&
        (!compact || r.top>top+.78*height));
    }),'Reachable paint turntable controls at '+width+'x'+height);
  }
  if (browser.browserType()===chromium) {
    // Exercise native touch capture, including the click a release might
    // synthesize on the starting chip. Keep the same GLB and saved profile.
    const session=await page.context().newCDPSession(page);
    const points=await chips.evaluateAll(nodes=>nodes.map(n=>{
      const r=n.getBoundingClientRect();
      return {x:r.x+r.width/2,y:r.y+r.height/2};
    }));
    const touch=(type,i)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:i==null ? [] : [points[i]]});
    await touch('touchStart',1);
    await touch('touchMove',2);
    await touch('touchMove',3);
    await touch('touchEnd');
    assert.equal(await page.textContent('.paint-name strong'),'Myrtille');
    assert.ok(changed(raspberry,await sample(null,model))>15,'Slide recolours the same car');
    await touch('touchStart',3);
    await touch('touchMove',4);
    await page.locator('.paint-chip:last-child:focus').waitFor();
    await touch('touchCancel');
    assert.equal(await page.textContent('.paint-name strong'),'Myrtille','Interrupted slide restores the trial');
    await touch('touchStart',3);
    await touch('touchMove',1);
    await touch('touchEnd');
    assert.equal(await chips.first().getAttribute('aria-pressed'),'true');
    await session.detach();
  }
  await shop.locator('.crew-left').tap();
  await angle(315);
  assert.equal(await page.textContent('.paint-name strong'),'Framboise');
  await shop.locator('.crew-right').tap();
  await angle(0);
  await chips.nth(1).focus();
  const bounds=await model.boundingBox();
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width*5/8,bounds.y+bounds.height/2);
  await page.mouse.up();
  await page.locator('.paint-shop .crew-model:not([data-angle="0"])').waitFor();
  assert.equal(await page.textContent('.paint-name strong'),'Framboise','Drag keeps the trial paint');
  await page.locator('.paint-shop .crew-home').tap();
  await model.waitFor();
  assert.ok(changed(raspberry,await sample(null,model))<15,'Return to the same pose and trial paint');
  assert.equal(await page.evaluate(()=>localStorage.getItem('turbo-ui-paint-0')),null);
  const right=shop.locator('.crew-right');
  await right.focus();
  await chips.nth(2).hover();
  await page.mouse.move(0,0);
  assert.ok(await right.evaluate(b=>b===document.activeElement),'Return to the turntable after hovering');
  assert.equal(await page.textContent('.paint-name strong'),'Framboise');
  await chips.nth(3).hover();
  await tryPaint(0);
  await page.mouse.move(0,0);
  assert.equal(await chips.nth(3).getAttribute('aria-pressed'),'true','A confirms the displayed colour');
  await angle(0);
  await chips.nth(1).hover();
  await page.keyboard.press('Shift+Tab');
  await page.mouse.move(0,0);
  assert.equal(await page.textContent('.paint-name strong'),'Framboise','Keeping the trial when tabbing to rotation');
  await page.keyboard.press('Tab');
  await chips.nth(2).hover();
  await tryPaint(5);
  await page.mouse.move(0,0);
  await angle(45);
  assert.equal(await page.textContent('.paint-name strong'),'Menthe');
  assert.equal(await chips.nth(3).getAttribute('aria-pressed'),'true');
  await tryPaint(4);
  await angle(0);
  await chips.first().click();
  assert.equal(models.length,fetched,'Trying colours must not fetch more models');
  await page.keyboard.press('Escape');
  await model.waitFor({state:'detached'});
  assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('turbo-ui-paint-0'))),{});
  assert.equal(await page.getAttribute('#crew-1','data-paint'),null);
  await page.evaluate(()=>delete navigator.getGamepads);

  if(all) {
    const primary=await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id');
    const primaryScores=await page.locator('.stat b').allTextContents();
    await page.locator('#duel').check();
    await page.selectOption('#second-driver',primary);
    for (const seat of [1,2]) {
      const trigger=page.getByRole('button',{name:new RegExp('^Pilote J'+seat+' ')});
      assert.equal(await trigger.getAttribute('id'),'crew-'+seat,'Same driver must have distinct buttons in duel');
    }
    await page.selectOption('#second-driver','malia');
    await page.locator('#crew-2').click();
    const pressPad=await garagePad(page);
    await whileLoading('malia',()=>holdPad(page,5));
    await ready('malia','classic');
    await holdPad(page);
    assert.ok(changed(original,await sample('classic'))>15,'Raid kit must differ from the stock car');
    assert.ok(pinDistance('classic','malia')<3,'The pin belongs to Malia in either kit');
    await toggle.focus();
    await pressPad(13);
    assert.ok(await closeUp.evaluate(el=>el.matches(':focus.pad-focus')),'Down reaches the lens');
    await pressPad(0);
    await ready('malia','classic',0,true);
    await pressPad(5);
    await ready('malia','classic',45,true);
    await pressPad(4);
    await ready('malia','classic',0,true);
    assert.ok(await closeUp.evaluate(el=>el.matches(':focus.pad-focus')));
    await page.evaluate(()=>delete navigator.getGamepads);
    for(const [width,height] of [[320,480],[320,568],[452,320],[568,320],[640,390]]) {
      await page.setViewportSize({width,height});
      const box=await canvas.boundingBox();
      assert.ok(box.x>=0 && box.x+box.width<=width && Math.abs(box.width*.75-box.height)<2,'Clipped preview at '+width);
      const targets=await gallery.locator('button').evaluateAll(list=>list.map(b=>b.getBoundingClientRect()));
      assert.ok(targets.every(b=>b.width>=44 && b.height>=44 && b.top>=0 && b.bottom<=height),'Compact controls at '+width);
      const controls=await gallery.locator('.crew-stage button').evaluateAll(list=>list.map(b=>b.getBoundingClientRect()));
      assert.equal(controls.length,4);
      for (const a of controls) for (const b of controls) if (a!==b) {
        assert.ok(a.right<=b.left || a.bottom<=b.top || a.left>=b.right || a.top>=b.bottom,'Overlapping controls at '+width);
      }
      await gallery.locator('.crew-right').tap();
    }
    await toggle.click();
    await photo.waitFor();
    await canvas.waitFor({state:'detached'});
    assert.ok(await gallery.locator('.crew-zoom').isHidden());

    await pick('bob').click();
    await whileLoading('bob',()=>pick('rita').click());
    await ready('rita','classic');
    await sample('second');
    await page.route('**/studio/papi.glb*',route=>route.abort(),{times:1});
    await pick('papi').click();
    assert.deepEqual(await gallery.locator('.crew-ratings b').allTextContents(),['45/100','100/100']);
    await gallery.locator('.crew-status').filter({hasText:/indisponible/i}).waitFor();
    assert.ok(await gallery.locator('.crew-zoom').isHidden());
    await photo.waitFor();
    await photo.evaluate(image=>image.decode());
    assert.match(await photo.getAttribute('src'),/vehicles\/papi\.webp/);
    await whileLoading('papi',()=>close(2));
    assert.equal(await page.inputValue('#second-driver'),'papi');
    assert.deepEqual(await page.locator('#second-ratings b').allTextContents(),['45/100','100/100']);
    assert.match(await page.locator('#second-driver').getAttribute('aria-description'),/Vitesse 45 sur 100 · Tenue 100 sur 100/);
    assert.equal(await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id'),primary);
    assert.deepEqual(await page.locator('.stat b').allTextContents(),primaryScores,'J2 cannot change J1’s ratings');
    assert.equal(await page.getAttribute('#workshop','data-kit'),'raid');
    await page.locator('#sound').uncheck();
    await page.locator('#go').click();
    await page.waitForFunction(()=>{
      const elapsed=document.querySelector('#hud-time').textContent;
      return !document.querySelector('#signal').textContent && elapsed && elapsed!=='0:00.0';
    });
    await page.locator('#second-hud').waitFor();
    await sample('duel',page.locator('#race #screen'));
    console.log('Showroom: J1 Raid, J2 standard, compact layouts, interrupted and missing GLBs, duel startup passed');
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
