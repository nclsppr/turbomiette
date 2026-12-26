import {supportsDuel} from './engine.js';
import {modeMenu, cupTitle, nextCourse, trackLabels} from './mode-menu.js';
import {championshipTarget, championshipWins, cupCourses, cupRound} from './cup-route.js';
import {tr} from './i18n.js';
import {makeGateCue, makeGateProgress, makeCockpitGuide, pauseGuidance, surfaceHint} from './gate-cue.js';
import {mapTour} from './map-tour.js';
import {mapZoom} from './map-zoom.js';
import {projectRoute} from './route-preview.js';
import {mapSurfaces} from './route-surfaces.js';
import {driverFinish, duelGap, finishWatch, makeRaceClock, raceFinish, sprintTimes, timeText} from './race-finish.js';
import {makeStartSignal} from './start-signal.js';
import {makeRaceLap} from './race-lap.js';
import {makeRacePlace} from './race-place.js';
import {makeTrialGap, trialDelta, trialGap} from './trial-gap.js';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import {makeTurboGauge} from './turbo-gauge.js';
import {circuitArtwork, crewArtwork, crewGallery, crewPortrait, driverPortrait, mapCars, markDrivers, podiumSeat, pollModelShoulders, previewCircuit, previewDriver, raceCrew, raceMiniature, racePhoto, retryCrew, showCourseImage} from './studio.js';
import {drivingSchool, padSettings, controlsPanel, controlSummary, padSummary, updateControlGuide} from './driving-school.js';
import {boardView,trialResultView,trialSheet} from './trial-results.js';
import {makeMinimap, makePauseMap} from './minimap.js';
import {gameAssetURL} from './asset-url.js';
import {ControllerSeats, bindings, readControls} from './controls.js';
import {preferences, raceSettings} from './race-settings.js';
import {setupGrandPrix} from './grand-prix.js';
import {previewStars} from './chapter-stars.js';
import {decodeGrid} from './progress-book.js';
import {createPadMenu, markPadFocus, toolbarTarget} from './pad-menu.js';
const byId = id => document.getElementById(id);
const garage = byId('garage'), race = byId('race'), panel = byId('panel');
const school=drivingSchool();
const rules = {
  sprint:'Passez la porte 1, puis changez de côté. Le meilleur temps cumulé gagne.',
  season:'Trois spéciales en solo pour décrocher la coupe.',
  special:'Choisis un tracé de la saison et dispute deux tours.',
  grandPrix: 'Trois objectifs par circuit. Termine la course pour garder tes étoiles.',
  championship: 'Remporte trois manches pour gagner la coupe.',
  promenadeCup: 'Square, forêt et jardin de Noël. Chaque place rapporte des points.',
  houseCup: 'Cuisine, chambre, garage. Marque des points dans chaque pièce.',
  freeLaps: 'Choisis ton chemin. Franchis les portes 1, 2 et 3 puis la ligne, pendant trois tours.',
  timeTrial: 'Trois tours en solitaire pour battre ton record personnel.'
};
// Key codes, pointer IDs and assistive activations (button elements)
// can hold the same action independently, even on different seats.
const heldInputs = new Map();
const pulseTimers = new Map();
const driveButtons = new Map([...document.querySelectorAll('[data-input]')].map(b=>[b.dataset.input,b]));
let drawMinimap, drawPauseMap, drawCockpitGuide, engine, catalog, racing = false, paused = false, cancelStart = null, lastState, resultKey;
let driverID = 'lola', trackID = 'breakfast', focusTrigger, modalKind;
let courses = [];
// Start the cover before the engine arrives, with the same revision as the thumbnails.
byId('track-image').src = circuitArtwork(trackID);
byId('vehicle-image').src = crewArtwork(driverID);
let campaign, seats, priorPadCamera = false;
const duel = byId('duel'), duelSize = byId('duel-size'), secondDriver = byId('second-driver');
const duelSpace = matchMedia('(min-width: 560px) and (min-height: 320px)');
const secondHud = byId('first-hud').cloneNode(true);
secondHud.id = 'second-hud';
secondHud.hidden = true;
for (const el of secondHud.querySelectorAll('[id]')) el.id += '-2';
document.querySelector('.hud').append(secondHud);
byId('hud-player-2').hidden = false;
byId('hud-player-2').textContent = 'J2';
const showSignal = makeStartSignal(byId('signal'),byId('signal-reading'));
const gateCues = [...document.querySelectorAll('.hud .next-gate')].map(makeGateCue);
const racePlaces = ['', '-2'].map(suffix => makeRacePlace(byId('hud-rank'+suffix),byId('hud-place-description'+suffix)));
const gateProgress = [...document.querySelectorAll('.hud .player-hud')].map(row=>
  makeGateProgress(row.querySelector('.gate-progress'),row.querySelector('.gate-count')));
