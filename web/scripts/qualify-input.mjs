import { chooseMode } from './choose-mode.mjs';
import {garagePad} from './garage-pad.mjs';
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
  await chooseMode(page,'timeTrial');
  await page.locator('#sound').uncheck();
  // Check the idle HUD before the clock owns the lamps. Forced colours
  // normally erase the two shadow lamps and flatten the charge to its rail.
  for (const colorScheme of ['light','dark']) {
    await page.emulateMedia({forcedColors:'active',colorScheme});
    const cues=await page.evaluate(()=>{
      const signal=document.querySelector('#signal'), guide=document.querySelector('#cockpit-guide');
      const lamps=['3','2','1'].map(count=>{
        signal.dataset.lights=count;
        return getComputedStyle(signal,'::after').boxShadow;
      });
      delete signal.dataset.lights;
      const gauges=[...document.querySelectorAll('.boost-track')].map(track=>{
        const tick=getComputedStyle(track,'::after');
        return {rail:getComputedStyle(track).backgroundColor,fill:getComputedStyle(track.firstElementChild).backgroundColor,
          threshold:tick.backgroundColor,edge:tick.boxShadow};
      });
      // A route arrow normally takes the enamel colour of its gate.
      guide.dataset.action='route';
      guide.style.setProperty('--enamel','#ffe43b');
      const arrow=getComputedStyle(guide.querySelector('svg')).color;
      guide.dataset.gate='0';
      const flag=getComputedStyle(guide.querySelector('b')).backgroundImage;
      delete guide.dataset.action;
      delete guide.dataset.gate;
      guide.style.removeProperty('--enamel');
      const sprint=[...document.querySelectorAll('.player-hud .gate-text')].map(label=>{
        label.dataset.sprint='true';
        const damier=getComputedStyle(label,'::after').backgroundImage;
        label.dataset.grip='Ça glisse';
        label.dataset.surface='ice';
        const warning=getComputedStyle(label,'::after').content;
        const {backgroundColor,maskImage}=getComputedStyle(label,'::before');
        delete label.dataset.surface;
        delete label.dataset.grip;
        delete label.dataset.sprint;
        return {damier,warning,backgroundColor,maskImage};
      });
      return {lamps,gauges,arrow,flag,sprint,text:getComputedStyle(guide).color};
    });
    assert.equal(new Set(cues.lamps).size,3,'three distinct lamp patterns in '+colorScheme);
    assert.equal(cues.arrow,cues.text,'guide uses the system text colour');
    assert.notEqual(cues.flag,'none','chequered finish marker');
    assert.equal(cues.sprint.length,2);
    for (const {damier,warning,backgroundColor,maskImage} of cues.sprint) {
      assert.match(damier,/conic-gradient/,'sprint flag in '+colorScheme);
      assert.equal(new Set(damier.match(/rgb\([^)]+\)/g)).size,2,'two system inks');
      assert.match(warning,/Ça glisse/,'grip warning takes priority');
      assert.equal(backgroundColor,cues.text,'surface icon uses system text ink');
      assert.notEqual(maskImage,'none','surface icon remains in high contrast');
    }
    assert.equal(cues.gauges.length,2);
    for (const {rail,fill,threshold,edge} of cues.gauges) {
      assert.notEqual(fill,rail,'visible turbo charge in '+colorScheme);
      assert.notEqual(threshold,rail,'threshold visible on empty rail');
      assert.ok(edge.includes(rail),'threshold outlined over charge');
    }
  }
  await page.emulateMedia({forcedColors:null,colorScheme:null});
  // Chrono is wider than a number plate. Measure the live countdown
  // and the brief launch word before the elapsed clock replaces them.
  await page.setViewportSize({width:320,height:320});
  const zoom=await page.addStyleTag({content:'html{font-size:200%}'});
  await page.evaluate(()=>{
    const lamp=document.querySelector('#signal'), reading=document.querySelector('#signal-reading');
    window.trialStart=[];
    const observer=new MutationObserver(()=>{
      if (document.querySelector('#race[data-loading]')) return;
      const launch=reading.classList.contains('launch');
      if (!launch && !lamp.dataset.lights) return;
      const rect=selector=>document.querySelector(selector).getBoundingClientRect();
      const {top,bottom}=(launch ? reading : lamp).getBoundingClientRect();
      window.trialStart.push({cue:launch?'launch':lamp.dataset.lights,top,bottom,
        hud:Math.max(rect('.timing').bottom,rect('.race-actions').bottom),
        turbo:rect('#first-hud .boost-meter').top});
      if (launch) observer.disconnect();
    });
    observer.observe(reading,{childList:true});
  });
  await page.getByRole('button',{name:'Prendre le départ'}).click();
  await page.waitForFunction(()=>document.querySelector('#hud-time')?.textContent==='0:01.0' || Number(document.querySelector('#hud-time')?.textContent?.split(':')[1])>1,null,{timeout:90000});
  const start=await page.evaluate(()=>window.trialStart);
  assert.deepEqual(start.slice(-3).map(step=>step.cue),['2','1','launch']);
  for (const {cue,top,bottom,hud,turbo} of start) {
    assert.ok(hud<=top && top<bottom && bottom<=turbo,
      'Time trial '+cue+' must fit between clock and turbo at 200%: '+[hud,top,bottom,turbo]);
  }
  await zoom.evaluate(style=>style.remove());
  await page.setViewportSize(viewport);
  const session=await page.context().newCDPSession(page);
  const touchLayout=async order=>{
    const keys=await page.locator('#touch-1 button').evaluateAll(list=>list.map(button=>{
      const {x,y,width,height}=button.getBoundingClientRect();
      const svg=button.querySelector('svg use').getBBox();
      return {name:button.dataset.input,x,y,width,height,icon:svg.width>0 && svg.height>0,
        hit:document.elementFromPoint(x+width/2,y+height/2)===button};
    }));
    assert.deepEqual(keys.map(key=>key.name),order,'reading and tab order');
    for (const [i,key] of keys.entries()) {
      assert.ok(key.width>=44 && key.height>=44 && key.hit && key.icon,key.name+' target and icon');
      assert.ok(key.x>=(i?keys[i-1].x+keys[i-1].width:0) && key.x+key.width<=page.viewportSize().width,key.name+' position');
    }
    return keys;
  };
  const standard=['left','right','brake','boost'], reversed=['brake','boost','left','right'];
  const idle=await touchLayout(standard);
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
  assert.deepEqual(await touchLayout(standard),idle,'pressed keys keep their hit area');
  await touch([], 'touchEnd');
  await page.waitForFunction(()=>document.querySelectorAll('.is-held').length===0);
  // A click without a pointer sequence models an assistive activation.
  // Its expiry must release only that source, even on a shared action.
  await page.keyboard.down('ArrowLeft');
  assert.deepEqual(await page.evaluate(()=>{
    const button=key=>document.querySelector('[data-input="'+key+'"]');
    button('left').click();
    button('brake').click();
    button('p2-right').click(); // hidden in solo
    button('boost').dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}));
    return [...document.querySelectorAll('.is-held')].map(b=>b.dataset.input);
  }),['left','brake']);
  await page.waitForFunction(()=>!document.querySelector('[data-input=brake].is-held'));
  assert.ok(await page.locator('[data-input=left].is-held').isVisible());
  await page.keyboard.up('ArrowLeft');
  assert.equal(await page.locator('.is-held').count(),0);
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
  await page.locator('[data-input=right]').evaluate(b=>b.click());
  await page.keyboard.press('KeyP');
  await page.getByRole('heading',{name:'En pause'}).waitFor();
  await page.locator('[data-input=boost]').evaluate(b=>b.click());
  assert.equal(await page.locator('.is-held').count(),0,'pause cancels pulses and rejects stale activations');
  const plan=page.locator('canvas.pause-map');
  assert.equal(await page.locator('#pause-guidance h4').textContent(),'Dodo Rodéo');
  assert.ok(await plan.isVisible() && await page.locator('#minimap').isHidden());
  const snapshot=await plan.evaluate(map=>map.toDataURL());
  const frozen=await page.locator('#hud-time').textContent();
  await page.waitForTimeout(650);
  assert.equal(await page.locator('#hud-time').textContent(),frozen);
  assert.equal(await plan.evaluate(map=>map.toDataURL()),snapshot);
  await page.setViewportSize({width:568,height:320});
  assert.ok(await page.locator('#panel-body').evaluate(body=>{
    const map=body.querySelector('.pause-map').getBoundingClientRect();
    const settings=body.querySelector('.race-settings summary').getBoundingClientRect();
    return map.width>=140 && map.bottom<=settings.top && settings.bottom<=body.getBoundingClientRect().bottom;
  }),'guidance and settings fit above the three actions');
  // Enlarged text used to push the camera and garage actions off the right edge.
  const largeText=await page.addStyleTag({content:'html {font-size:32px}'});
  for (const size of [{width:320,height:480},{width:500,height:320}]) {
    await page.setViewportSize(size);
    assert.ok(await page.locator('#panel').evaluate(panel=>{
      const actions=panel.querySelectorAll('#panel-actions button');
      const body=panel.querySelector('#panel-body');
      return body.scrollWidth<=body.clientWidth && actions.length===3 && panel.scrollWidth<=panel.clientWidth &&
        panel.querySelector('#panel-body').clientHeight>=44 && [...actions].every(button=>{
          const box=button.getBoundingClientRect();
          return parseFloat(getComputedStyle(button).fontSize)>=32 && box.height>=44 &&
            button.scrollWidth<=button.clientWidth && button.contains(document.elementFromPoint(
              box.left+box.width/2,box.top+box.height/2));
        });
    }),'three readable, reachable pause actions at 200% on '+size.width+'px');
  }
  // The effects slider sits below a wrapped title. At double text size
  // the focused control must stay reachable even if its label cannot fit.
  await page.setViewportSize({width:320,height:320});
  const press=await garagePad(page);
  await page.locator('#panel .race-settings summary').focus();
  await press(0);
  const settings=['music','effects','night','haptics','calm','gates','leftHanded'];
  async function checkSetting(name,focus) {
    assert.ok(await page.locator('#panel [data-setting="'+name+'"]').evaluate(async (input,focus)=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const body=input.closest('#panel-body').getBoundingClientRect();
      const label=input.closest('label').getBoundingClientRect();
      const control=input.getBoundingClientRect();
      const target=label.height<=body.height ? label : control;
      return input.matches(focus) && target.top>=body.top-1 && target.bottom<=body.bottom+1 &&
        document.elementFromPoint(control.x+control.width/2,control.y+control.height/2)===input;
    },focus),'Focused pause setting in view at 200%: '+name);
  }
  for (const direction of [13,12]) {
    for (const name of direction===13 ? settings : settings.slice(0,-1).reverse()) {
      await press(direction);
      await checkSetting(name,'.pad-focus:focus');
    }
  }
  // Keep the music slider active as the controls wrap. At 320×320 Tab
  // used to leave the next slider under the fixed action buttons.
  for (const size of [{width:560,height:320},{width:320,height:560},{width:320,height:320}]) {
    await page.setViewportSize(size);
    await checkSetting('music','.pad-focus:focus');
  }
  for (const name of ['effects','night']) {
    await page.keyboard.press('Tab');
    await checkSetting(name,':focus-visible');
  }
  await largeText.evaluate(style=>style.remove());
  await page.setViewportSize(viewport);
  await page.getByRole('checkbox',{name:'Solo · direction à droite'}).check();
  await page.getByRole('button',{name:'Reprendre'}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('turbo-ui-race-settings')).leftHanded),true);
  const [brake]=await touchLayout(reversed);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',
    touchPoints:[{id:1,x:brake.x+brake.width/2,y:brake.y+brake.height/2}]});
  await page.waitForSelector('#first-hud .boost-meter.braking');
  await touch([], 'touchEnd');
  await page.keyboard.press('KeyC');
  await page.locator('#minimap').waitFor({state:'visible'});
  await page.screenshot({path:join(dir,'mobile-input-cockpit.png')});
  // Narrow layouts wrap the race clock below the lap counter. Keep the
  // clock readable and the map clear of both controls and the turbo bar.
  for (const size of [viewport,{width:390,height:844},{width:320,height:568}]) {
    await page.setViewportSize(size);
    await touchLayout(reversed);
    const [map,boost,clock,actions]=await Promise.all(['#minimap','#first-hud .boost-meter','#first-hud .timing','.race-actions']
      .map(selector=>page.locator(selector).boundingBox()));
    assert.ok(map.width>=100 && map.x+map.width<=size.width,'compact map fits');
    assert.ok(map.x>=boost.x+boost.width && map.y>=actions.y+actions.height,'no overlap with map');
    assert.ok(boost.y>=clock.y+clock.height,'turbo below the entire clock');
    assert.ok(await page.locator('#first-hud .boost-meter').evaluate(node=>node.scrollWidth<=node.clientWidth),
      'brake lamp, turbo label and percent fit together');
  }
  await page.setViewportSize(viewport);
  // Pause gives focus to Resume. Repeating the opening press must not
  // send the driver straight back to the race.
  await page.getByRole('button',{name:'Pause',exact:true}).focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  assert.ok(await page.getByRole('button',{name:'Reprendre'}).isVisible());
  assert.ok(await plan.isVisible() && await page.locator('#minimap').isVisible());
  // The car may be stationary. The second pause still needs a painted
  // map in both ordinary and high contrast modes.
  await page.emulateMedia({forcedColors:'active'});
  assert.ok(await page.locator('#first-hud .gate-progress').evaluate(strip=>{
    const current=strip.querySelector('[data-step=next]'), future=strip.querySelector('[data-step=later]');
    const ink=getComputedStyle(strip).color;
    return getComputedStyle(strip,'::after').backgroundImage!=='none' &&
      getComputedStyle(current).clipPath!=='none' && getComputedStyle(current).backgroundColor===ink &&
      getComputedStyle(future).borderColor===ink && getComputedStyle(future).backgroundColor!==ink;
  }),'the target, later arches and finish keep distinct shapes in forced colours');
  assert.ok(await plan.evaluate(map=>getComputedStyle(map).forcedColorAdjust==='none' &&
    map.getContext('2d').getImageData(0,0,map.width,map.height).data.some(value=>value>0)));
  await page.emulateMedia({forcedColors:'none'});
  await page.getByRole('button',{name:'Retour au garage'}).click();
  assert.equal(await page.locator('#pilot-name').textContent(),'Malia Doux');
  const result={version:browser.version(),url:url.href,viewport,track:'unicorn-bedroom',driver:'malia',demo:false,steerAndBrake:true,chargeAfterTouch,keyboardBoost:true,pauseFrozen:true,cockpitVisible:true};
  await writeFile(join(dir,'mobile-input.json'),JSON.stringify(result,null,2)+'\n'); console.log(result);
} finally { await browser.close(); }
