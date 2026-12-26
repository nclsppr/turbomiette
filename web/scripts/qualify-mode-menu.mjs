import {garagePad} from './garage-pad.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium,webkit} from 'playwright';
import {createEngine} from '../src/engine.js';
import {tr} from '../src/i18n.js';
import {projectRoute,routeOutline,routePreview} from '../src/route-preview.js';
import {chooseMode} from './choose-mode.mjs';

const modes=['championship','grandPrix','cups','special','timeTrial','freeLaps','sprint'];
const cups=['houseCup','promenadeCup','season'];

async function checkCompactModes(page,lang) {
  await page.locator('#mode').click();
  for(const [width,height] of [[320,480],[568,320],[760,360],[844,390],[760,415],[840,415]]) {
    await page.setViewportSize({width,height});
    const buttons=page.locator('#panel[data-kind=modes] button[data-mode]');
    assert.equal(await buttons.count(),modes.length);
    assert.ok(await buttons.evaluateAll(choices=>choices.every(button=>{
      const box=button.getBoundingClientRect(), body=button.closest('#panel-body').getBoundingClientRect();
      if (box.top<body.top+5 || box.bottom>body.bottom-5 || box.height<44 || button.scrollWidth>button.clientWidth+1) return false;
      if (innerWidth<760) return true;
      const rule=button.querySelector(':scope > span > span');
      const line=rule.getBoundingClientRect();
      return line.height>=14 && getComputedStyle(rule).clipPath==='none' &&
        line.top>=button.querySelector('strong').getBoundingClientRect().bottom &&
        line.bottom<=box.bottom && line.left>=box.left && line.right<=box.right;
    })),lang+' seven modes and landscape rules at '+width+'×'+height);
  }
  // This menu opens from a selected cup. Both marks must fit after
  // the text, even when the selected row is only 44 pixels high.
  const selected=page.locator('#panel [data-mode=cups][aria-pressed=true]');
  for (const scale of [100,200]) {
    const style=await page.addStyleTag({content:'html{font-size:'+scale+'%}'});
    for (const [width,height] of [[320,480],[540,320],[568,320],[760,360],[840,415]]) {
      await page.setViewportSize({width,height});
      assert.ok(await selected.evaluate(row=>{
        const tick=getComputedStyle(row,'::before'), arrow=getComputedStyle(row,'::after');
        const gap=row.getBoundingClientRect().right-row.querySelector('span').getBoundingClientRect().right;
        return tick.position==='static' && +tick.order>0 && +arrow.order>+tick.order &&
          gap>=36 && row.scrollWidth<=row.clientWidth+1;
      }),lang+' separate cup tick and chevron at '+width+'×'+height+' '+scale+'%');
    }
    await style.evaluate(el=>el.remove());
  }
  await page.keyboard.press('Escape');
}

async function checkGarageDrivers(page,lang) {
  const drivers=page.locator('#drivers button');
  const current=await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id');
  const pressPad=await garagePad(page);
  for (const [width,height] of [[320,700],[390,844]]) {
    await page.setViewportSize({width,height});
    assert.ok(await drivers.evaluateAll(picks=>{
      const bar=document.querySelector('#drivers');
      const rects=picks.map(b=>b.getBoundingClientRect());
      return picks.length===8 && bar.scrollWidth===bar.clientWidth &&
        picks.filter(b=>b.tabIndex===0).length===1 &&
        rects.every((r,i)=>r.width>=44 && r.height>=44 && r.left>=5 && r.right<=innerWidth-5 &&
          r.top===rects[i<4 ? 0 : 4].top && (i%4===0 || r.left>=rects[i-1].right+10) &&
          (i<4 || (r.left===rects[i-4].left && r.top>=rects[i-4].bottom+10))) &&
        document.querySelector('#go').getBoundingClientRect().bottom+scrollY+6<=innerHeight;
    }),lang+' all eight drivers and Start at '+width+'×'+height);
  }
  await drivers.first().tap();
  await drivers.first().focus();
  await page.keyboard.press('ArrowDown');
  assert.ok(await drivers.nth(4).evaluate(b=>b===document.activeElement));
  await pressPad(14); // left wraps within the bottom row
  assert.ok(await drivers.last().evaluate(b=>b===document.activeElement));
  await pressPad(12);
  assert.ok(await drivers.nth(3).evaluate(b=>b===document.activeElement));
  await page.keyboard.press('End');
  await page.setViewportSize({width:568,height:320});
  const lastInView=()=>page.waitForFunction(()=>{
    const bar=document.querySelector('#drivers'), last=bar.lastElementChild;
    const box=last.getBoundingClientRect(), row=bar.getBoundingClientRect();
    return last===document.activeElement && bar.scrollWidth>bar.clientWidth &&
      box.left>=row.left+5 && box.right<=row.right-5 && box.top>=5 && box.bottom<=innerHeight-5;
  },null,{timeout:3000});
  await lastInView();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await drivers.first().getAttribute('aria-pressed'),'true');
  await drivers.last().tap();
  assert.equal(await drivers.last().getAttribute('aria-pressed'),'true');
  await page.locator('#drivers [data-id="'+current+'"]').tap();

  // A pending portrait can move below the fold while keeping focus.
  await chooseMode(page,'championship');
  const large=await page.addStyleTag({content:'html{font-size:32px}'});
  for(const pad of [false,true]) {
    await page.setViewportSize({width:568,height:320});
    await drivers.first().tap();
    await drivers.first().focus();
    if (pad) await pressPad(14);
    else await page.keyboard.press('End');
    for(const [width,height] of [[320,320],[320,480],[568,320]]) {
      await page.setViewportSize({width,height});
      await lastInView();
      assert.equal(await drivers.first().getAttribute('aria-pressed'),'true');
    }
  }
  await large.evaluate(el=>el.remove());
  await page.locator('#drivers [data-id="'+current+'"]').tap();
}

// Stacking the course poster above the seats can push even an enabled
// Start below the screen. Keep the pending action and its outline together.
async function checkCupRotation(page) {
  const large=await page.addStyleTag({content:'html{font-size:200%}'});
  const press=await garagePad(page);
  const driver=await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id');
  for (const pad of [false,true]) {
    for (const [from,id] of [['#drivers [aria-pressed=true]','mode'],['#race-options summary','go']]) {
      await page.setViewportSize({width:568,height:320});
      await page.locator(from).evaluate(el=>{
        window.scrollTo(0,0);
        el.focus({preventScroll:true});
      });
      if (pad) await press(13);
      else await page.keyboard.press('Tab');
      for (const [width,height] of [[320,568],[568,320]]) {
        await page.setViewportSize({width,height});
        await page.waitForFunction(({id,pad})=>{
          const el=document.getElementById(id), box=el.getBoundingClientRect();
          return el===document.activeElement && el.matches(pad ? '.pad-focus' : ':focus-visible') &&
            box.top>=7 && box.bottom<=innerHeight-7;
        },{id,pad},{timeout:3000});
      }
      assert.equal(await page.locator('#mode').evaluate(el=>el.value),'season');
      assert.equal(await page.locator('#drivers [aria-pressed=true]').getAttribute('data-id'),driver);
    }
  }
  await large.evaluate(el=>el.remove());
}

// Choosing Quick Duel from the Snowflake Cup disables Start in
// portrait. The explanation must travel with the focused mode button.
async function checkQuickDuelNotice(page,lang) {
  const large=await page.addStyleTag({content:'html{font-size:200%}'});
  const press=await garagePad(page);
  const mode=page.locator('#mode');
  for(const pad of [false,true]) {
    await page.setViewportSize({width:320,height:568});
    await page.locator('#profile-button').focus();
    for(let i=0;i<16 && !await mode.evaluate(el=>el===document.activeElement);i++) {
      if(pad) await press(13);
      else await page.keyboard.press('Tab');
    }
    assert.ok(await mode.evaluate(el=>el===document.activeElement && el.value==='season'));
    if(pad) {
      await press(0);
      for(let i=modes.indexOf('cups');i<modes.indexOf('sprint');i++) await press(13);
      await press(0);
    } else {
      await page.keyboard.press('Enter');
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
    }
    assert.ok(await page.isDisabled('#go'));
    assert.equal(await mode.getAttribute('aria-describedby'),'mode-rule duel-size');
    for (const height of [568,320]) {
      if (height===320) await page.setViewportSize({width:320,height});
      await page.waitForFunction(pad=>{
        const el=document.querySelector('#mode'), hint=document.querySelector('#duel-size');
        const box=el.getBoundingClientRect(), note=hint.getBoundingClientRect();
        return el.value==='sprint' && el===document.activeElement && el.matches(pad ? '.pad-focus' : ':focus-visible') &&
          box.top>=7 && box.bottom<=note.top && note.height>0 && note.bottom<=innerHeight;
      },pad,{timeout:3000});
      assert.ok(await page.locator('#duel-size').evaluate(el=>
        parseFloat(getComputedStyle(el).fontSize)>=28 && el.scrollWidth<=el.clientWidth
      ),lang+' large Quick Duel hint at 320×'+height);
    }
    // A click near the top must not lose its target on pointer focus.
    await page.locator('#sound').focus();
    await mode.evaluate(el=>el.scrollIntoView({block:'start'}));
    await chooseMode(page,'season');
  }
  await large.evaluate(el=>el.remove());
}

async function checkGarageGoals(page) {
  await chooseMode(page,'grandPrix');
  await page.setViewportSize({width:320,height:320});
  const large=await page.addStyleTag({content:'html{font-size:32px}'});
  const press=await garagePad(page);
  const sound=page.locator('#sound'), goals=page.locator('#garage-grand-prix');
  await sound.focus();
  await page.keyboard.press('Tab');
  assert.ok(await goals.evaluate(el=>el.matches(':focus') && el.scrollWidth<=el.clientWidth &&
    el.contains(document.getElementById(el.getAttribute('aria-labelledby'))) && el.querySelectorAll('li').length===3));
  // Cross the two-player width threshold with a chapter in focus.
  // Let the media query run before checking that Tab can still resume here.
  for (const width of [568,320]) {
    await page.setViewportSize({width,height:320});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.ok(await goals.evaluate(el=>el.matches(':focus-visible')),'keep chapter focus on rotation');
  }
  await sound.focus();
  for(const down of [true,false]) {
    const direction=down ? 13 : 12;
    await press(direction);
    const bounds=()=>goals.evaluate(el=>{
      const {top,bottom}=el.getBoundingClientRect();
      return {top,bottom,focused:el.matches(':focus.pad-focus')};
    });
    let rect=await bounds();
    assert.ok(rect.focused && (down ? rect.top>=0 && rect.bottom>320 : rect.bottom<=320 && rect.top<0));
    for(let i=0;i<16 && (down ? rect.bottom>315 : rect.top<5);i++) {
      const previous=rect;
      await press(direction);
      rect=await bounds();
      const delta=(previous.top-rect.top)*(down ? 1 : -1);
      assert.ok(rect.focused && delta>0 && delta<=161,'Read the chapter in overlapping steps');
    }
    assert.ok(down ? rect.bottom<=315 : rect.top>=5);
    await press(direction);
    assert.ok(await page.locator(down ? '#race-options summary:focus' : '#sound:focus').count());
  }
  await large.evaluate(el=>el.remove());
  await chooseMode(page,'season');
  assert.equal(await goals.count(),0,'No chapter stop in the Snowflake Cup');
}

