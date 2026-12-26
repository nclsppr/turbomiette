import {garagePad} from './garage-pad.mjs';
import {qualifyModeMenu} from './qualify-mode-menu.mjs';
import {qualifyGarageLoading} from './qualify-garage-loading.mjs';
import { chooseMode, readMode } from './choose-mode.mjs';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createEngine} from '../src/engine.js';
import {progressBook} from '../src/progress-book.js';
import {tr} from '../src/i18n.js';
import {routeOutline,routePreview} from '../src/route-preview.js';

const url=new URL(process.argv[2]),output=process.argv[3];
url.searchParams.set('quality','low');
url.searchParams.delete('demo');
const engine=await createEngine(await fetch(new URL('./runtime/race.wasm',url)));
const storage={};
const book=progressBook(engine.catalog.grandPrix,{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v});
engine.start({mode:'special',specialStageID:'seau-express',seed:42});
for(let i=0;i<1200;i++) {
  const state=engine.step(.25,{},1.65,true,true);
  if(state.phase==='finished') {
    book.podium({id:'first-stage',owner:0},state);
    break;
  }
}
assert.deepEqual(book.player(0).stages,['seau-express']);
const browser=await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:process.env.BROWSER_QA_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]
});
const page=await browser.newPage({viewport:{width:1366,height:850}});
page.setDefaultTimeout(90000);
const errors=[], kitRequests=[];
page.on('request',request=>{
  if(new URL(request.url()).pathname.includes('/art/kits/'))kitRequests.push(request.url());
});
page.on('pageerror',e=>errors.push(e.message));
async function capture(name) {
  if(!output)return;
  await mkdir(output,{recursive:true});
  await page.screenshot({path:join(output,name+'.png'),fullPage:true});
}
async function decodedSource(locator) {
  return locator.evaluate(async image=>{await image.decode();return image.currentSrc;});
}
try {
  await qualifyGarageLoading(browser,url);
  await qualifyModeMenu(browser,url,engine.catalog);
  await page.addInitScript(saved=>{
    for(const [k,v] of Object.entries(saved))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);
  },storage);
  const runtime=page.waitForRequest(request=>new URL(request.url()).pathname.includes('/runtime/race.wasm'));
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  async function checkCompactStart() {
    assert.ok(await page.evaluate(async()=>{
      // Closing the mode picker can leave the pointer over a new track.
      // Mid-lift Chromium can report 43.999996px for a 44px target.
      const lifts=document.querySelector('#tracks').getAnimations({subtree:true})
        .filter(animation=>animation.transitionProperty==='transform');
      await Promise.allSettled(lifts.map(animation=>animation.finished));
      const box=selector=>document.querySelector(selector).getBoundingClientRect();
      const start=box('#go'), sound=box('#sound'), badge=box('#crew-1 span');
      // Include the focus outline, and measure from the top even if a
      // preceding keyboard or pointer action has scrolled the page.
      const shortcut=box('#switch-tracks'), map=box('.map-preview');
      return shortcut.width>=44 && shortcut.height>=44 && shortcut.left>=0 &&
        shortcut.right<=innerWidth && shortcut.bottom<=box('#tracks').top+1 &&
        (shortcut.right<=map.left+map.width/2 || shortcut.left>=map.right || shortcut.bottom<=map.top+1) &&
        start.height>=44 && start.bottom+scrollY+6<=innerHeight &&
        (sound.bottom<=start.top || sound.right<start.left) &&
        badge.left>=box('#vehicle-image').right-1 && badge.right<=box('.pilot-head').right &&
        document.documentElement.scrollWidth<=innerWidth &&
        Array.from(document.querySelectorAll('#drivers button')).every(b=>{
          const {width,height}=b.getBoundingClientRect();
          return width>=44 && height>=44;
        }) &&
        Array.from(document.querySelectorAll('#tracks button')).every(b=>{
          const {width,height}=b.getBoundingClientRect();
          return width>=44 && height>=44 && (b.querySelector('img').offsetWidth || b.querySelector('span').offsetWidth);
        });
    }),'Compact start, track buttons or 3D preview obscured at '+JSON.stringify(page.viewportSize()));
  }
  // Prune reaches 100 in speed, Papi in grip. Both three-digit
  // readings must fit next to their labels without covering the car.
  const originalDriver=await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id');
  for (const [width,height] of [[320,480],[540,320]]) {
    await page.setViewportSize({width,height});
    for (const [id,maximum] of [['prune','speed'],['papi','grip']]) {
      await page.locator('#drivers [data-id="'+id+'"]').press('Enter');
      await checkCompactStart();
      assert.ok(await page.locator('.pilot-info').evaluate((info,maximum)=>{
        const box=node=>node.getBoundingClientRect();
        const photo=box(document.querySelector('#vehicle-image'));
        const workshop=box(document.querySelector('#workshop'));
        const meters=[...info.querySelectorAll('meter')];
        return meters.length===2 && info.querySelector('#'+maximum).value===100 && meters.every(meter=>{
          const label=box(meter.previousElementSibling),value=box(meter.nextElementSibling),bar=box(meter);
          return label.width>0 && label.right<=value.left && value.width>0 && value.right<=bar.right+1 &&
            meter.nextElementSibling.textContent===String(meter.value) && bar.width>=44 && bar.height>=3 &&
            bar.top>=Math.max(label.bottom,value.bottom) && bar.bottom<=workshop.top && bar.right<=photo.left;
        });
      },maximum),'Hidden or overlapping ratings for '+id+' at '+width);
    }
  }
  await page.locator('#drivers [data-id="'+originalDriver+'"]').press('Enter');
  await page.evaluate(()=>scrollTo(0,0));
  for (const [width,height] of [[320,480],[320,568],[320,761],[390,844],[540,320],[560,320],[633,320],[634,320],[844,390],[768,1024],[1280,720],[1366,768],[1920,1080]]) {
    await page.setViewportSize({width,height});
    if(width<=700 || height<=390)await checkCompactStart();
    const go=await page.locator('#go').boundingBox();
    assert.ok(go.y>=0 && go.y+go.height<=height,'Start off screen at '+width+'×'+height);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
  }
  await page.setViewportSize({width:1366,height:850});
  await page.locator('#sound').uncheck();
  const revision=new URL((await runtime).url()).searchParams.get('v');
  const poster=page.locator('#track-image');
  const trackButton=id=>page.locator('#tracks [data-id="'+id+'"]');
  const stages=engine.catalog.season.stages;
  function artwork(id) {
    const expected=new URL('./art/'+id+'.webp',url);
    if(revision)expected.searchParams.set('v',revision);
    return expected.href;
  }
  // A focused thumbnail should identify its course before the player
  // confirms. The shortcut must not cover a gate on the map behind it.
  async function checkPhonePicker() {
    assert.ok(await page.evaluate(()=>{
      const box=selector=>document.querySelector(selector).getBoundingClientRect();
      const shortcut=box('#switch-tracks'), poster=box('#track-image');
      return shortcut.right<=poster.left+1 && poster.width>0 &&
        box('#tracks').bottom+scrollY<=innerHeight &&
        [...document.querySelectorAll('#tracks button')].every(button=>{
          const label=button.querySelector('span'), image=button.querySelector('img');
          const bounds=label.getBoundingClientRect();
          return image.offsetHeight>0 && label.offsetHeight>0 &&
            label.scrollWidth<=label.clientWidth+1 && bounds.top>=image.getBoundingClientRect().bottom-1 &&
            bounds.bottom<=button.getBoundingClientRect().bottom;
        });
    }),'Track name hidden or illustration obscured at '+JSON.stringify(page.viewportSize()));
  }
  // Measure directly after enabling the second seat, before any selector
  // or button interaction could bring the rest of the form into view.
  async function checkDuelStart(lang) {
    const duel=page.locator('#duel');
    for (const [width,height] of [[1280,720],[1024,768],[844,390]]) {
      await page.setViewportSize({width,height});
      const largeText=height===390 && await page.addStyleTag({content:'#garage #duel-help {font-size:26px}'});
      await page.evaluate(()=>scrollTo(0,0));
      await duel.press('Space');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
      assert.ok(await duel.evaluate((input,large)=>{
        const box=selector=>document.querySelector(selector).getBoundingClientRect();
        const option=box('#duel-option'), start=box('#go');
        if (!input.checked || input!==document.activeElement || option.top<7 || option.bottom>innerHeight) return false;
        // On a short phone the enlarged instructions take another screen.
        if (large) return option.top<=9 && start.bottom>innerHeight;
        return ['#second-driver','#controls-1','#controls-2','#go:enabled'].every(selector=>{
          const field=box(selector);
          return field.height>0 && field.top>=option.bottom && field.bottom+7<=innerHeight;
        });
      },!!largeText),'Duel option, controls or Start out of view at '+width+' in '+lang);
      if (largeText) {
        for (let i=0;i<12 && !await page.locator('#go:focus').count();i++) await page.keyboard.press('Tab');
        assert.ok(await page.locator('#go').evaluate(button=>button===document.activeElement &&
          button.getBoundingClientRect().bottom+6<=innerHeight),'Tab to Start with enlarged instructions in '+lang);
        await largeText.evaluate(el=>el.remove());
      }
      await duel.uncheck();
    }
  }
  // Rotate after choosing two players. The size hint belongs beside
  // the checkbox, and the second driver's car must stay clear of the badge.
  async function checkPhoneDuel(lang) {
    const duel=page.locator('#duel'), warning=page.locator('#duel-size');
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>scrollTo(0,0));
    await duel.press('Space');
    await warning.waitFor();
    assert.ok(await page.isChecked('#duel') && await page.isDisabled('#go'));
    assert.ok(await warning.evaluate(node=>{
      const hint=node.getBoundingClientRect(), option=document.querySelector('#duel');
      return option===document.activeElement && option.getAttribute('aria-describedby')===node.id &&
        hint.top>=option.getBoundingClientRect().bottom && hint.height>0 && hint.bottom<=innerHeight;
    }),'Duel size warning out of reach in '+lang);
    assert.match(await warning.textContent(),lang==='en'?/landscape/:/paysage/);
    const second=page.getByRole('combobox',{name:tr('Pilote J2',lang),exact:true});
    const saved=await second.inputValue();
    for (const [width,height] of [[560,320],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>!document.querySelector('#go').disabled);
      assert.ok(await warning.isHidden());
      assert.equal(await duel.getAttribute('aria-describedby'),null);
      // Even La Popcornette must fit without pushing the legend off screen
      // or changing the accessible name of the selector.
      for (const {id,vehicleName} of engine.catalog.drivers) {
        await second.selectOption(id);
        assert.ok(await second.evaluate((select,name)=>{
          const box=selector=>document.querySelector(selector).getBoundingClientRect();
          const car=select.labels[0].querySelector('#second-vehicle-name');
          if (!car || car.innerText!==name) return false;
          document.querySelector('#go').scrollIntoView({block:'end'});
          const badge=box('#crew-2 span'), image=box('#second-image');
          const tag=car.getBoundingClientRect(), field=select.getBoundingClientRect();
          return box('#duel-setup').top>=0 && box('#go').bottom+7<=innerHeight &&
            tag.width>0 && tag.height>0 && tag.left>=field.left && tag.right<=field.right+1 &&
            tag.bottom<=field.top && car.scrollWidth<=car.clientWidth+1 &&
            image.width>0 && badge.width>0 && (badge.left>=image.right-1 || badge.top>=image.bottom-1) &&
            [...document.querySelectorAll('#duel-setup select')].every(el=>el.offsetHeight>=44);
        },tr(vehicleName,lang)),'Second driver or Start cut off for '+id+' at '+width+' in '+lang);
      }
    }
    await second.selectOption(saved);
    await duel.uncheck();
  }
  // The pointer stays on the confirmed choice when focus moves, even on
  // a completed special or when both seats have chosen the same driver.
  async function checkPointer(row,id) {
    const marked=await row.locator('button').evaluateAll(buttons=>buttons.filter(b=>{
      const mark=getComputedStyle(b,'::before');
      return mark.content==='""' && mark.display!=='none' && parseFloat(mark.height)>0;
    }).map(b=>b.dataset.id));
    assert.deepEqual(marked,[id]);
  }
  async function checkMapBrief(id,lang='fr') {
    const stage=stages.find(item=>item.id===id);
    const brief=page.locator('#map-brief');
    if (!stage) {
      assert.equal(await brief.count(),0);
      assert.equal(await page.getAttribute('#panel','aria-describedby'),null);
      return;
    }
    const status=id==='seau-express' ? ' · '+tr('Terminé',lang) : '';
    assert.ok(await brief.isVisible());
    assert.equal(await page.getAttribute('#panel','aria-describedby'),'map-brief');
    assert.equal(await brief.getAttribute('role'),'status');
    assert.equal(await brief.textContent(),stage.laps+' '+tr('tours',lang)+status+' '+tr(stage.brief,lang));
  }
  async function checkMaps(ids, start = 0, cup = false) {
    const trigger = page.locator('#enlarge-circuit');
    const zoom = page.locator('.map-zoom');
    const selected = page.locator(cup ? '#tracks [aria-current=step]' : '#tracks [aria-pressed=true]');
    assert.equal(await trigger.getAttribute('aria-description'),await page.textContent('#track-name'));
    // Activate without giving the trigger focus, as some touch browsers do.
    await page.locator('#mode').focus();
    await trigger.evaluate(button=>button.click());
    const canChoose=!cup;
    const choose=page.locator('.map-choose');
    assert.equal(await choose.count(),canChoose ? 1 : 0,'Only selectable courses can change the start from the preview');
    async function checkPage(index) {
      const id = ids[index];
      assert.equal(await decodedSource(zoom.locator('img')),artwork(id));
      await checkMapBrief(id);
      assert.equal(await zoom.getAttribute('aria-description'),engine.catalog.artworkDescriptions[id]);
      assert.equal(await zoom.getAttribute('aria-pressed'),'false');
      assert.equal(await page.textContent('#panel-title small'),'Aperçu '+(index+1)+'/'+ids.length+' · Départ inchangé');
      if (canChoose) assert.equal(await choose.getAttribute('aria-label'),'Choisir · '+engine.catalog.tracks.find(t=>t.id===id).name);
    }
    for(let i=0;i<ids.length;i++) {
      await checkPage((start+i)%ids.length);
      await page.keyboard.press('ArrowRight');
    }
    const view=page.getByRole('button',{name:'Mini-carte',exact:true});
    const tour=page.locator('.map-tour');
    const car=zoom.locator('.map-car');
    assert.ok(await tour.isHidden());
    const layouts=[...engine.catalog.tracks,...engine.catalog.season.stages];
    await view.press('Enter');
    for(let i=0;i<ids.length;i++) {
      const id=ids[(start+i)%ids.length];
      const source=await decodedSource(zoom.locator('img'));
      assert.equal(source,routePreview(layouts.find(c=>c.id===id)),id+' route');
      const hints={
        breakfast:' · La confiture te ralentit · Café, ça glisse',
        'garage-workshop':' · Huile, ça glisse',
        'christmas-garden':' · Glace, ça glisse','etoile-polaire':' · Glace, ça glisse'
      };
      await checkMapBrief(id);
      assert.equal(await zoom.getAttribute('aria-description'),engine.catalog.artworkDescriptions[id]+(hints[id]??''));
      assert.equal(await view.getAttribute('aria-pressed'),'true');
      assert.equal(await car.count(),0);
      assert.equal(await tour.getAttribute('title'),'Aperçu');
      if (i===0) {
        await tour.press('Enter');
        const position=()=>car.evaluate(c=>c.style.transform);
        const first=await position();
        assert.equal(await tour.getAttribute('title'),'Pause');
        await page.waitForFunction(x=>document.querySelector('.map-car').style.transform!==x,first);
        await tour.press('Enter');
        const parked=await position();
        assert.equal(await tour.getAttribute('title'),'Reprendre');
        await zoom.press('Enter');
        assert.equal(await position(),parked);
        await tour.press('Enter');
        assert.equal(await zoom.getAttribute('aria-pressed'),'false');
        assert.equal(await tour.getAttribute('title'),'Pause');
      } else {
        const state=await tour.evaluate((button,byZoom)=>{
          // Stop before the first animation frame, right on the start.
          const zoom=document.querySelector('.map-zoom');
          button.click();
          const car=zoom.querySelector('.map-car');
          const start=car.style.transform;
          (byZoom ? zoom : button).click();
          const parked=car.style.transform;
          const tether=zoom.querySelector('.map-tether');
          const paused=button.title;
          if (!byZoom) zoom.click();
          const stable=zoom.getAttribute('aria-pressed')==='true' && parked===car.style.transform;
          button.click();
          return {
            parked:parked!==start && !!tether,paused,stable,
            resumed:car.style.transform===start && !zoom.querySelector('.map-tether') &&
              zoom.getAttribute('aria-pressed')==='false'
          };
        },i%2===1);
        assert.deepEqual(state,{parked:true,paused:'Reprendre',stable:true,resumed:true},id);
      }
      assert.equal(await selected.getAttribute('data-course'),ids[start]);
      await page.keyboard.press('ArrowRight');
    }
    await view.press('Enter');
    assert.equal(await view.getAttribute('aria-pressed'),'false');
    await checkPage(start);
    await zoom.click();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await zoom.getAttribute('aria-pressed'),'true','Arrows pan while enlarged');
    await page.getByRole('button',{name:'Carte précédente'}).click();
    await checkPage((start+ids.length-1)%ids.length);
    await page.keyboard.press('Escape');
    assert.ok(await trigger.evaluate(button=>button===document.activeElement));
    assert.equal(await selected.getAttribute('data-course'),ids[start]);
    assert.equal(await decodedSource(poster),artwork(ids[start]));
    if (!cup) return;

    // Each fixed stop can be inspected without choosing a new start.
    const saved=()=>page.evaluate(()=>['track','special-track'].map(k=>localStorage.getItem('turbo-ui-'+k)));
    const before=await saved();
    const stops=page.locator('#tracks button[aria-haspopup=dialog]:enabled');
    assert.equal(await stops.count(),ids.length);
    for (const [i,id] of ids.entries()) {
      const stop=stops.nth(i);
      await stop.click();
      await checkMapBrief(id);
      assert.equal(await decodedSource(zoom.locator('img')),routePreview(layouts.find(c=>c.id===id)));
      assert.equal(await view.getAttribute('aria-pressed'),'true');
      assert.equal(await choose.count(),0);
      assert.equal(await car.count(),0);
      await page.keyboard.press('ArrowRight');
      assert.equal(await decodedSource(zoom.locator('img')),routePreview(layouts.find(c=>c.id===ids[(i+1)%ids.length])));
      await page.keyboard.press('Escape');
      assert.ok(await stop.evaluate(b=>b===document.activeElement));
      assert.equal(await selected.getAttribute('data-course'),ids[start]);
      assert.equal(await decodedSource(poster),artwork(ids[start]));
      assert.deepEqual(await saved(),before);
    }
  }
  async function checkStageThumbnails(seasonal) {
    const cup=['season','promenadeCup'].includes(await readMode(page));
    for(const [index,{trackID,id,title}] of stages.entries()) {
      const classic=engine.catalog.tracks.find(track=>track.id===trackID);
      const place=await trackButton(trackID).locator('span').textContent();
      const name=seasonal?title:place+' · '+classic.name;
      assert.equal(await trackButton(trackID).getAttribute('aria-label'),cup?name+' · Manche '+(index+1)+'/3 · Mini-carte':name);
      assert.equal(await decodedSource(trackButton(trackID).locator('img')),artwork(seasonal?id:trackID));
    }
  }
  const selectedDriver=await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id');
  const driverButton=id=>page.locator('#drivers [data-id="'+id+'"]');
  async function checkCrew(selector,id) {
    const photo=page.locator(selector);
    assert.equal(await decodedSource(photo),artwork('vehicles/'+id));
    const driver=engine.catalog.drivers.find(d=>d.id===id);
    if (selector==='#second-image') assert.equal(await page.innerText('#second-vehicle-name'),driver.vehicleName);
    const description=await photo.getAttribute('alt');
    assert.ok(description.includes(driver.name) && description.includes(driver.vehicleName),description);
    if(id==='malia') assert.ok(description.includes('Pampy'));
    assert.ok(await photo.evaluate(image=>{
      const box=image.getBoundingClientRect();
      return box.width>0 && Math.abs(box.width*.75-box.height)<1;
    }),id+' illustration clipped');
  }
  async function checkKits(id) {
    const expected=artwork('kits/'+id);
    const rows=page.locator('.workshop[open] .kit-choice');
    assert.deepEqual(await rows.evaluateAll(buttons=>buttons.map(b=>b.dataset.kit)),['classic','raid','sprint']);
    assert.equal(await page.innerText('.kit-hero b'),engine.catalog.drivers.find(d=>d.id===id).vehicleName);
    for (const [column,x] of ['0%','50%','100%'].entries()) {
      const image=rows.nth(column).locator('img');
      assert.equal(await decodedSource(image),expected);
      assert.ok(await image.evaluate((node,x)=>{
        const box=node.getBoundingClientRect(),style=getComputedStyle(node);
        return node.naturalWidth===720 && node.naturalHeight===180 && node.alt==='' &&
          box.width>=50 && Math.abs(box.width*.75-box.height)<1 &&
          style.objectFit==='cover' && style.objectPosition===x+' 50%';
      },x),id+' body kit crop '+column);
    }
  }
  // The portrait strip has one Tab stop. Browsing with arrows leaves the
  // selected driver untouched until the user confirms the choice.
  await page.setViewportSize({width:320,height:480});
  const strip=page.locator('#drivers');
  const first=strip.locator('button').first(),last=strip.locator('button').last();
  async function visiblePortrait(selector) {
    await page.waitForFunction(selector=>{
      const strip=document.querySelector('#drivers');
      const pick=strip.querySelector(selector);
      if (!pick) return false;
      const row=strip.getBoundingClientRect(), box=pick.getBoundingClientRect();
      return box.left>=row.left+5 && box.right<=row.right-5;
    },selector,{timeout:3000});
  }
  await visiblePortrait('[aria-pressed=true]');
  await page.locator('#workshop').focus();
  await page.keyboard.press('Tab');
  await visiblePortrait(':focus[aria-pressed=true]');
  await page.keyboard.press('Home');
  assert.ok(await first.evaluate(b=>b===document.activeElement));
  await visiblePortrait(':focus');
  await page.keyboard.press('ArrowLeft');
  assert.ok(await last.evaluate(b=>b===document.activeElement));
  await visiblePortrait(':focus');
  assert.equal(await strip.locator('[aria-pressed=true]').getAttribute('data-id'),selectedDriver);
  await page.keyboard.press('ArrowRight');
  assert.ok(await first.evaluate(b=>b===document.activeElement));
  await page.keyboard.press('End');
  await page.keyboard.press('Space');
  await visiblePortrait(':focus[aria-pressed=true]');
  await checkCrew('#vehicle-image',await last.getAttribute('data-id'));
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('#mode').evaluate(b=>b===document.activeElement));
  await page.setViewportSize({width:560,height:320});
  await visiblePortrait('[aria-pressed=true]');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Home');
  await visiblePortrait(':focus');
  // A modified arrow must neither move focus nor start native scrolling.
  assert.ok(await first.evaluate(b=>!b.dispatchEvent(new KeyboardEvent('keydown',{
    key:'ArrowRight',shiftKey:true,bubbles:true,cancelable:true
  })) && b===document.activeElement));
  await page.keyboard.press('Tab');
  await visiblePortrait('[aria-pressed=true]');
  await page.keyboard.press('Shift+Tab');
  await visiblePortrait(':focus[aria-pressed=true]');
  assert.ok(await last.evaluate(b=>b===document.activeElement));

  // Exercise the game's actual polling loop. Horizontal motion wraps
  // inside the toolbar, vertical motion returns to the chosen driver.
  const modeBefore=await readMode(page);
  const pressPad=await garagePad(page);
  await page.locator('#workshop').focus();
  await pressPad(13); // down
  await visiblePortrait(':focus[aria-pressed=true]');
  await pressPad(15); // right, last to first
  await visiblePortrait(':focus');
  assert.ok(await first.evaluate(b=>b===document.activeElement));
  await pressPad(14); // left, first to last
  assert.ok(await last.evaluate(b=>b===document.activeElement));
  await pressPad(15);
  await pressPad(13);
  assert.ok(await page.locator('#mode').evaluate(b=>b===document.activeElement));
  assert.equal(await readMode(page),modeBefore);
  await visiblePortrait('[aria-pressed=true]');
  await pressPad(12); // up, no change until confirmed
  assert.ok(await last.evaluate(b=>b===document.activeElement));
  await pressPad(15);
  await pressPad(0);
  await checkCrew('#vehicle-image',await first.getAttribute('data-id'));
  await pressPad(13);
  await pressPad(12);
  await visiblePortrait(':focus[aria-pressed=true]');
  assert.ok(await first.evaluate(b=>b===document.activeElement));

  // At 560×320 the six circuits form two rows. Moving down from the
  // bedroom must reach the forest, not the garage to its right.
  const tracks=page.locator('#tracks');
  const focusedCourse=()=>tracks.evaluate(bar=>{
    const stops=bar.querySelectorAll('[tabindex="0"]');
    if (stops.length===1 && stops[0]===document.activeElement) return stops[0].dataset.course;
  });
  const original=await tracks.locator('[aria-pressed=true]').getAttribute('data-id');
  await trackButton('christmas-garden').click();
  // A pointer can suppress :focus-visible. Opening and closing a dialog
  // with the pad must still show which control will receive the next press.
  async function padFocus(selector) {
    assert.ok(await page.locator(selector).evaluate(el=>{
      const r=el.getBoundingClientRect();
      return document.activeElement===el && getComputedStyle(el).outlineStyle!=='none' &&
        r.top>=0 && r.bottom<=innerHeight;
    }),selector+' should have visible gamepad focus');
  }
  // The crew gallery has two rows of four on a short phone. Down must
  // follow the visible column. Moving the focus does not choose a driver.
  await page.locator('#crew-1').focus();
  await pressPad(0);
  const crewGrid=page.locator('.crew-gallery .drivers');
  const portraitAt=n=>'.crew-gallery .crew-pick:nth-child('+n+')';
  await pressPad(13);
  await padFocus(portraitAt(1));
  await pressPad(13);
  await padFocus(portraitAt(5));
  await pressPad(14);
  await padFocus(portraitAt(8));
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.locator(portraitAt(4)+':focus').count(),1);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator(portraitAt(1)+':focus').count(),1);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator(portraitAt(5)+':focus').count(),1);
  await checkPointer(crewGrid,await first.getAttribute('data-id'));
  await pressPad(0);
  await checkCrew('.crew-photo',await crewGrid.locator('button').nth(4).getAttribute('data-id'));
  await pressPad(13);
  await padFocus('#panel-actions .primary');
  await pressPad(12);
  await padFocus(portraitAt(5));
  await pressPad(12);
  await padFocus(portraitAt(1));
  await pressPad(0);
  await pressPad(12);
  await padFocus('.crew-toggle');
  await pressPad(1);
  await padFocus('#crew-1');
  // At large text sizes the last goal can be below the fold. It must be
  // readable with the pad and keyboard even though it can't be equipped.
  assert.deepEqual(kitRequests,[],'Kit previews must not load with the garage');
  await page.locator('#workshop').focus();
  await pressPad(0);
  const workshopDriver=await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id');
  await checkKits(workshopDriver);
  assert.deepEqual(kitRequests,[artwork('kits/'+workshopDriver)]);
  const workshopZoom=await page.addStyleTag({content:'.workshop :is(small,p) {font-size:22px}'});
  for (const kit of ['classic','raid','sprint']) {
    await pressPad(13);
    await padFocus('.kit-choice[data-kit='+kit+']');
  }
  const sprint=page.locator('.kit-choice[data-kit=sprint]');
  assert.ok(await sprint.evaluate(el=>{
    const box=el.closest('dialog').getBoundingClientRect(),row=el.getBoundingClientRect();
    return row.top>=box.top+8 && row.bottom<=box.bottom-8 && el.clientWidth===el.scrollWidth;
  }),'Sprint goal and focus ring should fit within the workshop');
  await pressPad(0);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('.kit-choice[data-kit=raid]:focus').count(),1);
  await page.keyboard.press('Tab');
  assert.ok(await sprint.evaluate(el=>document.activeElement===el));
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.workshop[open] [aria-pressed=true]').getAttribute('data-kit'),'classic');
  await pressPad(1);
  await workshopZoom.evaluate(el=>el.remove());
  await padFocus('#workshop');
  await page.locator('#enlarge-circuit').focus();
  await pressPad(0);
  await padFocus('#panel-actions .primary');
  await pressPad(15);
  assert.equal(await decodedSource(page.locator('.map-zoom img')),artwork(engine.catalog.tracks[0].id));
  await pressPad(13); // From the close button to the map
  const mapRing=()=>page.locator('#panel-body').evaluate(el=>getComputedStyle(el).outlineStyle);
  assert.equal(await mapRing(),'solid');
  await pressPad(0);
  assert.equal(await mapRing(),'solid');
  const scroll=()=>page.locator('#panel-body').evaluate(b=>[b.scrollLeft,b.scrollTop]);
  const [x,y]=await scroll();
  assert.ok(x>0 && y>0);
  await pressPad(15);
  await pressPad(13);
  const [right,down]=await scroll();
  assert.ok(right>x && down>y);
  assert.ok(await page.locator('.map-zoom[aria-pressed=true]:focus').count());
  await pressPad(14);
  await pressPad(12);
  assert.deepEqual(await scroll(),[x,y]);
  await pressPad(0);
  // Some touch and assistive activations leave the previous button
  // focused. The first directional press should already pan the map.
  await page.locator('#panel-actions .primary').focus();
  const mapText=await page.addStyleTag({content:`
    #panel[data-kind=circuit] #panel-title {font-size:37px}
    #panel[data-kind=circuit] #panel-title small {font-size:26px}
  `});
  const mapButton=page.locator('.map-zoom');
  assert.ok(await mapButton.evaluate(button=>{
    const frame=button.parentElement,dialog=button.closest('dialog');
    const map=button.querySelector('img').getBoundingClientRect();
    return map.width>0 && Math.abs(map.width*5/8-map.height)<1 &&
      [frame,dialog].every(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1);
  }),'Whole map with large text on a short phone');
  await mapButton.evaluate(button=>button.click());
  const [centre]=await scroll();
  await pressPad(15);
  assert.ok((await scroll())[0]>centre && await mapButton.evaluate(b=>b===document.activeElement));
  await pressPad(0);
  await mapText.evaluate(el=>el.remove());
  await pressPad(1);
  await padFocus('#enlarge-circuit');
  assert.equal(await decodedSource(poster),artwork('christmas-garden'));
  // The preview is non-destructive until its explicit choice is confirmed.
  await pressPad(0);
  await pressPad(15);
  await pressPad(12);
  await padFocus('.map-choose');
  assert.equal(await decodedSource(poster),artwork('christmas-garden'));
  await pressPad(0);
  await padFocus('#enlarge-circuit');
  assert.equal(await decodedSource(poster),artwork('breakfast'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('turbo-ui-track')),'breakfast');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('.map-choose:focus').count(),1);
  await page.keyboard.press('Enter');
  assert.equal(await decodedSource(poster),artwork('christmas-garden'));
  await page.locator('#help').focus();
  await pressPad(0);
  await padFocus('.bindings summary');
  // A player may start editing with the controller and then use a
  // keyboard. Back cancels the edit first and leaves the same key focused.
  await pressPad(0);
  await pressPad(13);
  const editKeys=page.locator('.bindings .key-grid button');
  const shortcuts=await editKeys.allTextContents();
  const keyInView=async()=>{
    await padFocus('.bindings .key-grid button:focus');
    assert.ok(await editKeys.first().evaluate(el=>{
      const dialog=el.closest('dialog').getBoundingClientRect(), control=el.getBoundingClientRect();
      return el===document.activeElement && control.top>=dialog.top+10 && control.bottom<=dialog.bottom-10;
    }),'the key and its outline must fit inside the help dialog');
  };
  await pressPad(0);
  assert.equal(await editKeys.first().getAttribute('aria-pressed'),'true');
  await pressPad(1);
  assert.ok(await page.locator('#panel').isVisible(),'Back during key capture should not close help');
  await keyInView();
  assert.deepEqual(await editKeys.allTextContents(),shortcuts);
  await pressPad(0);
  await keyInView();
  await page.keyboard.press('KeyC');
  assert.match(await page.locator('.bindings [role=status]').textContent(),/indisponible/);
  await page.keyboard.press('Tab');
  assert.ok(await editKeys.nth(1).evaluate(el=>el===document.activeElement),'Tab leaves key capture');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Tab');
  await keyInView();
  assert.deepEqual(await editKeys.allTextContents(),shortcuts,'Shift+Tab must not bind Shift');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await keyInView();
  assert.equal(await editKeys.first().getAttribute('aria-pressed'),'false');
  await pressPad(1);
  await padFocus('#help');
  // A focused element can be in the viewport but clipped by the dialog itself.
  const largeText=await page.addStyleTag({content:'#panel[data-kind=help] p {font-size:20px;line-height:1.45}'});
  await pressPad(0);
  await padFocus('.bindings summary');
  assert.ok(await page.locator('.bindings summary').evaluate(el=>{
    const dialog=el.closest('dialog').getBoundingClientRect(), control=el.getBoundingClientRect();
    return control.top>=dialog.top+8 && control.bottom<=dialog.bottom-8;
  }),'the gamepad outline must fit inside the help dialog with large text');
  // On a short screen, going straight to Lola's lesson skips the advice
  // between the key editor and the actions. Read it in both directions.
  await pressPad(12);
  await padFocus('.control-guide');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.bindings summary:focus').count(),1);
  const tips=page.getByRole('region',{name:'Comment jouer'});
  async function readTallSection(section,next) {
    const bounds=()=>section.evaluate(el=>{
      const panel=el.closest('dialog'), box=panel.getBoundingClientRect(), text=el.getBoundingClientRect();
      return {focused:el===document.activeElement && getComputedStyle(el).outlineStyle!=='none',
        top:text.top-box.top,bottom:box.bottom-text.bottom,scroll:panel.scrollTop,height:panel.clientHeight};
    });
    await pressPad(13);
    let view=await bounds();
    assert.ok(view.focused && view.top>=8 && view.bottom<0,'start at the first row');
    while(view.bottom<8){
      const prior=view;
      await pressPad(13);
      view=await bounds();
      assert.ok(view.focused && view.scroll>prior.scroll && view.scroll-prior.scroll<view.height,
        'each press reveals more text without skipping any lines');
    }
    assert.ok(view.bottom>=8,'last row and outline fit');
    await pressPad(13);
    await padFocus(next);
    await pressPad(12);
    view=await bounds();
    assert.ok(view.focused && view.bottom>=8,'return at the last row');
  }
  await readTallSection(tips,'#panel-actions .primary');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('.bindings summary:focus').count(),1);
  await pressPad(1);
  await largeText.evaluate(el=>el.remove());
  await padFocus('#help');
  await page.locator('#race-options summary').focus();
  await pressPad(0);
  await pressPad(13);
  await padFocus('#difficulty');
  assert.ok(await page.locator('#difficulty').evaluate(el=>el.getBoundingClientRect().bottom+7<=innerHeight));
  // A full Top 10 used to push the only focusable button below the fold.
  // Keep this independent of the live ranking and its time of update.
  await page.route('**/api/leaderboard?*',route=>{
    const {track,difficulty,rules}=Object.fromEntries(new URL(route.request().url()).searchParams);
    const entries=Array.from({length:10},(_,i)=>({alias:'Biscuit A000'+i,driver:'malia',timeMs:i===0?32050:35210+i*500}));
    return route.fulfill({json:{track,difficulty,rules:Number(rules),updatedAt:Date.now(),entries}});
  },{times:1});
  await page.locator('#online-board').focus();
  await pressPad(0);
  const board=page.getByRole('region',{name:'Classement en ligne'});
  await board.locator('li').last().waitFor();
  await padFocus('#panel-actions .primary');
  const rowVisible=li=>li.evaluate(el=>{
    const box=el.closest('#panel-body').getBoundingClientRect(), row=el.getBoundingClientRect();
    return row.top>=box.top && row.bottom<=box.bottom && el.scrollWidth<=el.clientWidth;
  });
  assert.ok(await rowVisible(board.locator('li').first()) && await rowVisible(board.locator('li').last()));
  assert.equal(await board.locator('li').first().locator('strong').textContent(),'0:32.05');
  assert.match(await board.locator('li').first().getAttribute('aria-label'),/arrivé en 32,05 secondes/);
  assert.match(await board.locator('li').last().getAttribute('aria-label'),/Position 10, Biscuit A0009, Malia Doux, arrivé en 39,71 secondes/);
  await page.keyboard.press('Shift+Tab');
  assert.ok(await board.evaluate(el=>el===document.activeElement));
  const boardZoom=await page.addStyleTag({content:'#panel-body {font-size:22px}'});
  assert.ok(!await rowVisible(board.locator('li').last()));
  for(let step=0;step<10 && !await rowVisible(board.locator('li').last());step++) await pressPad(13);
  assert.ok(await rowVisible(board.locator('li').last()),'read the last rank with large text');
  await pressPad(13);
  await padFocus('#panel-actions .primary');
  await pressPad(12);
  assert.ok(await board.evaluate(el=>el===document.activeElement));
  // At twice the root font size a single row left only 39px for both names.
  // Keep the rank beside the time and give the names room underneath.
  await boardZoom.evaluate(style=>{style.textContent='html {font-size:32px}';});
  await page.setViewportSize({width:320,height:480});
  assert.ok(await board.evaluate(section=>{
    const body=section.closest('#panel-body');
    return body.scrollWidth<=body.clientWidth && [...section.querySelectorAll('li')].every(row=>{
      const names=row.querySelector('span'), box=names.getBoundingClientRect();
      const rank=row.querySelector('b').getBoundingClientRect(), time=row.querySelector('strong').getBoundingClientRect();
      return parseFloat(getComputedStyle(names).fontSize)>=32 && row.scrollWidth<=row.clientWidth &&
        rank.right<=time.left && box.top>=Math.max(rank.bottom,time.bottom) && box.height<=3*32;
    });
  }),'large ranking names and times fit on a narrow phone');
  await board.evaluate(el=>{el.closest('#panel-body').scrollTop=0;});
  assert.equal(await board.locator('li img:visible').count(),0);
  assert.ok(await rowVisible(board.locator('li').first()),'first rank fits below the update time');
  for(let step=0;step<16 && !await rowVisible(board.locator('li').last());step++) await pressPad(13);
  assert.ok(await rowVisible(board.locator('li').last()),'read the last card with a gamepad');
  await pressPad(13);
  await padFocus('#panel-actions .primary');
  await page.setViewportSize({width:560,height:320});
  await pressPad(1);
  await boardZoom.evaluate(el=>el.remove());
  await padFocus('#online-board');

  // Distinct milliseconds must not look like a tie. Preserve the server's
  // order for true ties and show the same entries on an offline revisit.
  const drivers=['rita','papi','lola','bob','malia','gigi','baron','prune','malia','rita'];
  const times=[32050,32051,32059,32059,33000,34990,37005,40000,60001,66200];
  let offline=false;
  await page.route('**/api/leaderboard?*',route=>{
    if (offline) return route.abort();
    const {track,difficulty,rules}=Object.fromEntries(new URL(route.request().url()).searchParams);
    const entries=drivers.map((driver,i)=>({alias:'Brioche A000'+i,driver,timeMs:times[i]}));
    return route.fulfill({json:{track,difficulty,rules:Number(rules),updatedAt:Date.now(),entries}});
  },{times:2});
  for (offline of [false,true]) {
    await pressPad(0);
    const rows=board.locator('li');
    await rows.last().waitFor();
    assert.match(await board.locator('p').innerText(),offline ? /Dernier classement reçu/ : /Mis à jour le/);
    assert.deepEqual((await rows.locator('strong').allTextContents()).slice(0,4),
      ['0:32.050','0:32.051','0:32.059','0:32.059']);
    assert.match(await rows.nth(1).getAttribute('aria-label'),/arrivé en 32,051 secondes/);
    assert.ok(await rowVisible(rows.first()) && await rowVisible(rows.last()));
    assert.deepEqual(await rows.locator('img').evaluateAll(images=>images.map(img=>
      img.offsetWidth && !img.alt && new URL(img.src).pathname)),drivers.map(id=>'/art/'+id+'.webp'));
    await pressPad(1);
    await padFocus('#online-board');
  }
  await pressPad(1);
  assert.ok(await page.locator('#difficulty').isHidden());
  await padFocus('#race-options summary');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#difficulty').isHidden());
  assert.equal(await page.locator('#race-options summary:focus').count(),1);

  await page.locator('#enlarge-circuit').focus();
  await pressPad(13);
  assert.equal(await focusedCourse(),'christmas-garden');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await focusedCourse(),'unicorn-bedroom');
  await pressPad(13);
  assert.equal(await focusedCourse(),'forest-picnic');
  await checkPointer(tracks,'christmas-garden');
  assert.equal(await decodedSource(poster),artwork('christmas-garden'));
  await pressPad(13);
  assert.ok(await page.locator('#crew-1').evaluate(b=>b===document.activeElement));
  await page.keyboard.press('Shift+Tab');
  assert.equal(await focusedCourse(),'christmas-garden');
  await pressPad(15);
  assert.equal(await focusedCourse(),'sandbox-square');
  await pressPad(0);
  assert.equal(await decodedSource(poster),artwork('sandbox-square'));
  // A tablet or split view can be taller than a phone but too short
  // for the old 800px breakpoint. Keep all six cards easy to identify.
  for (const [width,height] of [[701,601],[720,720],[844,601],[920,690],[1024,768]]) {
    await page.setViewportSize({width,height});
    assert.ok(await tracks.locator('button').evaluateAll(buttons=>buttons.every(button=>{
      const box=button.getBoundingClientRect(), label=button.querySelector('span');
      return box.width>=44 && box.height>=44 && (innerWidth*3>innerHeight*4 ||
        (label.offsetWidth>0 && label.scrollWidth<=label.clientWidth+1));
    })),'Tiny or unlabelled circuit at '+width+'×'+height);
    assert.ok(await page.locator('#go').evaluate(button=>
      button.getBoundingClientRect().bottom+scrollY+6<=innerHeight),'Start outline off screen at '+width+'×'+height);
  }
  await page.keyboard.press('ArrowUp');
  assert.equal(await focusedCourse(),'breakfast');
  await pressPad(13);
  assert.equal(await focusedCourse(),'sandbox-square');
  await checkPointer(tracks,'sandbox-square');
  await page.setViewportSize({width:1366,height:850}); // Now just one row.
  await page.keyboard.press('ArrowLeft');
  assert.equal(await focusedCourse(),'garage-workshop');
  await trackButton(original).click();
  const shortcut=page.locator('#switch-tracks');
  await chooseMode(page,'freeLaps');
  await page.check('#duel');
  const partner=await page.inputValue('#second-driver');
  await shortcut.focus();
  await pressPad(0);
  assert.equal(await readMode(page),'special');
  const caption=page.locator('.track-caption[aria-live="polite"][aria-atomic="true"]');
  assert.equal(await caption.count(),1,'Announce what was selected when the shortcut becomes a return button');
  await padFocus('#switch-tracks');
  assert.equal(await caption.locator('h2').textContent(),stages[0].title);
  assert.doesNotMatch(await caption.ariaSnapshot(),/À deux sur cet écran/);
  assert.ok(await page.locator('#duel').isDisabled());
  assert.equal(await tracks.locator('button:enabled').count(),3);
  await trackButton(stages[1].trackID).click();
  await shortcut.press('Enter');
  assert.equal(await readMode(page),'freeLaps');
  assert.ok(await page.isChecked('#duel'));
  assert.equal(await caption.locator('h2').textContent(),engine.catalog.tracks.find(t=>t.id===original).name);
  assert.match(await caption.ariaSnapshot(),/À deux sur cet écran/);
  assert.equal(await page.inputValue('#second-driver'),partner);
  assert.equal(await decodedSource(poster),artwork(original));
  await page.uncheck('#duel');
  await shortcut.click();
  assert.equal(await decodedSource(poster),artwork(stages[1].id));
  await tracks.locator('button').last().click();
  await page.locator('#enlarge-circuit').focus();
  await page.keyboard.press('Tab');
  assert.equal(await focusedCourse(),stages.at(-1).id);
  await pressPad(15);
  assert.equal(await focusedCourse(),stages[0].id);
  await page.keyboard.press('Enter');
  assert.equal(await decodedSource(poster),artwork(stages[0].id));
  await chooseMode(page,'season');
  await page.locator('#enlarge-circuit').focus();
  await pressPad(13);
  assert.equal(await focusedCourse(),stages[0].id);
  await pressPad(14);
  assert.equal(await focusedCourse(),stages.at(-1).id);
  await pressPad(0);
  assert.equal(await page.locator('.map-view').getAttribute('aria-pressed'),'true');
  assert.match(await page.textContent('#panel-title'),/Étoile polaire/);
  await pressPad(1);
  await padFocus('#tracks button:last-child');
  await checkPointer(tracks,stages[0].trackID);
  await pressPad(13);
  assert.ok(await page.locator('#crew-1').evaluate(b=>b===document.activeElement));
  // Opening the chapter inserts its three objectives above Start. Keep
  // the entire gamepad outline visible when the dialog closes.
  await page.setViewportSize({width:560,height:320});
  await page.locator('#profile-button').focus();
  await pressPad(0);
  // A closed trophy case has no reading stop. Once expanded, even on a
  // short screen each row must be reachable before Sound and comfort.
  const honoursZoom=await page.addStyleTag({content:'html {font-size:200%}'});
  await page.locator('.honours summary').focus();
  await pressPad(13);
  await padFocus('.gp-drawer .race-settings summary');
  await pressPad(12);
  await padFocus('.honours summary');
  await pressPad(0);
  await readTallSection(page.locator('.honours ul'),'.gp-drawer .race-settings summary');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('.honours summary:focus').count(),1);
  await honoursZoom.evaluate(el=>el.remove());
  await page.locator('.gp-courses button').last().focus();
  await pressPad(0);
  await padFocus('#go');
  assert.ok(await page.locator('#go').evaluate(el=>el.getBoundingClientRect().bottom+7<=innerHeight));
  assert.equal(await readMode(page),'grandPrix');
  assert.equal(await tracks.locator('[aria-pressed=true]').getAttribute('data-id'),engine.catalog.grandPrix.at(-1).trackID);
  await page.setViewportSize({width:1366,height:850});
  await chooseMode(page,modeBefore);
  await page.evaluate(()=>{delete navigator.getGamepads;});
  await driverButton(selectedDriver).click();
  for (const {id} of engine.catalog.drivers) {
    await driverButton(id).click();
    await checkCrew('#vehicle-image',id);
    await page.locator('#workshop').click();
    await checkKits(id);
    await page.keyboard.press('Escape');
  }
  await page.locator('#crew-1').click();
  await page.locator('.crew-gallery .crew-pick[data-id=malia]').click();
  await checkCrew('.crew-photo','malia');
  await capture('malia-pampy');
  await page.keyboard.press('Escape');
  await checkCrew('#vehicle-image','malia');
  await page.locator('#duel').check();
  const savedSecond=await page.inputValue('#second-driver');
  await page.selectOption('#second-driver','malia');
  const badges='#drivers .crew-seats[aria-hidden=true] span';
  assert.deepEqual(await page.locator(badges).allTextContents(),['J1','J2']);
  await checkPointer(strip,'malia');
  assert.match(await driverButton('malia').getAttribute('aria-description'),/^Joueur 1 · Joueur 2 · .*Pampy/);
  await page.selectOption('#second-driver','rita');
  assert.deepEqual(await page.locator(badges).allTextContents(),['J2','J1']);
  assert.equal(await driverButton('rita').getAttribute('aria-pressed'),'false');
  await checkCrew('#second-image','rita');
  await page.evaluate(()=>scrollTo(0,0));
  await page.locator('#crew-2').press('Enter');
  const gallery=page.locator('.crew-gallery .drivers');
  await gallery.locator('[data-id=bob]').click();
  assert.equal(await gallery.locator('[aria-pressed=true]').getAttribute('data-id'),'bob');
  await checkPointer(gallery,'bob');
  assert.equal(await gallery.locator('[data-id=malia] .crew-seats').textContent(),'J1');
  assert.equal(await gallery.locator('[data-id=bob] .crew-seats').textContent(),'J2');
  assert.equal(await gallery.locator('[data-id=rita] .crew-seats').count(),0);
  assert.equal(await driverButton('malia').getAttribute('aria-pressed'),'true');
  assert.equal(await driverButton('bob').locator('.crew-seats').textContent(),'J2');
  await checkCrew('.crew-photo','bob');
  // Narrowing the garage behind the gallery puts the second seat below the fold.
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>document.querySelector('#go').disabled);
  await page.locator('#panel-actions button').click();
  assert.ok(await page.locator('#crew-2').evaluate(button=>{
    const box=button.getBoundingClientRect();
    return button===document.activeElement && box.top>=7 && box.bottom+7<=innerHeight;
  }),'The second seat and its focus ring should be visible on return');
  await page.setViewportSize({width:1366,height:850});
  await page.waitForFunction(()=>!document.querySelector('#go').disabled);
  assert.equal(await page.inputValue('#second-driver'),'bob');
  await checkCrew('#second-image','bob');
  await checkCrew('#vehicle-image','malia');
  await page.selectOption('#second-driver',savedSecond);
  await page.click('#help');
  await page.click('.bindings summary');
  await page.locator('.key-grid button').nth(4).click();
  await page.keyboard.press('KeyT');
  await page.keyboard.press('Escape');
  assert.match(await page.innerText('#duel-help'),/J2 · T · L/);
  await page.locator('#duel').uncheck();
  assert.equal(await page.locator('#drivers .crew-seats').count(),0);
  assert.doesNotMatch(await driverButton('malia').getAttribute('aria-description'),/Joueur/);
  await driverButton(selectedDriver).click();
  const initialTrack=await page.locator('#tracks [aria-pressed=true]').getAttribute('data-id');
  assert.equal(await page.locator('#tracks img').count(),engine.catalog.tracks.length);
  for(const {id} of engine.catalog.tracks) {
    const button=trackButton(id);
    assert.equal(await decodedSource(button.locator('img')),artwork(id));
    assert.equal(await button.getAttribute('aria-description'),engine.catalog.artworkDescriptions[id]);
    await button.click();
    assert.equal(await decodedSource(poster),artwork(id));
    assert.equal(await poster.getAttribute('alt'),engine.catalog.artworkDescriptions[id]);
  }
  await checkMaps(engine.catalog.tracks.map(track=>track.id),engine.catalog.tracks.length-1);
  await trackButton(initialTrack).click();
  // The shared dialog queues a close event. Open the map before that event
  // is delivered and verify the *new* tour still moves after dispatch.
  const tourStart=await page.evaluate(async()=>{
    const click=selector=>document.querySelector(selector).click();
    click('#mode');
    click('[data-mode=cups]');
    const closed=new Promise(resolve=>document.querySelector('#panel').addEventListener('close',resolve,{once:true}));
    click('[data-mode=houseCup]');
    click('#enlarge-circuit');
    click('.map-view');
    click('.map-tour');
    const initial=document.querySelector('.map-car').style.transform;
    await closed;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return initial;
  });
  assert.equal(await page.locator('#panel[open] .map-car').count(),1,'a late menu close must not remove the new tour');
  assert.notEqual(await page.locator('.map-car').evaluate(c=>c.style.transform),tourStart);
  await page.keyboard.press('Escape');
  await page.locator('#panel .map-car').waitFor({state:'detached'});
  assert.equal(await readMode(page),'houseCup');
  await checkMaps(engine.catalog.cups.houseCup,0,true);
  await chooseMode(page,'season');
  assert.equal(await readMode(page),'season');
  assert.equal(await page.locator('#tracks .completed').count(),1);
  assert.equal(await page.locator('#tracks button[aria-current=step]').count(),1);
  await page.click('#profile-button');
  assert.match(await page.innerText('.gp-score'),/Coupe des flocons · 1 \/ 3/);
  const profileStages=page.locator('.gp-drawer .gp-specials');
  assert.equal(await profileStages.locator('.completed').count(),1);
  await page.locator('.gp-tabs button').nth(1).click();
  assert.equal(await profileStages.locator('.completed').count(),0);
  assert.equal(await page.locator('#tracks .completed').count(),0);
  assert.doesNotMatch(await page.textContent('#tracks .stage-brief'),/Terminé/);
  await page.locator('.gp-tabs button').first().click();
  assert.match(await page.textContent('#tracks .stage-brief'),/^Terminé/);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#duel').isDisabled());
  await checkStageThumbnails(true);
  assert.equal(await decodedSource(poster),artwork(stages[0].id));
  await checkMaps(stages.map(stage=>stage.id),0,true);
  // The Snowflake Cup and solo events use the same tracks. Both paths
  // into a solo event must restore the cup, starting on its first stage.
  for (const viaProfile of [true,false]) {
    if (viaProfile) {
      await page.locator('#profile-button').click();
      await profileStages.locator('button').nth(1).press('Enter');
    } else await chooseMode(page,'special');
    assert.equal(await readMode(page),'special');
    assert.equal(await tracks.locator('[aria-pressed=true]').getAttribute('data-course'),stages[1].id);
    assert.equal(await page.textContent('#stage-number'),'Ma coupe');
    assert.equal(await shortcut.getAttribute('aria-description'),'Revenir à la sélection précédente');
    await shortcut.press('Enter');
    assert.equal(await readMode(page),'season');
    assert.equal(await tracks.locator('[aria-current=step]').getAttribute('data-course'),stages[0].id);
    assert.equal(await page.textContent('#stage-number'),'6 circuits');
    assert.equal(await shortcut.getAttribute('aria-description'),null);
  }
  await shortcut.press('Enter');
  assert.equal(await readMode(page),'championship');
  await chooseMode(page,'promenadeCup');
  await checkMaps(engine.catalog.cups.promenadeCup,0,true);
  await checkStageThumbnails(false);
  assert.equal(await page.locator('#garage :is(.stage-laps,.stage-brief)').count(),0);
  // The profile offers the individual stage, never a replacement cup grid.
  await page.locator('#duel').check();
  const seatBeforeStage=await page.locator('#second-driver').inputValue();
  await page.locator('#profile-button').click();
  await profileStages.locator('button').nth(1).press('Enter');
  assert.equal(await readMode(page),'special');
  assert.ok(await page.locator('#go:focus').isVisible());
  assert.ok(!await page.locator('#duel').isChecked());
  assert.equal(await decodedSource(poster),artwork(stages[1].id));
  await page.locator('#switch-tracks').click();
  assert.equal(await readMode(page),'promenadeCup');
  assert.ok(await page.locator('#duel').isChecked());
  assert.equal(await page.locator('#second-driver').inputValue(),seatBeforeStage);
  await page.locator('#duel').uncheck();
  assert.equal(await decodedSource(poster),artwork(engine.catalog.cups.promenadeCup[0]));
  await chooseMode(page,'special');
  await checkStageThumbnails(true);
  for(const [index,stage] of stages.entries()) {
    await page.locator('#tracks button').nth(index).click();
    assert.equal(await decodedSource(poster),artwork(stage.id));
    assert.equal(await poster.getAttribute('alt'),engine.catalog.artworkDescriptions[stage.id]);
    assert.equal(await trackButton(stage.trackID).getAttribute('aria-pressed'),'true');
  }
  assert.equal(await page.textContent('#track-name'),'Étoile polaire');
  await page.waitForTimeout(420);
  await capture('etoile-polaire');
  for(const lang of ['fr','en']) {
    if(lang==='en')await page.locator('#language').click();
    await page.setViewportSize({width:320,height:480});
    await page.locator('#profile-button').press('Enter');
    const textZoom=await page.addStyleTag({content:'html {font-size:200%}'});
    await page.locator('.honours summary').press('Enter');
    await page.keyboard.press('Tab');
    const awards=page.getByRole('list',{name:lang==='fr'?/^Succès · /:/^Achievements · /});
    assert.equal(await awards.getByRole('listitem').count(),8);
    assert.ok(await awards.getByRole('img',{name:tr('Obtenu',lang)}).count());
    assert.ok(await awards.getByRole('img',{name:tr('À gagner',lang)}).count());
    assert.ok(await awards.evaluate(el=>el===document.activeElement &&
      [...el.children].every(row=>row.clientWidth>=row.scrollWidth)),'readable achievement names in '+lang);
    // The profile and pause dialogs share the same sliders. At 200% the
    // music control used to cover half the word in the narrow profile.
    const mixer=page.locator('.gp-drawer .race-settings');
    await mixer.locator('summary').press('Enter');
    for(const title of ['Musique','Effets et moteurs']) {
      await page.keyboard.press('Tab');
      const level=mixer.getByRole('slider',{name:tr(title,lang)});
      assert.ok(await level.evaluate(input=>{
        const label=input.closest('label'), value=label.querySelector('span');
        const text=document.createRange();
        text.selectNodeContents(label.firstChild);
        const name=text.getBoundingClientRect(), percent=value.getBoundingClientRect();
        const row=label.getBoundingClientRect(), slider=input.getBoundingClientRect();
        const dialog=input.closest('dialog').getBoundingClientRect();
        return input===document.activeElement && getComputedStyle(label).outlineStyle!=='none' &&
          row.top>=dialog.top && row.bottom<=dialog.bottom && label.scrollWidth<=label.clientWidth &&
          name.right<=percent.left && Math.max(name.bottom,percent.bottom)<=slider.top &&
          slider.width>=row.width*.9 && input.getAttribute('aria-valuetext')===value.textContent;
      }),title+' and percentage clear of the slider in '+lang);
    }
    // The profile scrolls as a whole. Changing the text size or rotating
    // the phone reflows the achievements above the focused control.
    for (const [width,height,zoom] of [[800,580,100],[560,320,100],[320,480,200]]) {
      await page.setViewportSize({width,height});
      await textZoom.evaluate((el,zoom)=>{el.textContent='html {font-size:'+zoom+'%}'},zoom);
      assert.ok(await mixer.locator('[data-setting=effects]').evaluate(async input=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const row=input.closest('label').getBoundingClientRect();
        const dialog=input.closest('dialog').getBoundingClientRect();
        return input===document.activeElement && row.top>=dialog.top && row.bottom<=dialog.bottom;
      }),'Effects label and slider in view after rotation in '+lang);
    }
    await mixer.locator('summary').press('Enter');
    for (const [i,stage] of stages.entries()) {
      const card=profileStages.getByRole('button',{name:tr(stage.title,lang),exact:true});
      assert.equal(await decodedSource(card.locator('img')),artwork(stage.id));
      assert.equal(await card.locator('svg path').getAttribute('d'),routeOutline(stage));
      assert.equal(await card.locator('.stage-mark').innerText(),tr(i===0?'Terminé':'2 tours',lang));
      assert.ok(await card.evaluate((b,hint)=>{
        const details=document.getElementById(b.getAttribute('aria-describedby'));
        return b.contains(details) && details.textContent.includes(hint) &&
          b.clientWidth>=b.scrollWidth && b.offsetWidth<=b.closest('dialog').clientWidth;
      },tr(stage.brief,lang)),stage.id+' fits at 200% with its own description in '+lang);
    }
    await textZoom.evaluate(el=>el.remove());
    const chapterButtons=page.locator('.gp-courses button');
    for (const [index,chapter] of engine.catalog.grandPrix.entries()) {
      const card=chapterButtons.nth(index);
      const printed=await card.locator('span').innerText();
      const score=lang==='fr'?'0 étoiles sur 3':'0 stars out of 3';
      assert.equal(await card.getAttribute('aria-label'),printed+' · '+tr(chapter.title,lang)+' · '+score);
    }
    await chapterButtons.first().press('Enter');
    assert.ok(await page.locator('#go').evaluate(el=>el===document.activeElement &&
      el.getBoundingClientRect().bottom+6<=innerHeight),'Chapter start is out of view in '+lang);
    for(const mode of ['championship','houseCup','promenadeCup','timeTrial','freeLaps']){
      await page.setViewportSize({width:320,height:480});
      await chooseMode(page,mode);
      await checkCompactStart();
      if (mode==='championship') for (const {id,name} of engine.catalog.tracks) {
        const place=await trackButton(id).locator('span').textContent();
        const pick=tracks.getByRole('button',{name:place+' · '+tr(name,lang),exact:true});
        assert.equal(await pick.getAttribute('data-course'),id);
      }
      if (mode==='championship') for (const [width,height] of [[540,320],[667,375],[320,568],[390,761],[390,844]]) {
        await page.setViewportSize({width,height});
        await checkPhonePicker();
        await checkCompactStart();
      }
    }
    // With large text, a longer title used to move Next by 19px between
    // taps. Keep the same target through all six maps in landscape.
    await page.setViewportSize({width:480,height:320});
    await page.click('#enlarge-circuit');
    await page.locator('#panel').evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));
    const landscapeZoom=await page.addStyleTag({content:'html {font-size:200%}'});
    const nextMap=page.getByRole('button',{name:tr('Carte suivante',lang)});
    for (const plan of [false,true]) {
      if (plan) await page.click('.map-view');
      let target;
      for (let i=0;i<engine.catalog.tracks.length;i++) {
        await nextMap.click();
        const box=await nextMap.boundingBox();
        target??=box;
        assert.deepEqual(box,target,'Next map must stay under the finger in '+lang);
        assert.ok(await nextMap.evaluate((next,count)=>{
          const panel=next.closest('dialog'), map=panel.querySelector('#panel-body');
          const controls=panel.querySelectorAll('#panel-actions button:not([hidden])');
          return controls.length===count && map.clientWidth>=300 && parseFloat(getComputedStyle(panel.querySelector('h2')).fontSize)>=32 &&
            [...controls].every(b=>b.offsetWidth>=44 && b.offsetHeight>=44) &&
            [panel,map].every(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1);
        },plan?6:5),'Full circuit and controls at 200% in '+lang);
      }
    }
    await page.keyboard.press('Escape');
    await landscapeZoom.evaluate(el=>el.remove());
    await checkDuelStart(lang);
    await checkPhoneDuel(lang);
    // The last Outdoor Cup title wraps in English and stretches the setup
    // panel. Keep the Start button's focus ring inside the short viewport.
    await page.setViewportSize({width:634,height:320});
    await chooseMode(page,'promenadeCup');
    await checkCompactStart();
    await page.setViewportSize({width:320,height:480});
    await chooseMode(page,'season');
    await checkPointer(tracks,stages[0].trackID);
    await checkCompactStart();
    await page.locator('#race-options summary').focus();
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('#go').evaluate(node=>node===document.activeElement));
    await chooseMode(page,'special');
    for (const [width,height] of [[320,480],[320,568],[540,601],[560,320],[390,761],[390,844]]) {
      await page.setViewportSize({width,height});
      for (const [index,stage] of stages.entries()) {
        const button=trackButton(stage.trackID);
        await button.evaluate(node=>node.click());
        const brief=tr(stage.brief,lang), laps=stage.laps+' '+tr('tours',lang);
        const spoken=await caption.ariaSnapshot();
        for (const part of [tr(stage.title,lang),laps,brief]) assert.ok(spoken.includes(part),spoken);
        if (width>=390) await checkPhonePicker();
        assert.equal(await page.textContent('.stage-laps'),laps);
        if(width===320)await checkCompactStart();
        assert.equal(await page.textContent('#track-place'),brief);
        const reading=await button.evaluate(node=>document.getElementById(node.getAttribute('aria-describedby')).textContent);
        assert.equal(reading,(index===0?tr('Terminé',lang)+' · ':'')+laps+'. '+brief+' '+tr(engine.catalog.artworkDescriptions[stage.id],lang));
        assert.ok(await page.evaluate(()=>{
          const box=selector=>document.querySelector(selector).getBoundingClientRect();
          const hint=box('#track-place');
          return hint.height>0 && hint.top>=box('#track-name').bottom-1 && hint.bottom<=box('#tracks').top+1 &&
            box('#go').bottom+scrollY<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth;
        }),stage.id+' at '+width+' × '+height+' '+lang);
      }
    }
    const hearts=page.getByRole('button',{name:lang==='fr'?'Un petit mot pour Malia et Pampy':'A little note for Malia and Pampy'});
    const note=page.locator('#dedication');
    assert.ok(await note.isHidden());
    await page.setViewportSize({width:320,height:568});
    await page.locator('#enlarge-circuit').click();
    await page.getByRole('button',{name:lang==='fr'?'Carte suivante':'Next map'}).click();
    assert.equal(await decodedSource(page.locator('.map-zoom img')),artwork(stages[0].id));
    assert.equal(await page.getAttribute('.map-zoom','aria-description'),await trackButton(stages[0].trackID).getAttribute('aria-description'));
    assert.ok(await page.locator('#panel').evaluate(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight));
    const choice=page.getByRole('button',{name:(lang==='fr'?'Choisir':'Choose')+' · '+tr(stages[0].title,lang),exact:true});
    const mapZoom=await page.addStyleTag({content:'html {font-size:200%}'});
    assert.ok(await choice.evaluate(el=>{
      const title=document.querySelector('#panel-title');
      return parseFloat(getComputedStyle(title).fontSize)>=32 &&
        [el,el.parentElement,el.closest('dialog'),document.querySelector('#panel-body')].every(node=>
          node.scrollWidth<=node.clientWidth+1 && node.scrollHeight<=node.clientHeight+1);
    }),'Map, heading and choice should fit together at 200%');
    for (const [width,height] of [[320,480],[480,320],[320,415],[451,415],[480,420],[540,540]]) {
      await page.setViewportSize({width,height});
      if (height===320) await page.click('.map-view');
      const next=await page.locator('.map-step + .map-step').boundingBox();
      for (const stage of stages) {
        await checkMapBrief(stage.id,lang);
        assert.equal(await trackButton(stages.at(-1).trackID).getAttribute('aria-pressed'),'true');
        assert.ok(await page.locator('#panel').evaluate((panel,start)=>{
          const rect=id=>panel.querySelector(id).getBoundingClientRect();
          const tip=rect('#map-brief'), controls=rect('#panel-actions'), title=rect('#panel-title');
          const body=panel.querySelector('#panel-body'), map=body.getBoundingClientRect();
          const back=rect('.map-step'), next=rect('.map-step + .map-step');
          // Repeated taps at the same point should advance even when a tip wraps.
          const target=document.elementFromPoint(start.x+start.width/2,start.y+start.height/2);
          return target?.closest('.map-step')===panel.querySelector('.map-step + .map-step') &&
            back.top===next.top && back.right<=next.left && title.width>=panel.clientWidth-32 &&
            [panel,body].every(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1) &&
            map.top>=title.bottom && controls.top>=title.bottom && tip.top>=map.bottom &&
            (tip.bottom<=controls.top || tip.top>=controls.bottom);
        },next),stage.id+' with tip and controls at 200% in '+lang+' '+width+' × '+height);
        await page.keyboard.press('ArrowRight');
      }
    }
    await page.setViewportSize({width:320,height:568});
    await mapZoom.evaluate(el=>el.remove());
    await page.getByRole('button',{name:lang==='fr'?'Fermer':'Close',exact:true}).click();
    assert.equal(await decodedSource(poster),artwork(stages.at(-1).id));
    const classic=await page.evaluate(()=>localStorage.getItem('turbo-ui-track'));
    await page.click('#enlarge-circuit');
    await page.keyboard.press('ArrowRight');
    await choice.click();
    assert.equal(await decodedSource(poster),artwork(stages[0].id));
    assert.equal(await page.evaluate(()=>localStorage.getItem('turbo-ui-special-track')),stages[0].trackID);
    assert.equal(await page.evaluate(()=>localStorage.getItem('turbo-ui-track')),classic);
    await page.click('#enlarge-circuit');
    await page.keyboard.press('ArrowLeft');
    await page.locator('.map-choose').click();
    assert.equal(await decodedSource(poster),artwork(stages.at(-1).id));
    await hearts.press('Enter');
    assert.equal(await hearts.getAttribute('aria-expanded'),'true');
    assert.ok((await note.innerText()).includes(lang==='fr'?'je vous aime d’amour':'I love you with all my heart'));
    const bounds=await note.boundingBox();
    assert.ok(bounds.y>=0 && bounds.y+bounds.height<=568);
    await hearts.click();
    assert.equal(await hearts.getAttribute('aria-expanded'),'false');
    assert.ok(await note.isHidden());
    for(const width of [320,360,390,768,960,1100,1366]) {
      await page.setViewportSize({width,height:800});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#tracks span')].every(el=>el.scrollWidth<=el.clientWidth+1)),'clipped track at '+width);
      assert.ok(await page.evaluate(()=>{
        const bounds=selector=>document.querySelector(selector).getBoundingClientRect();
        const cover=bounds('#track-image');
        return Math.abs(cover.height-cover.width*5/8)<1 &&
          bounds('#track-name').top>=cover.bottom &&
          [...document.querySelectorAll('#tracks img')].every(img=>img.getBoundingClientRect().bottom<=img.nextElementSibling.getBoundingClientRect().top+1);
      }),'cropped or obscured circuit artwork at '+width);
    }
  }
  await page.locator('#language').click();
  await page.setViewportSize({width:390,height:844});
  await capture('mobile-speciale');
  await page.locator('#enlarge-circuit').click();
  const zoom=page.locator('.map-zoom');
  assert.equal(await decodedSource(zoom.locator('img')),artwork('etoile-polaire'));
  await zoom.click();
  assert.ok(await zoom.evaluate(button=>button.clientWidth>button.parentElement.clientWidth));
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#enlarge-circuit').evaluate(button=>button===document.activeElement));
  await page.setViewportSize({width:1366,height:850});
  await page.locator('#enlarge-circuit').click();
  await capture('carte-en-grand');
  await page.getByRole('button',{name:'Fermer',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await page.locator('#workshop').click();
  assert.ok(await page.locator('[data-kit=sprint]').isDisabled());
  await page.waitForTimeout(320);
  await checkCrew('.kit-hero img',selectedDriver);
  await checkKits(selectedDriver);
  await capture('atelier');
  await page.locator('.kit-choice[data-kit=raid]').click();
  assert.equal(await page.getAttribute('#workshop','data-kit'),'raid');
  assert.equal(await page.getByRole('button',{name:'Raid Atelier des bolides',exact:true}).count(),1);
  await page.reload();
  await page.locator('#go:enabled').waitFor();
  assert.equal(await page.getAttribute('#workshop','data-kit'),'raid');
  assert.equal(await page.textContent('#track-name'),'Étoile polaire');
  assert.equal(await decodedSource(poster),artwork('etoile-polaire'));
  await checkStageThumbnails(true);
  await page.locator('#go').click();
  await page.waitForFunction(()=>document.querySelector('#signal').textContent==='' && document.querySelector('#hud-lap').textContent==='Tour 1/2');
  await capture('speciale-mobile');
  await page.locator('#pause').click();
  await page.getByRole('button',{name:'Retour au garage',exact:true}).click();
  await page.locator('#help').click();
  await page.locator('.bindings summary').click();
  const left=page.locator('.key-grid button').first();
  await left.click();
  await page.keyboard.press('KeyZ');
  assert.equal(await left.textContent(),'Z');
  await page.setViewportSize({width:720,height:450});
  await page.locator('#panel-actions button').first().click();
  await page.locator('#coach').waitFor();
  assert.match(await page.innerText('#coach'),/Tourne/);
  await page.keyboard.down('KeyZ');
  await page.waitForFunction(()=>document.querySelector('#coach').textContent.includes('Freine'));
  await page.keyboard.up('KeyZ');
  await capture('lecon');
  // Keep the lesson between the wrapped timing row and the portrait dials,
  // even on a phone with a large top inset and reduced motion.
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  const session=await page.context().newCDPSession(page);
  await session.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59}});
  const box=selector=>page.locator(selector).boundingBox();
  const timing=await box('#first-hud .timing');
  assert.ok(timing.y>=59 && (await box('#coach')).y>=timing.y+timing.height,'lesson below timing');
  await page.locator('#camera').click();
  await page.locator('#minimap').waitFor();
  for (const width of [390,320]) {
    await page.setViewportSize({width,height:844});
    const [coach,clock,turbo,map,guide]=await Promise.all([
      '#coach','#first-hud .timing','#first-hud .boost-meter','#minimap','#cockpit-guide'
    ].map(box));
    assert.ok(coach.y>=clock.y+clock.height,'lesson below cockpit timing at '+width);
    // The guide can disappear during a rescue. The map and turbo stay visible.
    const top=Math.min(turbo.y,map.y,guide?.y??Infinity);
    assert.ok(coach.y+coach.height<=top && coach.x+coach.width<=map.x,
      'lesson clear of guide, turbo and map at '+width);
  }
  await session.send('Emulation.setSafeAreaInsetsOverride',{insets:{}});
  await session.detach();
  await page.setViewportSize({width:720,height:450});
  await page.locator('#pause').click();
  await page.getByRole('button',{name:'Retour au garage',exact:true}).click();
  assert.ok(await page.locator('#coach').isHidden());
  await page.locator('#help').click();
  await page.locator('.bindings summary').click();
  // A standalone Shift remains available as a driving shortcut.
  await left.click();
  await page.keyboard.press('ShiftRight');
  assert.equal(await left.textContent(),'Maj droite');
  await page.locator('.bindings > button').click();
  assert.equal(await left.textContent(),'←');

  // Shared links preselect a variant without changing saved settings or starting the engine's race.
  const linked=await browser.newPage({viewport:{width:320,height:480}});
  linked.on('pageerror',e=>errors.push(e.message));
  await linked.addInitScript(()=>{
    localStorage.setItem('turbo-ui-mode','timeTrial');
    localStorage.setItem('turbo-ui-track','garage-workshop');
  });
  const link=new URL(url);
  link.hash='garage';
  for (const stage of [...stages,null]) {
    link.searchParams.set('special',stage?.id ?? 'invalid');
    await linked.goto(link.href);
    await linked.locator('#go:enabled').waitFor();
    assert.equal(await readMode(linked),stage?'special':'timeTrial');
    assert.equal(await linked.getAttribute('#tracks [aria-pressed=true]','data-course'),stage?.id ?? 'garage-workshop');
    assert.deepEqual(await linked.evaluate(()=>[localStorage.getItem('turbo-ui-mode'),localStorage.getItem('turbo-ui-special-track')]),['timeTrial',null]);
    if (!stage) continue;
    await linked.click('#switch-tracks');
    assert.equal(await readMode(linked),'timeTrial');
    assert.equal(await linked.getAttribute('#tracks [aria-pressed=true]','data-course'),'garage-workshop');
    const returned=new URL(linked.url());
    assert.equal(returned.searchParams.has('special'),false);
    assert.equal(returned.searchParams.get('quality'),'low');
    assert.equal(returned.hash,'#garage');
  }
  await linked.close();
  assert.deepEqual(errors,[]);
  console.log('Eight driver and car pairs, J1/J2 galleries, circuit artwork and map browsing, specials shortcut and deep links, season stage picker, 320–1366 px, kit unlock, storage, key reassignment and live lesson passed.');
} finally { await browser.close(); }
