import {tr} from './i18n.js';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import {circuitArtwork, crewArtwork, crewGallery, showCrew, previewCircuit, previewDriver} from './studio.js';
import {drivingSchool, tune, controlsPanel, controlSummary} from './driving-school.js';
import {boardView,trialResultView} from './trial-results.js';
import {makeMinimap} from './minimap.js';
import {gameAssetURL} from './asset-url.js';
import {ControllerSeats, bindings, readControls} from './controls.js';
import {raceSettings} from './race-settings.js';
import {setupGrandPrix} from './grand-prix.js';
import {decodeGrid} from './progress-book.js';
import {createPadMenu} from './pad-menu.js';
const byId = id => document.getElementById(id);
const garage = byId('garage'), race = byId('race'), panel = byId('panel');
const trackLabels = { breakfast: 'Cuisine', 'unicorn-bedroom': 'Chambre', 'garage-workshop': 'Garage', 'sandbox-square': 'Square', 'forest-picnic': 'Forêt', 'christmas-garden': 'Jardin de Noël' };
const school=drivingSchool();
const rules = {
  season:'Trois spéciales en solo pour décrocher la coupe.',
  special:'Choisis un tracé de la saison et dispute deux tours.',
  grandPrix: 'Trois objectifs par circuit. Termine la course pour garder tes étoiles.',
  championship: 'Remporte trois manches pour gagner la coupe.',
  promenadeCup: 'Square, forêt et jardin de Noël. Chaque place rapporte des points.',
  houseCup: 'Cuisine, chambre, garage. Marque des points dans chaque pièce.',
  freeLaps: 'Choisis ton chemin. Franchis les portes 1, 2 et 3 puis la ligne, pendant trois tours.',
  timeTrial: 'Trois tours en solitaire pour battre ton record personnel.'
};
const keys = new Set(), pointers = new Map();
let drawMinimap, engine, catalog, racing = false, paused = false, starting = false, lastState, resultKey;
let driverID = 'lola', trackID = 'breakfast', selectedCamera, focusTrigger, modalKind;
// Start the cover before the engine arrives, with the same revision as the thumbnails.
byId('track-image').src = circuitArtwork(trackID);
byId('vehicle-image').src = crewArtwork(driverID);
let campaign, seats, priorPadCamera = false;
const duel = byId('duel'), secondDriver = byId('second-driver');
const duelSpace = matchMedia('(min-width: 560px) and (min-height: 320px)');
const secondHud = byId('first-hud').cloneNode(true);
secondHud.id = 'second-hud';
secondHud.hidden = true;
for (const el of secondHud.querySelectorAll('[id]')) el.id += '-2';
document.querySelector('.hud').append(secondHud);
byId('hud-player-2').hidden = false;
byId('hud-player-2').textContent = 'J2';
byId('meter-2').setAttribute('aria-label','Réserve de turbo J2');
const boostPulseUntil = [0,0];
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
  b.type = 'button'; b.textContent = label;
  if (className) b.className = className;
  b.addEventListener('click', fn); return b;
}
function paragraph(text) {
  const el = document.createElement('p'); el.textContent = text; return el;
}
function showPanel(kind, title, content, actions) {
  if (!panel.open) focusTrigger = document.activeElement;
  panel.dataset.kind = kind;
  modalKind = kind; byId('panel-title').textContent = title;
  byId('panel-body').replaceChildren(...content);
  byId('panel-actions').replaceChildren(...actions.map(([label, fn], i) => makeButton(label, fn, i ? 'outline' : 'primary')));
  if (!panel.open) panel.showModal();
  byId('panel-body').scrollTop=0;panel.scrollTop=0;
  byId('panel-actions').firstElementChild?.focus({preventScroll:true});
}
function closePanel() {
  if (panel.open) panel.close();
  modalKind = null;
  if (focusTrigger?.isConnected) focusTrigger.focus({preventScroll:true});
}
byId('enlarge-circuit').addEventListener('click', () => {
  const poster = byId('track-image');
  const map = new Image();
  map.src = poster.src;
  map.alt = poster.alt;
  const zoom = makeButton('', event => {
    const bounds = map.getBoundingClientRect();
    const body = byId('panel-body');
    const x = event.detail ? (event.clientX - bounds.left) / bounds.width : .5;
    const y = event.detail ? (event.clientY - bounds.top) / bounds.height : .5;
    const enlarged = zoom.getAttribute('aria-pressed') !== 'true';
    zoom.setAttribute('aria-pressed', String(enlarged));
    body.scrollLeft = x * map.clientWidth - body.clientWidth / 2;
    body.scrollTop = y * map.clientHeight - body.clientHeight / 2;
  }, 'map-zoom');
  zoom.setAttribute('aria-pressed','false');
  zoom.setAttribute('aria-label', 'Agrandir le circuit');
  zoom.setAttribute('aria-description', map.alt);
  zoom.append(map);
  showPanel('circuit', byId('track-name').textContent, [zoom], [['Fermer',closePanel]]);
});
function config() {
  return {mode:byId('mode').value, track:trackID, driver:driverID, difficulty:byId('difficulty').value,
    duel:duel.checked, secondDriver:duel.checked ? secondDriver.value : null};
}
function updateDuel() {
  const soloOnly = ['timeTrial','grandPrix','season','special'].includes(byId('mode').value);
  if (soloOnly) duel.checked = false;
  byId('duel-option').hidden = soloOnly;
  duel.disabled = soloOnly;
  byId('duel-setup').hidden = !duel.checked;
  byId('view').disabled = duel.checked;
  if (duel.checked) byId('view').value = 'overhead';
  else byId('view').value = pref('view','overhead') === 'cockpit' ? 'cockpit' : 'overhead';
  if (duel.checked && secondDriver.value) {
    const driver=catalog.drivers.find(d=>d.id===secondDriver.value);
    showCrew(byId('second-image'),driver);
    byId('crew-2').setAttribute('aria-description',byId('second-image').alt);
  }
  const keyboard = [controlSummary(0),controlSummary(1)];
  const instructions = keyboard.map((keys,i) => 'J' + (i+1) + ' · ' +
    (byId('controls-'+(i+1)).value === 'pad' ? 'Options ou Menu pour rejoindre au départ' : keys));
  byId('duel-help').textContent = instructions.join('\n');
  byId('duel-size').hidden = duelSpace.matches;
  if (catalog) byId('go').disabled = duel.checked && !duelSpace.matches;
  campaign?.garage(config());
}
function chooseTrack(id) {
  if (!catalog?.tracks.some(t => t.id === id)) return;
  trackID = id;
  const track = catalog.tracks.find(t => t.id === id);
  const seasonal = ['season','special'].includes(byId('mode').value);
  const stage = seasonal && catalog.season.stages.find(s=>s.trackID===id);
  if (stage && byId('mode').value==='special') store('special-track',id);
  byId('track-image').alt = catalog.artworkDescriptions[stage?.id ?? id];
  previewCircuit(track,stage?catalog.season.stages.indexOf(stage):catalog.tracks.indexOf(track),stage || null);
  byId('online-board').hidden=seasonal;
  for (const b of byId('tracks').children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  campaign?.garage(config());
}
function openBoard() {
  const difficulty=byId('difficulty');
  showPanel('records','Top 10 · '+byId('track-name').textContent,[
    paragraph(difficulty.selectedOptions[0].textContent), boardView(trackID,difficulty.value,timeText,driverName)
  ],[['Retour au garage',closePanel]]);
}
byId('online-board').onclick=openBoard;
function chooseDriver(id) {
  const d = catalog?.drivers.find(x => x.id === id); if (!d) return;
  driverID = id;
  previewDriver(d);
  byId('pilot-name').textContent = d.name;
  byId('vehicle-name').textContent = d.vehicleName;
  byId('crew-1').setAttribute('aria-description',byId('vehicle-image').alt);
  for (const b of byId('drivers').children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  store('driver', id);
  campaign?.garage(config());
}
function changeMode() {
  const mode = byId('mode').value;
  byId('mode-rule').textContent = rules[mode];
  byId('ghost-option').hidden = mode !== 'timeTrial';
  // The garage is interactive while the engine and its catalog are downloading.
  // populate() reapplies the latest selection when the track buttons exist.
  if (!catalog) return;
  updateDuel();
  const itinerary = catalog.cups[mode];
  const seasonal = ['season','special'].includes(mode);
  const stages = catalog.season?.stages ?? [];
  const remembered = pref('track','breakfast');
  for (const b of byId('tracks').children) {
    const stage = seasonal ? stages.find(s=>s.trackID===b.dataset.id) : null;
    b.disabled = !!itinerary || mode==='season' || (seasonal && !stage);
    // Buttons keep the base track ID for saved choices, but each route has its own map.
    const image = b.querySelector('img');
    const source = circuitArtwork(stage?.id ?? b.dataset.id);
    if (image.src !== source) image.src = source;
  }
  const specialTrack=pref('special-track',remembered);
  const stage = mode==='special' && stages.find(s=>s.trackID===specialTrack) || stages[0];
  const fallback=catalog.tracks.some(t=>t.id===remembered)?remembered:catalog.tracks[0].id;
  chooseTrack(seasonal ? stage.trackID : (itinerary?.[0] ?? fallback));
}
function populate() {
  for (const t of catalog.tracks) {
    const b = makeButton(trackLabels[t.id] || t.name, () => { chooseTrack(t.id); if(byId('mode').value!=='special') store('track', t.id); });
    const image=document.createElement('img');image.alt='';
    const name=document.createElement('span');name.textContent=b.textContent;
    b.replaceChildren(image,name);
    b.dataset.id = t.id; b.setAttribute('aria-label', t.name); byId('tracks').append(b);
  }
  for (const d of catalog.drivers) {
    secondDriver.add(new Option(d.name,d.id));
    const b = makeButton('', () => chooseDriver(d.id));
    b.setAttribute('aria-label', d.name); b.title = d.name; b.dataset.id = d.id;
    const img = document.createElement('img'); img.src = './art/' + d.id + '.webp'; img.alt = '';
    b.append(img); byId('drivers').append(b);
  }
  secondDriver.value = catalog.drivers.some(d=>d.id===pref('second-driver','malia')) ? pref('second-driver','malia') : 'malia';
  for (const seat of [1,2]) {
    const trigger=byId('crew-'+seat);
    trigger.disabled=false;
    trigger.onclick=()=>{
      const selected=seat===1 ? driverID : secondDriver.value;
      const select=seat===1 ? chooseDriver : id=>{
        secondDriver.value=id;
        secondDriver.dispatchEvent(new Event('change'));
      };
      showPanel('crew',seat===1?'Pilote J1':'Pilote J2',
        [crewGallery(catalog.drivers,selected,select)],[['Fermer',closePanel]]);
    };
  }
  campaign = setupGrandPrix({catalog, startResume, chooseTrack, say, leave, validResume:engine.validResume});
  chooseDriver(catalog.drivers.some(d=>d.id===pref('driver','lola')) ? pref('driver','lola') : 'lola');
  changeMode(); byId('go').textContent = 'Prendre le départ';
}
function timeText(seconds, precision = 1) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const scale = 10 ** precision, ticks = Math.floor(Math.max(0, seconds) * scale);
  return Math.floor(ticks / (60 * scale)) + ':' + ((ticks % (60 * scale)) / scale).toFixed(precision).padStart(3 + precision, '0');
}
function driverName(id) { return catalog?.drivers.find(d=>d.id===id.replace(/-p2$/,''))?.name ?? id; }
function entrantName(s, id) {
  const index = s.racerIDs.indexOf(id);
  return (s.duel && (index === 0 || index === 1) ? 'J'+(index+1)+' · ' : '') + driverName(id);
}
function leaderboard(rows) {
  const ol = document.createElement('ol');
  for (const row of rows) { const li=document.createElement('li'); li.textContent=row; ol.append(li); }
  return ol;
}
function racePodium(state, circuit) {
  const list = document.createElement('ol');
  list.className = 'race-podium';
  list.setAttribute('role','list');
  list.setAttribute('aria-label','Classement de ' + circuit);
  for (const result of state.results) {
    const item = document.createElement('li');
    const name = entrantName(state,result.id);
    const time = result.isDNF ? 'Abandon' : timeText(result.finishTime,2);
    const place = result.rank ? 'Position ' + result.rank : 'Non classé';
    item.setAttribute('aria-label', [name, place, result.medalName, time].filter(Boolean).join(', '));

    const prize = document.createElement('span');
    prize.className = 'podium-prize';
    if (result.medal) {
      const image = document.createElement('img');
      image.src = gameAssetURL('./art/medals/' + result.medal + '.webp');
      image.alt = result.medalName;
      prize.append(image);
      item.dataset.medal = result.medal;
    } else {
      prize.dataset.place = result.rank ? result.rank + 'ᵉ' : '—';
    }
    const details = document.createElement('span');
    const driver = document.createElement('strong');
    driver.textContent = name;
    const finishTime = document.createElement('span');
    finishTime.className = 'podium-time';
    finishTime.textContent = time;
    details.append(driver, ' · ', finishTime);
    item.append(prize, details);
    list.append(item);
  }
  return list;
}
function finish(s) {
  const trial = s.mode === 'timeTrial', cup = catalog.cups[s.mode], free = s.mode === 'freeLaps', chapter = s.mode === 'grandPrix';
  const canContinue = s.phase === 'roundOver';
  const content = [];
  if (trial) {
    content.push(leaderboard(s.results.map(r => (r.name || driverName(r.id)) + ' · ' + timeText(r.finishTime,2))));
  } else {
    const circuit = s.seasonTrack?.title ?? catalog.tracks.find(track => track.id === s.track).name;
    const heading = document.createElement('h3');
    heading.textContent = circuit;
    const leader=s.results.find(result=>result.rank===1 && !result.isDNF);
    const winner=leader && s.racers.find(car=>car.id===leader.id);
    if(winner) {
      const photo=document.createElement('img');
      photo.alt='';
      photo.src=crewArtwork(winner.driverID);
      heading.className='victory-lane';
      heading.append(photo);
    }
    content.push(heading, racePodium(s, circuit));
  }
  if (trial) content.push(trialResultView(s,timeText,()=>boardView(s.track,byId('difficulty').value,timeText,driverName)));
  if (trial && s.recordStatus) {
    const recordText = {
      saved: 'Nouveau record personnel enregistré.',
      existing: 'Ton meilleur parcours enregistré garde le record.',
      unavailable: 'Ton chrono est affiché pour cette manche. Le stockage local est indisponible.'
    };
    if (recordText[s.recordStatus]) content.push(paragraph(recordText[s.recordStatus]));
  }
  if (trial && s.checkpointDelta != null) {
    const delta = Number(s.checkpointDelta);
    if(s.friendChallenge) content.push(paragraph(delta===0?'Égalité avec le fantôme ami.':(delta<0?'Avance sur le fantôme ami · ':'Retard sur le fantôme ami · ')+Math.abs(delta).toFixed(2)+' s'));
    else content.push(paragraph(delta <= 0 ? 'Record devancé de ' + (-delta).toFixed(2) + ' s' : '+' + delta.toFixed(2) + ' s sur le fantôme'));
  }
  if (!trial && !free && !chapter && s.mode!=='special' && s.standings.length) {
    const heading = document.createElement('h3');
    heading.textContent = 'Classement général';
    content.push(heading);
    if (s.phase === 'finished' && s.winnerID) {
      content.push(paragraph(entrantName(s,s.winnerID) + (s.mode==='season'?' remporte la Coupe des flocons.':cup ? (s.mode === 'houseCup' ? ' remporte la Coupe de la maison.' : ' remporte la Coupe en promenade.') : ' remporte le championnat.')));
    }
    content.push(leaderboard(s.standings.map(r => entrantName(s,r.id) + ' · ' + r.points + ' pt' + (r.points > 1 ? 's' : ''))));
  }
  const title = s.mode==='special' ? 'Épreuve spéciale' : s.mode==='season'?
    (canContinue?'Saison · '+s.round+'/'+catalog.season.stages.length:catalog.season.title) : chapter ? 'Grand Prix' : trial ? 'Ton chrono' : free ? 'Tours libres' : canContinue ? 'Résultat de la manche' : 'La coupe est jouée !';
  const advance = () => start(canContinue || free);
  const actions = [[canContinue ? 'Manche suivante' : 'Rejouer',advance],['Retour au garage',leave]];
  campaign.results(s,content,actions);
  showPanel('results', title, content, actions);
}
function renderState(s) {
  lastState = s; if (!racing) return;
  race.dataset.backend = s.backend;
  race.dataset.camera = s.cameraMode;
  const camera = byId('camera');
  if (s.cockpitUnavailable) {
    selectedCamera = 'overhead';
    camera.textContent = 'Réessayer';
    camera.title = 'Vue pilote indisponible. Réessayer.';
  } else if (camera.title) {
    camera.textContent = 'Vue';
    camera.removeAttribute('title');
  }
  renderHud(s,0);
  if (s.duel) renderHud(s,1);
  drawMinimap?.(s, s.cameraMode === 'cockpit');
  campaign.onState(s);
  school.update(s);
  const signal = s.phase === 'countdown' ? String(Math.max(1,Math.ceil(s.countdown))) : s.phase === 'finishing' ? tr('Arrivée !') : '';
  if (byId('signal').textContent !== signal) byId('signal').textContent = signal;
  if (s.phase === 'roundOver' || s.phase === 'finished') {
    const k = [s.track,s.round,s.phase].join('/');
    if (resultKey !== k) { resultKey = k; clearInput(); finish(s); }
  } else resultKey = null;
}
function renderHud(s,index) {
  const car = s.racers[index];
  const field = name => byId(name + (index ? '-2' : ''));
  const trial = s.mode === 'timeTrial';
  field('hud-rank').textContent = tr(trial ? 'Chrono' : car.rank === 1 ? '1ᵉʳ' : (car.rank || 1) + 'ᵉ');
  field('hud-lap').textContent = tr((s.mode === 'freeLaps' && !s.duel ? 'Tour libre ' : 'Tour ') + Math.min(s.laps || 3,car.lap || 1) + '/' + (s.laps || 3));
  const finishResult = car.finished && s.results.find(result => result.id === car.id);
  const courseTarget = finishResult ? 'Arrivé' : (car.missedCheckpoint ? 'Porte manquée · ' : '') + (car.nextGate ? 'Porte ' + car.nextGate : 'Arrivée');
  field('hud-gate').textContent = tr(car.falling ? 'Chute !' : car.rescueMark ? 'Retour en piste' : courseTarget);
  const circuit = s.seasonTrack ?? catalog.tracks.find(track => track.id === s.track);
  const target = car.nextGate ? circuit.checkpoints[car.nextGate - 1] : circuit.finish;
  const dx = target.x - car.x, dy = target.y - car.y;
  const angle = s.cameraMode === 'cockpit' ? car.heading - Math.atan2(dy, dx) : Math.atan2(dx, dy);
  field('gate-arrow').style.visibility = finishResult ? 'hidden' : '';
  field('gate-arrow').style.transform = 'rotate(' + angle + 'rad)';
  field('hud-time').textContent = timeText(finishResult?.finishTime ?? s.roundTime);
  field('hud-delta').textContent = trial && s.checkpointDelta != null ? (s.checkpointDelta >= 0 ? '+' : '') + Number(s.checkpointDelta).toFixed(2) + ' s' : '';
  const charge = car.boost;
  const labels = {ready:'Prêt',active:'Actif',charging:'Recharge',release:'Relâcher',unavailable:'En attente'};
  const status = tr(labels[car.turboState]);
  const percent = Math.round(charge * 100) + ' %';
  const meter = field('meter');
  meter.value = charge;
  meter.setAttribute('aria-valuetext', percent + ', ' + status);
  meter.parentElement.dataset.state = car.turboState;
  meter.parentElement.style.setProperty('--boost-start', (car.boostStartCharge * 100) + '%');
  field('boost-state').textContent = status;
  field('boost-percent').textContent = percent;
  field('boost-fill').style.transform = 'scaleX(' + charge + ')';
  if (s.phase === 'countdown') boostPulseUntil[index] = 0;
  if (car.events & 16) boostPulseUntil[index] = s.roundTime + .55;
  field('meter').parentElement.classList.toggle('earned', s.roundTime < boostPulseUntil[index]);
}
function clearInput() {
  pressedCodes.clear(); keys.clear(); pointers.clear();
  document.querySelectorAll('.is-held').forEach(b=>b.classList.remove('is-held'));
  engine?.setInput({steering:0,brake:false,boost:false});
}
function connectedPads() {
  try { return [...(navigator.getGamepads?.() || [])].filter(pad => pad && pad.connected !== false); }
  catch { return []; }
}
function padLost() {
  priorPadCamera = false;
  // Keep the result visible. The next grid must wait for an explicit choice.
  if (['roundOver','finished'].includes(lastState?.phase)) lostPadOnPodium = true;
  else if (modalKind === 'pause') showPause();
  else pauseRace();
}
window.addEventListener('gamepaddisconnected', event => {
  if (racing && seats.disconnect(event.gamepad,connectedPads())) padLost();
});
function updateInput(pads = connectedPads()) {
  if (!engine || !racing || starting) return;
  const {assigned, menu, lost, joined} = seats.poll(pads, !panel.open || modalKind === 'pause');
  if (lost) { padLost(); return; }
  if (paused || panel.open) {
    if (modalKind === 'pause') {
      if (joined && seats.waiting >= 0) showPause();
      else if (joined || menu) resume();
    }
    return;
  }
  if (seats.waiting >= 0 || menu) { pauseRace(); return; }
  const input=tune(readControls(seats.slots,assigned,new Set([...keys,...pointers.values()])));
  school.drive(input,lastState);
  engine.setInput(input);
  const c = !!assigned[0]?.buttons[3]?.pressed;
  if (c && !priorPadCamera) flipCamera();
  priorPadCamera=c;
}
const navigate = createPadMenu();
function back(root) {
  if (root === garage) return;
  if (root !== panel) root.close();
  else if (modalKind === 'pause') resume();
  else if (modalKind === 'results') leave();
  else closePanel();
}
function pollPad() {
  requestAnimationFrame(pollPad);
  if (document.hidden || starting) return;
  const pads = connectedPads();
  if (racing) updateInput(pads);
  const scope = panel.open ? panel : racing ? null : document.querySelector('dialog[open]') || garage;
  const eligible = racing && scope ? pads.filter(pad=>seats.owns(pad)) : pads;
  navigate(scope,eligible,back);
}
function flipCamera() {
  if (starting || !racing || duel.checked) return;
  selectedCamera = selectedCamera === 'cockpit' ? 'overhead' : 'cockpit';
  byId('view').value=selectedCamera; store('view',selectedCamera); engine?.setCamera(selectedCamera);
}
function resume() {
  if (document.hidden || seats.waiting >= 0 || (duel.checked && !duelSpace.matches)) return;
  closePanel(); paused=false; engine?.setPaused(false); byId('screen').focus({preventScroll:true});
}
function syncTouch() {
  byId('touch-1').hidden = duel.checked && seats.slots[0].source === 'pad';
  byId('touch-2').hidden = !duel.checked || seats.slots[1].source === 'pad';
}
function showPause() {
  const content = [], actions = [];
  const waiting = seats.waiting;
  if (duel.checked && !duelSpace.matches) {
    content.push(paragraph(byId('duel-size').textContent));
  } else if (waiting >= 0) {
    const player = 'J' + (waiting+1);
    const reason = seats.slots[waiting].lost ? 'Manette déconnectée. ' : '';
    content.push(paragraph(reason + player + ' · Relâche les commandes et appuie sur Options ou Menu pour prendre le volant.'));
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
  } else {
    actions.push(['Reprendre',resume]);
    if (!duel.checked) actions.push(['Changer de vue',()=>{flipCamera();resume();}]);
    content.push(raceSettings());
  }
  actions.push(['Retour au garage',leave]);
  showPanel('pause','En pause',content,actions);
}
function pauseRace() {
  if (!racing || paused || panel.open || ['roundOver','finished'].includes(lastState?.phase)) return;
  clearInput(); engine.setPaused(true);
  if (starting) { pauseAfterLoad = true; return; }
  paused=true; showPause();
}
function leave() {
  school.reset();
  racing=false; starting=false; paused=false;
  clearInput(); engine?.stop(); closePanel(); race.hidden=true; garage.hidden=false;
  updateDuel(); byId('go').textContent='Prendre le départ'; byId('go').focus({preventScroll:true});
}
function raceError(error) {
  if (racing) leave();
  const msg = error instanceof Error ? error.message : String(error);
  say('Impossible de lancer la course. ' + msg);
}
async function startResume(raw) {
  const save = decodeGrid(raw);
  if (!save || racing || starting || !catalog.tracks.some(t => t.id === save.trackID)
    || !save.driverIDs.every(id => catalog.drivers.some(d => d.id === id))) return false;
  byId('mode').value = save.mode;
  byId('difficulty').value = save.difficulty === 'picnic' ? 'picnic' : 'espresso';
  duel.checked = save.humanCount === 2;
  if (duel.checked) secondDriver.value = save.driverIDs[1];
  chooseDriver(save.driverIDs[0]);
  changeMode();
  if (save.mode === 'championship') chooseTrack(save.trackID);
  return start(false,raw);
}
async function start(nextRound = false, resumeJSON = null, approved = false, training = false) {
  if (!engine || starting) return false;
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
    selectedCamera=duel.checked ? 'overhead' : byId('view').value;
  }
  starting=true; racing=true; paused=false; lastState=null; resultKey=null;
  pauseAfterLoad = (nextRound && lostPadOnPodium) || seats.waiting >= 0 || (duel.checked && !duelSpace.matches);
  lostPadOnPodium = false;
  race.dataset.duel = String(duel.checked);
  byId('camera').hidden = duel.checked;
  byId('hud-player').hidden = !duel.checked;
  secondHud.hidden = !duel.checked;
  syncTouch();
  closePanel(); say(''); garage.hidden=true; race.hidden=false;
  byId('signal').textContent='Préparation du circuit…';
  try {
    if (nextRound) await engine.nextRound();
    else {
      engine.setSound(byId('sound').checked); engine.setGhost(byId('ghost').checked);
      await engine.start({...options,camera:selectedCamera,resume:resumeJSON,guest:campaign.guest,bodyKit:campaign.bodyKit,friendGhost:campaign.friendGhost(options)});
    }
    byId('screen').focus({preventScroll:true});
    return true;
  } catch(e) { raceError(e); return false; }
  finally {
    starting=false;
    if (racing && (pauseAfterLoad || document.hidden)) pauseRace();
  }
}
// Keep the physical keys separate so releasing either shift does not cancel the other.
const pressedCodes=new Set();
function keyEvent(e,down) {
  if (!racing || panel.open) return;
  if (['Escape','KeyP','KeyC'].includes(e.code)) {
    e.preventDefault(); if(down&&!e.repeat) { if(e.code==='KeyC') flipCamera(); else pauseRace(); } return;
  }
  const k=bindings[e.code]; if (!k) return; e.preventDefault();
  if (down) pressedCodes.add(e.code); else pressedCodes.delete(e.code);
  keys.clear(); for (const code of pressedCodes) keys.add(bindings[code]); updateInput();
}
window.addEventListener('keydown',e=>keyEvent(e,true));
window.addEventListener('keyup',e=>{pressedCodes.delete(e.code);keyEvent(e,false);});
function inactive() { pressedCodes.clear(); clearInput(); pauseRace(); }
window.addEventListener('blur',inactive);
document.addEventListener('visibilitychange',()=>{if(document.hidden)inactive();});
for (const b of document.querySelectorAll('[data-input]')) {
  const key=b.dataset.input;
  b.addEventListener('pointerdown', e=>{e.preventDefault(); b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,key);b.classList.add('is-held');updateInput();});
  const up=e=>{pointers.delete(e.pointerId);if (![...pointers.values()].includes(key)) b.classList.remove('is-held');updateInput();};
  b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);
}
panel.addEventListener('cancel',e=>{e.preventDefault(); if(modalKind==='pause')resume();else if(modalKind!=='results')closePanel();});
byId('pause').onclick=pauseRace;byId('camera').onclick=flipCamera;
byId('help').onclick=()=>showPanel('help','Les commandes',[
  paragraph('La voiture accélère toute seule. Passe les portes 1, 2 et 3 dans leur sens, puis franchis la ligne d’arrivée. Entre deux portes, choisis ton chemin.'),
  paragraph('Clavier · J1 · '+controlSummary(0)+' · C pour la caméra et P pour la pause.'),
  controlsPanel(),
  paragraph('Duel · Choisis les commandes de chaque pilote au garage. J2 · '+controlSummary(1)+'. Chaque manette rejoint à son tour avec Options ou Menu.'),
  paragraph('Tactile · Maintiens les boutons. Tu peux tourner et freiner en même temps.'),
  paragraph('Manette · Stick gauche pour tourner, ✕ ou A pour le turbo, ○ ou B pour le frein, △ ou Y pour la vue et Options ou Menu pour la pause.'),
  paragraph('Menus · Haut et bas pour naviguer, gauche et droite pour régler, ✕ ou A pour valider, ○ ou B pour revenir.'),
  paragraph('Pour gagner du turbo, tiens un dérapage au frein et redresse ta voiture sans rien toucher.')
],[['Leçon de Lola',()=>{
  closePanel();
  if(!engine){say('Chargement…');return;}
  byId('mode').value='grandPrix';changeMode();chooseTrack('breakfast');
  byId('difficulty').value='picnic';
  start(false,null,false,true);
}],['Retour au garage',closePanel]]);
byId('mode').addEventListener('change',()=>{store('mode',byId('mode').value);changeMode();});
for(const id of ['difficulty','view','mode']) { const el=byId(id); const val=pref(id,el.value); if([...el.options].some(o=>o.value===val))el.value=val;el.addEventListener('change',()=>store(id,el.value));}
for(const id of ['sound','ghost']) { byId(id).checked=pref(id,'true')==='true'; byId(id).onchange=()=>{store(id,String(byId(id).checked)); if(id==='sound') engine?.setSound(byId(id).checked);else engine?.setGhost(byId(id).checked);};}
duel.addEventListener('change',updateDuel);
secondDriver.addEventListener('change',()=>{store('second-driver',secondDriver.value);updateDuel();});
for (const id of ['controls-1','controls-2']) {
  byId(id).value = pref(id,'local') === 'pad' ? 'pad' : 'local';
  byId(id).addEventListener('change',()=>{store(id,byId(id).value);updateDuel();});
}
byId('difficulty').addEventListener('change',()=>campaign?.garage(config()));
duelSpace.addEventListener('change',()=>{
  if (!racing) { updateDuel(); return; }
  if (!duel.checked) return;
  if (modalKind === 'pause') showPause();
  else if (!duelSpace.matches) pauseRace();
});
byId('season-button').onclick=()=>{
  byId('mode').value='season';byId('mode').dispatchEvent(new Event('change'));
  byId('go').focus({preventScroll:true});
};
byId('config').addEventListener('submit',e=>{e.preventDefault();start();});
async function initialize() {
  try {
    const {initializeGame}=await import('./game.js');
    engine=await initializeGame(byId('screen'),{onState:renderState,onError:raceError});
    catalog=engine.catalog; drawMinimap=makeMinimap(byId('minimap'),catalog); populate(); pollPad();
  } catch(e) { raceError(e);byId('go').textContent='Réessayer';byId('go').disabled=false;byId('go').onclick=e=>{e.preventDefault();location.reload();}; }
}
initialize();