async function checkGuideDots(page) {
  assert.ok(await page.locator('.map-guide').evaluate(guide=>{
    const rim=guide.querySelector('.map-rim > *');
    const {x,y,width,height}=rim.getBBox();
    const corner=(rim.r ?? rim.rx).baseVal.value;
    const stroke=parseFloat(getComputedStyle(rim).strokeWidth);
    const dots=guide.querySelectorAll('.map-crumbs circle');
    if (!dots.length) return false;
    const ink=getComputedStyle(dots[0]);
    const radius=dots[0].r.baseVal.value+parseFloat(ink.strokeWidth)/2;
    if (ink.stroke==='none' || ink.stroke!==getComputedStyle(rim).stroke ||
        ink.stroke===ink.fill || radius>2) return false;
    return [...dots].every(dot=>{
      const dx=Math.abs(dot.cx.baseVal.value-x-width/2)-width/2+corner;
      const dy=Math.abs(dot.cy.baseVal.value-y-height/2)-height/2+corner;
      return Math.hypot(Math.max(0,dx),Math.max(0,dy))>=corner+stroke/2+radius;
    });
  }),'The guide dots clear the painted rim of the next gate or finish flag');
}

// A failed poster must not send a special back to the room’s standard map.
async function checkMissingPoster(page,url,catalog) {
  const missing='**/art/etoile-polaire.webp*';
  await page.route('**/art/garage-workshop.webp*',route=>route.abort());
  await page.route(missing,route=>route.abort());
  url.searchParams.set('lang','en');
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  const plan=routePreview(catalog.season.stages.at(-1));
  async function checkPlan(selector,expected=plan) {
    const src=await page.locator(selector+'[src^="data:image/svg+xml"]').evaluate(async img=>{
      await img.decode();
      return img.currentSrc;
    });
    assert.equal(src,expected,selector);
  }
  await page.locator('#mode').press('Enter');
  await page.locator('[data-mode=grandPrix]').press('Enter');
  const workshop=catalog.tracks.find(c=>c.id==='garage-workshop');
  await checkPlan('[data-chapter=garage-workshop] img:first-child',routePreview(workshop));
  await page.keyboard.press('Escape');
  await page.locator('[data-mode=freeLaps]').press('Enter');
  await checkPlan('[data-circuit=garage-workshop] .cup-stop-photo img',routePreview(workshop));
  assert.equal(await page.locator('[data-circuit=garage-workshop] .cup-stop-photo svg:visible').count(),0);
  await page.keyboard.press('Escape');
  await page.locator('[data-mode=cups]').press('Enter');
  await checkPlan('[data-mode=houseCup] [data-order="3"] img',routePreview(workshop));
  assert.equal(await page.locator('[data-mode=houseCup] .cup-itinerary svg:visible').count(),2);
  await page.keyboard.press('Escape');
  await page.unroute('**/art/garage-workshop.webp*');
  await page.locator('[data-mode=special]').press('Enter');
  const missingStage=page.locator('[data-stage=etoile-polaire]');
  await checkPlan('[data-stage=etoile-polaire] img');
  assert.equal(await missingStage.locator('svg:visible').count(),0);
  await missingStage.press('Enter');
  await checkPlan('[data-course=etoile-polaire] img');
  await checkPlan('#track-image');
  await page.click('#enlarge-circuit');
  const toggle=page.getByRole('button',{name:'Minimap',exact:true});
  await checkPlan('.map-zoom img');
  assert.match(await page.getAttribute('.map-zoom','aria-description'),/ · Slippery ice$/);
  assert.ok(await toggle.isDisabled());
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  // No automatic motion, even if the artwork fallback opened the plan.
  const tour=page.locator('.map-tour');
  const car=page.locator('.map-car');
  assert.equal(await car.count(),0);
  assert.equal(await tour.getAttribute('aria-label'),'Gate 1 · Minimap');
  const stops=new Set();
  const {pins}=projectRoute(catalog.season.stages.at(-1));
  const passed=page.locator('.map-guide .map-passed');
  assert.doesNotMatch(await tour.getAttribute('aria-description'),/P[12] driver/);
  for (const [index,gate] of ['Gate 1','Gate 2','Gate 3','Finish'].entries()) {
    await tour.click();
    assert.equal(await page.textContent('.map-reading'),gate);
    await checkGuideDots(page);
    assert.deepEqual(await passed.evaluateAll(marks=>marks.map(m=>{
      const {e,f}=m.transform.baseVal.getItem(0).matrix;
      return [e,f].map(n=>Math.round(n*10)/10);
    })),pins.slice(0,index),'Only passed gates get a check mark');
    assert.ok(await car.evaluate(c=>c.width===224 && c.height===168));
    stops.add(await car.evaluate(c=>c.style.transform));
    assert.ok(await page.locator('#panel-actions').evaluate(a=>a.scrollWidth<=a.clientWidth+1));
  }
  assert.equal(stops.size,4);
  await tour.click();
  assert.equal(await car.count(),0);
  assert.equal(await passed.count(),0);
  // The fallback enables the tour but disables the poster toggle. Moving
  // to a real poster does the reverse. Never leave focus on a hidden button.
  await tour.press('Enter');
  await page.keyboard.press('ArrowLeft');
  assert.ok(await toggle.evaluate(b=>document.activeElement===b));
  assert.equal(await car.count(),0);
  assert.ok(await tour.isHidden());
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.doesNotMatch(await page.getAttribute('.map-zoom','aria-description'),/Slippery ice/);
  assert.ok(await toggle.isEnabled());
  assert.ok((await page.getAttribute('.map-zoom img','src')).includes(catalog.season.stages[1].id+'.webp'));
  await page.keyboard.press('ArrowRight');
  await checkPlan('.map-zoom img');
  assert.ok(await tour.evaluate(b=>document.activeElement===b));
  await page.keyboard.press('Escape');
  await checkPlan('#track-image');
  await page.click('#mode');
  await page.click('[data-mode=cups]');
  await checkPlan('[data-mode=season] .cup-itinerary img');
  assert.equal(await page.locator('[data-mode=season] .cup-stop-name').last().innerText(),'North Star');
  assert.equal(await page.locator('[data-mode=season] .cup-itinerary svg:visible').count(),2);
  assert.ok(await page.locator('.cup-itinerary img[src^="data:"] + svg').isHidden());
  await page.click('[data-mode=season]');
  await page.click('#tracks [data-course=etoile-polaire]');
  await checkPlan('.map-zoom img');
  assert.equal(await page.locator('.map-choose').count(),0);
  const pad=await garagePad(page);
  await tour.focus();
  await pad(14); // The explicit plan stays in place on the previous round.
  assert.ok(await tour.evaluate(b=>document.activeElement===b));
  await pad(12);
  await pad(0); // Request the poster.
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  await pad(15);
  await checkPlan('.map-zoom img');
  assert.ok(await page.locator('.map-tour.pad-focus:focus').count());
  await pad(14);
  assert.ok(await page.locator('.map-view.pad-focus:focus').count());
  const next=page.locator('.map-step').last();
  await next.press('Enter');
  assert.ok(await next.evaluate(b=>document.activeElement===b));
  await pad(1);
  assert.equal(await page.getAttribute('#tracks [aria-current=step]','data-course'),catalog.season.stages[0].id);
  assert.ok(await page.locator('#tracks [data-course=etoile-polaire]:focus').count());
  await page.unroute(missing);

  await chooseMode(page,'sprint');
  const kitchen=catalog.tracks.find(t=>t.id==='breakfast');
  const sprint=routePreview({...kitchen,sprintLeg:catalog.minimapLegs.breakfast[0]});
  await checkPlan('#track-image',sprint);
  await checkPlan('[data-course=breakfast] img',sprint);
  await page.click('#enlarge-circuit');
  assert.equal(await toggle.count(),0,'No full lap to switch to in the sprint');
  await checkPlan('.map-zoom img',sprint);
  assert.equal(await page.getAttribute('.map-zoom','aria-description'),'Finish at gate 1');
  await tour.click();
  assert.equal(await page.textContent('.map-reading'),'Finish at gate 1');
  assert.equal(await passed.count(),0,'Sprint finishes at the first gate');
  assert.match(await tour.getAttribute('aria-description'),/^P1 driver · .+ · P2 driver · .+/);
  assert.equal(await car.count(),1);
  assert.ok(await car.evaluate(c=>c.width===c.height && c.width*c.height<=224*168));
  await tour.click();
  assert.equal(await car.count(),0);
  await page.keyboard.press('Escape');

  // The last kitchen leg is on the far left. A centred keyboard zoom
  // would lose both drivers on a phone.
  const viewport=page.viewportSize();
  await page.setViewportSize({width:320,height:480});
  await chooseMode(page,'championship');
  await page.locator('#duel').setChecked(true);
  await page.click('[data-course=breakfast]');
  assert.match(await page.getAttribute('#track-image','src'),/breakfast\.webp/);
  await page.click('#enlarge-circuit');
  await toggle.click();
  const zoom=page.locator('.map-zoom');
  for (let i=0;i<4;i++) await tour.click();
  await checkGuideDots(page);
  await zoom.press('Enter');
  assert.equal(await zoom.getAttribute('aria-pressed'),'true');
  assert.ok(await car.evaluate(c=>{
    const t=c.getBoundingClientRect(), b=document.getElementById('panel-body').getBoundingClientRect();
    return t.left>=b.left && t.right<=b.right && t.top>=b.top && t.bottom<=b.bottom;
  }),'Both cars stay in the enlarged map');
  await zoom.press('Enter');
  await page.keyboard.press('ArrowRight');
  const line=page.locator('.map-tether path:first-child');
  assert.equal(await line.count(),0,'Changing tracks removes the previous marker');
  const mapWidth=await zoom.evaluate(el=>el.clientWidth);
  await tour.click();
  await tour.click();
  await checkGuideDots(page);
  assert.equal(await zoom.evaluate(el=>el.clientWidth),mapWidth,'The tour keeps the full map width');
  // A fractional canvas width used to amplify rounding on WebKit.
  for(const [width,height] of [[320,480],[393,860],[844,390]]) {
    await page.setViewportSize({width,height});
    assert.ok(await line.evaluate(path=>{
      const point=path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
      const car=document.querySelector('.map-car').getBoundingClientRect();
      return Math.hypot(point.x-car.left-car.width/2,point.y-car.top-car.height/2)<1;
    }),'The bedroom marker points to the duo at gate 2 at '+width+'px');
  }
  // Keep a keyboard zoom on the crew when both the sheet and its
  // viewport shrink. Then follow the player's pan instead of the car.
  await page.setViewportSize({width:1280,height:820});
  await zoom.press('Enter');
  const locator=page.locator('.map-locator');
  assert.equal(await locator.getAttribute('aria-hidden'),'true');
  assert.equal(await locator.locator('img').getAttribute('src'),await zoom.locator('img').getAttribute('src'));
  async function checkWindow(panned=false) {
    await page.waitForFunction(panned=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const sheet=rect('.map-zoom img'), body=rect('#panel-body'), car=rect('.map-car');
      const mini=rect('.map-locator'), box=rect('.map-locator span');
      if (mini.width<60 || mini.right>innerWidth || mini.bottom>body.top) return false;
      // The dot belongs to the parked crew, even after panning away from it.
      const dot=rect('.map-locator i');
      if (!dot.width) return false;
      for (const [start,span] of [['left','width'],['top','height']]) {
        const centre=r=>r[start]+r[span]/2;
        const expected=mini[start]+(centre(car)-sheet[start])*mini[span]/sheet[span];
        if (Math.abs(centre(dot)-expected)>1) return false;
      }
      // Project the four viewport edges onto the small overview.
      for (const edge of ['left','right','top','bottom']) {
        const horizontal=edge==='left' || edge==='right';
        const start=horizontal?'left':'top', span=horizontal?'width':'height';
        const expected=mini[start]+(body[edge]-sheet[start])*mini[span]/sheet[span];
        if (Math.abs(box[edge]-expected)>1) return false;
      }
      return panned ? box.left<mini.left+4 && box.top<mini.top+4 :
        car.left>=body.left && car.right<=body.right && car.top>=body.top && car.bottom<=body.bottom;
    },panned);
  }
  await checkWindow();
  await page.setViewportSize({width:390,height:844});
  await checkWindow();
  await page.locator('#panel-body').evaluate(b=>b.scrollTo(0,0));
  await checkWindow(true);
  await page.setViewportSize({width:360,height:780});
  await checkWindow(true);
  await zoom.press('Enter');
  assert.equal(await locator.count(),0);
  // A motion preference change must neither lose the gate nor start a
  // car by itself. Resume from the marked stop, then freeze mid-leg.
  const parked=await car.evaluate(c=>c.style.transform);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(title=>document.querySelector('.map-tour').title===title,tr('Reprendre','en'));
  assert.equal(await car.evaluate(c=>c.style.transform),parked);
  assert.equal(await line.count(),1);
  await tour.click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>document.querySelector('.map-tour').title==='Gate 3');
  assert.equal(await page.textContent('.map-reading'),'Gate 2');
  assert.equal(await passed.count(),1);
  const frozen=await car.evaluate(c=>c.style.transform);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.equal(await car.evaluate(c=>c.style.transform),frozen);
  await tour.click();
  assert.equal(await page.textContent('.map-reading'),'Gate 3');
  await page.keyboard.press('Escape');
  await page.setViewportSize(viewport);
}

