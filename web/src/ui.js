import {boardView,trialResultView} from './trial-results.js';
import {makeMinimap} from './minimap.js';
import {gameAssetURL} from './asset-url.js';
const byId = id => document.getElementById(id);
const garage = byId('garage'), race = byId('race'), panel = byId('panel');
const trackLabels = { breakfast: 'Cuisine', 'unicorn-bedroom': 'Chambre', 'garage-workshop': 'Garage', 'sandbox-square': 'Square', 'forest-picnic': 'Forêt', 'christmas-garden': 'Jardin de Noël' };
const rules = {
  championship: 'Remporte trois manches pour gagner la coupe.',
  promenadeCup: 'Square, forêt et jardin de Noël. Chaque place rapporte des points.',
  houseCup: 'Cuisine, chambre, garage. Marque des points dans chaque pièce.',
  freeLaps: 'Choisis ton chemin. Franchis les portes 1, 2 et 3 puis la ligne, pendant trois tours.',
  timeTrial: 'Trois tours en solitaire pour battre ton record personnel.'
};
const keys = new Set(), pointers = new Map();
let drawMinimap, engine, catalog, racing = false, paused = false, starting = false, lastState, resultKey, gamepadFrame;
let driverID = 'lola', trackID = 'breakfast', selectedCamera, focusTrigger, modalKind;
let boostPulseUntil = 0;
let activePad, waitingForPad = false, priorMenus = new Set(), priorPadCamera = false;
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
  modalKind = kind; byId('panel-title').textContent = title;
  byId('panel-body').replaceChildren(...content);
  byId('panel-actions').replaceChildren(...actions.map(([label, fn], i) => makeButton(label, fn, i ? 'outline' : 'primary')));
  if (!panel.open) panel.showModal();
  byId('panel-actions').firstElementChild?.focus({preventScroll:true});
}
function closePanel() {
  if (panel.open) panel.close();
  modalKind = null;
  if (focusTrigger?.isConnected) focusTrigger.focus({preventScroll:true});
}
function chooseTrack(id) {
  if (!catalog?.tracks.some(t => t.id === id)) return;
  trackID = id;
  const track = catalog.tracks.find(t => t.id === id);
  byId('track-name').textContent = track.name;
  byId('track-image').src = './art/' + id + '.webp';
  byId('track-place').textContent = track.subtitle || trackLabels[id];
  for (const b of byId('tracks').children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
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
  byId('pilot-name').textContent = d.name;
  byId('vehicle-name').textContent = d.vehicleName;
  byId('pilot-image').src = './art/' + id + '.webp';
  for (const b of byId('drivers').children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  store('driver', id);
}
function changeMode() {
  const mode = byId('mode').value;
  byId('mode-rule').textContent = rules[mode];
  byId('ghost-option').hidden = mode !== 'timeTrial';
  // The garage is interactive while the engine and its catalog are downloading.
  // populate() reapplies the latest selection when the track buttons exist.
  if (!catalog) return;
  const itinerary = catalog.cups[mode];
  for (const b of byId('tracks').children) b.disabled = !!itinerary;
  chooseTrack(itinerary?.[0] ?? pref('track','breakfast'));
}
function populate() {
  for (const t of catalog.tracks) {
    const b = makeButton(trackLabels[t.id] || t.name, () => { chooseTrack(t.id); store('track', t.id); });
    b.dataset.id = t.id; b.setAttribute('aria-label', t.name); byId('tracks').append(b);
  }
  for (const d of catalog.drivers) {
    const b = makeButton('', () => chooseDriver(d.id));
    b.setAttribute('aria-label', d.name); b.title = d.name; b.dataset.id = d.id;
    const img = document.createElement('img'); img.src = './art/' + d.id + '.webp'; img.alt = '';
    b.append(img); byId('drivers').append(b);
  }
  chooseDriver(catalog.drivers.some(d=>d.id===pref('driver','lola')) ? pref('driver','lola') : 'lola');
  changeMode(); byId('go').disabled = false; byId('go').textContent = 'Prendre le départ';
}
function timeText(seconds, precision = 1) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const scale = 10 ** precision, ticks = Math.floor(Math.max(0, seconds) * scale);
  return Math.floor(ticks / (60 * scale)) + ':' + ((ticks % (60 * scale)) / scale).toFixed(precision).padStart(3 + precision, '0');
}
function driverName(id) { return catalog?.drivers.find(d=>d.id===id)?.name ?? id; }
function leaderboard(rows) {
  const ol = document.createElement('ol');
  for (const row of rows) { const li=document.createElement('li'); li.textContent=row; ol.append(li); }
  return ol;
}
function racePodium(results, circuit) {
  const list = document.createElement('ol');
  list.className = 'race-podium';
  list.setAttribute('role','list');
  list.setAttribute('aria-label','Classement de ' + circuit);
  for (const result of results) {
    const item = document.createElement('li');
    const name = result.name || driverName(result.id);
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
  const trial = s.mode === 'timeTrial', cup = catalog.cups[s.mode], free = s.mode === 'freeLaps';
  const canContinue = s.phase === 'roundOver';
  const content = [];
  if (trial) {
    content.push(leaderboard(s.results.map(r => (r.name || driverName(r.id)) + ' · ' + timeText(r.finishTime,2))));
  } else {
    const circuit = catalog.tracks.find(track => track.id === s.track).name;
    const heading = document.createElement('h3');
    heading.textContent = circuit;
    content.push(heading, racePodium(s.results, circuit));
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
    content.push(paragraph(delta <= 0 ? 'Record devancé de ' + (-delta).toFixed(2) + ' s' : '+' + delta.toFixed(2) + ' s sur le fantôme'));
  }
  if (!trial && !free && s.standings.length) {
    const heading = document.createElement('h3');
    heading.textContent = 'Classement général';
    content.push(heading);
    if (s.phase === 'finished' && s.winnerID) {
      content.push(paragraph(driverName(s.winnerID) + (cup ? (s.mode === 'houseCup' ? ' remporte la Coupe de la maison.' : ' remporte la Coupe en promenade.') : ' remporte le championnat.')));
    }
    content.push(leaderboard(s.standings.map(r => (r.name || driverName(r.id)) + ' · ' + r.points + ' pt' + (r.points > 1 ? 's' : ''))));
  }
  const title = trial ? 'Ton chrono' : free ? 'Tours libres' : canContinue ? 'Résultat de la manche' : 'La coupe est jouée !';
  const advance = () => start(canContinue || free);
  showPanel('results', title, content, [[canContinue ? 'Manche suivante' : 'Rejouer',advance],['Retour au garage',leave]]);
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
  const trial = byId('mode').value === 'timeTrial';
  byId('hud-rank').textContent = trial ? 'Chrono' : s.rank === 1 ? '1ᵉʳ' : (s.rank || 1) + 'ᵉ';
  byId('hud-lap').textContent = (s.mode === 'freeLaps' ? 'Tour libre ' : 'Tour ') + Math.min(s.laps || 3,s.lap || 1) + '/' + (s.laps || 3);
  const car = s.racers[0];
  const finishResult = car.finished && s.results.find(result => result.id === car.id);
  const courseTarget = finishResult ? 'Arrivé' : (s.missedCheckpoint ? 'Porte manquée · ' : '') + (s.nextGate ? 'Porte ' + s.nextGate : 'Arrivée');
  byId('hud-gate').textContent = car.falling ? 'Chute !' : car.rescueMark ? 'Retour en piste' : courseTarget;
  const circuit = catalog.tracks.find(track => track.id === s.track);
  const target = s.nextGate ? circuit.checkpoints[s.nextGate - 1] : circuit.finish;
  const dx = target.x - car.x, dy = target.y - car.y;
  const angle = s.cameraMode === 'cockpit' ? car.heading - Math.atan2(dy, dx) : Math.atan2(dx, dy);
  byId('gate-arrow').style.visibility = finishResult ? 'hidden' : '';
  byId('gate-arrow').style.transform = 'rotate(' + angle + 'rad)';
  drawMinimap?.(s, s.cameraMode === 'cockpit');
  byId('hud-time').textContent = timeText(finishResult?.finishTime ?? s.roundTime);
  byId('hud-delta').textContent = trial && s.checkpointDelta != null ? (s.checkpointDelta >= 0 ? '+' : '') + Number(s.checkpointDelta).toFixed(2) + ' s' : '';
  const charge = car.boost;
  const labels = {ready:'Prêt',active:'Actif',charging:'Recharge',release:'Relâcher',unavailable:'En attente'};
  const status = labels[car.turboState];
  const percent = Math.round(charge * 100) + ' %';
  const meter = byId('meter');
  meter.value = charge;
  meter.setAttribute('aria-valuetext', percent + ', ' + status);
  meter.parentElement.dataset.state = car.turboState;
  meter.parentElement.style.setProperty('--boost-start', (car.boostStartCharge * 100) + '%');
  byId('boost-state').textContent = status;
  byId('boost-percent').textContent = percent;
  byId('boost-fill').style.transform = 'scaleX(' + charge + ')';
  if (s.phase === 'countdown') boostPulseUntil = 0;
  if (s.events & 16) boostPulseUntil = s.roundTime + .55;
  byId('meter').parentElement.classList.toggle('earned', s.roundTime < boostPulseUntil);
  const signal = s.phase === 'countdown' ? String(Math.max(1,Math.ceil(s.countdown))) : s.phase === 'finishing' ? 'Arrivée !' : '';
  if (byId('signal').textContent !== signal) byId('signal').textContent = signal;
  if (s.phase === 'roundOver' || s.phase === 'finished') {
    const k = [s.track,s.round,s.phase].join('/');
    if (resultKey !== k) { resultKey = k; clearInput(); finish(s); }
  } else resultKey = null;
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
const padKey = pad => pad.index + '/' + pad.id;
const menusDown = pads => new Set(pads.filter(pad => pad.buttons[9]?.pressed).map(padKey));
const driving = pad => Math.abs(pad.axes[0] || 0) > .13 || [0,1,3,14,15].some(i => pad.buttons[i]?.pressed);
function padLost() {
  activePad = undefined; priorPadCamera = false; waitingForPad = true;
  priorMenus = menusDown(connectedPads());
  // Keep the result visible. The next grid must wait for an explicit choice.
  if (['roundOver','finished'].includes(lastState?.phase)) lostPadOnPodium = true;
  else if (modalKind === 'pause') showPause();
  else pauseRace();
}
window.addEventListener('gamepaddisconnected', event => {
  if (racing && activePad === padKey(event.gamepad)) padLost();
});
function updateInput() {
  if (!engine || !racing || starting) return;
  const pads = connectedPads();
  const previous = priorMenus;
  priorMenus = menusDown(pads);
  const pressedMenu = pad => priorMenus.has(padKey(pad)) && !previous.has(padKey(pad));
  let pad = pads.find(p => padKey(p) === activePad);
  if (activePad && !pad) { padLost(); return; }
  if (panel.open && modalKind !== 'pause') return;
  if (!pad) {
    // Never inherit another player's held controls after a disconnect. A fresh
    // Menu press with the stick released explicitly claims the replacement.
    pad = waitingForPad ? pads.find(p => pressedMenu(p) && !driving(p))
      : pads.find(p => pressedMenu(p) || driving(p));
    if (pad) {
      activePad = padKey(pad);
      if (waitingForPad) {
        waitingForPad = false;
        if (paused) resume();
        return;
      }
    }
  }
  const menuPressed = pad && pressedMenu(pad);
  if (paused || panel.open) {
    if (modalKind === 'pause' && menuPressed) resume();
    return;
  }
  const pending = new Set([...keys,...pointers.values()]);
  const stick = pad?.axes?.[0] || 0;
  const left = pending.has('left') || pad?.buttons[14]?.pressed;
  const right = pending.has('right') || pad?.buttons[15]?.pressed;
  const value = Number(!!left) - Number(!!right);
  engine.setInput({steering:value || (Math.abs(stick)>.13 ? -stick : 0),
    brake:pending.has('brake') || !!pad?.buttons[1]?.pressed, boost:pending.has('boost') || !!pad?.buttons[0]?.pressed});
  const c = !!pad?.buttons[3]?.pressed;
  if (menuPressed) pauseRace();
  if (c && !priorPadCamera) flipCamera();
  priorPadCamera=c;
}
function pollPad() {
  if (!racing) return;
  updateInput(); gamepadFrame=requestAnimationFrame(pollPad);
}
function flipCamera() {
  if (starting || !racing) return;
  selectedCamera = selectedCamera === 'cockpit' ? 'overhead' : 'cockpit';
  byId('view').value=selectedCamera; store('view',selectedCamera); engine?.setCamera(selectedCamera);
}
function resume() {
  if (document.hidden) return;
  closePanel(); paused=false; engine?.setPaused(false); byId('screen').focus({preventScroll:true});
}
function showPause() {
  const message = 'Manette déconnectée. Relâche les commandes et appuie sur Options ou Menu pour choisir ta manette. Tu peux aussi reprendre au clavier ou au tactile.';
  showPanel('pause','En pause',waitingForPad ? [paragraph(message)] : [],[['Reprendre',resume],['Changer de vue',()=>{flipCamera();resume();}],['Retour au garage',leave]]);
}
function pauseRace() {
  if (!racing || paused || panel.open || ['roundOver','finished'].includes(lastState?.phase)) return;
  clearInput(); engine.setPaused(true);
  if (starting) { pauseAfterLoad = true; return; }
  paused=true; showPause();
}
function leave() {
  racing=false; starting=false; paused=false; cancelAnimationFrame(gamepadFrame);
  clearInput(); engine?.stop(); closePanel(); race.hidden=true; garage.hidden=false;
  byId('go').disabled=false; byId('go').textContent='Prendre le départ'; byId('go').focus({preventScroll:true});
}
function raceError(error) {
  if (racing) leave();
  const msg = error instanceof Error ? error.message : String(error);
  say('Impossible de lancer la course. ' + msg);
}
async function start(nextRound = false) {
  if (!engine || starting) return;
  if (racing) { clearInput(); cancelAnimationFrame(gamepadFrame); }
  if (!nextRound) {
    activePad = undefined; priorPadCamera = false; priorMenus.clear(); waitingForPad = false;
    selectedCamera=byId('view').value;
  }
  starting=true; racing=true; paused=false; lastState=null; resultKey=null;
  pauseAfterLoad = nextRound && lostPadOnPodium;
  lostPadOnPodium = false;
  closePanel(); say(''); garage.hidden=true; race.hidden=false;
  byId('signal').textContent='Préparation du circuit…';
  try {
    if (nextRound) await engine.nextRound();
    else {
      engine.setSound(byId('sound').checked); engine.setGhost(byId('ghost').checked);
      await engine.start({track:trackID,driver:driverID,difficulty:byId('difficulty').value,mode:byId('mode').value,camera:selectedCamera});
    }
    byId('screen').focus({preventScroll:true});
  } catch(e) { raceError(e); }
  finally {
    starting=false;
    if (racing && (pauseAfterLoad || document.hidden)) pauseRace();
    if (racing) pollPad();
  }
}
const bindings={ArrowLeft:'left',KeyA:'left',KeyQ:'left',ArrowRight:'right',KeyD:'right',ShiftLeft:'brake',ShiftRight:'brake',Space:'boost'};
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
panel.addEventListener('cancel',e=>{e.preventDefault(); if(modalKind==='pause')resume();else if(modalKind==='help'||modalKind==='records')closePanel();});
byId('pause').onclick=pauseRace;byId('camera').onclick=flipCamera;
byId('help').onclick=()=>showPanel('help','Les commandes',[
  paragraph('La voiture accélère toute seule. Passe les portes 1, 2 et 3 dans leur sens, puis franchis la ligne d’arrivée. Entre deux portes, choisis ton chemin.'),
  paragraph('Clavier · Flèches ou Q/D pour tourner, Maj pour freiner, Espace pour le turbo, C pour la caméra et P pour la pause.'),
  paragraph('Tactile · Maintiens les boutons. Tu peux tourner et freiner en même temps.'),
  paragraph('Manette · Stick gauche pour tourner, ✕ ou A pour le turbo, ○ ou B pour le frein, △ ou Y pour la vue et Options ou Menu pour la pause.'),
  paragraph('Pour gagner du turbo, tiens un dérapage au frein et redresse ta voiture sans rien toucher.')
],[['Retour au garage',closePanel]]);
byId('mode').addEventListener('change',()=>{store('mode',byId('mode').value);changeMode();});
for(const id of ['difficulty','view','mode']) { const el=byId(id); const val=pref(id,el.value); if([...el.options].some(o=>o.value===val))el.value=val;el.addEventListener('change',()=>store(id,el.value));}
for(const id of ['sound','ghost']) { byId(id).checked=pref(id,'true')==='true'; byId(id).onchange=()=>{store(id,String(byId(id).checked)); if(id==='sound') engine?.setSound(byId(id).checked);else engine?.setGhost(byId(id).checked);};}
byId('config').addEventListener('submit',e=>{e.preventDefault();start();});
async function initialize() {
  try {
    const {initializeGame}=await import('./game.js');
    engine=await initializeGame(byId('screen'),{onState:renderState,onError:raceError});
    catalog=engine.catalog; drawMinimap=makeMinimap(byId('minimap'),catalog); populate();
  } catch(e) { raceError(e);byId('go').textContent='Réessayer';byId('go').disabled=false;byId('go').onclick=e=>{e.preventDefault();location.reload();}; }
}
initialize();
