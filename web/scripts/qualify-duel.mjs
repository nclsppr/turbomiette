import { chooseMode } from './choose-mode.mjs';
import {chromium} from 'playwright';
import {gateColour} from '../src/gate-palette.js';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

// Keep the autopilot off. The DOM, 3D models and Wasm are production code.
// Simulate controller indexes and four simultaneous fingers in Chromium.
const url = new URL(process.argv[2]), output = process.argv[3];
url.searchParams.delete('demo');
url.searchParams.set('quality','low');
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}),
  args:process.env.BROWSER_QA_SOFTWARE ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] : []
});
const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
page.setDefaultTimeout(120000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const click = name => page.getByRole('button',{name,exact:true}).click();
const running = () => page.waitForFunction(()=>!document.querySelector('#panel').open &&
  document.querySelector('#signal').textContent === '' && document.querySelector('#hud-time').textContent !== '0:00.0');
const poll = () => page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function snapshot(name) {
  if (!output) return;
  await mkdir(output,{recursive:true});
  await page.screenshot({path:join(output,name+'.png')});
}
async function menu(index,button=9) {
  await page.evaluate(([i,b])=>{window.pads[i].buttons[b].pressed=true;},[index,button]);
  await poll();
  await page.evaluate(([i,b])=>{window.pads[i].buttons[b].pressed=false;},[index,button]);
  await poll();
}
try {
  await page.addInitScript(()=>{
    localStorage.setItem('turbo-ui-race-settings',JSON.stringify({leftHanded:true}));
    localStorage.setItem('turbo-ui-driving-v1',JSON.stringify({
      shortcuts:['ArrowLeft','ArrowRight','ShiftLeft','Space','Digit7','KeyL','KeyM','KeyN'],
      pads:[{swap:true,gain:.65},{swap:false,gain:1.5}]
    }));
    window.pads=[0,1,2].map(index=>({id:'DualSense',index,mapping:'standard',
      axes:[0],buttons:Array.from({length:16},()=>({pressed:false}))}));
    Object.defineProperty(navigator,'getGamepads',{value:()=>window.pads});
  });
  await page.goto(url.href);
  await page.getByRole('button',{name:'Prendre le départ'}).waitFor();
  await menu(0,13);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'profile-button');
  await menu(0,0);
  assert.ok(await page.locator('.gp-drawer').isVisible());
  await menu(0,1);
  assert.ok(await page.locator('.gp-drawer').isHidden());
  await page.locator('#sound').uncheck();
  await page.click('#race-options summary');
  await page.locator('#view').selectOption('cockpit');
  await page.locator('#duel').check();
  assert.ok(await page.locator('#go').isDisabled());
  assert.ok(await page.locator('#duel-size').isVisible());
  await page.setViewportSize({width:640,height:390});
  await page.waitForFunction(()=>!document.querySelector('#go').disabled);
  assert.equal(await page.locator('#view').inputValue(),'overhead');
  assert.ok(await page.locator('#view').isDisabled());
  await page.locator('#second-driver').selectOption('lola');
  await page.locator('#duel-setup').scrollIntoViewIfNeeded();
  await snapshot('duel-setup');
  await click('Prendre le départ');
  await running();
  await page.keyboard.press('KeyC');
  assert.equal(await page.locator('#race').getAttribute('data-camera'),'overhead');
  assert.ok(await page.locator('#camera').isHidden());
  assert.ok(await page.locator('#second-hud').isVisible());
  assert.equal(await page.locator('#touch-1 button').first().getAttribute('data-input'),'left','duel keeps the shared layout');
  // Player colours are close to the recovery fills. Ensure seat-specific
  // selectors cannot override the contrasting text in an active warning.
  assert.ok(await page.locator('#minimap').isHidden());
  const contrasts=await page.evaluate(colours=>{
    function luminance(value) {
      const [r,g,b]=value.match(/\d+/g).slice(0,3).map(x=>{
        const c=Number(x)/255;
        return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
      });
      return .2126*r+.7152*g+.0722*b;
    }
    function contrast(style) {
      const a=luminance(style.color),b=luminance(style.backgroundColor);
      return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    }
    return [...document.querySelectorAll('.timing .next-gate')].flatMap(node=>{
      const sample=document.createElement('span');
      sample.className='next-gate';
      node.parentElement.append(sample);
      try {
        const ratios=['fall','land','return','cross','finished','dnf'].map(step=>{
          sample.dataset.step=step;
          return contrast(getComputedStyle(sample));
        });
        // Losing grip must leave the clock and pointer in the same place.
        sample.dataset.step='route';
        const gate=node.querySelector('.gate-text').cloneNode(true);
        gate.removeAttribute('id');
        const pointer=node.querySelector('svg').cloneNode(true);
        sample.append(pointer,gate);
        const disc=gate.querySelector('.gate-number');
        if (!disc.offsetWidth) throw Error('Missing gate number');
        for (const colour of colours) {
          disc.style.backgroundColor=colour;
          ratios.push(contrast(getComputedStyle(disc)));
        }
        const strip=gate.querySelector('.gate-progress');
        const marks=[...strip.children];
        if (marks.length!==3 || marks[0].dataset.step!=='next' || !strip.offsetHeight ||
            getComputedStyle(strip,'::after').backgroundImage==='none' ||
            marks.some(m=>m.offsetWidth<6) || strip.scrollWidth>strip.clientWidth+1)
          throw Error('Missing gates or finish line on a duel seat');
        const {offsetWidth,offsetHeight}=sample;
        pointer.style.transform='none';
        const caption=gate.querySelector('.gate-caption');
        const centre=node=>{
          const {top,height}=node.getBoundingClientRect();
          return top+height/2;
        };
        const arrowY=centre(pointer), icons=new Set();
        if (Math.abs(centre(caption)-arrowY)>1) throw Error('Gate number out of line with arrow');
        for(const surface of ['ice','oil','coffee','jam']) {
          const badge=surface==='jam'?'Ça colle':'Ça glisse';
          gate.dataset.surface=surface;
          gate.dataset.grip=badge;
          const icon=getComputedStyle(gate,'::before');
          if (icon.maskImage==='none' || parseFloat(icon.width)<10 ||
              centre(pointer)!==arrowY || Math.abs(centre(caption)-arrowY)>1) {
            throw Error('Missing grip icon or moving gate row');
          }
          icons.add(icon.maskImage);
          const style=getComputedStyle(gate,'::after');
          if(strip.offsetHeight || !style.content.includes(badge) || sample.offsetWidth!==offsetWidth || sample.offsetHeight!==offsetHeight) {
            throw Error('Missing grip badge or unstable gate size');
          }
          ratios.push(contrast(style));
        }
        if (icons.size!==4) throw Error('Each grip warning needs its own shape');
        return ratios;
      } finally {sample.remove();}
    });
  },[1,2,3].map(gateColour));
  assert.equal(contrasts.length,26);
  assert.ok(contrasts.every(ratio=>ratio>=4.5),'duel warning text must contrast with its background');
  // A 560px phone with camera insets can leave only 190px per seat.
  // Include the long tie wording without touching either player's clock.
  const ties=await page.locator('.player-hud .timing').evaluateAll(rows=>rows.map(row=>{
    const test=row.cloneNode(false);
    const banner=row.querySelector('.finish-watch').cloneNode(false);
    banner.removeAttribute('id');
    banner.textContent='P2 ahead of P1 · Same hundredth';
    test.style.cssText='position:absolute;visibility:hidden;width:190px';
    test.append(banner);
    row.after(test);
    try {
      return banner.clientWidth>0 && banner.scrollWidth<=banner.clientWidth &&
        banner.getBoundingClientRect().right<=test.getBoundingClientRect().right;
    } finally {test.remove();}
  }));
  assert.deepEqual(ties,[true,true],'both finish badges fit the compact timing strip');
  // The reward and state stack on a phone and sit side by side on a wide display.
  // Swapping either label must not change the length or origin of the reserve.
  for (const width of [844,640]) {
    await page.setViewportSize({width,height:390});
    const badges=await page.locator('.boost-meter').evaluateAll(meters=>meters.map(panel=>{
      const title=panel.querySelector('.boost-title'), label=title.nextElementSibling;
      const track=panel.querySelector('.boost-track');
      const {width,left}=track.getBoundingClientRect(), height=panel.clientHeight;
      const initial=title.textContent, state=label.textContent, font=label.style.fontFamily;
      const styles=panel.className, titleStyles=title.className;
      function stable() {
        const bar=track.getBoundingClientRect();
        return height===panel.clientHeight && width===bar.width && left===bar.left &&
          label.scrollWidth<=label.clientWidth && title.scrollWidth<=title.clientWidth;
      }
      try {
        panel.classList.add('bonus');
        title.classList.add('gained');
        for (const family of [font,'DejaVu Sans, sans-serif']) {
          label.style.fontFamily=family;
          for (const [gain,bonus] of [['+15 %','Aspiration ×2'],['+<1 %','Drafting ×2']]) {
            title.textContent=gain;
            label.textContent=bonus;
            const a=title.getBoundingClientRect(), b=label.getBoundingClientRect();
            if (!stable() || !a.width || !b.width || a.right>left || b.right>left ||
                (matchMedia('(max-width:700px)').matches ? a.bottom>b.top : a.right>b.left)) return false;
          }
        }
        panel.classList.remove('bonus');
        title.classList.remove('gained');
        title.textContent=initial;
        panel.classList.add('drifting');
        label.style.fontFamily=font;
        label.textContent='Relâche le frein';
        return stable();
      } finally {
        panel.className=styles;
        title.className=titleStyles;
        title.textContent=initial;
        label.style.fontFamily=font;
        label.textContent=state;
      }
    }));
    assert.deepEqual(badges,[true,true],'drift, bonuses and both reserves at '+width+'px');
  }
  const ranks=await page.locator('.timing strong').allTextContents();
  assert.equal(new Set(ranks).size,2,'identical drivers still have distinct places');
  for (const [index,hud] of ['#first-hud','#second-hud'].entries()) {
    const gauge=await page.locator(hud+' .boost-meter').ariaSnapshot();
    assert.match(gauge,new RegExp('Réserve de turbo J'+(index+1)));
    assert.doesNotMatch(gauge,/^- text:/m,'decorative labels must not repeat the meter');
    const spoken = await page.locator(hud+' .timing').ariaSnapshot();
    assert.match(spoken,new RegExp('Lola Pop, Joueur '+(index+1)+', position [1-4] sur 4'));
    assert.match(spoken,/tour [1-3] sur 3/);
    assert.doesNotMatch(spoken,/Tour [1-3]\/3/,'read the active lap once without a slash');
    assert.doesNotMatch(spoken,/1ᵉʳ|[2-4]ᵉ/,'the visible ordinal must not be read twice');
  }
  const charge = i => page.locator(i===1?'#meter':'#meter-2').evaluate(el=>el.value);
  await page.keyboard.down('KeyN');
  await page.waitForFunction(()=>document.querySelector('#meter-2').value < .92);
  await page.keyboard.up('KeyN');
  assert.equal(await charge(1),1);
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>document.querySelector('#meter').value < .92);
  await page.keyboard.up('Space');
  const touches=[];
  for (const [i,key] of ['left','brake','p2-right','p2-boost'].entries()) {
    const box=await page.locator('[data-input="'+key+'"]').boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x+box.width<=640,key);
    touches.push({id:i+1,x:box.x+box.width/2,y:box.y+box.height/2});
  }
  const session=await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touches});
  await page.waitForFunction(()=>document.querySelectorAll('.is-held').length===4);
  await page.waitForFunction(()=>document.querySelector('#first-hud .boost-meter.braking'));
  assert.match(await page.locator('#meter').getAttribute('aria-description'),/(?:Frein|Relâche le frein)$/);
  assert.equal(await page.locator('#second-hud .braking').count(),0);
  const bars=await page.locator('.boost-track').evaluateAll(bars=>bars.map(node=>node.clientWidth));
  assert.equal(bars[0],bars[1],'identical scale when only one driver is boosting');
  assert.ok(bars[0]>=76);
  await snapshot('duel-input');
  // A keyboard can hold a touch control even after its pointer or focus leaves.
  await page.locator('[data-input="brake"]').focus();
  await page.keyboard.down('Enter');
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.locator('[data-input="p2-brake"]').focus();
  assert.deepEqual(await page.locator('.is-held').evaluateAll(bs=>bs.map(b=>b.dataset.input)),['brake']);
  await page.keyboard.up('Enter');
  // Space must brake P2 here, not spend P1's boost.
  await page.keyboard.down('Space');
  assert.deepEqual(await page.locator('.is-held').evaluateAll(bs=>bs.map(b=>b.dataset.input)),['p2-brake']);
  await page.waitForFunction(()=>document.querySelector('#second-hud .braking') && !document.querySelector('#first-hud .braking'));
  await page.keyboard.up('Space');
  await page.waitForFunction(()=>!document.querySelector('.boost-meter.braking'));
  await page.keyboard.down('KeyM');
  await page.waitForFunction(()=>document.querySelector('#second-hud .braking') && !document.querySelector('#first-hud .braking'));
  await page.keyboard.up('KeyM');
  await page.waitForFunction(()=>!document.querySelector('.boost-meter.braking'));
  // A virtual keyboard may omit the physical code on either edge. Changing
  // case or releasing the other Shift must not leave a stuck driving action.
  const virtual=await page.evaluate(()=>{
    const held=()=>[...document.querySelectorAll('.is-held')].map(b=>b.dataset.input);
    const send=(type,key,location=0,code='')=>document.activeElement.dispatchEvent(
      new KeyboardEvent(type,{key,location,code,bubbles:true,cancelable:true}));
    send('keydown','A',0,'Unidentified');
    send('keydown','7');
    send('keydown','Shift',1);
    send('keydown','Shift',2,'Unidentified');
    send('keydown',';');
    const all=held();
    send('keyup','a');
    send('keyup','7',0,'Digit7');
    send('keyup','Shift',1);
    send('keyup',';',0,'Unidentified');
    const rightShift=held();
    send('keyup','Shift',2);
    return [all,rightShift,held()];
  });
  assert.deepEqual(virtual,[['left','brake','p2-left','p2-brake'],['brake'],[]]);
  assert.deepEqual(await page.evaluate(()=>{
    for (const action of ['brake','p2-brake','p2-brake']) document.querySelector('[data-input="'+action+'"]').click();
    return [...document.querySelectorAll('.is-held')].map(b=>b.dataset.input);
  }),['brake','p2-brake'],'one accessible activation per seat, including repeated clicks');
  await page.waitForFunction(()=>!document.querySelector('.is-held'));
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('heading',{name:'En pause'}).waitFor();
  assert.ok(await page.getByRole('button',{name:'Reprendre'}).isHidden());
  assert.equal(await page.locator('#panel').getAttribute('aria-describedby'),null);
  await page.setViewportSize({width:640,height:390});
  await page.locator('#pause-guidance').waitFor();
  assert.equal(await page.locator('#panel').getAttribute('aria-describedby'),'pause-guidance');
  assert.deepEqual(await page.locator('#pause-guidance b').allTextContents(),['Joueur 1','Joueur 2']);
  const badges=page.locator('#pause-guidance .pause-crew');
  assert.equal(await badges.count(),2);
  assert.ok(await badges.evaluateAll(nodes=>nodes.every(b=>b.getAttribute('aria-hidden')==='true' &&
    b.querySelector('img')?.src.endsWith('/art/lola.webp') && b.querySelector('canvas')?.width===96)));
  const maps=page.locator('#pause-guidance > div > canvas.pause-map');
  assert.deepEqual(await maps.evaluateAll(nodes=>nodes.map(c=>c.getAttribute('aria-label'))),
    ['Mini-carte · Joueur 1','Mini-carte · Joueur 2']);
  await snapshot('pause-duel');
  const clock=page.locator('#pause-guidance .pause-clock');
  const frozen=await clock.textContent();
  assert.match(frozen,/^\d+:\d{2}\.\d{2}$/);
  assert.equal(await clock.getAttribute('aria-hidden'),'true');
  assert.match(await page.locator('#pause-guidance .pause-duration').textContent(),/^Temps écoulé, /);
  await poll();
  assert.equal(await clock.textContent(),frozen);
  const readings=await page.locator('#pause-guidance .pause-reading').allTextContents();
  assert.equal(readings.length,2);
  for (const [i,reading] of readings.entries()) {
    assert.ok(reading.includes('Joueur '+(i+1)+', position '),reading);
    assert.match(reading,/tour [1-3] sur 3/);
    const dots=page.locator('#pause-guidance .pause-gates').nth(i);
    assert.equal(await dots.getAttribute('aria-hidden'),'true');
    const passed=await dots.locator('[data-step=passed]').count();
    assert.ok(reading.endsWith('portes validées, '+passed+' sur 3'),reading);
    assert.deepEqual(await dots.locator('span').allTextContents(),[1,2,3].map(n=>n<=passed?'✓':String(n)));
  }
  assert.equal(await page.locator('#panel-actions button:focus').textContent(),'Reprendre');
  await click('Reprendre');
  await page.locator('#pause').press('Space');
  await page.getByRole('button',{name:'Retour au garage',exact:true}).press('Enter');
  await poll();
  assert.ok(await page.locator('#go').evaluate(el=>{
    const box=el.getBoundingClientRect();
    return el===document.activeElement && box.top>=7 && box.bottom+7<=innerHeight;
  }),'Start and its focus ring should be visible after leaving a duel');
  console.log('Duel · two identical drivers, independent keyboards, four touches, resize and overhead lock passed');

  await page.locator('#controls-1').selectOption('pad');
  await page.locator('#controls-2').selectOption('pad');
  await click('Prendre le départ');
  await page.getByText(/J1 · Relâche/).waitFor();
  await menu(1);
  await page.getByText(/J2 · Relâche/).waitFor();
  await menu(1);
  assert.ok(await page.locator('#panel').isVisible(),'one pad cannot own both seats');
  await menu(0);
  await running();
  // Once the settings fill a short phone, going back up must reach the
  // two drivers' directions before wrapping to "Retour au garage".
  await page.setViewportSize({width:560,height:320});
  await menu(1);
  const guidance=page.getByRole('group',{name:'Guidage au volant'});
  await guidance.waitFor();
  await snapshot('pause-duel-compact');
  assert.ok(await badges.evaluateAll(nodes=>nodes.every(node=>{
    const box=node.querySelector('canvas').getBoundingClientRect();
    return box.width>=30 && box.right<=node.nextElementSibling.getBoundingClientRect().left;
  })),'compact crews fit beside the two seat labels');
  assert.ok(await maps.evaluateAll(nodes=>nodes.length===2 && nodes.every(c=>c.clientWidth>=100)));
  const insidePause=node=>node.evaluate(el=>{
    const body=el.closest('#panel-body').getBoundingClientRect(), row=el.getBoundingClientRect();
    return row.top>=body.top-1 && row.bottom<=body.bottom+1 && row.height>0;
  });
  assert.ok(await insidePause(guidance));
  await menu(1,12);
  await menu(1,0);
  const settings=page.locator('#panel .race-settings[open]');
  await settings.waitFor();
  for (const key of ['music','effects','night','haptics']) {
    await menu(1,13);
    const row=settings.locator('label:has([data-setting="'+key+'"]:focus)');
    assert.ok(await insidePause(row),'full focus ring for '+key);
  }
  assert.ok(!await insidePause(guidance));
  for(let i=0;i<5;i++) await menu(1,12);
  assert.ok(await guidance.evaluate(el=>el===document.activeElement));
  assert.ok(await insidePause(guidance));
  const zoom=await page.addStyleTag({content:'#pause-guidance {font-size:32px}'});
  assert.ok(!await insidePause(guidance));
  assert.ok(await guidance.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no horizontal scroll at 200%');
  await menu(1,13);
  assert.ok(await guidance.evaluate(el=>el===document.activeElement && el.parentElement.scrollTop>0));
  await menu(1,12);
  assert.ok(await guidance.evaluate(el=>el.parentElement.scrollTop===0));
  await zoom.evaluate(el=>el.remove());
  await page.keyboard.press('Tab');
  assert.ok(await settings.locator('summary').evaluate(el=>el===document.activeElement));
  await menu(1,1);
  await running();
  await page.setViewportSize({width:640,height:390});
  // A slow release of confirm or back must not brake or consume any
  // turbo after leaving pause. Player 1 has the two pedals reversed.
  for (const button of [0,1]) {
    await menu(1);
    await page.getByRole('heading',{name:'En pause'}).waitFor();
    await page.evaluate(b=>{window.pads[1].buttons[b].pressed=true;},button);
    await running();
    await poll(); await poll();
    assert.equal(await page.locator('#first-hud .braking').count(),0,'held menu button must not brake');
    assert.equal(await charge(1),1,'held menu button must not spend turbo');
    await page.evaluate(b=>{window.pads[1].buttons[b].pressed=false;},button);
    await poll();
  }
  // Same button on both controllers. P1 joined on index 1 with swapped
  // controls, P2 on index 0 with defaults. Menu confirm above is unchanged.
  await page.evaluate(()=>{for (const pad of window.pads.slice(0,2)) pad.buttons[0].pressed=true;});
  await page.waitForFunction(()=>document.querySelector('#meter-2').value<.92 && document.querySelector('#first-hud .braking'));
  assert.equal(await charge(1),1);
  assert.equal(await page.locator('#second-hud .braking').count(),0);
  await page.evaluate(()=>{window.pads[1].buttons[0].pressed=false;window.pads[0]=null;});
  await page.getByText(/Manette déconnectée.*J2/).waitFor();
  await snapshot('duel-unplugged');
  await menu(1);
  assert.ok(await page.locator('#panel').isVisible(),'J1 cannot steal J2');
  await menu(2);
  await running();
  await page.evaluate(()=>{window.pads[2]=null;});
  await click('J2 · Utiliser le clavier ou le tactile');
  await running();
  assert.ok(await page.locator('#touch-1').isHidden());
  assert.ok(await page.locator('#touch-2').isVisible());
  assert.deepEqual(await page.evaluate(()=>{
    for (const action of ['left','p2-left']) document.querySelector('[data-input="'+action+'"]').click();
    const pressed=[...document.querySelectorAll('.is-held')].map(b=>b.dataset.input);
    document.querySelector('#pause').click();
    return [pressed,document.querySelectorAll('.is-held').length];
  }),[['p2-left'],0],'only the local seat accepts a pulse, and pause clears it immediately');
  // Rotating while paused leaves just one action on the controller.
  // Return without a click that could scroll the garage or move focus.
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Reprendre',exact:true}).waitFor({state:'hidden'});
  await menu(1,0);
  assert.ok(await page.locator('#duel').evaluate(el=>{
    const option=el.closest('label').getBoundingClientRect();
    const hint=document.getElementById(el.getAttribute('aria-describedby'))?.getBoundingClientRect();
    return el===document.activeElement && el.checked && document.querySelector('#go').disabled &&
      option.top>=0 && hint?.height>0 && hint.bottom<=innerHeight;
  }),'Return focus to the duel checkbox and show the portrait warning');
  await page.setViewportSize({width:640,height:390});
  await page.waitForFunction(()=>!document.querySelector('#go').disabled);
  for (const mode of ['timeTrial','grandPrix']) {
    await chooseMode(page,mode);
    assert.ok(await page.locator('#duel').isDisabled());
    assert.equal(await page.locator('#view').inputValue(),'cockpit');
  }
  // In solo the same seat accepts touch, keyboard and a controller. A
  // replacement controller must not make the other two inputs inert.
  await chooseMode(page,'timeTrial');
  await click('Prendre le départ');
  await running();
  assert.equal(await page.locator('#meter').getAttribute('aria-label'),'Réserve de turbo');
  assert.equal(await page.locator('#touch-1 button').first().getAttribute('data-input'),'brake','solo restores the saved layout');
  const trial = await page.locator('#first-hud .timing').ariaSnapshot();
  assert.match(trial,/Lola Pop, Joueur 1, Chrono/);
  assert.doesNotMatch(trial,/position|Joueur 2/,'a solo stopwatch must not retain a duel rank');
  const braking=on=>page.waitForFunction(expected=>!!document.querySelector('#first-hud .braking')===expected,on);
  await page.evaluate(()=>{window.pads[1].buttons[0].pressed=true;});
  await braking(true);
  await page.evaluate(()=>{window.pads[1].connected=false;});
  await page.getByText(/Manette déconnectée.*J1/).waitFor();
  await page.evaluate(()=>{
    const pad=window.pads[1];
    pad.buttons[0].pressed=false;
    window.pads[0]={...pad,index:0,connected:true};
    window.pads[1]=null;
  });
  await menu(0);
  await running();
  await braking(false);
  await page.keyboard.down('ShiftLeft');
  await braking(true);
  await page.keyboard.up('ShiftLeft');
  await braking(false);
  const brake=await page.locator('[data-input="brake"]').boundingBox();
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',
    touchPoints:[{id:1,x:brake.x+brake.width/2,y:brake.y+brake.height/2}]});
  await braking(true);
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await braking(false);
  const camera=page.locator('#camera');
  await camera.press('Space');
  assert.equal(await page.locator('#view').inputValue(),'overhead');
  await camera.click();
  assert.equal(await page.locator('#view').inputValue(),'cockpit');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'screen');
  await page.keyboard.down('Space');
  assert.ok(await page.locator('[data-input="boost"].is-held').isVisible());
  await page.keyboard.up('Space');
  // Browser and assistive shortcuts must not steer, pause or change view.
  assert.ok(await page.evaluate(()=>[
    ['KeyL',{ctrlKey:true}], ['KeyP',{metaKey:true}], ['ArrowRight',{ctrlKey:true,altKey:true}]
  ].every(([code,keys])=>document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown',{code,...keys,bubbles:true,cancelable:true})))));
  // A large font used to run directly into the music slider in portrait.
  await page.setViewportSize({width:320,height:480});
  await page.locator('#pause').click();
  await page.addStyleTag({content:'html {font-size:22px}'});
  await page.locator('#panel .race-settings summary').click();
  for (const name of ['music','effects']) {
    await page.keyboard.press('Tab');
    const level=page.locator('#panel .mix-level:has([data-setting="'+name+'"]:focus)');
    assert.ok(await insidePause(level));
    assert.ok(await level.evaluate(el=>el.querySelector('input').getBoundingClientRect().top>=
      el.querySelector('span').getBoundingClientRect().bottom));
  }
  assert.deepEqual(errors,[]);
  console.log('Duel · pad ownership, pause, reassignment, keyboard fallback and solo modes passed');

  // A fresh demo drives both seats to the actual result panel. The local gap,
  // medals and fourth place must all fit above the two fixed actions.
  url.searchParams.set('demo','1');
  url.searchParams.set('lang','en');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:560,height:320});
  await page.evaluate(()=>{
    localStorage.setItem('turbo-ui-paint-0',JSON.stringify({lola:0xfd2466}));
    localStorage.setItem('turbo-ui-paint-1',JSON.stringify({papi:0x0cd399}));
  });
  await page.goto(url.href);
  await click('Lola Pop');
  await chooseMode(page,'championship');
  await click('Kitchen · Toast on the Run');
  await page.locator('#sound').uncheck();
  await page.locator('#duel').check();
  await page.locator('#second-driver').selectOption('papi');
  // Only a pad assigned during the race may operate the podium.
  await page.locator('#controls-1').selectOption('pad');
  await page.locator('#controls-2').selectOption('local');
  await page.locator('#go').click();
  await page.locator('#panel[open][data-kind=pause]').waitFor();
  await menu(0);
  const podium=page.locator('#panel[open] .race-podium');
  await podium.waitFor({timeout:240000});
  assert.equal(await page.locator('#panel').getAttribute('aria-describedby'),'duel-gap');
  assert.match(await page.locator('#duel-gap').getAttribute('aria-label'),/Player [12] ahead of Player [12]/);
  await page.evaluate(()=>document.fonts.ready);
  // Identify the car by driver, independently of finish order or points.
  const standings=page.locator('ol[aria-labelledby="cup-heading"]');
  assert.deepEqual(await standings.locator('.cup-score').allTextContents(),['1/3','0/3','0/3','0/3']);
  assert.equal(await standings.locator('.cup-score').first().getAttribute('aria-label'),'1 round won out of 3');
  assert.match(await podium.locator('li').last().getAttribute('aria-label'),/0 rounds won out of 3/);
  assert.deepEqual(await podium.locator('.round-wins').evaluateAll(rows=>
    rows.map(row=>row.querySelectorAll('.won').length)),[1,0,0,0]);
  assert.deepEqual(await standings.locator('.cup-meter').evaluateAll(bars=>
    bars.map(bar=>bar.style.getPropertyValue('--fill'))),[100/3+'%','0%','0%','0%']);
  for (const list of [podium,standings]) {
    const seats=list.locator('.podium-seat');
    assert.equal(await seats.count(),2);
    for (const n of [1,2]) {
      const tag=list.locator('.podium-seat[data-seat="'+n+'"]');
      assert.deepEqual(await tag.evaluate(el=>[
        getComputedStyle(el).backgroundColor,
        getComputedStyle(el,'::before').boxShadow!=='none'
      ]),[n===1?'rgb(98, 245, 242)':'rgb(255, 228, 59)',n===2]);
    }
  }
  function hasPaint(canvas,rgb) {
    const {width,height}=canvas;
    const {data}=canvas.getContext('2d').getImageData(0,0,width,height);
    let count=0;
    for (let i=0;i<data.length;i+=4) {
      if (data[i+3]===255 && (data[i]<<16|data[i+1]<<8|data[i+2])===rgb) count++;
    }
    return count>width*height*.02;
  }
  const crews=[[1,'Lola Pop','Raspberry',0xfd2466],[2,'Papi Biscotte','Mint',0x0cd399]];
  for (const [seat,driver,finish,paint] of crews) {
    const row=podium.locator('li').filter({hasText:driver});
    const points=standings.locator('li').filter({hasText:driver});
    assert.equal(await row.locator('.podium-seat').textContent(),'P'+seat);
    assert.equal(await points.locator('.podium-seat').textContent(),'Player '+seat);
    assert.ok((await row.getAttribute('aria-description')).endsWith(' · '+finish));
    assert.ok(await row.locator('.podium-car').evaluate(hasPaint,paint),'paint for '+driver);
  }
  const winner=podium.locator('li').first();
  const portrait=page.locator('.victory-lane .crew-badge[aria-hidden=true]');
  const seat=await winner.locator('.podium-seat').textContent();
  assert.equal(await portrait.locator('.podium-seat').textContent(),seat);
  const paint=crews.find(([n])=>'P'+n===seat)[3];
  const toy=portrait.locator('canvas');
  assert.ok(await toy.evaluate(hasPaint,paint),'victory paint matches the first finisher');
  assert.deepEqual(await toy.evaluate(el=>[el.width,el.height]),[192,144]);
  await portrait.locator('img').evaluate(img=>img.decode());
  for (const [width,height] of [[960,620],[760,541],[800,400],[640,360],[560,320]]) {
    await page.setViewportSize({width,height});
    const shown=await page.locator('#panel-body').evaluate(body=>{
      const box=body.getBoundingClientRect();
      const visible=[...body.querySelectorAll('#duel-gap,.race-podium li')].filter(node=>{
        const rect=node.getBoundingClientRect();
        return rect.top>=box.top-1 && rect.bottom<=box.bottom+1 && rect.height>0;
      });
      return [visible.length,body.scrollWidth<=body.clientWidth,
        [...document.querySelectorAll('#panel-actions button')].every(button=>
          button.offsetHeight>=44 && button.getBoundingClientRect().bottom<=innerHeight)];
    });
    assert.deepEqual(shown,[5,true,true],'compact duel podium at '+width+' × '+height);
    assert.ok(await podium.evaluate(list=>[...list.children].every(row=>{
      const time=row.querySelector('.podium-time').getBoundingClientRect();
      const wins=row.querySelector('.round-wins');
      return wins.children.length===3 && wins.offsetWidth>0 &&
        wins.getBoundingClientRect().left>=time.right &&
        wins.getBoundingClientRect().right<=row.getBoundingClientRect().right;
    })),'three win slots beside every clock at '+width);
    assert.ok(await portrait.evaluate(el=>{
      const face=el.querySelector('img').getBoundingClientRect();
      const car=el.querySelector('canvas').getBoundingClientRect();
      return face.width>0 && car.width>0 && car.left>face.left+face.width*.68;
    }),'the car must leave the winning driver visible');
    assert.equal(await podium.locator('.podium-car:visible').count(),4);
  }
  assert.ok(await podium.evaluate(list=>[...list.children].every(row=>
    row.querySelector('.podium-time').getBoundingClientRect().top>=
    row.querySelector('strong').getBoundingClientRect().bottom-1)));
  await snapshot('duel-podium');
  // A last-place retirement can force the row onto two lines in the
  // compact championship layout. Keep it clear of the next round.
  for (const width of [568,600,710]) {
    await page.setViewportSize({width,height:320});
    assert.ok(await podium.evaluate(list=>{
      const body=list.parentElement, row=list.lastElementChild;
      const name=row.querySelector('strong').lastChild, time=row.querySelector('.podium-time');
      const original=[name.data,time.textContent];
      body.scrollTop=0;
      name.data='Prune Panique';
      time.textContent='Abandon';
      const bottom=body.getBoundingClientRect().bottom;
      const fits=[row,time].every(el=>el.getBoundingClientRect().bottom<=bottom+1);
      [name.data,time.textContent]=original;
      return fits;
    }),'last championship result at '+width+' × 320');
  }
  await page.setViewportSize({width:560,height:320});
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
  assert.equal(await page.locator('#panel-body h3 + ol:not(.race-podium) li').count(),4);
  // A readable name alone isn't enough if the stopwatch, margin and points
  // stay at 16px. The narrow podium should put the clock below the driver.
  assert.ok(await podium.evaluate(list=>{
    const body=list.parentElement;
    const size=parseFloat(getComputedStyle(document.documentElement).fontSize);
    const large=el=>parseFloat(getComputedStyle(el).fontSize)>=size;
    return body.scrollWidth<=body.clientWidth && large(body.querySelector('#duel-gap strong')) &&
      large(body.querySelector('#cup-heading + ol li')) && [...list.children].every(row=>{
        const name=row.querySelector('strong'), time=row.querySelector('.podium-time');
        const clock=time.getBoundingClientRect(), bounds=row.getBoundingClientRect();
        return large(time) && time.scrollWidth<=time.clientWidth &&
          clock.top>=name.getBoundingClientRect().bottom-1 &&
          clock.left>=bounds.left && clock.right<=bounds.right && clock.bottom<=bounds.bottom;
      });
  }),'times, margins and points must follow text enlargement without clipping');
  assert.equal(await podium.locator('.podium-car:visible').count(),0);
  assert.ok(await standings.evaluate(list=>[...list.children].every(row=>{
    const points=row.querySelector('.cup-score'), box=points.getBoundingClientRect();
    const name=row.querySelector('strong').getBoundingClientRect();
    return parseFloat(getComputedStyle(points).fontSize)>=parseFloat(getComputedStyle(document.documentElement).fontSize)
      && box.right<=row.getBoundingClientRect().right+1 && (box.top>=name.bottom-1 || box.left>=name.right-1);
  })),'points remain clear of both player names at double text size');
  await snapshot('duel-podium-large');
  // The winner and the margin share the podium's gamepad stop. Return
  // from the standings without skipping either of them at large text.
  for (const [width,height] of [[760,541],[1024,768]]) {
    await page.setViewportSize({width,height});
    await standings.focus();
    await standings.evaluate(el=>el.scrollIntoView({block:'end'}));
    const body=page.locator('#panel-body');
    assert.ok(await body.evaluate(el=>el.scrollTop>0));
    for (let press=0;press<10 && await body.evaluate(el=>el.scrollTop>1);press++) {
      await menu(0,12);
      assert.ok(await podium.evaluate(el=>document.activeElement===el));
    }
    assert.ok(await body.evaluate(el=>el.scrollTop<=1 && ['.victory-lane','#duel-gap'].every(sel=>{
      const r=el.querySelector(sel).getBoundingClientRect(), box=el.getBoundingClientRect();
      return r.top>=box.top-1 && r.bottom<=box.bottom+1;
    })),'winner and margin back in view at '+width);
    if (width===760) assert.ok(await podium.evaluate(el=>el.lastElementChild.getBoundingClientRect().bottom<=
      el.parentElement.getBoundingClientRect().bottom+1),'fourth time above the next round');
    await menu(0,12);
    assert.ok(await podium.evaluate(el=>document.activeElement!==el),'the pad can leave the podium at the top');
  }
  await page.setViewportSize({width:320,height:568});
  await page.locator('.gp-replay summary').focus();
  await menu(0,12);
  assert.ok(await standings.evaluate(list=>{
    const area=list.parentElement.getBoundingClientRect();
    const notice=list.nextElementSibling.getBoundingClientRect();
    return list.matches(':focus') && Math.abs(notice.bottom-area.bottom)<=1;
  }),'the save notice is reachable on the way up from the replay');
  const cupTitle=page.locator('#cup-heading');
  for (let press=0;press<12 && !await insidePause(cupTitle);press++) await menu(0,12);
  assert.ok(await insidePause(cupTitle) && await standings.evaluate(el=>el.matches(':focus')),
    'the intermediate heading can be read before moving back to the podium');
  await menu(0,12);
  assert.ok(await podium.evaluate(el=>el.matches(':focus')));
  await menu(0,13);
  assert.ok(await insidePause(cupTitle) && await standings.evaluate(el=>el.matches(':focus')),
    'the first page of points starts with the title even without a champion');
  await page.setViewportSize({width:560,height:320});
  await podium.focus();
  assert.ok(await podium.evaluate(list=>document.activeElement===list));
  assert.ok(await page.locator('#panel-body').evaluate(body=>{
    body.scrollTop=body.scrollHeight;
    return body.scrollTop>0 && body.scrollTop+body.clientHeight>=body.scrollHeight-1;
  }));
  // Both players can inspect their own finish even in reduced motion.
  // A change of viewpoint updates the same canvas and accessible slider.
  const summary=page.getByText('Replay the duel',{exact:true});
  const replay=page.locator('.gp-viewer'), seats=replay.locator('.gp-seats button');
  const plan=replay.locator('canvas[role=img]');
  const toys=seats.locator('.crew-badge canvas[aria-hidden=true]');
  assert.equal(await toys.count(),0,'no replay cars drawn on the unopened podium');
  await summary.press('Enter');
  await replay.locator('.gp-seats [aria-pressed=true]:focus').waitFor();
  assert.equal(await seats.count(),2);
  assert.ok(await insidePause(seats.first()),'selected driver in view at double text size');
  await seats.nth(1).press('Enter');
  assert.equal(await seats.nth(1).getAttribute('aria-pressed'),'true');
  assert.ok(await replay.evaluate(el=>el.parentElement.parentElement.scrollWidth<=
    el.parentElement.parentElement.clientWidth+1 && [...el.querySelectorAll('button[aria-pressed]')].every(
      b=>b.clientHeight>=44 && b.scrollWidth<=b.clientWidth+1)),'duel clips at double text size');
  await page.setViewportSize({width:320,height:650});
  await poll();
  assert.ok(await insidePause(seats.nth(1)) && await seats.nth(1).evaluate(el=>el.matches(':focus')),
    'the selected driver stays in view after rotating with the replay open');
  assert.ok(await seats.evaluateAll(buttons=>buttons.every(button=>{
    const time=button.querySelector('strong');
    return time.clientHeight>0 && time.clientHeight<=parseFloat(getComputedStyle(time).lineHeight)+1 &&
      time.scrollWidth<=time.clientWidth+1 && button.scrollWidth<=button.clientWidth+1;
  })),'both official times fit on one line at 320px and double text size');
  await page.setViewportSize({width:560,height:320});
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  assert.equal(await toys.count(),2);
  const firstToy=await toys.first().elementHandle();
  for (const [number,driver,finish,paint] of crews) {
    const seat=number-1, label='Player '+number+', '+driver;
    const button=seats.nth(seat);
    await button.tap();
    assert.equal(await button.locator('.podium-seat').textContent(),'P'+number);
    assert.ok((await button.getAttribute('aria-description')).endsWith(' · '+finish));
    assert.equal(await button.locator('strong').textContent(),
      await podium.locator('li').filter({hasText:driver}).locator('.podium-time').textContent());
    assert.ok(await toys.nth(seat).isVisible());
    assert.ok(await toys.nth(seat).evaluate(hasPaint,paint),'replay paint for '+driver);
    assert.ok((await button.getAttribute('aria-label')).startsWith(label));
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal(await seats.nth(1-seat).getAttribute('aria-pressed'),'false');
    assert.equal(await plan.count(),1);
    assert.ok((await plan.getAttribute('aria-label')).includes(label));
    const slider=replay.getByRole('slider',{name:'Replay position, '+label});
    assert.equal(await slider.inputValue(),await slider.getAttribute('max'));
    await slider.press('Home');
    await slider.press('ArrowRight');
    assert.equal(await slider.inputValue(),'1');
    assert.ok(await insidePause(plan) && await insidePause(replay.locator('.gp-transport')),
      'map and playback time visible together for '+driver);
    assert.match(await slider.getAttribute('aria-valuetext'),
      /^\d\.\d{2} seconds? of \d\.\d{2} seconds?(?: · Brake)?(?: · Turbo)?(?: · (?:Jump|Landing))?$/);
    assert.ok(await replay.locator('.gp-transport button').isHidden());
  }
  // Changing the system preference must keep the second player's
  // chosen frame and accessible viewpoint, even while paused.
  const playback=replay.locator('.gp-transport button');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await playback.waitFor({state:'visible'});
  await playback.focus();
  await page.setViewportSize({width:320,height:568});
  await poll();
  assert.ok(await playback.evaluate(el=>el.matches(':focus')) && await insidePause(plan) &&
    await insidePause(replay.locator('.gp-transport')),'portrait playback keeps the map and controls in view');
  await page.emulateMedia({reducedMotion:'reduce'});
  await playback.waitFor({state:'hidden'});
  await page.setViewportSize({width:560,height:320});
  await poll();
  assert.ok(await insidePause(plan) && await insidePause(replay.locator('.gp-transport')));
  assert.ok(await replay.getByRole('slider').evaluate(el=>el===document.activeElement && el.value==='1'));
  assert.equal(await seats.nth(1).getAttribute('aria-pressed'),'true');
  await snapshot('duel-replay');
  // Back belongs to the open replay first. Reopening should restore the
  // second seat without sending either player back to the garage.
  await page.keyboard.press('Escape');
  await replay.waitFor({state:'hidden'});
  assert.ok(await summary.evaluate(el=>el===document.activeElement));
  assert.ok(await insidePause(summary));
  await menu(0,0);
  await replay.locator('.gp-seats .pad-focus:focus').waitFor();
  assert.ok(await toys.first().evaluate((el,first)=>el===first,firstToy),'reuse car on reopening');
  assert.ok(await seats.nth(1).evaluate(el=>el===document.activeElement));
  await menu(0,13);
  const range=replay.locator('input:focus');
  const end=Number(await range.inputValue());
  await menu(0,14);
  assert.equal(Number(await range.inputValue()),end-1);
  await menu(0,1);
  assert.ok(await replay.isHidden());
  assert.ok(await summary.evaluate(el=>el.matches('.pad-focus:focus')));
  assert.ok(await insidePause(summary));
  assert.ok(await podium.isVisible());
  // A spare controller cannot take over an occupied seat on the podium.
  await menu(1);
  await menu(1,13);
  assert.ok(await summary.evaluate(el=>el===document.activeElement));
  await page.evaluate(()=>{ window.pads[0]=null; });
  await poll();
  const reconnect=page.locator('#podium-pad');
  assert.match(await reconnect.innerText(),/P1.*Controller disconnected.*Options or Menu/s);
  assert.ok(await reconnect.evaluate(el=>el.scrollWidth<=el.clientWidth &&
    el.getBoundingClientRect().bottom<=document.getElementById('panel-body').getBoundingClientRect().top));
  assert.ok(await insidePause(summary),'the reconnect notice keeps the focused replay in view');
  await snapshot('duel-reconnect');
  await menu(1,13);
  assert.ok(await summary.evaluate(el=>el===document.activeElement));
  await menu(1);
  assert.ok(await reconnect.isHidden());
  assert.ok(await summary.evaluate(el=>el===document.activeElement),'Menu only reconnects the pad');
  await menu(1,13);
  assert.ok(await page.locator('#panel-actions .primary:focus.pad-focus').isVisible(),
    'a replacement pad can navigate the podium');
  assert.ok(await podium.isVisible());
  assert.deepEqual(errors,[]);
  console.log('Duel · four finishers, local gap, keyboard focus and scrollable standings passed');
} catch (error) {
  console.error(errors,await page.locator('body').innerText());
  await snapshot('duel-error');
  throw error;
} finally {
  await browser.close();
}