async function checkMousePan(page) {
  const zoom=page.locator('.map-zoom');
  const cursor=()=>zoom.evaluate(el=>getComputedStyle(el).cursor);
  const scroll=()=>page.locator('#panel-body').evaluate(el=>[el.scrollLeft,el.scrollTop]);
  assert.equal(await zoom.locator('img').evaluate(img=>img.draggable),false);
  await zoom.click();
  assert.equal(await cursor(),'grab');
  assert.equal(await page.locator('.map-locator i').isVisible(),await zoom.locator('.map-car').isVisible());
  const {x:left,y:top,width,height}=await page.locator('#panel-body').boundingBox();
  const x=Math.round(left+width/2), y=Math.round(top+height/2);
  const [sx,sy]=await scroll();
  const box=await page.locator('.map-locator span').boundingBox();
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x-80,y-60,{steps:3});
  assert.equal(await cursor(),'grabbing');
  await page.mouse.up();
  assert.equal(await cursor(),'grab','Releasing a drag keeps the zoom');
  assert.deepEqual(await scroll(),[sx+80,sy+60]);
  await page.waitForFunction(before=>{
    const after=document.querySelector('.map-locator span').getBoundingClientRect();
    return after.x>before.x && after.y>before.y;
  },box);

  // Cancel a second drag with its real pointer ID. WebKit can still send
  // a click when the test mouse is released outside the sheet.
  await page.mouse.down();
  await zoom.evaluate(el=>el.addEventListener('pointermove',event=>{
    el.dispatchEvent(new PointerEvent('pointercancel',{pointerId:event.pointerId}));
  },{once:true}));
  await page.mouse.move(x,y);
  assert.equal(await cursor(),'grab');
  await page.mouse.move(x,top-5);
  await page.mouse.up();
  assert.equal(await zoom.getAttribute('aria-pressed'),'true');
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+2,y+1);
  await page.mouse.up();
  assert.equal(await zoom.getAttribute('aria-pressed'),'false','A small tremor still counts as a click');
}

// On a short screen the overview and a long French title share the
// full first row. The side controls must still fit below both.
async function checkShortZoom(page) {
  const viewport=page.viewportSize();
  await page.setViewportSize({width:1280,height:768});
  await page.click('#language');
  await page.click('#tracks [data-course=christmas-garden]');
  await page.click('#quick-map');
  await page.click('.map-tour');
  await page.locator('.map-zoom').press('Enter');
  const large=await page.addStyleTag({content:'html {font-size:200%}'});
  await page.setViewportSize({width:1600,height:320});
  await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.locator('.map-locator').isVisible());
  assert.ok(await page.locator('#panel-actions').evaluate(actions=>{
    const box=actions.getBoundingClientRect();
    return box.top>=document.getElementById('panel-title').getBoundingClientRect().bottom &&
      box.bottom<=innerHeight;
  }),'Mon beau dérapage at 200% with the overview');
  await page.keyboard.press('Escape');
  await large.evaluate(el=>el.remove());
  await page.setViewportSize(viewport);
}