const raceLaps = ['', '-2'].map(suffix => makeRaceLap(byId('hud-lap'+suffix),byId('hud-lap-description'+suffix)));
const updateTrialGap = makeTrialGap(byId('hud-delta'),byId('hud-gap-description'));
const turboGauges = [...document.querySelectorAll('.hud .boost-meter')].map(makeTurboGauge);
const raceClocks = ['', '-2'].map(suffix => makeRaceClock(
  byId('hud-time'+suffix),byId('hud-watch'+suffix),byId('hud-watch-reading'+suffix)
));
let pauseAfterLoad = false, lostPadOnPodium = false;
function pref(name, fallback) {
  try { return localStorage.getItem('turbo-ui-' + name) ?? fallback; } catch { return fallback; }
}
function store(name, value) { try { localStorage.setItem('turbo-ui-' + name, value); } catch {} }
function say(text) {
  byId('status').hidden = !text;
  byId('status').textContent = text;
}
function makeButton(label, fn, className) {
  const b = document.createElement('button');
  b.type = 'button'; b.append(label);
  if (className) b.className = className;
  b.addEventListener('click', fn); return b;
}
function paragraph(text) {
  const el = document.createElement('p'); el.textContent = text; return el;
}
let openGallery;
function dismissGallery() {
  openGallery?.stop();
  openGallery=null;
}
function showPanel(kind, title, content, actions) {
  if (kind!=='crew') dismissGallery();
  byId('podium-pad').replaceChildren();
  if (!panel.open) focusTrigger = document.activeElement;
  panel.setAttribute('closedby', racing ? 'closerequest' : 'any');
  panel.dataset.kind = kind;
  modalKind = kind; byId('panel-title').replaceChildren(title);
  byId('map-brief')?.remove();
  byId('panel-body').replaceChildren(...content);
  const descriptions=['pause-load-title','pause-goal-hint','pause-guidance','duel-gap'].filter(id=>byId(id));
  if (descriptions.length) panel.setAttribute('aria-describedby',descriptions.join(' '));
  else panel.removeAttribute('aria-describedby');
  byId('panel-actions').replaceChildren(...actions.map(([label, fn], i) => makeButton(label, fn, i ? 'outline' : 'primary')));
  if (!panel.open) panel.showModal();
  byId('panel-body').scrollTop=0;panel.scrollTop=0;
  // On a short phone, the lesson button is far below the help text.
  const first = kind==='crew' ? openGallery.toggle :
    kind==='help' ? panel.querySelector('.bindings summary') : byId('panel-actions').firstElementChild;
  first?.focus({preventScroll:true});
  // Large text can push the first control past the bottom of the help dialog.
  if (kind==='help') first?.scrollIntoView({block:'nearest'});
}
panel.addEventListener('close',()=>{if (!panel.open) dismissGallery();});
function closePanel() {
  dismissGallery();
  if (panel.open) panel.close();
  if (modalKind === 'help' && duel.checked) updateDuel();
  modalKind = null;
  // A rotation can retire the shortcut while its plan is still open.
  if (focusTrigger===quickMap && !quickMap.getClientRects().length) focusTrigger=byId('enlarge-circuit');
  if (focusTrigger?.isConnected) {
    focusTrigger.focus({preventScroll:true});
    // After a rotation the garage can stack the two seats below the map.
    if (garage.contains(focusTrigger)) focusTrigger.scrollIntoView({block:'nearest'});
  }
  focusTrigger=null;
}
byId('hearts').addEventListener('click', event => {
  const note = byId('dedication');
  note.hidden = !note.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!note.hidden));
  if (!note.hidden) note.scrollIntoView({block:'nearest'});
});
byId('enlarge-circuit').addEventListener('click', event => openCircuit(event.currentTarget));
const quickMap=byId('quick-map');
quickMap.addEventListener('click',()=>openCircuit(quickMap,courses.findIndex(c=>c.trackID===trackID)));
// A short screen folds the shortcut into the poster. Some browsers
// blur the button before dispatching the first resize event.
quickMap.addEventListener('blur',event=>{
  if (event.relatedTarget || quickMap.hidden || garage.hidden || panel.open || quickMap.getClientRects().length) return;
  const pad=quickMap.classList.contains('pad-focus');
  requestAnimationFrame(()=>{
    if (panel.open || garage.hidden || document.activeElement!==document.body) return;
    const poster=byId('enlarge-circuit');
    poster.focus();
    if (pad) markPadFocus(poster);
  });
});
// A player can be inspecting a different course from the one selected
// for the start. Update just its results, leaving the tour and zoom intact.
function refreshMapProgress() {
  const caption=panel.querySelector('#panel-title [data-preview]');
  if (!caption || !panel.open) return;
  const index=Number(caption.dataset.preview);
  const pick=byId('tracks').children[index];
  const stars=caption.querySelector('.gp-stars');
  if (pick.dataset.stars!==undefined && stars?.dataset.stars!==pick.dataset.stars) {
    const current=previewStars(pick);
    current.dataset.stars=pick.dataset.stars;
    if (stars) stars.replaceWith(current);
    else caption.append(' ',current);
  }
  const badge=byId('map-brief')?.querySelector('strong');
  const completed=pick.classList.contains('completed');
  if (badge && badge.dataset.completed!==String(completed)) {
    badge.dataset.completed=String(completed);
    badge.textContent=courses[index].laps+' tours';
    if (completed) badge.append(' · ','Terminé');
  }
}
function openCircuit(trigger, stop) {
  const map = new Image();
  const {zoom,resetZoom}=mapZoom(panel,map);
  // Browsing never writes the garage selection, even on a locked cup itinerary.
  const route = courses;
  let index = stop ?? route.findIndex(course => course.trackID === trackID);
  showPanel('circuit', tr(route[index]?.name ?? byId('track-name').textContent), [zoom], [['Fermer',closePanel]]);
  // A tap or accessibility action may activate the button without giving it focus.
  focusTrigger = trigger;
  if (index < 0) {
    map.src=byId('track-image').src;
    map.alt=byId('track-image').alt;
    zoom.setAttribute('aria-description',map.alt);
    return;
  }

  // Keep the chosen view while browsing. A missing poster only forces the
  // route for that course, with no effect on the next one or the start.
  const picks = byId('tracks').children;
  let showPlan=stop!==undefined;
  const view=makeButton('',()=>{
    showPlan=!showPlan;
    drawMap();
  },'map-view');
  view.setAttribute('aria-label',tr('Mini-carte'));
  view.title=tr('Mini-carte');
  view.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17"/></svg>';
  const label=document.createElement('span');
  label.textContent=view.title;
  view.append(label);
  const tour=document.createElement('button');
  tour.type='button';
  tour.className='map-tour';
  tour.hidden=true;
  tour.addEventListener('click',resetZoom);
  let follow;
  function drawMap() {
    const course=route[index];
    const source=picks[index].querySelector('img').src;
    resetZoom();
    let forced=false;
    function describe() {
      const plan=showPlan || forced;
      const active=document.activeElement;
      const pad=active.classList.contains('pad-focus');
      view.disabled=forced;
      view.setAttribute('aria-pressed',String(plan));
      if (plan && !follow) {
        const ids=duel.checked ? [driverID,secondDriver.value] : [driverID];
        const car=mapCars(ids.map(id=>catalog.drivers.find(d=>d.id===id)),campaign.bodyKit,campaign.paints);
        if (car) {
          const describeSeat=(seat,photo)=>[byId(seat===1?'first-seat':'second-seat').textContent,
            byId(photo).alt,tr(byId('crew-'+seat).dataset.paint)].filter(Boolean).join(' · ');
          tour.setAttribute('aria-description',duel.checked ?
            describeSeat(1,'vehicle-image')+' · '+describeSeat(2,'second-image') :
            byId('crew-1').getAttribute('aria-description'));
          follow=mapTour(panel,zoom,tour,car,preferences.calm);
        }
      }
      follow?.(plan && course,catalog.minimapLegs?.[course.id]);
      const details=[tr(courseDescription(course))];
      if (plan) for (const {kind} of mapSurfaces(course)) {
        const hint=surfaceHint(kind);
        if (hint) details.push(tr(hint.detail));
      }
      map.alt=details.join(' · ');
      zoom.setAttribute('aria-description',map.alt);

      // Browsing past a missing poster can retire the focused control.
      // Keep arrows in the dialog, including after a late image error.
      if ((active===tour && tour.hidden) || (active===view && view.disabled)) {
        const next=!view.disabled ? view : tour.hidden ? zoom : tour;
        next.focus({preventScroll:true});
        if (pad) markPadFocus(next);
      }
    }
    showCourseImage(map,course,{
      plan:showPlan,source,
      onPlanOnly:()=>{
        if (!panel.open || !zoom.isConnected) return;
        forced=true;
        describe();
      }
    });
    // A plan already visible in the garage calls onPlanOnly synchronously.
    if (!forced) describe();
    byId('panel-body').scrollTo(0,0);
  }
  const actions = byId('panel-actions');
  const close = actions.firstElementChild;
  if (route.length<2) {
    actions.prepend(tour);
    if (!route[index].sprintLeg) actions.prepend(view);
    drawMap();
    return;
  }

  // Keep the driving tip outside the zoomable 8:5 surface. In a cup
  // the later stages can be inspected but never selected for the start.
  const brief = route[0].brief ? paragraph('') : null;
  if (brief) {
    brief.id='map-brief';
    brief.setAttribute('role','status');
    panel.setAttribute('aria-describedby',brief.id);
    panel.append(brief);
  }
  const caption = document.createElement('span');
  caption.setAttribute('aria-live','polite');
  caption.setAttribute('aria-atomic','true');
  byId('panel-title').replaceChildren(caption);
  // Cup stops can open their own plans, but never change the grid.
  const choose = cupCourses(catalog,modeTrigger.value) ? null : makeButton('Choisir', () => {
    picks[index].click();
    closePanel();
  }, 'map-choose');
  function preview(step) {
    index = (index + step + route.length) % route.length;
    const course = route[index];
    const position = document.createElement('small');
    position.textContent = tr('Aperçu')+' '+(index+1)+'/'+route.length+' · '+tr('Départ inchangé');
    caption.replaceChildren(position, tr(course.name));
    caption.dataset.preview=index;
    if (brief) brief.replaceChildren(document.createElement('strong'),' ',course.brief);
    refreshMapProgress();
    choose?.setAttribute('aria-label', tr('Choisir')+' · '+tr(course.name));
    drawMap();
    // Return from a scrolled driving tip to the new course title.
    panel.scrollTop=0;
  }
  function arrow(symbol, label, step) {
    const button = makeButton(symbol, () => preview(step), 'map-step');
    button.setAttribute('aria-label', tr(label));
    button.title = tr(label);
    return button;
  }
  close.textContent = '×';
  close.setAttribute('aria-label',tr('Fermer'));
  close.title = tr('Fermer');
  actions.prepend(view,tour,arrow('‹','Carte précédente',-1), arrow('›','Carte suivante',1));
  if (choose) close.before(choose);
  preview(0);
}
function browseCircuit(key, pad=false) {
  if (!panel.open || modalKind!=='circuit') return false;
  const horizontal=key==='ArrowLeft' || key==='ArrowRight';
  const step=key==='ArrowLeft' || key==='ArrowUp' ? -1 : 1;
  const zoom=panel.querySelector('.map-zoom');
  if (zoom.getAttribute('aria-pressed')==='true') {
    // Keep keyboard panning native. With the pad, move by a third of the
    // visible map per press, even when reaching a corner. Confirm to zoom out.
    if (!pad || document.activeElement!==zoom) return false;
    const body=byId('panel-body');
    if (horizontal) body.scrollLeft+=step*Math.round(body.clientWidth/3);
    else body.scrollTop+=step*Math.round(body.clientHeight/3);
    return true;
  }
  // On short screens the final control sits above the rest of the tip.
  // Let the pad read it before wrapping to the first control.
  if (pad && !horizontal && document.activeElement?.matches('#panel-actions .primary')) {
    const tip=byId('map-brief');
    if (tip && tip.offsetTop>=byId('panel-actions').offsetTop+byId('panel-actions').offsetHeight) {
      const before=panel.scrollTop;
      panel.scrollTop+=step*Math.ceil(panel.clientHeight/2);
      if (panel.scrollTop!==before) return true;
    }
  }
  if (!horizontal) return false;
  const button=panel.querySelectorAll('.map-step')[step<0 ? 0 : 1];
  button?.click();
  return !!button;
}
panel.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey ||
      event.altKey || event.metaKey || event.shiftKey) return;
  // A second native dialog cancel can be non-cancelable after navigating
  // between submenus. Handle Escape here while the key is still cancelable.
  if (event.key==='Escape' && !event.repeat) {
    if (modalKind==='results') {
      event.preventDefault();
      closeReplay();
      return;
    }
    if (picker.back(modalKind)) {
      event.preventDefault();
      return;
    }
  }
  if (browseCircuit(event.key) || picker.move(event.key)) event.preventDefault();
});
function config() {
  return {mode:byId('mode').value, track:trackID, driver:driverID, difficulty:byId('difficulty').value,
    duel:duel.checked, secondDriver:duel.checked ? secondDriver.value : null};
}
function syncPlayers() {
  const sprint = modeTrigger.value==='sprint';
  const locked = sprint || !supportsDuel(modeTrigger.value);
  if (locked) duel.checked = sprint;
  byId('duel-option').hidden = locked;
  duel.disabled = locked;
  byId('duel-setup').hidden = !duel.checked || !catalog;
  byId('first-seat').hidden = !duel.checked;
  // Name the two 3D buttons separately even for identical crews.
  if (duel.checked) byId('crew-1').setAttribute('aria-labelledby','first-seat crew-1');
  else byId('crew-1').removeAttribute('aria-labelledby');
  // The shortcut keeps focus and now names the way back. The live
  // caption describes the actual course and the restored second seat.
  byId('track-duel').hidden = !duel.checked;
  byId('view').disabled = duel.checked;
  if (duel.checked) byId('view').value = 'overhead';
  else byId('view').value = pref('view','overhead') === 'cockpit' ? 'cockpit' : 'overhead';
  if (duel.checked && catalog && secondDriver.value) {
    const driver=catalog.drivers.find(d=>d.id===secondDriver.value);
    previewDriver(driver,2);
  }
  markDrivers(byId('drivers'),driverID,config());
  const keyboard = [controlSummary(0),controlSummary(1)];
  const instructions = keyboard.map((keys,i) => 'J' + (i+1) + ' · ' +
    (byId('controls-'+(i+1)).value === 'pad' ? padSummary(i)+' · Options ou Menu pour rejoindre au départ' : keys));
  byId('duel-help').textContent = instructions.join('\n');
  syncDuelSpace();
}
function syncDuelSpace() {
  const sprint = modeTrigger.value==='sprint';
  duelSize.hidden = !duel.checked || duelSpace.matches;
  // Quick Duel hides the checkbox. Describe its size limit on the mode
  // button instead, alongside the rule that still applies in landscape.
  modeTrigger.setAttribute('aria-describedby',sprint && !duelSize.hidden ? 'mode-rule duel-size' : 'mode-rule');
  if (duel.disabled || duelSize.hidden) duel.removeAttribute('aria-describedby');
  else duel.setAttribute('aria-describedby',duelSize.id);
  if (catalog) byId('go').disabled = duel.checked && !duelSpace.matches;
}
function updateDuel() {
  syncPlayers();
  campaign?.garage(config());
}
function courseDescription(course) {
  return course.sprintLeg ? 'Arrivée à la porte 1' : catalog.artworkDescriptions[course.id];
}
function chooseTrack(id) {
  const course = courses.find(c => c.trackID === id);
  if (!course) return;
  trackID = id;
  previewCircuit(course, courseDescription(course));
  byId('enlarge-circuit').setAttribute('aria-description',course.name);
  // The sprint poster is already the plan. For the other events, stamp
  // the selected layout, including its own finish in a shared room.
  const plan=!course.sprintLeg && projectRoute(course);
  quickMap.hidden=!plan;
  if (plan) {
    const [x,y]=plan.pins[3];
    quickMap.querySelector('path').setAttribute('d',plan.path);
    quickMap.querySelector('g').setAttribute('transform','translate('+x+' '+y+')');
    quickMap.title='Mini-carte · '+course.name;
    quickMap.setAttribute('aria-label',quickMap.title);
  }
  for (const b of byId('tracks').children) {
    const current = b.dataset.id === id;
    if (b.hasAttribute('aria-haspopup')) b.setAttribute('aria-current',current ? 'step' : 'false');
    else b.setAttribute('aria-pressed',String(current));
  }
  restoreChoice(byId('tracks'));
  campaign?.garage(config());
}
function openBoard() {
  const difficulty=byId('difficulty');
  showPanel('records','Top 10 · '+byId('track-name').textContent,[
    boardView(trackID,difficulty.value,driverName,difficulty.selectedOptions[0].textContent)
  ],[['Retour au garage',closePanel]]);
  focusTrigger=byId('online-board');
}
byId('online-board').onclick=openBoard;
const portraits=byId('drivers');
function framePortrait(pick) {
  if (!pick || portraits.scrollWidth<=portraits.clientWidth) return;
  // Keep the page still when choosing a driver from the gallery.
  const row=portraits.getBoundingClientRect(), box=pick.getBoundingClientRect();
  if (box.left<row.left+7 || box.right>row.right-7)
    portraits.scrollLeft+=(box.left+box.right-row.left-row.right)/2;
}
// Only the two garage toolbars share this single tab stop. The gallery
// keeps every portrait tabbable while the horizontal arrows rotate the car.
function tabStop(bar,active) {
  for (const pick of bar.children) pick.tabIndex=pick===active && !pick.disabled ? 0 : -1;
}
function restoreChoice(bar) {
  const selected=bar.querySelector('[aria-pressed=true],[aria-current=step]');
  tabStop(bar,selected);
  if (bar===portraits) framePortrait(selected);
}
function setupChoices(bar) {
  bar.setAttribute('role','toolbar');
  bar.addEventListener('keydown',event=>{
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.shiftKey) {
      // WebKit otherwise scrolls the focused portrait away.
      if (bar===portraits && (event.key==='ArrowLeft' || event.key==='ArrowRight')) event.preventDefault();
      return;
    }
    const next=toolbarTarget(event.target,event.key);
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
  bar.addEventListener('focusin',({target})=>{
    tabStop(bar,target);
    // Moving the hit target on pointer-down would cancel the click.
    if (bar===portraits && target.matches(':focus-visible')) framePortrait(target);
  });
  bar.addEventListener('focusout',({relatedTarget})=>{
    // A tap may blur a portrait before the browser delivers its click.
    if (bar.contains(relatedTarget) || (!relatedTarget && bar===portraits)) return;
    restoreChoice(bar);
  });
}
function setupPortraits() {
  setupChoices(portraits);
  // Touch browsers hide their scrollbar until the first swipe.
  function position() {
    const range=portraits.scrollWidth-portraits.clientWidth;
    if (range>0) portraits.style.setProperty('--thumb-x',100*portraits.scrollLeft/range+'%');
  }
  portraits.addEventListener('scroll',position);
  new ResizeObserver(()=>{
    const {clientWidth,scrollWidth}=portraits;
    portraits.style.setProperty('--thumb-size',clientWidth<scrollWidth ? 100*clientWidth/scrollWidth+'%' : '0%');
    framePortrait(portraits.querySelector(':focus') || portraits.querySelector('[aria-pressed=true]'));
    position();
  }).observe(portraits);
}
function chooseDriver(id) {
  const d = catalog?.drivers.find(x => x.id === id); if (!d) return;
  driverID = id;
  previewDriver(d);
  byId('pilot-name').textContent = d.name;
  byId('vehicle-name').textContent = d.vehicleName;
  markDrivers(portraits,id,config());
  restoreChoice(portraits);
  store('driver', id);
  campaign?.garage(config());
  void retryCrew(byId('vehicle-image'));
}
const switchTracks = byId('switch-tracks');
const isSeasonal = mode => mode === 'season' || mode === 'special';
const modeTrigger = byId('mode');
const picker = modeMenu(modeTrigger,showPanel,closePanel,chooseEvent,supportsDuel);

function chooseEvent(id,course) {
  if (id==='special') visitSpecials();
  else modeTrigger.value = id;
  modeTrigger.dispatchEvent(new Event('change',{bubbles:true}));
  if (course) byId('tracks').querySelector('[data-course="'+course.id+'"]').click();
  // Wait for the menu to restore focus. Moving the button on pointer
  // focus instead would put it out of reach before the click completes.
  if (id==='sprint') queueMicrotask(frameDuelNotice);
}
let previousRace;
let requestedStage = new URL(location.href).searchParams.get('special');

function clearStageLink() {
  if (!requestedStage) return;
  requestedStage = null;
  const url = new URL(location.href);
  url.searchParams.delete('special');
  try { history.replaceState(history.state, '', url); } catch { /* History can be blocked in an embedded garage. */ }
}

function visitSpecials() {
  const mode = byId('mode').value;
  // The Snowflake Cup shares the stages, but has its own starting grid.
  // Keep that return target when browsing another individual stage.
  if (mode!=='special') previousRace = {mode, duel:duel.checked, track:courses.length ? trackID : undefined};
  byId('mode').value = 'special';
}

// Use the same actions as the garage shortcut and a thumbnail press.
// In particular, remember both seats before switching to the solo event.
function chooseSpecial(stage) {
  chooseEvent('special',stage);
}

switchTracks.addEventListener('click', () => {
  if (isSeasonal(byId('mode').value)) {
    byId('mode').value = previousRace?.mode ?? 'championship';
  } else {
    visitSpecials();
  }
  byId('mode').dispatchEvent(new Event('change', {bubbles:true}));
});

function rememberedTrack(mode) {
  const track=pref('track','breakfast');
  return mode==='special' ? pref('special-track',track) : track;
}

function changeMode(preferredTrack) {
  picker.update();
  const mode = byId('mode').value;
  const seasonal = isSeasonal(mode);
  if (mode !== 'special') previousRace = undefined;
  const previousMode = previousRace?.mode;
  const backLabel = previousMode === 'sprint' ? 'Duel express' :
    ['houseCup','promenadeCup','season'].includes(previousMode) ? 'Ma coupe' : '6 circuits';
  switchTracks.dataset.back = String(seasonal);
  byId('stage-number').textContent = seasonal ? backLabel : '3 spéciales';
  if (seasonal && !previousRace) switchTracks.removeAttribute('aria-description');
  else switchTracks.setAttribute('aria-description', seasonal ? 'Revenir à la sélection précédente' : 'Voir les trois épreuves spéciales');
  const rule = byId('mode-rule');
  rule.textContent = rules[mode];
  const anchor = mode==='sprint' ? byId('tracks') : modeTrigger.parentElement;
  anchor.after(rule);
  byId('ghost-option').hidden = mode !== 'timeTrial';
  // Seat rules apply immediately. The driver list and standings must wait
  // for the catalog, since the loading poster can show another circuit.
  syncPlayers();
  const sprint = mode==='sprint';
  byId('online-board').hidden = !catalog || seasonal || sprint;
  if (!catalog) return;
  const itinerary = cupCourses(catalog,mode);
  const key = mode === 'special' ? 'special-track' : 'track';
  const tracks = sprint ? catalog.tracks.filter(t=>t.id==='breakfast') : itinerary ?? catalog.tracks;
  courses = seasonal ? catalog.season.stages.map(stage => ({
    ...stage, name:stage.title, subtitle:stage.brief
  })) : tracks.map(track => ({...track, trackID:track.id}));
  if (sprint) courses[0].sprintLeg=catalog.minimapLegs.breakfast[0];
  byId('tracks').hidden = sprint;
  byId('tracks').replaceChildren(...courses.map((course,index) => {
    const b = makeButton('', () => {
      if (itinerary) return openCircuit(b,index);
      clearStageLink();
      store(key, course.trackID);
      chooseTrack(course.trackID);
    });
    b.disabled = sprint;
    b.dataset.id = course.trackID;
    b.dataset.course = course.id;
    b.setAttribute('aria-description', courseDescription(course));
    const image = new Image();
    image.alt = '';
    showCourseImage(image,course);
    const label = document.createElement('span');
    label.textContent = seasonal ? course.name : trackLabels[course.id] ?? course.name;
    // Voice control must be able to match the printed place as well as
    // the race title. Special stages already print their full title.
    const name = label.textContent===course.name ? course.name : label.textContent+' · '+course.name;
    b.append(image, label);
    if (itinerary) {
      b.setAttribute('aria-haspopup','dialog');
      b.setAttribute('aria-label',name+' · Manche '+(index+1)+'/'+courses.length+' · Mini-carte');
      label.dataset.order = index+1;
      b.insertAdjacentHTML('beforeend','<svg aria-hidden="true" class="cup-plan" viewBox="0 0 34 24">'+
        '<path d="M1 5 10 1 24 5 33 1V19L24 23 10 19 1 23Z"/><path d="M10 1V19M24 5V23"/>'+
        '<text x="17" y="17" text-anchor="middle">'+(index+1)+'</text></svg>');
    } else b.setAttribute('aria-label',name);
    return b;
  }));
  const remembered = preferredTrack ?? rememberedTrack(mode);
  const selected = !itinerary && !sprint && courses.find(c => c.trackID === remembered);
  previewDriver(catalog.drivers.find(d=>d.id===driverID));
  chooseTrack((selected || courses[0]).trackID);
}
function populate() {
  for (const d of catalog.drivers) {
    secondDriver.add(new Option(d.name,d.id));
    portraits.append(driverPortrait(d, () => chooseDriver(d.id)));
  }
  setupPortraits();
  setupChoices(byId('tracks'));
  // Stacking the map above the seats can also move Mode or Start off screen.
  // Follow keyboard and pad focus, leaving touch scrolling alone.
  const trackBox=garage.querySelector('.track-box');
  function fitGarage() {
    if (garage.hidden) return;
    // A pinned panel needs both six-pixel gutters. Otherwise the last
    // row can stay below the viewport even when it receives focus.
    trackBox.classList.toggle('fits-screen',trackBox.offsetHeight+12<=innerHeight);
    const pick=garage.querySelector('.grid :is(button,select,summary,input):is(:focus-visible,.pad-focus:focus)');
    if (pick) (pick.closest('.options label') ?? pick).scrollIntoView({block:'nearest',inline:'nearest'});
    openGallery?.framePortrait();
    frameDuelNotice();
  }
  const observer=new ResizeObserver(fitGarage);
  observer.observe(garage);
  observer.observe(trackBox);
  window.addEventListener('resize',fitGarage);
  secondDriver.value = catalog.drivers.some(d=>d.id===pref('second-driver','malia')) ? pref('second-driver','malia') : 'malia';
  for (const seat of [1,2]) {
    const trigger=byId('crew-'+seat);
    // Both seats can choose the very same driver. Include the seat in the
    // accessible name, keeping the action and player label translatable.
    const label=document.createElement('span');
    label.id=trigger.id+'-seat';
    label.hidden=true;
    label.textContent=seat===1?'Pilote J1':'Pilote J2';
    trigger.append(label);
    trigger.setAttribute('aria-labelledby',label.id+' '+trigger.id);
    trigger.disabled=false;
    trigger.onclick=()=>{
      const selected=seat===1 ? driverID : secondDriver.value;
      const select=seat===1 ? chooseDriver : id=>{
        secondDriver.value=id;
        secondDriver.dispatchEvent(new Event('change'));
      };
      openGallery=crewGallery(catalog,selected,select,engine.showroom,config,{
        kit:seat===1 ? campaign.bodyKit : 'classic', paints:campaign.paints[seat-1],
        seat:duel.checked ? seat : null
      });
      showPanel('crew',label.textContent,[openGallery.gallery],[['Fermer',closePanel]]);
      // Safari does not focus buttons on a tap.
      focusTrigger=trigger;
    };
  }
  campaign = setupGrandPrix({catalog, showroom:engine.showroom, startResume, chooseTrack, chooseSpecial, say, leave, validResume:engine.validResume,
    onProgressChange:()=>{
      picker.refresh();
      refreshMapProgress();
    }});
  chooseDriver(catalog.drivers.some(d=>d.id===pref('driver','lola')) ? pref('driver','lola') : 'lola');
  // A shared link previews a catalog entry without starting a race or saving a choice.
  const stage = catalog.season.stages.find(s => s.id === requestedStage);
  if (stage) visitSpecials();
  changeMode(stage?.trackID);
  // The cover shown during loading may belong to a different course.
  byId('enlarge-circuit').disabled = false;
  byId('profile-button').disabled = false;
  byId('workshop').disabled = false;
  byId('go').textContent = 'Prendre le départ';
}
function driverName(id) { return catalog?.drivers.find(d=>d.id===id.replace(/-p2$/,''))?.name ?? id; }
// The finish order and the cup standings can differ from the grid.
function entrantSeat(s,id) {
  const index=s.racerIDs.indexOf(id);
  return s.duel && (index===0 || index===1) ? index+1 : null;
}
function entrantName(s, id, compact=false) {
  const seat=entrantSeat(s,id);
  return (seat ? (compact ? 'J' : 'Joueur ')+seat+' · ' : '')+driverName(id);
}
function podiumName(s,id,compact=false) {
  const name=document.createDocumentFragment();
  const seat=entrantSeat(s,id);
  if (seat) name.append(podiumSeat(seat,compact),' · ');
  name.append(driverName(id));
  return name;
}
function leaderboard(rows) {
  const ol = document.createElement('ol');
  for (const row of rows) { const li=document.createElement('li'); li.append(row); ol.append(li); }
  return ol;
}

// Use the driver's cumulative score, even when two players picked the
// same character or when the latest winner is behind in the standings.
function roundRecord(time,points) {
  const record=document.createElement('span');
  record.className='round-record';
  const wins=document.createElement('span');
  wins.className='round-wins';
  wins.setAttribute('aria-hidden','true');
  for(let i=0;i<championshipTarget;i++) {
    const mark=document.createElement('i');
    if (i<points) mark.className='won';
    wins.append(mark);
  }
  record.append(time,wins);
  return record;
}
function cupStandings(state, heading) {
  const list = document.createElement('ol');
  list.className = 'cup-standings';
  list.tabIndex = 0;
  list.setAttribute('role','list');
  list.setAttribute('aria-labelledby',heading.id);
  // Keep the engine's tie-break order. Equal totals still fill the same
  // distance, even when the latest race gave the lead to another driver.
  const championship = state.mode==='championship';
  const target = championship ? championshipTarget : Math.max(1,state.standings[0].points);
  list.style.setProperty('--step',100/target+'%');
  for (const [index,{id,points}] of state.standings.entries()) {
    const row = document.createElement('li');
    const place = document.createElement('b');
    place.textContent = index+1;
    const driver = document.createElement('strong');
    driver.append(podiumName(state,id));
    const car = state.racers.find(r=>r.id===id);
    const portrait = car && crewPortrait(car.driverID);
    const meter = document.createElement('span');
    meter.className = 'cup-meter';
    meter.setAttribute('aria-hidden','true');
    meter.style.setProperty('--fill',100*points/target+'%');
    const score = document.createElement('span');
    score.className = 'cup-score';
    if (championship) {
      score.textContent = points+'/'+target;
      score.setAttribute('role','img');
      score.setAttribute('aria-label',championshipWins(points,document.documentElement.lang));
    } else score.textContent = points+' pt'+(points>1?'s':'');
    row.append(place,' ');
    if (portrait) row.append(portrait);
    row.append(driver,' ',meter,score);
    list.append(row);
  }
  return list;
}
function racePodium(state, circuit) {
  const list = document.createElement('ol');
  list.className = 'race-podium';
  // Keep the ranking keyboard-reachable when the recap scrolls above the buttons.
  list.tabIndex = 0;
  list.setAttribute('role','list');
  list.setAttribute('aria-label','Classement de ' + circuit);
  for (const result of state.results) {
    const item = document.createElement('li');
    const car = state.racers.find(r=>r.id===result.id);
    const finish = raceFinish(result.isDNF,result.finishTime,document.documentElement.lang);
    const time = result.isDNF ? finish.title : finish.time;
    const place = result.rank ? 'Position ' + result.rank : 'Non classé';
    const wins=state.mode==='championship' ? state.scores[result.id] ?? 0 : null;
    item.setAttribute('aria-label', [entrantName(state,result.id), place, result.medalName, finish.spoken,
      wins==null ? '' : championshipWins(wins,document.documentElement.lang)].filter(Boolean).join(', '));

    const prize = document.createElement('span');
    prize.className = 'podium-prize';
    if (result.medal) {
      const image = document.createElement('img');
      image.alt = result.medalName;
      image.onerror = () => {
        // Keep the official rank and medal accessible even without the artwork.
        image.remove();
        prize.dataset.place = result.rank;
        prize.setAttribute('role','img');
        prize.setAttribute('aria-label',result.medalName);
      };
      image.src = gameAssetURL('./art/medals/' + result.medal + '.webp');
      prize.append(image);
      item.dataset.medal = result.medal;
    } else {
      prize.dataset.place = result.rank ? result.rank + 'ᵉ' : '—';
    }
    item.append(prize);
    if (car) {
      const {toy,vehicle,paint}=raceMiniature(catalog,car,state.duel);
      item.setAttribute('aria-description',[vehicle,paint].filter(Boolean).join(' · '));
      if (toy) {
        toy.className='podium-car';
        item.append(toy);
      }
    }
    const details = document.createElement('span');
    details.className = 'podium-details';
    const driver = document.createElement('strong');
    driver.append(podiumName(state,result.id,true));
    const finishTime = document.createElement('span');
    finishTime.className = 'podium-time';
    finishTime.textContent = time;
    details.append(driver, ' ', wins==null ? finishTime : roundRecord(finishTime,wins));
    item.append(details);
    list.append(item);
  }
  return list;
}
function showSprint(s) {
  const first = s.phase==='roundOver';
  const winner = first ? s.roundWinnerID : s.winnerID;
  const title = first ? 'Duel express · 1/2' : 'Duel express · 2/2';
  const heading = document.createElement('h3');
  heading.id = 'duel-gap';
  const [a,b] = Object.values(s.sprintTotals);
  const photo = Math.abs(a-b)<.001 ? ' · < 1 ms' : '';
  heading.textContent = winner ? entrantName(s,winner,true)+' · '+tr(first ? 'En tête' : 'Victoire !')+photo : tr('Égalité !');
  const list = document.createElement('ol');
  list.className = 'race-podium sprint-times';
  list.tabIndex = 0;
  list.setAttribute('role','list');
  list.setAttribute('aria-label',tr(first ? 'Première manche' : 'Temps cumulé'));
  for (const [i,id] of s.racerIDs.entries()) {
    const item = document.createElement('li');
    const crew = raceCrew(catalog,s.racers[i],true);
    const name = document.createElement('strong');
    name.append(podiumSeat(i+1,true),' ',tr(crew.name));
    item.setAttribute('aria-description',[tr(crew.vehicle),tr(crew.paint)].filter(Boolean).join(' · '));
    const second = first ? null : s.results.find(r=>r.id===id).finishTime;
    const times = sprintTimes(s.sprintTotals[id],second);
    const total = document.createElement('b');
    total.textContent = times.time;
    item.append(crew.badge,name,total);
    if (times.split) {
      const split = document.createElement('small');
      split.textContent = times.split;
      item.append(split);
    }
    item.dataset.winner = String(id===winner);
    list.append(item);
  }
  showPanel('results',title,[heading,list,paragraph(first ? 'On échange les places au départ !' : 'Temps cumulé des deux manches.')],
    [[first ? 'Changer de côté' : 'Revanche',()=>start(true)],['Retour au garage',leave]]);
}
function finish(s) {
  if (s.mode==='sprint') return showSprint(s);
  const trial = s.mode === 'timeTrial', cup = catalog.cups[s.mode], free = s.mode === 'freeLaps', chapter = s.mode === 'grandPrix';
  const canContinue = s.phase === 'roundOver';
  const round = cupRound(catalog,s);
  const content = [];
  if (trial) {
    const car=s.racers[0];
    const finish=driverFinish(s,car,document.documentElement.lang);
    if (finish && s.trial?.lapsMs?.length && s.trial.splitsMs?.length) content.push(trialSheet(s.trial,raceCrew(catalog,car,false),finish));
    else content.push(leaderboard(s.results.map(r => (r.name || driverName(r.id)) + ' · ' + timeText(r.finishTime,2))));
  } else {
    const course = s.seasonTrack ?? catalog.tracks.find(track => track.id === s.track);
    const circuit = course.title ?? course.name;
    const heading = document.createElement('h3');
    heading.textContent = circuit;
    const leader=s.results.find(result=>result.rank===1 && !result.isDNF);
    const winner=leader && s.racers.find(car=>car.id===leader.id);
    if(winner) {
      heading.className='victory-lane';
      // A clean sweep already has its crew in the trophy banner.
      if (round?.champion===winner) {
        const photo=new Image();
        photo.alt='';
        showCourseImage(photo,course);
        heading.append(photo);
      } else heading.append(racePhoto(catalog,winner,s.duel));
    }
    content.push(heading);
    const gap=duelGap(s,document.documentElement.lang);
    if (gap) {
      const strip=document.createElement('div');
      strip.id='duel-gap';
      strip.setAttribute('role','group');
      strip.setAttribute('aria-label',gap.spoken);
      for (const [tag,text] of [['b','Duel'],['span',gap.order],['strong',gap.amount]]) {
        const part=document.createElement(tag);
        part.setAttribute('aria-hidden','true');
        part.textContent=text;
        strip.append(part);
      }
      content.push(strip);
    }
    content.push(racePodium(s, circuit));
  }
  if (trial) content.push(trialResultView(s,timeText,()=>boardView(s.track,byId('difficulty').value,driverName)));
  if (trial && s.recordStatus) {
    const recordText = {
      saved: 'Nouveau record personnel enregistré.',
      existing: 'Ton meilleur parcours enregistré garde le record.',
      unavailable: 'Ton chrono est affiché pour cette manche. Le stockage local est indisponible.'
    };
    if (recordText[s.recordStatus]) content.push(paragraph(recordText[s.recordStatus]));
  }
  if (trial) {
    const gap = trialGap(trialDelta(s),s.friendChallenge);
    if (gap) content.push(paragraph(gap.summary));
  }
  if (!trial && !free && !chapter && s.mode!=='special' && s.standings.length) {
    const heading = document.createElement('h3');
    heading.id = 'cup-heading';
    heading.textContent = 'Classement général';
    content.push(heading);
    if (s.phase === 'finished' && s.winnerID) {
      content.push(paragraph(entrantName(s,s.winnerID) + (s.mode==='season'?' remporte la Coupe des flocons.':cup ? (s.mode === 'houseCup' ? ' remporte la Coupe de la maison.' : ' remporte la Coupe en promenade.') : ' remporte le championnat.')));
    }
    content.push(cupStandings(s,heading));
  }
  const title = round ? cupTitle(s.mode,round,round.champion && entrantName(s,s.winnerID),catalog,s.duel) :
    s.mode==='special' ? 'Épreuve spéciale' : chapter ? 'Grand Prix' : trial ? 'Ton chrono' :
    free ? 'Tours libres' : canContinue ? 'Résultat de la manche' : 'La coupe est jouée !';
  const advance = () => start(canContinue || free);
  const action = round?.next ? nextCourse(round.next,s.mode) : canContinue ? 'Manche suivante' : 'Rejouer';
  const actions = [[action,advance],['Retour au garage',leave]];
  campaign.results(s,content,actions);
  showPanel('results', title, content, actions);
}
function renderCamera(s) {
  // Follow the rendered frame, even during a slow cockpit download or fallback.
  race.dataset.camera = s.cameraMode;
  const camera = byId('camera');
  const label = camera.querySelector('span');
  const view = tr(s.cameraMode === 'cockpit' ? 'Vue pilote' : 'Vue aérienne');
  if (s.cockpitUnavailable) {
    label.textContent = tr('Réessayer');
    camera.removeAttribute('aria-label');
    camera.title = tr('Vue pilote indisponible. Réessayer.');
    camera.setAttribute('aria-description', view+' · '+camera.title);
  } else {
    label.textContent = tr('Vue');
    camera.setAttribute('aria-label', label.textContent+' · '+tr('Changer de caméra'));
    camera.setAttribute('aria-description', view);
    camera.removeAttribute('title');
  }
}
function renderState(s) {
  const previous = lastState;
  lastState = s; if (!racing) return;
  if (previous?.phase !== s.phase) race.dataset.phase = s.phase;
  if (previous?.backend !== s.backend) race.dataset.backend = s.backend;
  if (previous?.cameraMode !== s.cameraMode || previous?.cockpitUnavailable !== s.cockpitUnavailable) renderCamera(s);
  const watch = s.results.length ? finishWatch(s,document.documentElement.lang) : null;
  renderHud(s,0,watch);
  updateTrialGap(s);
  if (s.duel) renderHud(s,1,watch);
  drawMinimap?.(s, s.cameraMode === 'cockpit');
  campaign.onState(s);
  school.update(s);
  showSignal(s);
  drawCockpitGuide(s,preferences.gates);
  if (s.phase === 'roundOver' || s.phase === 'finished') {
    const k = [s.track,s.round,s.phase].join('/');
    if (resultKey !== k) { resultKey = k; clearInput(); finish(s); }
  } else resultKey = null;
}
function renderHud(s,index,watch) {
  const car = s.racers[index];
  racePlaces[index](car,s.racers.length,s.mode === 'timeTrial');
  raceLaps[index](s,car);
  const language=document.documentElement.lang;
  const finish = driverFinish(s,car,language);
  gateCues[index](car,s.cameraMode,s.duel,finish,s.mode);
  gateProgress[index](s,car,language);
  raceClocks[index](s,index,finish,watch,language);
  turboGauges[index](s,car);
}
function clearInput() {
  for (const timer of pulseTimers.values()) clearTimeout(timer);
  pulseTimers.clear();
  heldInputs.clear();
  document.querySelectorAll('.is-held').forEach(b=>b.classList.remove('is-held'));
  engine?.setInput({steering:0,brake:false,boost:false});
}
function connectedPads() {
  try { return [...(navigator.getGamepads?.() || [])].filter(pad => pad && pad.connected !== false); }
  catch { return []; }
}
const joinInstructions = '· Relâche les commandes et appuie sur Options ou Menu pour prendre le volant.';
function podiumController() {
  const notice = byId('podium-pad'), waiting = seats.waiting;
  notice.replaceChildren();
  if (waiting < 0) return;
  const player = document.createElement('b');
  player.textContent = tr('J'+(waiting+1));
  const message = document.createElement('span');
  const instructions = document.createElement('span');
  instructions.textContent = tr(joinInstructions).replace(/^· /,'');
  const shortcut = document.createElement('kbd');
  shortcut.setAttribute('aria-hidden','true');
  shortcut.textContent = 'Options / Menu';
  message.append(tr('Manette déconnectée.')+' ', instructions, shortcut);
  notice.append(player, message);
  // A shorter results list must not clip the replay control in use.
  const focus = document.activeElement;
  if (byId('panel-body').contains(focus) && focus.matches('summary,button,input'))
    focus.scrollIntoView({block:'nearest'});
}
function padLost() {
  priorPadCamera = false;
  // Keep the result visible. The next grid must wait for an explicit choice.
  if (['roundOver','finished'].includes(lastState?.phase)) {
    lostPadOnPodium = true;
    podiumController();
  } else if (modalKind === 'pause') showPause();
  else pauseRace();
}
window.addEventListener('gamepaddisconnected', event => {
  if (racing && seats.disconnect(event.gamepad,connectedPads())) padLost();
});
function updateInput(pads = connectedPads()) {
  if (!engine || !racing) return;
  // Only an already assigned seat can rejoin on the podium. poll requires
  // a fresh Menu press with the controls released to reclaim that seat.
  const rejoin = modalKind === 'results' && seats.slots[seats.waiting]?.lost === true;
  const {assigned, menu, lost, joined} = seats.poll(pads, !panel.open || modalKind === 'pause' || rejoin);
  if (lost) { padLost(); return; }
  if (paused || panel.open) {
    if (rejoin && joined) podiumController();
    if (modalKind === 'pause') {
      if (joined && seats.waiting >= 0) showPause();
      else if (joined || menu) resume();
    }
    return;
  }
  if (seats.waiting >= 0 || menu) { pauseRace(!!menu); return; }
  if (cancelStart) return;
  const input=readControls(seats.slots,assigned,new Set(heldInputs.values()),padSettings);
  school.drive(input,lastState);
  engine.setInput(input);
  const c = !!assigned[0]?.buttons[3]?.pressed;
  if (c && !priorPadCamera) flipCamera();
  priorPadCamera=c;
}
const navigate = createPadMenu(key=>browseCircuit(key,true) || picker.move(key) || openGallery?.readRatings(key));
const options=byId('race-options');
function closeOptions() {
  if (!options.open || !options.contains(document.activeElement)) return;
  options.open=false;
  options.querySelector('summary').focus();
}
options.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !event.defaultPrevented && !event.isComposing &&
      !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) closeOptions();
});
function closeReplay() {
  const replay=document.activeElement.closest('details.gp-replay[open]');
  if (!replay) return false;
  replay.open=false;
  const title=replay.querySelector('summary');
  title.focus({preventScroll:true});
  title.scrollIntoView({block:'nearest'});
  return true;
}
function back(root) {
  if (root===panel && picker.back(modalKind)) return;
  if (root === garage) return closeOptions();
  // Toggle off a pending key edit before leaving the controls dialog.
  if (modalKind === 'help' && document.activeElement.matches('.key-grid [aria-pressed=true]'))
    return document.activeElement.click();
  if (root !== panel) root.close();
  else if (modalKind === 'pause') resume();
  else if (modalKind === 'results') { if (!closeReplay()) leave(); }
  else closePanel();
}
function pollPad() {
  requestAnimationFrame(pollPad);
  if (document.hidden) return;
  const pads = connectedPads();
  if (racing) updateInput(pads);
  const scope = panel.open ? panel : racing ? null : document.querySelector('dialog[open]') || garage;
  const eligible = racing && scope ? pads.filter(pad=>seats.owns(pad)) : pads;
  navigate(scope,eligible,back);
  if (scope && scope!==garage) pollModelShoulders(scope,eligible);
}
function flipCamera() {
  if (cancelStart || !racing || duel.checked) return;
  const selectedCamera = engine.flipCamera();
  byId('view').value=selectedCamera; store('view',selectedCamera);
}
function resume() {
  if (document.hidden || seats.waiting >= 0 || (duel.checked && !duelSpace.matches)) return;
  seats.releaseBeforeDriving(connectedPads());
  syncTouch();
  closePanel(); paused=false; pauseAfterLoad=false; engine?.setPaused(false);
  byId(cancelStart ? 'pause' : 'screen').focus({preventScroll:true});
}
function syncTouch() {
  // Keep focus and reading order in step with the player's hands. The
  // same controls return to their standard positions for a shared screen.
  const first = byId('touch-1');
  const leading = first.querySelector(!duel.checked && preferences.leftHanded ? '.pedals' : '.steering');
  if (leading !== first.firstElementChild) first.prepend(leading);
  first.hidden = duel.checked && seats.slots[0].source === 'pad';
  byId('touch-2').hidden = !duel.checked || seats.slots[1].source === 'pad';
}
function showPause() {
  const content = [], actions = [];
  const waiting = seats.waiting;
  if (duel.checked && !duelSpace.matches) {
    content.push(paragraph(duelSize.textContent));
  } else if (waiting >= 0) {
    const player = 'J' + (waiting+1);
    const reason = seats.slots[waiting].lost ? 'Manette déconnectée. ' : '';
    content.push(paragraph(reason + player + ' ' + joinInstructions));
    actions.push([player + ' · Utiliser le clavier ou le tactile', () => {
      seats.useKeyboard(waiting);
      if (duel.checked) {
        const id='controls-'+(waiting+1);
        byId(id).value='local';
        store(id,'local');
      }
      syncTouch();
      if (seats.waiting >= 0) showPause(); else resume();
    }]);
  } else if (cancelStart) {
    content.push(pauseLoad());
    actions.push(['Reprendre',resume]);
  } else {
    actions.push(['Reprendre',resume]);
    if (!duel.checked) actions.push(['Changer de vue',()=>{flipCamera();resume();}]);
    const state=engine.pausedRace;
    if (state) {
      const goals=campaign.pauseGoals(state);
      if (goals) content.push(goals);
      content.push(pauseGuidance(state,drawPauseMap(state),car=>raceCrew(catalog,car,state.duel,3)));
    }
    content.push(raceSettings());
  }
  actions.push(['Retour au garage',leave]);
  showPanel('pause','En pause',content,actions);
}
function pauseRace(manual = false) {
  if (!racing || paused || panel.open || ['roundOver','finished'].includes(lastState?.phase)) return;
  clearInput(); engine.setPaused(true);
  if (cancelStart && !manual) { pauseAfterLoad = true; return; }
  paused=true; showPause();
}
// State comes from the current grid, which can differ from the garage after
// a resume, a cup transition or a special stage on an existing track.
function showGrid(state) {
  const course = state.seasonTrack ?? catalog.tracks.find(t=>t.id===state.track);
  const card = Array.from(byId('tracks').children).find(b=>b.dataset.course===course.id);
  const poster = card?.querySelector('img');
  // Only reuse illustrations already requested by the garage. A missing
  // poster must not slow down the start or leave the previous round on view.
  if (poster) {
    const image = new Image();
    image.alt='';
    const layout=courses.find(c=>c.id===course.id) ?? course;
    showCourseImage(image,layout,{source:poster.src});
    byId('intro-art').replaceChildren(image);
  }
  const round = cupRound(catalog,state);
  byId('intro-class').textContent = tr(round?.label ?? (state.mode==='sprint' ? 'Duel express' : state.seasonTrack ? 'Épreuve spéciale' : 'Circuit'));
  byId('intro-name').textContent = tr(state.mode==='sprint' ? 'Arrivée à la porte 1' : course.title ?? course.name);
  byId('intro-crew').replaceChildren(...state.racers.slice(0,state.duel ? 2 : 1).map((driver,i)=>{
    const row = document.createElement('span');
    const crew = raceCrew(catalog,driver,state.duel);
    const seat = state.duel ? tr('J'+(i+1))+' · ' : '';
    const model = document.createElement('small');
    model.textContent = [tr(crew.vehicle),tr(crew.paint)].filter(Boolean).join(' · ');
    row.append(crew.badge,seat+tr(crew.name)+' ',model);
    return row;
  }));
  byId('grid-intro').hidden = false;
  // Keep the live region mounted even when the garage or the race is hidden.
  const lineup = Array.from(byId('intro-crew').children, row=>row.textContent);
  if (round) lineup.unshift(byId('intro-class').textContent);
  byId('grid-status').textContent = [byId('intro-name').textContent,...lineup].join(', ');
}
// A modal dialog makes the grid behind it inert. Keep the original
// gauge in place for resume and expose the same steps inside Pause.
function pauseLoad() {
  const row=document.createElement('div');
  row.id='pause-load';
  const title=document.createElement('strong');
  title.id='pause-load-title';
  const count=document.createElement('span');
  count.setAttribute('aria-hidden','true');
  const gauge=byId('grid-progress').cloneNode();
  gauge.id='pause-load-progress';
  row.append(title,count,gauge);
  syncPauseLoad(row);
  return row;
}
function syncPauseLoad(row) {
  const [title,count,gauge]=row.children;
  const waiting=byId('grid-intro').hidden;
  const name=waiting ? tr('Préparation du circuit…') : byId('intro-name').textContent;
  if (title.textContent!==name) title.textContent=name;
  gauge.hidden=waiting;
  if (waiting) return;
  const {value,max}=byId('grid-progress');
  gauge.max=max;
  gauge.value=value;
  count.textContent=value+' / '+max;
}
function gridProgress(value,total) {
  const bar=byId('grid-progress');
  if (bar.max!==total) bar.max=total;
  bar.value=value;
  const row=panel.open && byId('pause-load');
  if (row) syncPauseLoad(row);
}
function clearGrid() {
  race.removeAttribute('data-loading');
  byId('grid-intro').hidden = true;
  byId('grid-progress').value=0;
  byId('grid-status').textContent = '';
  byId('intro-art').replaceChildren();
  byId('intro-crew').replaceChildren();
}
function frameDuelChoice(control) {
  control.scrollIntoView({block:'center'});
  if (!duelSize.hidden) duelSize.scrollIntoView({block:'nearest'});
}
function frameDuelNotice() {
  const choice=duel.disabled ? modeTrigger : duel;
  if (!duelSize.hidden && choice===document.activeElement) frameDuelChoice(choice);
}
function focusGarageStart(pad=false) {
  // In portrait a two-player start is disabled. Keep the way out of
  // the duel and the reason for the restriction together in view.
  const go=byId('go');
  const target=go.disabled ? (duel.disabled ? modeTrigger : duel) : go;
  target.focus({preventScroll:true});
  if (pad) markPadFocus(target);
  if (target===go) go.scrollIntoView({block:'nearest'});
  else frameDuelChoice(target);
}
function leave() {
  school.reset();
  cancelStart?.();
  racing=false; paused=false;
  clearInput(); engine?.stop(); closePanel(); race.hidden=true; garage.hidden=false;
  updateDuel();
  byId('go').textContent='Prendre le départ';
  focusGarageStart();
}
function raceError(error) {
  if (racing) leave();
  const msg = error instanceof Error ? error.message : String(error);
  say('Impossible de lancer la course. ' + msg);
}
async function startResume(raw) {
  const save = decodeGrid(raw);
  if (!save || racing || cancelStart || !catalog.tracks.some(t => t.id === save.trackID)
    || !save.driverIDs.every(id => catalog.drivers.some(d => d.id === id))) return false;
  byId('mode').value = save.mode;
  byId('difficulty').value = save.difficulty === 'picnic' ? 'picnic' : 'espresso';
  duel.checked = save.humanCount === 2;
  if (duel.checked) secondDriver.value = save.driverIDs[1];
  chooseDriver(save.driverIDs[0]);
  changeMode();
  if (save.mode === 'championship') chooseTrack(save.trackID);
  const resumed = await start(false,raw);
  if (resumed) clearStageLink();
  return resumed;
}
async function start(nextRound = false, resumeJSON = null, approved = false, training = false) {
  if (!engine || cancelStart) return false;
  const options = config();
  function confirmReplacement() {
    if (approved) return true;
    showPanel('replace','Une coupe en cours',[paragraph('Une nouvelle course remplacera la sauvegarde de cette épreuve au prochain podium.')],
      [['Annuler',closePanel],['Nouvelle coupe',()=>{closePanel();start(false,null,true);}]]);
    return false;
  }
  if (!nextRound && campaign.starting({...options,resuming:resumeJSON != null,confirmReplacement}) === false) return false;
  if (racing) clearInput();
  school.reset(training);
  if (!nextRound) {
    priorPadCamera = false;
    const sources = duel.checked ? [byId('controls-1').value,byId('controls-2').value] : ['auto'];
    seats = new ControllerSeats(sources,connectedPads());
  } else seats.releaseBeforeDriving(connectedPads());
  // Release the garage and any pending save even if a model never arrives.
  // stop() invalidates the in-flight engine generation and its progress.
  const cancelled = new Promise(resolve=>{ cancelStart=()=>resolve(null); });
  racing=true; paused=false; lastState=null; resultKey=null;
  pauseAfterLoad = (nextRound && lostPadOnPodium) || seats.waiting >= 0 || (duel.checked && !duelSpace.matches);
  lostPadOnPodium = false;
  race.dataset.duel = String(duel.checked);
  byId('camera').hidden = duel.checked;
  byId('hud-player').hidden = !duel.checked;
  secondHud.hidden = !duel.checked;
  syncTouch();
  closePanel(); say(''); garage.hidden=true; race.hidden=false;
  race.dataset.loading='';
  showSignal({phase:'loading'});
  try {
    let load;
    if (nextRound) load=engine.nextRound();
    else {
      engine.setSound(byId('sound').checked); engine.setGhost(byId('ghost').checked);
      const camera=duel.checked ? 'overhead' : byId('view').value;
      load=engine.start({...options,camera,resume:resumeJSON,guest:campaign.guest,bodyKit:campaign.bodyKit,paints:campaign.paints,friendGhost:campaign.friendGhost(options)});
    }
    return await Promise.race([load.then(()=>true),cancelled]);
  } catch(e) { raceError(e); return false; }
  finally {
    clearGrid();
    cancelStart=null;
    if (racing && paused) {
      const actions=byId('panel-actions');
      const leaving=document.activeElement===actions.lastElementChild;
      showPause();
      if (leaving) actions.lastElementChild.focus();
    } else if (racing && (pauseAfterLoad || document.hidden)) pauseRace();
    else if (racing) byId('screen').focus({preventScroll:true});
  }
}
function holdInput(source,action) {
  heldInputs.set(source,action);
  driveButtons.get(action).classList.add('is-held');
  updateInput();
}
function releaseInput(source) {
  const action=heldInputs.get(source);
  if (!heldInputs.delete(source)) return;
  if (![...heldInputs.values()].includes(action)) driveButtons.get(action).classList.remove('is-held');
  updateInput();
}
function keyCode({code,key,location}) {
  // Prefer the physical key on international layouts. Virtual keyboards
  // can omit it on either edge, including after Shift changes the case.
  if (code && code!=='Unidentified') return code;
  if (/^[a-zA-Z]$/.test(key)) return 'Key'+key.toUpperCase();
  if (/^[0-9]$/.test(key)) return 'Digit'+key;
  if (key==='Shift') return location===KeyboardEvent.DOM_KEY_LOCATION_RIGHT ? 'ShiftRight' : 'ShiftLeft';
  if (key===';') return 'Semicolon';
  return key===' ' ? 'Space' : key;
}
window.addEventListener('keydown',e=>{
  if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
  // Opening and closing a dialog both move focus. Don't let a held
  // Enter activate the next button or toggle the same control twice.
  // Arrow keys still repeat when browsing and panning the map.
  if (e.repeat && (
    (e.key==='Escape' && panel.open) ||
    (e.key==='Enter' && e.target.matches?.('button, summary'))
  )) {
    e.preventDefault();
    return;
  }
  if (!racing || panel.open) return;
  const code=keyCode(e);
  // A held key keeps the action it started, even if Tab moves focus.
  if (heldInputs.has(code)) { e.preventDefault(); return; }
  if (['Escape','KeyP','KeyC'].includes(code)) {
    e.preventDefault(); if(!e.repeat) { if(code==='KeyC') flipCamera(); else pauseRace(true); } return;
  }
  const button=['Space','Enter','NumpadEnter'].includes(code) && e.target.closest?.('button');
  // Let the browser activate Camera and Pause. A focused driving button
  // instead acts like a sustained touch for its own seat.
  const action=button ? button.dataset.input : bindings[code];
  if (!driveButtons.has(action)) return;
  e.preventDefault();
  if (!e.repeat) holdInput(code,action);
});
window.addEventListener('keyup',e=>releaseInput(keyCode(e)));
function inactive() { clearInput(); pauseRace(); }
window.addEventListener('blur',inactive);
window.addEventListener('pagehide',inactive);
document.addEventListener('visibilitychange',()=>{if(document.hidden)inactive();});
for (const [action,b] of driveButtons) {
  b.addEventListener('pointerdown',e=>{e.preventDefault(); b.setPointerCapture(e.pointerId);holdInput(e.pointerId,action);});
  const up=e=>releaseInput(e.pointerId);
  b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);
  // A screen reader can activate a button without sending down/up events.
  // Match DrivingTouchControl on iOS. Pointer clicks follow an existing
  // hold, and Space/Enter already cancel native activation on keydown.
  b.addEventListener('click',event=>{
    if (event.detail!==0 || event.defaultPrevented || !racing || cancelStart || paused ||
        panel.open || document.hidden || !b.getClientRects().length) return;
    clearTimeout(pulseTimers.get(b));
    pulseTimers.set(b,setTimeout(()=>{
      pulseTimers.delete(b);
      releaseInput(b);
    },250));
    holdInput(b,action);
  });
}
panel.addEventListener('cancel',e=>{
  e.preventDefault();
  if (picker.back(modalKind)) return;
  if (modalKind==='pause') resume();
  else if (modalKind==='results') closeReplay();
  else closePanel();
});
byId('pause').onclick=()=>pauseRace(true);
byId('camera').onclick=event=>{
  flipCamera();
  // After a pointer click Space must still boost. A keyboard user keeps focus.
  if (event.detail>0) byId('screen').focus({preventScroll:true});
};
byId('help').onclick=()=>{
  const guide=byId('control-guide').content.querySelector('table').cloneNode(true);
  guide.tabIndex=0;
  updateControlGuide(guide);
  const controls=controlsPanel(()=>{
    updateControlGuide(guide);
    if(duel.checked && catalog)syncPlayers();
  });
  const tips=document.createElement('section');
  tips.className='driving-tips';
  tips.tabIndex=0;
  tips.setAttribute('aria-label','Comment jouer');
  tips.append(
    paragraph('Caméra en solo · C ou △/Y. Pause · P, Échap ou Options/Menu.'),
    paragraph('Galerie 3D · L1 et R1 ou LB et RB font tourner le bolide. La croix directionnelle reste libre pour choisir un pilote.'),
    paragraph('Tactile · Maintiens les boutons pour tourner et freiner ensemble. Pour diriger de la main droite en solo, mets la course en pause et ouvre « Son et confort ».'),
    paragraph('Duel · Choisis les commandes de chaque pilote au garage. Au départ, appuyez à tour de rôle sur Options ou Menu pour connecter vos manettes.'),
    paragraph('La voiture accélère toute seule. Passe les portes 1, 2 et 3 dans leur sens, puis franchis la ligne d’arrivée. Entre deux portes, choisis ton chemin.'),
    paragraph('Relâche le turbo pour le recharger. La recharge double si tu roules vite et droit sans freiner, juste derrière un rival, sur un pont ou en plein saut. Freine en tournant, puis lâche le frein et redresse pour gagner jusqu’à 15 % de turbo.'),
    paragraph('Menus · Haut et bas pour naviguer, gauche et droite pour régler, ✕ ou A pour valider, ○ ou B pour revenir.')
  );
  showPanel('help','Les commandes',[guide,controls,tips],[['Leçon de Lola',()=>{
    closePanel();
    if(!engine){say('Chargement…');return;}
    byId('mode').value='grandPrix';changeMode();chooseTrack('breakfast');
    byId('difficulty').value='picnic';
    start(false,null,false,true);
  }],['Retour au garage',closePanel]]);
};
byId('mode').addEventListener('change', () => {
  clearStageLink();
  const returning = byId('mode').value === previousRace?.mode;
  // The mode picker and the map shortcut both return from a solo special.
  // Restore the second seat only for the event we left, keeping any new pilot.
  if (returning) duel.checked = previousRace.duel;
  else if (duel.disabled && duel.checked) duel.checked = false;
  changeMode(returning ? previousRace.track : undefined);
});
// A retry belongs to this history entry. Keep the optional second seat
// and the way back from the specials out of permanent preferences.
function reloadGarage() {
  try {
    const choice = {mode:modeTrigger.value, duel:duel.checked, previousRace};
    history.replaceState({turboGarageRetry:choice, original:history.state}, '');
  } catch { /* An embedded garage can block history changes. */ }
  location.reload();
}
function restoreGarage() {
  const state = history.state;
  const choice = state?.turboGarageRetry;
  if (!choice) return;
  try { history.replaceState(state.original, ''); } catch {}
  if (performance.getEntriesByType('navigation')[0]?.type !== 'reload' ||
      !Object.hasOwn(rules, choice.mode)) return;
  modeTrigger.value = choice.mode;
  duel.checked = choice.duel === true;
  if (choice.mode === 'special' && Object.hasOwn(rules, choice.previousRace?.mode)) {
    previousRace = choice.previousRace;
  }
}
const savedMode = pref('mode',modeTrigger.value);
if (Object.hasOwn(rules,savedMode)) modeTrigger.value = savedMode;
restoreGarage();
modeTrigger.addEventListener('change',()=>store('mode',modeTrigger.value));
for(const id of ['difficulty','view']) { const el=byId(id); const val=pref(id,el.value); if([...el.options].some(o=>o.value===val))el.value=val;el.addEventListener('change',()=>store(id,el.value));}
changeMode();
for(const id of ['sound','ghost']) { byId(id).checked=pref(id,'true')==='true'; byId(id).onchange=()=>{store(id,String(byId(id).checked)); if(id==='sound') engine?.setSound(byId(id).checked);else engine?.setGhost(byId(id).checked);};}
duel.addEventListener('change',()=>{
  updateDuel();
  // Keep the reason for a disabled start beside the focused checkbox.
  if (!duelSize.hidden) duelSize.scrollIntoView({block:'nearest'});
  else if (duel.checked) requestAnimationFrame(()=>{
    // Let the translated instructions settle. Reveal Start as far as the
    // focused option allows, even with larger text or expanded settings.
    if (!duel.checked || !duelSize.hidden || garage.hidden) return;
    const room=byId('duel-option').getBoundingClientRect().top-8;
    const overflow=byId('go').getBoundingClientRect().bottom+8-innerHeight;
    if (room>0 && overflow>0) scrollBy(0,Math.min(room,overflow));
  });
});
secondDriver.addEventListener('change',()=>{
  store('second-driver',secondDriver.value);
  updateDuel();
  void retryCrew(byId('second-image'));
});
for (const id of ['controls-1','controls-2']) {
  byId(id).value = pref(id,'local') === 'pad' ? 'pad' : 'local';
  byId(id).addEventListener('change',()=>{store(id,byId(id).value);updateDuel();});
}
byId('difficulty').addEventListener('change',()=>campaign?.garage(config()));
duelSpace.addEventListener('change',()=>{
  if (!racing) {
    // Disabling the focused Start button sends focus to the document.
    // Capture the input method before blur removes the pad indicator.
    const active=document.activeElement;
    const pad=active.classList.contains('pad-focus');
    // A resize only changes whether two players fit. Rebuilding the
    // campaign here would detach the focused chapter or resume button.
    syncDuelSpace();
    if (active===byId('go') && active.disabled) focusGarageStart(pad);
    else if (duel.checked && active===(duel.disabled ? modeTrigger : duel) &&
      (pad || active.matches(':focus-visible'))) frameDuelChoice(active);
    return;
  }
  if (!duel.checked) return;
  if (modalKind === 'pause') showPause();
  else if (!duelSpace.matches) pauseRace();
});
byId('config').addEventListener('submit',e=>{e.preventDefault();start();});
async function initialize() {
  let game;
  try {
    game=await import('./game.js');
    engine=await game.initializeGame(byId('screen'),{onState:renderState,onError:raceError,onPreparing:showGrid,onProgress:gridProgress});
    catalog=engine.catalog;
    drawMinimap=makeMinimap(byId('minimap'),catalog);
    drawPauseMap=makePauseMap(catalog);
    drawCockpitGuide=makeCockpitGuide(byId('cockpit-guide'),catalog);
    populate();
    picker.ready(catalog,campaign.menuEvents,mode=>{
      if (modeTrigger.value===mode) return trackID;
      if (previousRace?.mode===mode) return previousRace.track;
      return rememberedTrack(mode);
    },()=>{
      const options={...config(),guest:campaign.guest};
      return {
        driver:driverName(options.driver),
        difficulty:byId('difficulty').selectedOptions[0].textContent,
        read:(course,stillOpen)=>engine.trialRecord(course,options,stillOpen)
      };
    });
  } catch(e) {
    // Like the entry in index.html, retry only on the original navigation.
    // A failed preload alone is harmless if import() still resolves.
    if (!game && navigator.onLine && performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
      setTimeout(reloadGarage, 1200);
      return;
    }
    if (game) raceError(e);
    else say('Impossible de lancer la course.');
    const retry=byId('go');
    retry.type='button';
    retry.setAttribute('aria-describedby','status');
    retry.textContent='Réessayer';
    retry.disabled=false;
    retry.onclick=reloadGarage;
    if (document.activeElement === document.body) retry.focus();
  }
}
// Mode selection and Retry must also work with a controller while the
// engine downloads or if the network request fails. Start a single loop.
pollPad();
initialize();