// Paint follows the saved profile. The outline and label follow the seat,
// even when both players picked the same crew and the GLB is unavailable.
async function checkDuelPaint(page,url,catalog) {
  url.searchParams.set('lang','fr');
  await page.route('**/models/cars/*.glb*',route=>route.abort());
  const kitStrip='**/art/kits/*.webp*';
  await page.route(kitStrip,route=>route.abort());
  const blocked='**/art/vehicles/malia.webp*';
  await page.route(blocked,route=>route.abort());
  await page.route('**/art/prune.webp*',route=>route.abort());
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  await page.locator('#drivers [data-id=malia]').click();
  await chooseMode(page,'sprint');
  await page.selectOption('#second-driver','malia');
  const dialog=page.locator('.workshop[open]');
  const actions=dialog.locator('.paint-actions button');
  const open=()=>page.click('#workshop');
  const close=()=>page.keyboard.press('Escape');
  const colour=name=>catalog.paints.find(p=>p.name===name).color;
  async function checkBody(canvas,name) {
    const rgb=colour(name) || catalog.drivers.find(d=>d.id==='malia').factoryPaint;
    assert.ok(await canvas.evaluate((c,rgb)=>{
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let count=0;
      for (let i=0;i<pixels.length;i+=4) {
        if ((pixels[i]<<16 | pixels[i+1]<<8 | pixels[i+2])===rgb && pixels[i+3]===255) count++;
      }
      return count>c.width*c.height*.02;
    },rgb),name+' on the miniature');
  }
  async function checkCard(selector,name,seat) {
    const image=page.locator(selector+'[src^="data:image/png"]');
    const language=await page.locator('html').getAttribute('lang');
    assert.equal(await image.getAttribute('alt'),tr('Malia Doux et Pampy',language)+' · La Bricabrac');
    const rgb=colour(name);
    assert.ok(await image.evaluate(async (img,{rgb,seat})=>{
      await img.decode();
      if (img.naturalWidth!==640 || img.naturalHeight!==480) return false;
      const card=document.createElement('canvas');
      card.width=640;card.height=480;
      const ctx=card.getContext('2d');
      ctx.drawImage(img,0,0);
      const pixels=ctx.getImageData(0,0,640,480).data;
      let body=0,rim=0;
      for(let i=0;i<pixels.length;i+=4) {
        const code=pixels[i]<<16 | pixels[i+1]<<8 | pixels[i+2];
        if (code===rgb) body++;
        if (code===(seat===1 ? 0x62f5f2 : 0xffe43b)) rim++;
      }
      return body>1000 && rim>1000;
    },{rgb,seat}),selector+' displays '+name+' for J'+seat);
  }
  async function profile(index) {
    await page.click('#profile-button');
    await page.locator('.gp-tabs button').nth(index).click();
    await close();
  }
  for (const [i,name] of ['Framboise','Menthe'].entries()) {
    await open();
    await actions.nth(i).click();
    const label='Peinture J'+(i+1);
    assert.equal(await dialog.locator('h2').textContent(),label);
    assert.equal(await dialog.locator('.paint-tray').getAttribute('aria-label'),label);
    const fallback=dialog.locator('.paint-fallback');
    await fallback.waitFor();
    // The pointer may now be above an unselected chip at 320 × 320.
    await dialog.locator('.paint-chip').nth(1).dispatchEvent('pointermove',{pointerType:'mouse'});
    await checkBody(fallback,'Série');
    const saved=()=>page.evaluate(i=>localStorage.getItem('turbo-ui-paint-'+i),i);
    const before=await saved();
    const badge=dialog.locator('.paint-preview');
    const chips=dialog.locator('.paint-chip');
    assert.ok(await chips.evaluateAll(buttons=>buttons.length===5 && buttons.every(b=>{
      const c=b.querySelector('canvas'), box=b.getBoundingClientRect();
      return c && c.width*c.height<=96*72 && box.width>=44 && box.height>=44;
    })));
    for (const paint of catalog.paints) {
      await checkBody(dialog.getByRole('button',{name:paint.name,exact:true}).locator('canvas'),paint.name);
    }
    if (!i) {
      const viewport=page.viewportSize();
      await page.mouse.move(0,0);
      await page.setViewportSize({width:390,height:844});
      await page.keyboard.press('End');
      await page.waitForFunction(()=>document.querySelector('.paint-chip:last-child:focus')?.getBoundingClientRect().bottom>320);
      assert.deepEqual((await dialog.locator('.paint-hint span').allTextContents()).map(text=>text.trim()),['Aperçu','Choisir']);
      for (const [width,height] of [[480,320],[480,220],[568,220]]) {
        await page.setViewportSize({width,height});
        await page.waitForFunction(()=>{
          const panel=document.querySelector('.workshop').getBoundingClientRect();
          const chip=document.querySelector('.paint-chip:last-child:focus')?.getBoundingClientRect();
          const badge=document.querySelector('.paint-preview').getBoundingClientRect();
          return chip && chip.bottom<=panel.bottom-4 && badge.top>=panel.top && badge.width>0;
        });
        await checkBody(fallback,'Vanille');
        assert.ok(await dialog.evaluate(panel=>{
          const box=panel.getBoundingClientRect();
          const gestures=Array.from(panel.querySelectorAll('.paint-hint svg'),svg=>svg.getBoundingClientRect());
          return gestures.length===2 && gestures[0].top===gestures[1].top && gestures.every(r=>r.width>=24) &&
            ['.gp-heading button','.paint-hint','.paint-tray','.crew-stage'].every(selector=>{
              const r=panel.querySelector(selector).getBoundingClientRect();
              return r.width>0 && r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom;
            });
        }),'Touch hints, palette, car and close button fit at '+width+'x'+height);
      }
      await page.setViewportSize(viewport);
      await page.keyboard.press('Home');
    }
    await page.keyboard.press('ArrowRight');
    await checkBody(fallback,'Framboise');
    assert.ok(await badge.isVisible());
    assert.equal(await chips.first().getAttribute('aria-pressed'),'true');
    assert.equal(await saved(),before);
    assert.equal(await dialog.locator('.crew-stage button').count(),0,'No turn controls on the flat fallback');
    const pad=await garagePad(page);
    await chips.nth(2).hover();
    await checkBody(fallback,'Menthe');
    await page.mouse.move(0,0);
    await checkBody(fallback,'Framboise');
    await chips.nth(2).hover();
    await page.keyboard.press('ArrowRight');
    await page.mouse.move(0,0);
    await checkBody(fallback,'Myrtille');
    assert.equal(await saved(),before);
    await chips.nth(4).hover();
    await page.keyboard.press('End');
    await page.mouse.move(0,0);
    await checkBody(fallback,'Vanille');
    await page.keyboard.press('Home');
    await chips.nth(4).hover();
    if (i) await pad(0);
    else await page.keyboard.press('Enter');
    await page.mouse.move(0,0);
    assert.equal(await chips.last().getAttribute('aria-pressed'),'true');
    assert.equal(JSON.parse(await saved()).malia,colour('Vanille'));
    await checkBody(fallback,'Vanille');
    await page.keyboard.press('Home');
    await pad(0);
    await page.evaluate(()=>delete navigator.getGamepads);
    await dialog.locator('.gp-heading button').focus();
    await checkBody(fallback,'Série');
    assert.ok(await badge.isHidden());
    await dialog.getByRole('button',{name,exact:true}).tap();
    assert.ok(await badge.isHidden());
    await checkBody(fallback,name);
    await close();
    assert.ok((await page.getAttribute('#crew-'+(i+1),'aria-description')).includes('Pampy · La Bricabrac · '+name+' · '));
  }
  assert.match(await page.getAttribute('#second-driver','aria-description'),/Menthe/);
  await checkCard('#vehicle-image','Framboise',1);
  await checkCard('#second-image','Menthe',2);
  // Signature enamel from bonnet_art.py, on the bonnet or Papi's roof.
  // None of these colours comes from the paint, wheels or seat outline.
  const transfers={rita:0xffc012,bob:0x82fff8,papi:0x1e4265,gigi:0xff8320,
    prune:0x47f4ff,baron:0x902338,lola:0xffcc29,malia:0x42f6b8};
  // A missing strip still shows the three kits on the correct car. Malia
  // has a different paint in each seat.
  for (const {id,factoryPaint} of catalog.drivers) {
    await page.click('#drivers [data-id='+id+']');
    await open();
    const cars=dialog.locator('.kit-choice canvas');
    await cars.nth(2).waitFor();
    const pixels=await cars.evaluateAll((canvases,[paint,transfer])=>canvases.map(c=>{
      const {width:w,height:h}=c;
      const rgba=c.getContext('2d').getImageData(0,0,w,h).data;
      let body=0,rim=0,lamps=0,strip=0,previous=false;
      let headlights=0,lastHeadlight=false,art=0;
      for (let y=0;y<h;y++) {
        let lit=false,headlight=false;
        for (let x=0;x<w;x++) {
          const j=(y*w+x)*4;
          const rgb=rgba[j]<<16 | rgba[j+1]<<8 | rgba[j+2];
          if (rgba[j+3]!==255) continue;
          if (rgb===paint) body++;
          if (x>=w/2 && rgb===transfer) art++;
          if (rgb===0x62f5f2) rim++;
          if (x<w/4 && rgb===0xe92246) strip++;
          if (x>w*.8 && rgb===0xfff0cf) lit=true;
          if (x>w*.62 && x<w*.8 && (rgb===0xf2ffcf || rgb===0xfff6ba || rgb===0xfff5b9)) headlight=true;
        }
        if (lit && !previous) lamps++;
        if (headlight && !lastHeadlight) headlights++;
        lastHeadlight=headlight;
        previous=lit;
      }
      return [w,h,body>w*h*.02,rim>w*h*.02,lamps,strip>0,headlights,art>0];
    }),[id==='malia' ? colour('Framboise') : factoryPaint,transfers[id]]);
    const lights=id==='gigi' || id==='rita' ? 4 : 0;
    assert.deepEqual(pixels,[[96,72,true,true,0,false,lights,true],[96,72,true,true,4,true,lights,true],
      [96,72,true,true,0,true,lights,true]],id+' paint, J1 rim, team and rally lights, rear strip and transfer');
    await close();
  }
  await page.unroute(kitStrip);
  await page.click('#drivers [data-id=malia]');
  await open();
  await dialog.locator('.kit-choice img').nth(2).evaluate(img=>img.decode());
  assert.equal(await dialog.locator('.kit-choice img').count(),3,'Recover the original strip');
  await close();
  await page.click('#enlarge-circuit');
  await page.click('.map-tour');
  const pair=page.locator('.map-car');
  assert.equal(await page.getAttribute('.map-tour','aria-description'),
    'Pilote J1 · Malia Doux et Pampy · La Bricabrac · Framboise · Pilote J2 · Malia Doux et Pampy · La Bricabrac · Menthe');
  // The two painted cars share one rotating canvas, even without the poster.
  // Count the studs separately so both places remain distinct in grayscale.
  assert.equal(await pair.count(),1);
  const halves=await pair.evaluate((c,paints)=>{
    const ctx=c.getContext('2d');
    return paints.map((paint,i)=>{
      const w=c.width,h=c.height/2;
      const rgba=ctx.getImageData(0,i*h,w,h).data;
      let body=0,rim=0,studs=0,lit=false;
      for (let y=0;y<h;y++) {
        let row=false;
        for (let x=0;x<w;x++) {
          const j=(y*w+x)*4;
          const rgb=rgba[j]<<16 | rgba[j+1]<<8 | rgba[j+2];
          if (rgba[j+3]!==255) continue;
          if (rgb===paint) body++;
          if (rgb===(i ? 0xffe43b : 0x62f5f2)) {
            if (x<w/5) row=true;
            else rim++;
          }
        }
        if (row && !lit) studs++;
        lit=row;
      }
      return [body>w*h*.02,rim>w*h*.02,studs];
    });
  },[colour('Framboise'),colour('Menthe')]);
  assert.deepEqual(halves,[[true,true,1],[true,true,2]]);
  const parked=await pair.evaluate(c=>c.style.transform);
  await page.click('.map-zoom');
  assert.equal(await pair.evaluate(c=>c.style.transform),parked);
  await page.click('.map-tour');
  assert.equal(await pair.count(),0);
  await close();
  await page.click('#crew-2');
  await page.click('.crew-toggle');
  await page.locator('.crew-gallery').getByText('Vue 3D indisponible',{exact:true}).waitFor();
  await checkCard('.crew-photo','Menthe',2);
  // Recover the original art on an explicit re-selection, without a detour
  // through a different driver or resetting either player's paint.
  await page.unroute(blocked);
  await page.click('.crew-gallery [data-id=malia]');
  for (const target of ['.crew-photo','#second-image']) {
    await page.locator(target+'[src*="/vehicles/malia.webp"]').evaluate(img=>img.decode());
  }
  await checkCard('#vehicle-image','Framboise',1);
  await page.click('.crew-gallery [data-id=prune]');
  await page.locator('.crew-gallery [data-id=prune] img[src^="data:"]').evaluate(img=>img.decode());
  await page.locator('.crew-photo').evaluate(img=>img.decode());
  assert.ok((await page.getAttribute('.crew-photo','src')).includes('/vehicles/prune.webp'));
  await page.click('.crew-gallery [data-id=malia]');
  await page.locator('.crew-photo').evaluate(img=>img.decode());
  assert.ok((await page.getAttribute('.crew-photo','src')).includes('/vehicles/malia.webp'));
  assert.equal(await page.locator('.crew-finish').textContent(),'Menthe');
  await checkBody(page.locator('.crew-finish canvas'),'Menthe');
  await close();
  await page.setViewportSize({width:320,height:640});
  await open();
  assert.deepEqual(await actions.locator('small').allTextContents(),['Framboise','Menthe']);
  assert.ok(await actions.evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth && b.clientHeight>=40)));
  await checkBody(actions.first().locator('canvas'),'Framboise');
  await checkBody(actions.last().locator('canvas'),'Menthe');
  await close();
  await page.setViewportSize({width:844,height:390});
  await page.click('#language');
  await profile(1);
  await checkCard('#vehicle-image','Menthe',1);
  await page.click('#drivers [data-id=malia]');
  await page.locator('#vehicle-image[src*="/vehicles/malia.webp"]').evaluate(img=>img.decode());
  assert.match(await page.getAttribute('#crew-1','aria-description'),/Mint/);
  assert.match(await page.getAttribute('#second-driver','aria-description'),/Raspberry/);
  await open();
  assert.deepEqual(await actions.locator('small').allTextContents(),['Mint','Raspberry']);
  await actions.last().click();
  assert.equal(await dialog.locator('h2').textContent(),'P2 paint');
  assert.deepEqual((await dialog.locator('.paint-hint span').allTextContents()).map(text=>text.trim()),['Preview','Choose']);
  await page.keyboard.press('Home');
  assert.equal(await dialog.locator('.paint-preview:visible').textContent(),'Preview');
  assert.equal(await dialog.locator('.paint-chip[aria-pressed=true]').getAttribute('aria-label'),'Raspberry');
  await page.keyboard.press('Enter');
  assert.ok(await dialog.locator('.paint-preview').isHidden());
  assert.equal(await dialog.locator('.paint-name strong').textContent(),'Stock');
  await close();
  assert.equal(await page.getAttribute('#crew-2','data-paint'),null);
  await profile(2);
  assert.equal(await page.locator('.crew-preview[data-paint]').count(),0);
  await open();
  assert.equal(await actions.count(),0);
  await close();
  await profile(1);
  await chooseMode(page,'timeTrial');
  await open();
  assert.equal(await actions.count(),1);
  assert.equal(await actions.locator('small').textContent(),'Mint');
  await actions.click();
  assert.equal(await dialog.locator('h2').textContent(),'Paint');
  if (page.context().browser().browserType().name()==='chromium') {
    await page.setViewportSize({width:568,height:320});
    for (const colorScheme of ['light','dark']) {
      await page.emulateMedia({forcedColors:'active',colorScheme});
      assert.ok(await dialog.locator('.paint-chip').evaluateAll(chips=>chips.length===5 && chips.every(chip=>
        getComputedStyle(chip,'::before').content===JSON.stringify(chip.getAttribute('aria-label')) &&
        getComputedStyle(chip).borderStyle!=='none' && chip.scrollWidth<=chip.clientWidth)));
      await page.keyboard.press('Home');
      await page.keyboard.press('ArrowDown');
      assert.equal(await dialog.locator('.paint-chip:focus').getAttribute('aria-label'),'Mint');
    }
    // A restored colour in the third row must stay inside the scrollable
    // dialog, including the focus outline, on a short portrait screen.
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await close();
    for (const [width,height] of [[375,500],[510,420]]) {
      await page.setViewportSize({width,height});
      await open();
      await actions.click();
      assert.ok(await dialog.evaluate(panel=>{
        const selected=panel.querySelector('.paint-chip:last-child[aria-pressed=true]:focus');
        if (!selected) return false;
        const chip=selected.getBoundingClientRect(), bounds=panel.getBoundingClientRect();
        return chip.top>=bounds.top+4 && chip.bottom<=bounds.bottom-4;
      }),'keep the restored colour in view at '+width+'×'+height);
      await close();
    }
    await page.emulateMedia({forcedColors:null,colorScheme:null});
  } else await close();
}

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
  const names=new Map([...catalog.tracks,...catalog.season.stages].map(c=>[c.id,c.title??c.name]));
  const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const trigger=page.locator('button#mode');
  const panel=page.locator('#panel[open]');
  const card=id=>panel.locator('button[data-mode="'+id+'"]');
  const focus=id=>card(id).evaluate(el=>el===document.activeElement);
  const onAction=()=>panel.locator('#panel-actions button').evaluate(el=>el===document.activeElement);
  async function largeTrackNames() {
    assert.ok(await page.locator('#tracks button').evaluateAll(choices=>choices.length>0 && choices.every(b=>{
      const name=b.querySelector('span'), label=name.getBoundingClientRect();
      const stamp=b.querySelector('.cup-plan')?.getBoundingClientRect();
      return label.height>0 && parseFloat(getComputedStyle(name).fontSize)>=24 &&
        name.scrollWidth<=name.clientWidth+1 && b.scrollHeight<=b.clientHeight+1 &&
        (!stamp || (stamp.width>=24 && (stamp.left>=label.right || stamp.bottom<=label.top)));
    })), 'At 200% every course needs a full-size label clear of its round number');
  }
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
    assert.ok(await page.locator(selector).evaluateAll(labels=>{
      const range=document.createRange();
      return labels.length>0 && labels.every(el=>[...el.textContent.matchAll(/\S+/g)].every(word=>{
        range.setStart(el.firstChild,word.index);
        range.setEnd(el.firstChild,word.index+word[0].length);
        return range.getClientRects().length===1;
      }));
    }),selector+' should wrap between words, not split them');
  }
  // Enter an oversized course from its lower edge. The next Up reads
  // within that card instead of skipping straight to the previous one.
  async function readBack(rows) {
    await page.setViewportSize({width:320,height:250});
    const zoom=await page.addStyleTag({content:'html {font-size:200%}'});
    const last=rows.last();
    await panel.locator('#panel-actions button').press('ArrowUp');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const position=()=>last.evaluate(el=>{
      const body=el.closest('#panel-body').getBoundingClientRect(), box=el.getBoundingClientRect();
      return {focused:el===document.activeElement,top:box.top-body.top,bottom:box.bottom-body.bottom};
    });
    const end=await position();
    assert.ok(end.focused && end.top<0 && end.bottom<=-5,'The last details and focus ring must be visible from below');
    await page.keyboard.press('ArrowUp');
    const previous=await position();
    assert.ok(previous.focused && previous.top>end.top,'Up must first scroll toward the title');
    await zoom.evaluate(el=>el.remove());
  }
  async function checkCircuitHeading() {
    for (const [width,scale] of [[320,150],[360,175],[390,200]]) {
      await page.setViewportSize({width,height:320});
      const zoom=await page.addStyleTag({content:'html {font-size:'+scale+'%}'});
      assert.ok(await panel.locator('.circuit-heading').evaluate(title=>{
        const range=new Range();
        range.selectNodeContents([...title.childNodes].find(n=>n.nodeType===Node.TEXT_NODE));
        return range.getClientRects().length===1 && title.scrollWidth<=title.clientWidth+1;
      }),'Keep the mode name together at '+width+'px and '+scale+'%');
      await zoom.evaluate(el=>el.remove());
    }
  }
  async function largeModeNames(lang) {
    // At 200% the two helmets fit in landscape, but the fallback typeface
    // can make the title too long to share the row with the player count.
    const original=page.viewportSize();
    const fallback=await page.addStyleTag({content:'#panel { --display:sans-serif } .event-seats { font-family:system-ui }'});
    await page.setViewportSize({width:640,height:320});
    await wholeWords('[data-mode=championship] strong');
    await checkSeats('modes',lang);
    await fallback.evaluate(style=>style.remove());
    await page.setViewportSize(original);
  }
  async function largeCupNames(lang) {
    const original=page.viewportSize();
    for(const [width,height] of [[539,600],[540,600],[568,320],[600,600]]) {
      await page.setViewportSize({width,height});
      await wholeWords('[data-kind=cups] .event-list strong, .cup-stop-name');
      await itinerary(lang);
      assert.ok(await panel.locator('[data-mode]').evaluateAll(cards=>
        cards.length===3 && cards.every(el=>el.scrollWidth<=el.clientWidth+1)),
        lang+' cup cards fit at '+width+'×'+height);
    }
    await page.setViewportSize(original);
  }
  async function holdKey(key) {
    await page.keyboard.down(key);
    await page.keyboard.down(key); // repeat, possibly on a newly focused button
    await page.keyboard.up(key);
  }
  async function holdOnMap(opener) {
    await opener.focus();
    await holdKey('Enter');
    assert.equal(await panel.count(),1,'holding Enter must leave the map open');
    assert.equal(await panel.getAttribute('data-kind'),'circuit');
    const title=panel.locator('#panel-title');
    const initial=await title.textContent();
    // Both arrow keydowns still count, including across the last stop.
    await holdKey('ArrowRight');
    assert.notEqual(await title.textContent(),initial);
    await page.keyboard.press('ArrowLeft');
    assert.notEqual(await title.textContent(),initial);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await title.textContent(),initial);
    const zoom=panel.locator('.map-zoom');
    await zoom.focus();
    await holdKey('Enter');
    assert.equal(await zoom.getAttribute('aria-pressed'),'true');
    await holdKey('Enter');
    assert.equal(await zoom.getAttribute('aria-pressed'),'false');
    await panel.locator('#panel-actions .primary').focus();
    await holdKey('Enter');
    assert.equal(await panel.count(),0,'holding Enter on Close must not reopen the map');
    assert.ok(await opener.evaluate(el=>el===document.activeElement));
    return initial;
  }
  async function checkSeats(kind,lang,compact=false) {
    const mixed='1 ou 2 joueurs';
    const expected=kind==='modes' ? [mixed,'Solo',mixed,'Solo','Solo',mixed,'2 joueurs'] : [mixed,mixed,'Solo'];
    const seats=panel.locator('.event-seats');
    assert.deepEqual(await seats.allTextContents(),expected.map(label=>tr(label,lang)));
    assert.ok(await seats.evaluateAll(labels=>labels.every(el=>
      el.offsetHeight>0 && el.scrollWidth<=el.clientWidth+1)),'Number of players fits even without helmets');
    assert.deepEqual(await seats.evaluateAll(labels=>labels.map(el=>
      [...el.querySelectorAll('svg[aria-hidden=true] use[href="#event-helmet"]')]
        .filter(icon=>icon.getBoundingClientRect().width>0).length)),
      expected.map(label=>compact ? 0 : label==='Solo' ? 1 : 2),'Room for helmets at normal text size');
  }
  async function menu(kind,active) {
    assert.equal(await panel.getAttribute('data-kind'),kind);
    assert.deepEqual(await panel.locator('button[data-mode]').evaluateAll(choices=>
      choices.map(el=>[el.dataset.mode,el.getAttribute('aria-pressed'),el.querySelector('use').getAttribute('href')])),
      (kind==='modes'?modes:cups).map(id=>[id,String(id===active),'#event-'+id]));
    assert.ok(await panel.evaluate(el=>[el,el.querySelector('#panel-body'),...el.querySelectorAll('[data-mode]')]
      .every(row=>row.scrollWidth<=row.clientWidth+1)),'mode choices should fit without horizontal scrolling');
  }
  async function itinerary(lang) {
    const formats=panel.locator('.event-distance');
    assert.deepEqual(await formats.allTextContents(),[3,3,2].map(laps=>'3 × '+laps+' '+tr('tours',lang)));
    assert.ok(await formats.evaluateAll(items=>items.every(el=>el.offsetHeight>0 &&
      el.scrollWidth<=el.clientWidth+1 && el.parentElement.scrollWidth<=el.parentElement.clientWidth+1)));
    const stamps=panel.locator('.cup-itinerary svg');
    const courses=new Map([...catalog.tracks,...catalog.season.stages].map(c=>[c.id,c]));
    assert.deepEqual(await stamps.locator('path').evaluateAll(paths=>paths.map(p=>p.getAttribute('d'))),
      cups.flatMap(id=>routes[id].map(key=>routeOutline(courses.get(key)))));
    assert.ok(await stamps.locator('path').evaluateAll(paths=>paths.every(p=>
      getComputedStyle(p).markerStart.includes('#lap-line') && p.ownerSVGElement.getAttribute('focusable')==='false')));
    assert.ok(await stamps.evaluateAll(items=>items.every(el=>{
      const box=el.getBoundingClientRect(), photo=el.previousElementSibling.getBoundingClientRect();
      return box.width>=24 && box.height>=14 &&
        box.top>photo.top && box.left>photo.left && box.bottom<=photo.bottom && box.right<=photo.right;
    })),lang+' nine cup routes inside the artwork');
    for (const id of cups) {
      const stops=routes[id].map(key=>tr(names.get(key),lang));
      assert.equal(await card(id).getAttribute('aria-description'),
        stops.map((name,i)=>(i+1)+'. '+name).join(', '));
      assert.deepEqual(await card(id).locator('.cup-itinerary > span').evaluateAll(rows=>
        rows.map(row=>[row.dataset.order,row.title,row.querySelector('.cup-stop-name').innerText])),
        stops.map((name,i)=>[String(i+1),name,name]));
      assert.ok(await card(id).locator('.cup-itinerary').evaluate(strip=>{
        if(strip.getAttribute('aria-hidden')!=='true')return false;
        return [...strip.children].every(stop=>{
          const label=stop.querySelector('.cup-stop-name'), box=label.getBoundingClientRect();
          const photo=stop.querySelector('img').getBoundingClientRect();
          return box.height>0 && label.scrollWidth<=label.clientWidth+1 &&
            (box.top>=photo.bottom || box.left>=photo.right);
        });
      }),id+' captions are separate from the photos and already spoken by the button');
    }
  }
  async function ticket(id) {
    assert.equal(await trigger.locator('svg use').getAttribute('href'),'#event-'+id);
    const order=await page.locator('#tracks [data-order]').evaluateAll(nodes=>nodes.map(el=>el.dataset.order));
    assert.deepEqual(order,cups.includes(id)?['1','2','3']:[]);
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
    const options=page.locator('#race-options');
    await options.locator('summary').focus();
    for(const open of [true,false]) {
      await holdKey('Enter');
      assert.equal(await options.evaluate(el=>el.open),open);
    }
    await page.check('#duel');
    const original=await state();
    await trigger.focus();
    await holdKey('Enter');
    await menu('modes','championship');
    await checkSeats('modes','fr');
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
    await checkSeats('cups','fr');
    await itinerary('fr');
    assert.ok(await focus('houseCup'));
    for (const id of cups) {
      const art=await card(id).locator('img').evaluateAll(images=>Promise.all(images.map(async image=>{
        await image.decode();
        return new URL(image.currentSrc).pathname;
      })));
      assert.deepEqual(art,routes[id].map(track=>new URL('./art/'+track+'.webp',url).pathname),id);
      assert.ok(await card(id).evaluate(row=>{
        const photos=[...row.querySelectorAll('.cup-itinerary img')].map(el=>el.getBoundingClientRect());
        return photos.every(rect=>rect.width>40 && rect.height>30) &&
          photos.at(-1).right<=row.getBoundingClientRect().right-24;
      }),id+' visible on short phones with space for the selection tick');
    }
    const compact=page.viewportSize();
    await page.setViewportSize({width:540,height:530});
    assert.ok(await panel.locator('#panel-body').evaluate(body=>body.scrollHeight<=body.clientHeight+1),
      'At normal text size keep all three cups visible in a short landscape window');
    await page.setViewportSize(compact);
    // Follow the displayed rows, including the one-column phone layout.
    const key=await card('promenadeCup').evaluate(el=>
      el.offsetTop===document.querySelector('[data-mode="houseCup"]').offsetTop?'ArrowRight':'ArrowDown');
    await page.keyboard.press(key);
    assert.ok(await focus('promenadeCup'));
    await holdKey('Escape');
    await menu('modes','championship');
    assert.ok(await focus('cups'));
    await holdKey('Enter');
    await menu('cups',null);
    assert.ok(await focus('houseCup'));
    assert.deepEqual(await state(),original);
    await panel.locator('#panel-actions button').focus();
    await holdKey('Enter');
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

    // Choose the last track, then return to the kitchen. The two seats
    // must survive both confirmations and a pending change abandoned with B.
    const circuits=panel.locator('button[data-circuit]');
    const secondSeat=await page.inputValue('#second-driver');
    const selectedTrack=()=>page.getAttribute('#tracks [aria-pressed=true]','data-course');
    for(const [mode,key,index] of [['freeLaps','End',-1],['championship','Home',0]]) {
      const id=catalog.tracks.at(index).id;
      await trigger.press('Enter');
      assert.equal(await circuits.count(),0);
      await card(mode).press('Enter');
      assert.equal(await panel.getAttribute('data-kind'),mode);
      assert.equal(await panel.locator('[data-circuit][aria-pressed=true]').count(),0);
      await page.keyboard.press(key);
      assert.ok(await circuits.nth(index).evaluate(el=>el===document.activeElement));
      if(mode==='freeLaps') await pressPad(0);
      else await page.keyboard.press('Enter');
      await garage();
      await ticket(mode);
      assert.ok(await page.locator('#go:enabled').isVisible());
      assert.equal(await selectedTrack(),id);
      await trigger.tap();
      await card(mode).tap();
      assert.equal(await panel.locator('[data-circuit][aria-pressed=true]:focus').getAttribute('data-circuit'),id);
      await pressPad(index===0 ? 13 : 12);
      assert.ok(await circuits.nth(index===0 ? 2 : 3).evaluate(el=>el===document.activeElement));
      await pressPad(1);
      assert.ok(await focus(mode));
      await page.keyboard.press('Escape');
      await garage();
      assert.equal(await selectedTrack(),id);
      assert.ok(await page.isChecked('#duel'));
      assert.equal(await page.inputValue('#second-driver'),secondSeat);
    }

    await trigger.tap();
    await card('cups').tap();
    await card('promenadeCup').tap();
    await garage();
    await ticket('promenadeCup');
    assert.deepEqual(await state(),{mode:'promenadeCup',saved:'promenadeCup',duel:true,courses:routes.promenadeCup});
    // Going back via Modes > Cups should restore the same duel as the map shortcut.
    await page.selectOption('#second-driver','rita');
    const duelGrid=await state();
    await trigger.tap();
    assert.equal(await panel.locator('[data-stage],[data-chapter],[data-trial],[data-circuit]').count(),0);
    await card('timeTrial').tap();
    const trials=panel.locator('button[data-trial]');
    await trials.first().focus();
    await pressPad(13);
    assert.ok(await trials.nth(2).evaluate(el=>el===document.activeElement));
    await pressPad(1);
    assert.ok(await focus('timeTrial'));
    assert.deepEqual(await state(),duelGrid);
    await card('grandPrix').tap();
    const chapters=panel.locator('button[data-chapter]');
    await chapters.first().focus();
    assert.ok(await panel.locator('#panel-body').evaluate(b=>b.scrollHeight<=b.clientHeight+1),
      'Keep all six chapters visible in compact landscape');
    await pressPad(13);
    assert.ok(await chapters.nth(2).evaluate(el=>el===document.activeElement));
    await pressPad(1);
    assert.ok(await focus('grandPrix'));
    assert.deepEqual(await state(),duelGrid);
    await card('special').tap();
    const stages=panel.locator('button[data-stage]');
    await stages.first().focus();
    await pressPad(13);
    assert.ok(await stages.nth(1).evaluate(el=>el===document.activeElement));
    await pressPad(1);
    assert.ok(await focus('special'));
    assert.deepEqual(await state(),duelGrid);
    await pressPad(0);
    await stages.first().tap();
    await garage();
    await ticket('special');
    assert.equal(await page.getAttribute('#tracks [aria-pressed=true]','data-course'),routes.season[0]);
    await trigger.press('Enter');
    await card('special').press('Enter');
    assert.ok(await stages.first().evaluate(el=>el===document.activeElement && el.getAttribute('aria-pressed')==='true'));
    await page.keyboard.press('Escape');
    assert.ok(await focus('special'));
    await page.keyboard.press('Escape');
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
    assert.ok(await page.locator('#first-seat').isHidden());
    assert.equal(await page.locator('#crew-1').getAttribute('aria-labelledby'),null);
    await ticket('houseCup');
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
    await largeTrackNames();
    await trigger.press('Enter');
    await wholeWords('[data-mode=championship] strong');
    await largeModeNames('fr');
    await rotateOnLastChoice('sprint');
    await page.keyboard.press('Escape');
    await trigger.press('Enter');
    await page.keyboard.press('Enter');
    await rotateOnLastChoice('season');
    await itinerary('fr');
    await largeCupNames('fr');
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
    // At 200% a cup can be taller than the whole list. Moving back up
    // must reveal its name, even when all three pictures cannot fit.
    await page.setViewportSize({width:320,height:320});
    for (const pad of [false,true]) {
      await page.keyboard.press('End');
      if (pad) await pressPad(12);
      else await page.keyboard.press('ArrowUp');
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.ok(await card('promenadeCup').evaluate(el=>{
        const title=el.querySelector('strong').getBoundingClientRect();
        const box=el.closest('#panel-body').getBoundingClientRect();
        return el===document.activeElement && title.top>=box.top && title.bottom<=box.bottom;
      }),'show the focused cup title with '+(pad?'gamepad':'keyboard'));
      // Read the itinerary without committing a cup. Check rendered text,
      // including the wrapped second and third stops in the narrow column.
      const down=()=>pad ? pressPad(13) : page.keyboard.press('ArrowDown');
      const up=()=>pad ? pressPad(12) : page.keyboard.press('ArrowUp');
      const visible=()=>card('promenadeCup').evaluate(el=>{
        const box=el.closest('#panel-body').getBoundingClientRect();
        return [...el.querySelectorAll('strong,.cup-stop-name')].map(item=>{
          const rect=item.getBoundingClientRect();
          return rect.top>=box.top && rect.bottom<=box.bottom;
        });
      });
      const read=await visible();
      assert.equal(read[3],false,'last round starts below the fold');
      for(let i=0;i<5 && !read.every(Boolean);i++) {
        await down();
        assert.ok(await focus('promenadeCup'),'read all rounds before moving on');
        (await visible()).forEach((shown,i)=>{ read[i] ||= shown; });
      }
      assert.deepEqual(read,[true,true,true,true]);
      // A single column has no lateral choice. Keep the last leg in view
      // even when the player nudges a diagonal on the controller.
      const body=page.locator('#panel-body');
      const offset=await body.evaluate(el=>el.scrollTop);
      // A save in a second tab must not return a tall itinerary to its title.
      await page.evaluate(()=>{
        window.dispatchEvent(new StorageEvent('storage',{key:'turbo-miette.progress.v1.backup'}));
        return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      });
      assert.equal(await body.evaluate(el=>el.scrollTop),offset,'keep the current round after a save');
      assert.ok(await focus('promenadeCup') && (await visible())[3]);
      for(const right of [false,true]) {
        if (pad) await pressPad(right ? 15 : 14);
        else await page.keyboard.press(right ? 'ArrowRight' : 'ArrowLeft');
        assert.ok(await focus('promenadeCup'));
        assert.equal(await body.evaluate(el=>el.scrollTop),offset,'stay on the current leg');
      }
      for(let i=0;i<5 && !(await visible())[0];i++) await up();
      assert.ok(await focus('promenadeCup') && (await visible())[0],'return to the cup title');
      // A press past either edge still changes the pending choice.
      await up();
      assert.ok(await focus('houseCup'));
      for(let i=0;i<10 && !(await focus('season'));i++) await down();
      assert.ok(await focus('season'));
      assert.equal(await card('promenadeCup').getAttribute('aria-pressed'),'true');
      await up();
      assert.ok(await focus('promenadeCup'));
    }
    // At the fit threshold the card fits the raw height, but the focus
    // ring still needs both gutters. Use the actual font metrics.
    await page.setViewportSize({width:320,height:480});
    const middle=card('promenadeCup');
    await middle.evaluate(el=>{ el.closest('#panel-body').style.maxHeight=el.offsetHeight+'px'; });
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowUp');
    const edgeInView=bottom=>middle.evaluate((el,bottom)=>{
      const body=el.closest('#panel-body');
      const card=el.getBoundingClientRect(), box=body.getBoundingClientRect();
      return el===document.activeElement && body.clientHeight===el.offsetHeight &&
        (bottom ? box.bottom-card.bottom : card.top-box.top)>=5;
    },bottom);
    assert.ok(await edgeInView(false),'show the title and its focus ring');
    await page.keyboard.press('ArrowDown');
    assert.ok(await edgeInView(true),'read the final stop before advancing');
    await page.keyboard.press('ArrowDown');
    assert.ok(await focus('season'));
    await middle.evaluate(el=>el.closest('#panel-body').style.removeProperty('max-height'));
    await page.setViewportSize({width:320,height:320});
    // Two arrows within a paint. The focus observer must not undo the
    // second press, even though it was re-armed by the first one.
    await page.keyboard.press('End');
    await page.evaluate(()=>{
      for (const key of ['ArrowUp','ArrowDown']) {
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
      }
    });
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.ok(await card('promenadeCup').evaluate(el=>{
      const list=el.closest('#panel-body').getBoundingClientRect();
      return document.activeElement===el && el.getBoundingClientRect().top<list.top-10;
    }),'keep reading after a rapid change of focus');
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
    await checkSeats('modes','en',true);
    await largeModeNames('en');
    assert.ok(await focus('cups'));
    assert.match(await card('championship').textContent(),/Championship/i);
    await holdKey('Enter');
    await menu('cups','promenadeCup');
    await itinerary('en');
    await checkSeats('cups','en',true);
    await largeCupNames('en');
    assert.ok(await focus('promenadeCup'));
    assert.match(await card('season').textContent(),/Snowflake Cup/i);
    await card('season').tap();
    await garage();
    await ticket('season');
    assert.deepEqual(await state(),{mode:'season',saved:'season',duel:false,courses:routes.season});
    await largeTrackNames();
    await wholeWords('#mode strong');
    // At 200% text, landscape can push the course strip below the fold.
    // Follow the pending choice, leaving the confirmed start unchanged.
    const tracks=page.locator('#tracks button');
    assert.match(await holdOnMap(tracks.last()),/North Star/);
    assert.equal(await tracks.first().getAttribute('aria-current'),'step');
    async function shortMap(canChoose) {
      const viewport=page.viewportSize();
      await page.setViewportSize({width:320,height:320});
      await page.click('#enlarge-circuit');
      await panel.locator('.map-view').click();
      assert.equal(await panel.locator('.map-choose').count(),Number(canChoose));
      for (let i=0;i<3;i++) {
        assert.ok(await panel.evaluate(el=>{
          const box=el.getBoundingClientRect();
          return [...el.querySelectorAll('#panel-title,.map-zoom,#panel-actions button:not([hidden])')].every(node=>{
            const r=node.getBoundingClientRect();
            return r.top>=box.top && r.bottom<=box.bottom && r.left>=box.left && r.right<=box.right;
          });
        }),'The title, map and controls fit above the tip at 200%');
        await panel.locator('#panel-actions .primary').focus();
        await pressPad(13);
        assert.ok(await panel.evaluate(el=>el.querySelector('#map-brief').getBoundingClientRect().bottom
          <=el.getBoundingClientRect().bottom),'The pad reaches the end of the driving tip');
        await page.keyboard.press('ArrowRight');
      }
      await page.keyboard.press('Escape');
      await page.setViewportSize(viewport);
    }
    await shortMap(false);
    async function lastTrackInView(context) {
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.ok(await tracks.last().evaluate(el=>{
        const box=el.getBoundingClientRect();
        return document.activeElement===el && box.top>=4 && box.bottom<=innerHeight-4;
      }),context+' must keep the last course and its focus ring visible');
      assert.equal(await tracks.first().getAttribute('aria-pressed'),'true');
    }
    for (const mode of ['championship','special']) {
      await page.setViewportSize({width:320,height:568});
      await chooseMode(page,mode);
      // Keep the selected name whole at 200%, even when the ticket
      // crosses the old 320px threshold for showing the extra label.
      await page.setViewportSize({width:375,height:812});
      await wholeWords('#mode strong');
      await page.setViewportSize({width:320,height:568});
      await holdOnMap(page.locator('#enlarge-circuit'));
      if (mode==='special') await shortMap(true);
      await page.evaluate(()=>scrollTo(0,0));
      await largeTrackNames();
      await tracks.first().focus();
      if (mode==='special') await pressPad(14); // Wrap to the last stage.
      else await page.keyboard.press('End');
      await page.setViewportSize({width:568,height:320});
      await lastTrackInView(mode+' after rotation');
      await largeTrackNames();
      await wholeWords('#mode strong');
      await page.keyboard.press('ArrowUp');
      assert.ok(await tracks.nth(-2).evaluate(el=>el===document.activeElement));
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowRight');
      assert.ok(await tracks.first().evaluate(el=>el===document.activeElement));
      await page.keyboard.press('End');
      await page.locator('#go').focus();
      assert.ok(await page.locator('#go').evaluate(el=>{
        const box=el.getBoundingClientRect();
        return box.top>=0 && box.bottom<=innerHeight;
      }),'Start stays reachable after the last course');
      assert.equal(await tracks.first().getAttribute('aria-pressed'),'true');
      if (mode==='championship') {
        // The taller second panel used to pin the last row below the screen.
        await page.check('#duel');
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        await page.evaluate(()=>scrollTo(0,0));
        await tracks.first().focus();
        await page.keyboard.press('End');
        await lastTrackInView('Two drivers in landscape');
        await page.uncheck('#duel');
      }
    }
    await chooseMode(page,'sprint');
    // The sprint replaces ratings only. Both previews must be distinct
    // even when the two players have chosen the very same crew.
    const malia=page.locator('#drivers [data-id=malia]');
    await malia.press('Enter');
    const second=await page.inputValue('#second-driver');
    await page.selectOption('#second-driver','malia');
    for (const english of [true,false]) {
      const players=english ? 'Player 1 · Player 2' : 'Joueur 1 · Joueur 2';
      const rule=english ? 'Same speed, same grip.' : 'Même vitesse, même adhérence.';
      assert.equal(await malia.getAttribute('aria-description'),players+' · La Bricabrac · Pampy · '+rule);
      for (const seat of [1,2]) {
        const badge=english ? 'P'+seat+' driver' : 'Pilote J'+seat;
        const preview=page.locator('#crew-'+seat);
        assert.ok((await preview.ariaSnapshot()).includes(badge+' '));
        assert.ok((await preview.getAttribute('aria-description')).endsWith('Pampy · La Bricabrac · '+rule));
      }
      await page.click('#language');
    }
    await page.selectOption('#second-driver',second);
    await page.locator('#switch-tracks').focus();
    await holdKey('Enter');
    assert.equal((await state()).mode,'special');
    assert.equal(await page.locator('#tracks button').count(),3);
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
        assert.match(await malia.getAttribute('aria-description'),/La Bricabrac · Pampy · Speed 52 out of 100 · Grip 96 out of 100$/);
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
    // The season instructions used to push Start below the fold. Restore
    // a real saved selection, without the temporary large-text stylesheet.
    await chooseMode(page,'season');
    for (const lang of ['fr','en']) {
      url.searchParams.set('lang',lang);
      await page.goto(url.href);
      await page.locator('#go:enabled').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      await ticket('season');
      for (const [width,height] of [[540,320],[844,390],[390,844],[1280,720]]) {
        await page.setViewportSize({width,height});
        assert.ok(await page.evaluate(()=>{
          const box=id=>document.getElementById(id).getBoundingClientRect();
          const go=box('go'), sound=box('sound');
          return go.bottom+scrollY+6<=innerHeight && go.height>=44 && sound.right<go.left &&
            box('grand-prix').top>=go.bottom && document.documentElement.scrollWidth<=innerWidth &&
            [...document.querySelectorAll('#tracks button')].every(b=>{
              const stamp=b.querySelector('.cup-plan').getBoundingClientRect();
              const rect=b.getBoundingClientRect();
              return !b.disabled && b.getAttribute('aria-haspopup')==='dialog' && getComputedStyle(b).opacity==='1' &&
                stamp.width>=24 && stamp.left>=rect.left+rect.width/2+10 && stamp.right<=rect.right &&
                stamp.bottom<=b.querySelector('span').getBoundingClientRect().top;
            });
        }),lang+' season ticket and Start at '+width+'×'+height);
      }
      const before=await state();
      const last=tracks.last();
      assert.equal(await last.getAttribute('aria-label'),tr('Étoile polaire',lang)+' · '+tr('Manche',lang)+' 3/3 · '+tr('Mini-carte',lang));
      await last.tap();
      assert.equal(await page.getAttribute('.map-view','aria-pressed'),'true');
      assert.equal(await page.locator('.map-choose').count(),0);
      await page.keyboard.press('Escape');
      assert.ok(await last.evaluate(b=>b===document.activeElement));
      assert.equal(await tracks.first().getAttribute('aria-current'),'step');
      assert.deepEqual(await state(),before);
      const shortcut=page.locator('#quick-map');
      const first=catalog.season.stages[0];
      assert.equal(await shortcut.getAttribute('aria-label'),tr('Mini-carte',lang)+' · '+tr(first.title,lang));
      // Change language in place after the course label was assigned.
      for (const locale of [lang==='fr'?'en':'fr',lang]) {
        await page.click('#language');
        const name=tr('Mini-carte',locale)+' · '+tr(first.title,locale);
        assert.equal(await shortcut.getAttribute('title'),name);
        assert.equal(await shortcut.getAttribute('aria-label'),name);
      }
      await page.setViewportSize({width:390,height:844});
      await shortcut.focus();
      await page.setViewportSize({width:568,height:320});
      await page.locator('#enlarge-circuit:focus').waitFor();
      await page.keyboard.press('Enter');
      assert.equal(await page.getAttribute('.map-view','aria-pressed'),'false');
      await page.keyboard.press('Escape');
      await page.setViewportSize({width:390,height:844});
      assert.ok(await shortcut.evaluate(b=>{
        const box=b.getBoundingClientRect();
        return box.width>=44 && box.height>=44 && box.top>=document.getElementById('switch-tracks').getBoundingClientRect().bottom &&
          box.right<=document.getElementById('track-image').getBoundingClientRect().left;
      }));
      await shortcut.tap();
      assert.equal(await page.getAttribute('.map-zoom img','src'),routePreview(first));
      assert.equal(await page.locator('.map-choose').count(),0);
      await page.keyboard.press('ArrowRight');
      await page.setViewportSize({width:568,height:320});
      await page.keyboard.press('Escape');
      assert.ok(await page.locator('#enlarge-circuit:focus').count(),'Return to the poster on a short phone');
      assert.equal(await tracks.first().getAttribute('aria-current'),'step');
      assert.deepEqual(await state(),before);
      // The two-column menu returns at 540px. With fallback fonts,
      // keep both the longest mode and the woodland stop in whole words.
      const fallback=await page.addStyleTag({content:'#panel { --display:sans-serif } .event-seats { font-family:system-ui }'});
      await trigger.press('Enter');
      for (const width of [760,701,581,540,320]) {
        await page.setViewportSize({width,height:720});
        await wholeWords('[data-mode=championship] strong');
        await checkSeats('modes',lang);
      }
      await page.setViewportSize({width:540,height:720});
      await card('cups').click();
      await wholeWords('.cup-stop-name');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await fallback.evaluate(el=>el.remove());
      await page.setViewportSize({width:1280,height:720});
      // A second native dialog cancel in the same session may be
      // non-cancelable. Visit consecutive submenus without reopening it.
      const beforeStages=await state();
      await trigger.press('Enter');
      for(const mode of ['championship','freeLaps','timeTrial']) {
        await card(mode).press('Enter');
        const rows=mode==='timeTrial' ? trials : circuits;
        const photos=rows.locator('.cup-stop-photo');
        assert.deepEqual(await rows.locator('.event-distance').allTextContents(),catalog.tracks.map(c=>c.laps+' '+tr('tours',lang)));
        if(mode!=='timeTrial') {
          await checkCircuitHeading();
          const places=['Cuisine','Chambre','Garage','Square','Forêt','Jardin de Noël'];
          assert.deepEqual(await rows.locator('.event-place').allTextContents(),places.map(place=>tr(place,lang)));
          assert.deepEqual(await rows.locator('.event-place use').evaluateAll(icons=>
            icons.map(icon=>icon.getBBox().width>0 && icon.getAttribute('href'))),catalog.tracks.map(c=>'#event-place-'+c.id));
          assert.deepEqual(await rows.evaluateAll(list=>list.map(row=>row.dataset.circuit)),catalog.tracks.map(c=>c.id));
          assert.equal(await panel.locator('.trial-record').count(),0);
        }
        assert.deepEqual(await rows.locator('strong').allTextContents(),catalog.tracks.map(c=>tr(c.name,lang)));
        assert.deepEqual(await photos.locator('svg path').evaluateAll(paths=>paths.map(p=>p.getAttribute('d'))),
          catalog.tracks.map(c=>routeOutline(c)));
        await photos.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
        for(const [width,height,scale] of [[390,844,100],[568,320,100],[320,320,200]]) {
          await page.setViewportSize({width,height});
          const size=await page.addStyleTag({content:'html {font-size:'+scale+'%}'});
          assert.ok(await rows.evaluateAll(list=>list.every(row=>row.scrollWidth<=row.clientWidth+1 &&
            row.querySelector('.cup-stop-photo img').offsetHeight>0)),mode+' at '+width+'×'+height);
          if(scale===100) assert.ok(await panel.locator('#panel-body').evaluate(el=>el.scrollHeight<=el.clientHeight+1),
            mode+' must show six circuits at '+width+'×'+height);
          await size.evaluate(el=>el.remove());
        }
        await page.keyboard.press('Escape');
        assert.ok(await focus(mode));
        assert.deepEqual(await state(),beforeStages);
        await page.setViewportSize({width:1280,height:720});
      }
      await card('grandPrix').press('Enter');
      const order=catalog.grandPrix.map(c=>c.trackID);
      assert.deepEqual(await chapters.evaluateAll(rows=>rows.map(el=>el.dataset.chapter)),order);
      assert.deepEqual(await chapters.locator('strong').allTextContents(),catalog.grandPrix.map(c=>tr(c.title,lang)));
      assert.deepEqual(await chapters.locator('b').allTextContents(),order.map(id=>tr(names.get(id),lang)));
      assert.deepEqual(await chapters.locator('img + img').evaluateAll(imgs=>imgs.map(img=>new URL(img.src).pathname.split('/').at(-1))),
        catalog.grandPrix.map(c=>c.rivalID+'.webp'));
      await chapters.first().focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowUp');
      assert.ok(await onAction());
      await page.keyboard.press('ArrowUp');
      assert.ok(await chapters.last().evaluate(el=>el===document.activeElement));
      await chapters.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
      await readBack(chapters);
      // Keep the last row and its stars visible on both sides of the 39rem breakpoint.
      for(const [width,height,scale] of [
        [390,844,100],[568,320,100],[656,320,100],[666,320,100],[760,320,100],[670,360,100],
        [320,320,200],[540,415,175]
      ]) {
        await page.setViewportSize({width,height});
        const size=await page.addStyleTag({content:'html {font-size:'+scale+'%}'});
        await wholeWords('[data-chapter] strong');
        assert.ok(await chapters.evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth+1 &&
          row.querySelector('img').offsetHeight>0 && row.querySelector('.gp-stars').getBoundingClientRect().width>=44)));
        if(scale===100 && width>height) {
          assert.ok(await panel.locator('#panel-body').evaluate(body=>body.scrollHeight<=body.clientHeight+1),
            lang+' Grand Prix must show all six chapters at '+width+'×'+height);
        }
        await size.evaluate(el=>el.remove());
      }
      await page.keyboard.press('Escape');
      assert.ok(await focus('grandPrix'));
      assert.deepEqual(await state(),beforeStages);
      await page.setViewportSize({width:1280,height:720});
      await card('special').press('Enter');
      assert.deepEqual(await stages.evaluateAll(rows=>rows.map(el=>el.dataset.stage)),routes.season);
      assert.deepEqual(await stages.locator('strong').allTextContents(),catalog.season.stages.map(s=>tr(s.title,lang)));
      assert.deepEqual(await stages.evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-description'))),
        catalog.season.stages.map(s=>tr(catalog.artworkDescriptions[s.id],lang)));
      assert.deepEqual(await stages.locator('.event-distance').allTextContents(),catalog.season.stages.map(s=>s.laps+' '+tr('tours',lang)));
      assert.deepEqual(await stages.locator('svg path').evaluateAll(paths=>paths.map(p=>p.getAttribute('d'))),
        catalog.season.stages.map(s=>routeOutline(s)));
      await readBack(stages);
      for(const [width,height,scale] of [[390,844,100],[568,320,100],[320,320,200]]) {
        await page.setViewportSize({width,height});
        const size=await page.addStyleTag({content:'html {font-size:'+scale+'%}'});
        assert.ok(await stages.evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth+1 &&
          row.querySelector('img').offsetHeight>0 && row.querySelector('svg').getBoundingClientRect().width>=24)));
        if(scale===100) assert.ok(await panel.locator('#panel-body').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
        await size.evaluate(el=>el.remove());
      }
      await panel.locator('#panel-actions button').click();
      assert.ok(await focus('special'));
      await page.keyboard.press('Escape');
      assert.deepEqual(await state(),beforeStages);
      await page.setViewportSize({width:1280,height:720});
      await checkCompactModes(page,lang);
      await checkCupRotation(page);
      await checkGarageDrivers(page,lang);
      await checkGarageGoals(page);
      await checkQuickDuelNotice(page,lang);
    }
    // A wider fallback face must leave both the switch and the zoom
    // inside the poster on either side of the compact layout change.
    const fallback=await page.addStyleTag({content:'#garage { --display:sans-serif; font-family:system-ui }'});
    await chooseMode(page,'championship');
    for (let i=0;i<2;i++) {
      for (const height of [641,815,816,1024]) {
        await page.setViewportSize({width:320,height});
        assert.ok(await page.evaluate(()=>{
          const box=s=>document.querySelector(s).getBoundingClientRect();
          const poster=box('.poster'), map=box('.map-preview');
          return box('#language').right<=innerWidth && map.right<=poster.right+1 &&
            box('#enlarge-circuit svg').right<=poster.right &&
            ['#switch-tracks','#quick-map'].every(s=>box(s).left>=poster.left-1 && box(s).right<=map.left+1);
        }),'Poster and language fit with fallback fonts at 320×'+height);
      }
      await page.click('#language');
    }
    await fallback.evaluate(el=>el.remove());
    // A special reuses a room, but the stamp and finish follow its route.
    await page.setViewportSize({width:1280,height:720});
    const shortcut=page.locator('#quick-map');
    for (const [mode,layouts] of [['championship',catalog.tracks],['special',catalog.season.stages]]) {
      await chooseMode(page,mode);
      for (const course of layouts) {
        await page.locator('#tracks [data-course="'+course.id+'"]').click();
        const {path,pins}=projectRoute(course);
        assert.equal(await shortcut.locator('path').first().getAttribute('d'),path);
        assert.equal(await shortcut.locator('g').getAttribute('transform'),'translate('+pins[3].join(' ')+')');
      }
      await shortcut.press('Enter');
      assert.equal(await page.getAttribute('.map-zoom img','src'),routePreview(layouts.at(-1)));
      assert.equal(await page.locator('.map-choose').count(),1);
      await checkMousePan(page);
      await page.click('.map-view');
      await checkMousePan(page);
      await page.keyboard.press('Escape');
      assert.ok(await shortcut.evaluate(b=>b===document.activeElement));
    }
    await chooseMode(page,'sprint');
    assert.ok(await shortcut.isHidden());
    await chooseMode(page,'season');
    await page.setViewportSize({width:320,height:320});
    await checkMissingPoster(page,url,catalog);
    await checkShortZoom(page);
    await checkDuelPaint(page,url,catalog);
    assert.deepEqual(errors,[]);
    console.log('Mode menu: six circuits in championship, free laps and time trial, six chapters, nine cup illustrations, offline map, sprint, focus, duel paint, gamepad, keyboard, touch and large text in FR/EN passed');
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
