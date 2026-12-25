import {gameAssetURL} from './asset-url.js';
import {toolbarTarget} from './pad-menu.js';
import {paintCar} from './replay-cars.js';
import {duelColours} from './duel-colours.js';
import {routePreview} from './route-preview.js';

const byId=id=>document.getElementById(id);
const element=(name,value,className)=>{
  const node=document.createElement(name);
  if(value) node.textContent=value;
  if(className) node.className=className;
  return node;
};
function button(label,fn,style='gp-button') {
  const b=element('button',label,style);
  b.type='button';
  b.onclick=fn;
  return b;
}
export const crewArtwork = id => gameAssetURL('./art/vehicles/'+id+'.webp');
const crewName = driver => driver.id==='malia' ? 'Malia Doux et Pampy' : driver.name;
const crewDescription = driver => crewName(driver)+' · '+driver.vehicleName;

// Fixed garage scales shared with Driver.speedRating and Driver.gripRating.
// Compare the standard cars, independently of paint and seasonal balancing.
export function garageRatings(driver) {
  const score=(value,min,max)=>Math.round(100*Math.min(1,Math.max(0,(value-min)/(max-min))));
  return {speed:score(driver.speed,.82,1.11),grip:score(driver.grip,.67,1.18)};
}

function describeRatings(driver) {
  const {speed,grip}=garageRatings(driver);
  return 'Vitesse '+speed+' sur 100 · Tenue '+grip+' sur 100';
}

const sprintRatings='Même vitesse, même adhérence.';

function renderRatings(container,driver) {
  if (byId('mode').value==='sprint') {
    container.textContent=sprintRatings;
    return;
  }
  const {speed,grip}=garageRatings(driver);
  container.replaceChildren();
  for (const [label,score] of [['Vitesse',speed],['Tenue',grip]]) {
    const item=element('span',label+' ');
    item.append(element('b',score+'/100'));
    container.append(item);
  }
}

function monogram(ctx,driver) {
  const letters=driver.id==='malia' ? 'MP' : driver.name.split(' ').map(word=>word[0]).join('');
  ctx.fillStyle='#092166';
  ctx.fillRect(0,0,256,256);
  ctx.textAlign='center';
  ctx.font='italic 900 124px sans-serif';
  ctx.fillStyle=driver.color;
  ctx.fillText(letters,125,169);
  ctx.fillStyle='white';
  ctx.fillText(letters,125,160);
}

// The crew illustration and the 3D model can fail independently. Compose
// a small card from the garage portrait and the replay car only on error.
function crewCard(driver,portrait,kit,color,seat) {
  const card=paintCanvas(20);
  const ctx=card.getContext('2d');
  if (!ctx) return portrait?.src;
  const rim=seat ? duelColours[seat-1] : '#fff';
  const sky=ctx.createLinearGradient(0,0,450,480);
  sky.addColorStop(0,'#305ee8');
  sky.addColorStop(1,'#071844');
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,640,480);
  ctx.save();
  ctx.rotate(-.22);
  ctx.fillStyle='#ffffff19';
  for (let i=0;i<3;i++) ctx.fillRect(8,324+i*30,640,15);
  for (let i=0;i<7;i++) for (let j=0;j<3;j++) {
    if ((i+j)%2===0) ctx.fillRect(360+i*32,182+j*32,32,32);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(186,192,150,0,Math.PI*2);
  ctx.fillStyle='#092166';
  ctx.fill();
  ctx.strokeStyle=rim;
  ctx.lineWidth=13;
  ctx.stroke();
  ctx.clip();
  if (portrait?.naturalWidth) ctx.drawImage(portrait,36,42,300,300);
  else {
    ctx.translate(58,64);
    monogram(ctx,driver);
  }
  ctx.restore();

  // Draw the shadow once under the complete car, not under each accessory.
  const toy=paintCanvas(12);
  if (enamelCar(toy,driver,kit,color,seat)) {
    ctx.translate(438,322);
    ctx.rotate(-.18);
    ctx.shadowColor='#02092caa';
    ctx.shadowBlur=12;
    ctx.shadowOffsetY=10;
    ctx.drawImage(toy,-toy.width/2,-toy.height/2);
  }
  return card.toDataURL();
}

const previews=new WeakMap();
function showCrew(image,driver,kit='classic',color,seat) {
  const previous=previews.get(image);
  const sameDriver=previous?.driver===driver;
  if (sameDriver && previous.kit===kit && previous.color===color && previous.seat===seat) return;
  const preview={driver,kit,color,seat};
  previews.set(image,preview);
  image.alt=crewDescription(driver);
  async function fallback() {
    image.onerror=null;
    preview.missing=true;
    const portrait=byId('drivers').querySelector('[data-id="'+driver.id+'"] img');
    if (portrait && !portrait.complete) await portrait.decode().catch(()=>{});
    // The player may have changed driver or profile during decode.
    if (previews.get(image)!==preview) return;
    const card=crewCard(driver,portrait,kit,color,seat);
    if (card) image.src=card;
  }
  if (sameDriver && previous.missing) return void fallback();
  image.onerror=()=>{
    if (image.complete && !image.naturalWidth) void fallback();
  };
  if (!sameDriver) image.src=crewArtwork(driver.id);
}

// Retry only on a deliberate selection. Keep the card visible until the
// poster is ready, and discard it if the player changed seats or drivers.
export async function retryCrew(image) {
  const preview=previews.get(image);
  if (!preview?.missing || preview.retrying) return;
  preview.retrying=true;
  const poster=new Image();
  poster.src=crewArtwork(preview.driver.id);
  try {
    await poster.decode();
    if (previews.get(image)!==preview) return;
    previews.set(image,{...preview,missing:false,retrying:false});
    image.src=poster.src;
  } catch { preview.retrying=false; }
}

export function driverPortrait(driver, select, full=false) {
  const pick=button('',select,'crew-pick');
  pick.dataset.id=driver.id;
  pick.setAttribute('aria-label',full?crewDescription(driver):driver.name);
  const detail=full?'':driver.vehicleName+(driver.id==='malia'?' · Pampy':'')+' · ';
  pick.dataset.details=detail+describeRatings(driver);
  pick.dataset.sprintDetails=detail+sprintRatings;
  pick.setAttribute('aria-description',pick.dataset.details);
  pick.title=crewDescription(driver);
  const portrait=element('img');
  portrait.onerror=()=>{
    portrait.onerror=null;
    const canvas=element('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
    monogram(ctx,driver);
    portrait.src=canvas.toDataURL();
  };
  portrait.src='./art/'+driver.id+'.webp';
  portrait.alt='';
  pick.append(portrait);
  return pick;
}

// A portrait can belong to both players. Only the seat being edited
// controls aria-pressed, just as in the single-player gallery.
export function garageSeats(id,first,second,details) {
  const numbers=second==null?[]:[1,2].filter(seat=>id===(seat===1?first:second));
  const players=numbers.map(seat=>'Joueur '+seat);
  return {numbers,description:[...players,details].join(' · ')};
}

export function markDrivers(row,selected,{driver,secondDriver}) {
  for (const pick of row.children) {
    const id=pick.dataset.id;
    pick.setAttribute('aria-pressed',String(id===selected));
    const details=byId('mode').value==='sprint' ? pick.dataset.sprintDetails : pick.dataset.details;
    const {numbers,description}=garageSeats(id,driver,secondDriver,details);
    const previous=pick.querySelector('.crew-seats');
    previous?.remove();
    pick.setAttribute('aria-description',description);
    if (!numbers.length) continue;
    const badges=element('span',null,'crew-seats');
    badges.setAttribute('aria-hidden','true');
    for (const seat of numbers) badges.append(element('span','J'+seat,'seat-'+seat));
    pick.append(badges);
  }
}

function describePreview(driver,seat) {
  const preview=byId('crew-'+seat);
  const finish=preview.dataset.paint;
  const ratings=byId('mode').value==='sprint' ? sprintRatings : describeRatings(driver);
  const description=[crewDescription(driver),finish,ratings].filter(Boolean).join(' · ');
  preview.setAttribute('aria-description',description);
  if (seat===2) byId('second-driver').setAttribute('aria-description',description);
}

export function previewDriver(driver,seat=1) {
  describePreview(driver,seat);
  if (seat===2) {
    byId('second-vehicle-name').textContent=driver.vehicleName;
    renderRatings(byId('second-ratings'),driver);
    return;
  }
  for (const [id,score] of Object.entries(garageRatings(driver))) {
    byId(id).parentElement.hidden=byId('mode').value==='sprint';
    const meter=byId(id);
    meter.value=score;
    meter.setAttribute('aria-valuetext',score+' sur 100');
    meter.nextElementSibling.textContent=score;
  }
  byId('garage').style.setProperty('--pilot-color',driver.color);
}

// As in ShowcaseRotation, the cameras start 48° and 15° to the right of +X.
const views=[
  "Vue de face", "Trois quarts avant droit",
  "Profil droit", "Trois quarts arrière droit",
  "Vue de dos", "Trois quarts arrière gauche",
  "Profil gauche", "Trois quarts avant gauche"
];
export function showroomSide(degrees,closeUp=false) {
  const bearing=(degrees%360+360+(closeUp ? 15 : 48))%360;
  return views[Math.round(bearing/45)%8];
}

// A turntable is active only while its model owns the canvas. The
// gallery and paint shop have separate dialogs and share one pad loop.
const turntables=new WeakMap();
export function pollModelShoulders(dialog,pads) {
  turntables.get(dialog)?.(pads);
}

function rotationControls(status,turn,signal,afterTurn) {
  const left=button('',()=>turn(-45),'crew-left');
  const right=button('',()=>turn(45),'crew-right');
  for (const control of [left,right]) {
    control.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3v7h-7M21 10a9 9 0 1 0-.7 6"/></svg>';
  }
  left.setAttribute('aria-label','Tourner le bolide à gauche');
  right.setAttribute('aria-label','Tourner le bolide à droite');
  left.setAttribute('aria-description','L1 / LB');
  right.setAttribute('aria-description','R1 / RB');
  // Keep shoulder presses separate from the D-pad so a held button never
  // traps focus. Require a release after opening, loading or cancelling.
  let shouldersHeld=true;
  function pollShoulders(pads) {
    if (!pads.length) { shouldersHeld=true; return; }
    const l=pads.some(pad=>pad.buttons[4]?.pressed);
    const r=pads.some(pad=>pad.buttons[5]?.pressed);
    if (!shouldersHeld && l!==r) {
      turn(l ? -45 : 45);
      afterTurn?.();
    }
    shouldersHeld=l || r;
  }
  status.before(left);
  status.after(right);
  const dialog=status.closest('dialog');
  turntables.set(dialog,pollShoulders);
  signal.addEventListener('abort',()=>{
    turntables.delete(dialog);
    left.remove();
    right.remove();
  },{once:true});
}

// Only the stopped race can lend out this canvas. Return it synchronously on
// every exit, even if a GLB is still loading when the player starts a race.
function displayModel(stage, label, draw, signal, onError, {status,bodywork,pose,afterTurn}) {
  const canvas=byId('screen');
  const parent=canvas.parentElement, sibling=canvas.nextSibling;
  const original=canvas.getAttribute('aria-label');
  canvas.classList.add('crew-model');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',label);
  canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight Home');
  stage.prepend(canvas);
  const degrees=element('span',null,'crew-angle');
  const side=element('span',null,'crew-side');
  const home=button('',()=>rotate(0),'crew-home');
  home.title='Revenir à l’angle initial';
  home.setAttribute('aria-label',home.title);
  home.setAttribute('aria-keyshortcuts','Home');
  home.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="3"/></svg>';
  home.append(bodywork,' · ',side,degrees);
  status.replaceChildren(home);
  let frame, drag, framing;
  const step=delta=>rotate(pose.angle+delta);
  rotationControls(status,step,signal,afterTurn);
  // Only the crew gallery offers the close-up. The paint shop needs
  // the complete body in view while the player tries colours.
  if ('closeUp' in pose) {
    const zoom=button('',()=>{
      pose.closeUp=!pose.closeUp;
      zoom.setAttribute('aria-pressed',String(pose.closeUp));
      rotate(pose.angle);
    },'crew-zoom');
    zoom.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.3"><circle cx="10" cy="10" r="7.5"/><path d="m16 16 5 5M7 10h6"/><path d="M10 7v6"/></svg>';
    zoom.append(element('span','Gros plan'));
    zoom.setAttribute('aria-label','Gros plan');
    zoom.setAttribute('aria-pressed',String(pose.closeUp));
    stage.insertBefore(zoom,stage.querySelector('.crew-left'));
    signal.addEventListener('abort',()=>zoom.remove(),{once:true});
  }
  function paint() {
    frame=0;
    try {
      const {angle,closeUp}=pose;
      draw(angle,stage.clientWidth,undefined,closeUp);
      canvas.dataset.angle=String(angle);
      const value=Math.round(angle)%360+'°';
      if (value!==degrees.textContent || framing!==closeUp) {
        framing=closeUp;
        canvas.dataset.framing=closeUp?'crew':'car';
        degrees.textContent=value;
        const view=showroomSide(Math.round(angle),closeUp);
        side.textContent=view+' · ';
        canvas.setAttribute('aria-description',(closeUp?'Gros plan · ':'')+view+' · '+value);
        home.setAttribute('aria-description',home.textContent);
      }
    } catch { onError(); }
  }
  function rotate(value) {
    pose.angle=(value%360+360)%360;
    if (!frame) frame=requestAnimationFrame(paint);
  }
  // Keep the shortcuts available after activating the 3D toggle or choosing
  // a different driver. Never consume modified browser or VoiceOver commands.
  stage.closest('dialog').addEventListener('keydown',event=>{
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key==='ArrowLeft') step(-45);
    else if (event.key==='ArrowRight') step(45);
    else if (event.key==='Home') rotate(0);
    else return;
    event.preventDefault();
  },{signal});
  canvas.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || event.button!==0) return;
    drag={id:event.pointerId,x:event.clientX,angle:pose.angle,width:canvas.clientWidth};
    status.setAttribute('aria-busy','true');
    canvas.setPointerCapture(event.pointerId);
  },{signal});
  canvas.addEventListener('pointermove',event=>{
    if (event.pointerId===drag?.id) rotate(drag.angle+360*(event.clientX-drag.x)/drag.width);
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{
    drag=null;
    status.removeAttribute('aria-busy');
  },{signal});
  const resize=new ResizeObserver(()=>rotate(pose.angle));
  resize.observe(stage);
  signal.addEventListener('abort',()=>{
    resize.disconnect();
    cancelAnimationFrame(frame);
    canvas.classList.remove('crew-model');
    canvas.removeAttribute('role');
    canvas.removeAttribute('aria-keyshortcuts');
    canvas.removeAttribute('aria-description');
    status.removeAttribute('aria-busy');
    canvas.setAttribute('aria-label',original);
    for (const name of ['driver','kit','angle','framing']) delete canvas.dataset[name];
    parent.insertBefore(canvas,sibling);
  },{once:true});
  paint();
  return signal.aborted ? null : step;
}

// Keep the same selection and saved preference in the garage and in the gallery.
export function crewGallery(catalog,selected,choose,showroom,lineup,{kit,paints,seat}) {
  const {drivers}=catalog;
  const gallery=element('div',null,'crew-gallery');
  const stage=element('div',null,'crew-stage');
  const image=element('img',null,'crew-photo');
  const finish=element('div',null,'crew-finish');
  image.width=1024;image.height=768;
  const caption=element('div',null,'crew-caption');
  caption.setAttribute('aria-live','polite');
  const row=element('div',null,'drivers');
  const status=element('span',null,'crew-status');
  status.setAttribute('role','status');
  status.setAttribute('aria-atomic','true');
  const bodywork=element('span',kit==='raid'?'Raid':kit==='sprint'?'Sprint':'Série');
  // Keep the angle and framing across swaps, never an old request.
  const pose={angle:0,closeUp:false};
  let current, request;
  const toggle=button('',()=>request ? stop() : preview(),'crew-toggle');
  function stop() {
    request?.abort();
    request=null;
    image.hidden=false;
    toggle.textContent='Voir en 3D';
    toggle.setAttribute('aria-label',toggle.textContent);
    status.textContent='';
  }
  async function preview() {
    if (!request) { pose.angle=0; pose.closeUp=false; }
    stop();
    request=new AbortController();
    const {signal}=request;
    toggle.textContent='Illustration';
    toggle.setAttribute('aria-label','Voir l’illustration d’origine');
    status.textContent='Chargement…';
    function failed() {
      if (signal.aborted) return;
      stop();
      status.textContent='Vue 3D indisponible';
    }
    const timeout=setTimeout(failed,12000);
    signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
    try {
      const color=paints?.[current.id];
      const draw=await showroom(current.id,kit,signal,color && {color,factoryPaint:current.factoryPaint});
      if (signal.aborted) return;
      clearTimeout(timeout);
      displayModel(stage,crewDescription(current),draw,signal,failed,{status,bodywork,pose,afterTurn:framePortrait});
      if (signal.aborted) return;
      Object.assign(byId('screen').dataset,{driver:current.id,kit});
      image.hidden=true;
    } catch { failed(); }
  }
  function render(driver) {
    current=driver;
    const color=paints?.[driver.id];
    showCrew(image,driver,kit,color,seat);
    finish.replaceChildren();
    // The poster keeps the original livery. Show the equipped kit even
    // with factory paint, including when the 3D model is unavailable.
    const paint=color && catalog.paints.find(item=>item.color===color);
    const equipped=kit==='raid' || kit==='sprint';
    if (paint || equipped) {
      const car=paintCanvas(5);
      if (enamelCar(car,driver,kit,color,seat)) finish.append(car);
      const label=element('span');
      if (equipped) label.append(bodywork.cloneNode(true));
      if (paint && equipped) label.append(' · ');
      if (paint) label.append(element('span',paint.name));
      finish.append(label);
    }
    const ratings=element('div',null,'crew-ratings');
    renderRatings(ratings,driver);
    caption.replaceChildren(element('strong',crewName(driver)),element('span',driver.vehicleName),ratings);
    markDrivers(row,driver.id,lineup());
    if (request) void preview();
    else stop();
  }
  // The translated names can wrap after the click, moving the entire
  // bottom row. Keep the portrait and its outline inside the dialog.
  let pendingFrame;
  function afterLayout() {
    cancelAnimationFrame(pendingFrame);
    pendingFrame=requestAnimationFrame(framePortrait);
  }
  function framePortrait() {
    cancelAnimationFrame(pendingFrame);
    const pick=row.querySelector('.crew-pick:is(:focus-visible,.pad-focus:focus)');
    if (!pick) return;
    // On the compact card the car and both rows precede the caption.
    // Keep them together when they fit between the two 8px gutters.
    const height=row.offsetTop+row.offsetHeight-stage.offsetTop;
    if (caption.offsetTop>row.offsetTop && height+16<=gallery.closest('dialog').clientHeight)
      stage.scrollIntoView({block:'start'});
    else pick.scrollIntoView({block:'nearest'});
  }
  // At the bottom of the grid, read the ratings before moving to Close.
  function readRatings(key) {
    const active=document.activeElement;
    if (key!=='ArrowDown' || !row.contains(active) ||
        caption.offsetTop<=row.offsetTop || toolbarTarget(active,key)) return false;
    // A quick Down can arrive before the focus or translation frame.
    // Reading the scores takes precedence over that pending scroll.
    cancelAnimationFrame(pendingFrame);
    const panel=gallery.closest('dialog'), before=panel.scrollTop;
    caption.scrollIntoView({block:'nearest'});
    if (panel.scrollTop===before) {
      const close=panel.querySelector('#panel-actions button');
      close.focus({preventScroll:true});
      close.scrollIntoView({block:'nearest'});
    }
    return true;
  }
  row.addEventListener('focusin',afterLayout);
  for (const driver of drivers) {
    row.append(driverPortrait(driver,()=>{
      choose(driver.id);
      if (driver===current) void retryCrew(image);
      render(driver);
      afterLayout();
    },true));
  }
  row.addEventListener('keydown',event=>{
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Horizontal arrows and Home still rotate the car after picking a
    // driver in 3D. Up and Down can always move between portrait rows.
    if (request && event.key!=='ArrowUp' && event.key!=='ArrowDown') {
      if (event.key==='ArrowLeft' || event.key==='ArrowRight' || event.key==='Home') framePortrait();
      return;
    }
    if (readRatings(event.key)) {
      event.preventDefault();
      return;
    }
    const next=toolbarTarget(event.target,event.key);
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
  render(drivers.find(driver=>driver.id===selected));
  const content=element('div',null,'crew-content');
  // The keyboard and gamepad follow DOM order across the controls.
  stage.append(image,finish,status);
  content.append(stage,caption,row);
  gallery.append(toggle,content);
  return {gallery,stop,toggle,framePortrait,readRatings};
}

export const circuitArtwork = id => gameAssetURL('./art/'+id+'.webp');

// Reuse the same image element when browsing. An unavailable illustration
// must never substitute the classic circuit for a special in the same room.
export function showCourseImage(image,course,{plan,source,onPlanOnly}={}) {
  image.onerror=null;
  if (source?.startsWith('data:image/svg+xml')) {
    image.src=source;
    onPlanOnly?.();
    return;
  }
  // The kitchen poster shows a full lap. Both sprint heats stop at gate 1.
  if (plan || course.sprintLeg) {
    const preview=routePreview(course);
    if (preview) {
      image.src=preview;
      if (course.sprintLeg) onPlanOnly?.();
      return;
    }
  }
  image.onerror=()=>{
    if (!image.complete || image.naturalWidth) return;
    image.onerror=null;
    const fallback=routePreview(course);
    if (!fallback) return;
    image.src=fallback;
    onPlanOnly?.();
  };
  image.src=source || circuitArtwork(course.id);
}

export function previewCircuit(course,description) {
  byId('track-name').textContent = course.name;
  byId('track-place').textContent = course.subtitle;
  byId('track-name').parentElement.querySelector('.stage-laps')?.remove();
  if (course.title) byId('track-name').after(element('span',course.laps+' tours','stage-laps'));
  const image = byId('track-image');
  image.alt = description;
  showCourseImage(image,course);
}

export function achievements(p) {
  return [
    ['Premier podium',p.podiums>0],['As de la tartine',p.medals.length>=3],
    ['Roi de la glisse',p.medals.length>=9],['Légende des Miettes',p.medals.length>=18],
    ['Première coupe',p.cups>0],['Première spéciale',p.stages.length>0],
    ['Saison terminée',p.seasons.length>0],['Champion de saison',p.champions.length>0]
  ];
}
export function unlocks(p) {
  return {classic:true,raid:p.medals.length>=3 || !!p.stages.length,sprint:p.medals.length>=9 || !!p.seasons.length};
}
export function honours() {
  const group=element('details',null,'honours');
  const summary=element('summary');
  summary.id='honours-title';
  const grid=element('ul');
  grid.tabIndex=0;
  // Keep the list semantics in Safari when the stars replace the bullets.
  grid.setAttribute('role','list');
  grid.setAttribute('aria-labelledby',summary.id);
  group.append(summary,grid);
  function update(player) {
    const list=achievements(player);
    summary.textContent='Succès · '+list.filter(([,got])=>got).length+' / '+list.length;
    grid.replaceChildren(...list.map(([label,got])=>{
      const row=element('li',null,got?'unlocked':'');
      const award=element('span',got?'★':'☆');
      award.setAttribute('role','img');
      award.setAttribute('aria-label',got?'Obtenu':'À gagner');
      row.append(award,label);
      return row;
    }));
  }
  return {group,update};
}
const chip = color => '#'+color.toString(16).padStart(6,'0');

// Use the replay art on static panels, never in the race rendering loop.
function carDetail(driver,bodyKit,color,seat) {
  return {driverID:driver.id,colour:chip(color || driver.factoryPaint),bodyKit,
    seat,rim:seat ? duelColours[seat-1] : '#fff'};
}

function enamelCar(canvas,driver,bodyKit,color,seat) {
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  const scale=canvas.width/32;
  ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
  ctx.clearRect(-16,-12,32,24);
  paintCar(ctx,carDetail(driver,bodyKit,color,seat));
  return true;
}

function paintCanvas(scale,height=24) {
  const canvas=element('canvas');
  canvas.width=32*scale;
  canvas.height=height*scale;
  canvas.setAttribute('aria-hidden','true');
  return canvas;
}

// Keep both cars on one printable token. The 192² pair fits within the
// solo 224 × 168 pixel budget and takes one transform even when zoomed.
export function mapCars(drivers,kit,paints) {
  const [first,second]=drivers;
  const toy=second ? paintCanvas(6,32) : paintCanvas(7);
  toy.className='map-car';
  if (!second) {
    if (enamelCar(toy,first,kit,paints[0]?.[first.id],null)) return toy;
    return;
  }
  const ctx=toy.getContext('2d');
  if (!ctx) return;
  ctx.scale(6,6);
  drivers.forEach((driver,i)=>{
    // One or two studs on the tail also distinguish identical paints.
    ctx.save();
    ctx.translate(0,8+i*16);
    ctx.fillStyle='#081639';
    ctx.beginPath();
    ctx.roundRect(.5,i ? -5 : -3,8,i ? 10 : 6,3);
    ctx.fill();
    ctx.fillStyle=duelColours[i];
    for (const y of i ? [-2,2] : [0]) {
      ctx.beginPath();
      ctx.arc(3.5,y,1.55,0,Math.PI*2);
      ctx.fill();
    }
    ctx.translate(18,0);
    ctx.scale(.7,.7);
    paintCar(ctx,carDetail(driver,i ? 'classic' : kit,paints[i]?.[driver.id],i+1));
    ctx.restore();
  });
  return toy;
}

// The podium and replay use the same colour, number and dot pattern.
export function podiumSeat(seat,compact=false) {
  const tag=element('span',(compact ? 'J' : 'Joueur ')+seat,'podium-seat');
  tag.dataset.seat=seat;
  tag.style.setProperty('--seat',duelColours[seat-1]);
  return tag;
}

// A factory poster cannot show a custom finish or distinguish two seats
// with the same driver. Use the actual winner, even after a lane swap.
export function racePhoto(catalog,car,duel) {
  if (car.paint || car.bodyKit || (duel && car.playerIndex!=null)) {
    const {badge,toy,seat}=raceCrew(catalog,car,duel,6);
    if (toy) {
      if (seat) badge.append(podiumSeat(seat,true));
      return badge;
    }
  }
  const image=new Image();
  const driver=catalog.drivers.find(d=>d.id===car.driverID);
  showCrew(image,driver,car.bodyKit,car.paint);
  image.alt='';
  return image;
}

// A rematch can swap lanes, and a resumed race need not match the garage.
export function raceMiniature(catalog,car,duel,scale=3) {
  const driver=catalog.drivers.find(d=>d.id===car.driverID);
  const seat=duel && car.playerIndex!=null ? car.playerIndex+1 : null;
  const canvas=paintCanvas(scale);
  const toy=enamelCar(canvas,driver,car.bodyKit,car.paint,seat) ? canvas : null;
  const paint=car.paint && catalog.paints?.find(p=>p.color===car.paint)?.name;
  return {toy,seat,name:crewName(driver),vehicle:driver.vehicleName,paint};
}

// Match the garage roster even for a cached board from a different release.
export function crewPortrait(driverID) {
  const button=[...byId('drivers').children].find(node=>node.dataset.id===driverID);
  const source=button?.querySelector('img');
  if (!source || (source.complete && !source.naturalWidth)) return null;
  const portrait=source.cloneNode();
  portrait.alt='';
  portrait.onerror=()=>portrait.remove();
  return portrait;
}

export function raceCrew(catalog,car,duel,scale=4) {
  const info=raceMiniature(catalog,car,duel,scale);
  const {toy,seat}=info;
  const badge=element('i',null,'crew-badge');
  badge.setAttribute('aria-hidden','true');
  if (seat) badge.style.setProperty('--seat',duelColours[seat-1]);
  const portrait=crewPortrait(car.driverID);
  if (portrait) badge.append(portrait);
  if (toy) badge.append(toy);
  return {badge,...info};
}

function paintLabel(seat) {
  return seat===1 ? 'Peinture J1' : seat===2 ? 'Peinture J2' : 'Peinture';
}

// A tap still activates the button. After a horizontal slide the tray
// captures the release instead, so no swatch receives a synthetic click.
function slidePaint(tray) {
  let drag;
  tray.onpointerdown=event=>{
    if (event.pointerType!=='touch' || !event.isPrimary) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,original:tray.querySelector('[tabindex="0"]')};
  };
  tray.onpointermove=event=>{
    if (event.pointerId!==drag?.id) return;
    if (!drag.sliding) {
      const dx=Math.abs(event.clientX-drag.x);
      if (dx<10 || dx<=Math.abs(event.clientY-drag.y)) return;
      drag.sliding=true;
      tray.setPointerCapture(event.pointerId);
    }
    const chip=document.elementFromPoint(event.clientX,event.clientY)?.closest('.paint-chip');
    if (tray.contains(chip)) chip.focus({preventScroll:true});
  };
  tray.onpointerup=tray.onpointercancel=event=>{
    if (event.pointerId!==drag?.id) return;
    if (drag.sliding && (event.type==='pointercancel' ||
        !tray.contains(document.elementFromPoint(event.clientX,event.clientY)))) {
      drag.original.focus({preventScroll:true});
    }
    drag=null;
  };
}

// Use the existing turntable, canvas and cancellation path. Painting only
// updates the active profile's copy of this driver, even in a mirror match.
function paintShop(panel,showroom,colors,{driver,kit,profile,index,seat,changed,close}) {
  const title=element('h2',paintLabel(seat));
  if (seat) title.dataset.seat=seat;
  title.id='workshop-title';
  const heading=element('div',null,'gp-heading');
  heading.append(title,button('Fermer',close));
  const stage=element('div',null,'crew-stage');
  const status=element('span','Chargement…','crew-status');
  status.setAttribute('role','status');
  stage.append(status);
  const selected=element('strong');
  selected.setAttribute('aria-live','polite');
  const caption=element('div',null,'paint-name');
  caption.append(element('b',driver.vehicleName),selected);
  const tray=element('div',null,'paint-tray');
  tray.setAttribute('role','toolbar');
  tray.setAttribute('aria-label',paintLabel(seat));
  const choices=element('div',null,'paint-choices');
  const hint=element('span',null,'paint-hint');
  // Pair each gesture with its action, even on a single short line.
  for (const [label,gesture] of [
    ['Aperçu','M3 5h18M6 2 3 5l3 3M18 2l3 3-3 3'],
    ['Choisir','M10 2v2M4 5l2 2M16 5l-2 2M2 11h2M18 11h-2']
  ]) {
    const action=element('span');
    action.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="${gesture}"/>
      <path d="M8 22l-4-6a1.6 1.6 0 0 1 2.5-2l2 2V10a1.6 1.6 0 0 1 3.2 0v3l5 1a3 3 0 0 1 2.3 3.6L18 22Z"/>
    </svg>`;
    action.append(label);
    hint.append(action);
  }
  choices.append(caption,tray,hint);
  slidePaint(tray);
  const shop=element('div',null,'paint-shop');
  shop.append(stage,choices);
  panel.replaceChildren(heading,shop);
  panel.scrollTop=0;
  const badge=element('span','Aperçu','paint-preview');
  badge.hidden=true;
  stage.append(badge);
  let turn, fallback, color, cursor, hover, saved=profile[driver.id] ?? 0;
  // Preview on the same turntable, even while the model is loading.
  // Only activation changes the tick, the garage and the saved profile.
  function preview(next) {
    badge.hidden=next===saved;
    if (next===color) return;
    color=next;
    selected.textContent=colors.find(c=>c.color===color).name;
    if (fallback) enamelCar(fallback,driver,kit,color,seat);
    turn?.(0);
  }
  function pointTo(chip) {
    hover=null;
    cursor=chip;
    for (const choice of tray.children) choice.tabIndex=choice===chip ? 0 : -1;
    preview(Number(chip.value));
  }
  function showChoice() {
    for (const choice of tray.children) {
      const checked=Number(choice.value)===saved;
      choice.setAttribute('aria-pressed',String(checked));
      if (checked) pointTo(choice);
    }
    cursor.focus({preventScroll:true});
  }
  for(const item of colors) {
    const swatch=button('',()=>{
      saved=item.color;
      if (saved) profile[driver.id]=saved;
      else delete profile[driver.id];
      try { localStorage.setItem('turbo-ui-paint-'+index,JSON.stringify(profile)); } catch {}
      showChoice();
      changed();
    },'paint-chip');
    swatch.value=item.color;
    swatch.setAttribute('aria-label',item.name);
    swatch.title=item.name;
    swatch.style.setProperty('--swatch',chip(item.color || driver.factoryPaint));
    const miniature=paintCanvas(3);
    if (enamelCar(miniature,driver,kit,item.color,seat)) swatch.append(miniature);
    // WebKit can dispatch a zero-distance move when the dialog opens
    // or scrolls under a stationary mouse.
    swatch.onpointermove=event=>{
      if (event.pointerType!=='mouse' || !(event.movementX || event.movementY)) return;
      const focus=document.activeElement;
      if (focus===swatch) return;
      // While hovering, Enter and A act on the displayed finish even if
      // a turn button had focus. Keep the original tab stop for mouse exit.
      const previous=hover ?? {focus,cursor};
      if (shop.contains(focus) || focus===document.body) swatch.focus({preventScroll:true});
      else preview(item.color);
      hover=previous;
    };
    tray.append(swatch);
  }
  showChoice();
  // Rotation can move the focused chip below a short dialog. The
  // palette survives a failed model request, so observe until close.
  const reveal=()=>tray.querySelector(':focus')?.scrollIntoView({block:'nearest',inline:'nearest'});
  reveal();
  const resize=new ResizeObserver(reveal);
  resize.observe(panel);
  panel.addEventListener('close',()=>resize.disconnect(),{once:true});
  tray.addEventListener('focusin',event=>pointTo(event.target));
  // The turntable and palette share the same unconfirmed paint.
  shop.addEventListener('focusout',event=>{
    if (!tray.contains(event.relatedTarget)) hover=null;
    if (!shop.contains(event.relatedTarget)) preview(saved);
  });
  tray.onpointerleave=event=>{
    if (event.pointerType!=='mouse' || !hover) return;
    const previous=hover;
    hover=null;
    if (!tray.contains(document.activeElement)) return preview(saved);
    pointTo(previous.cursor);
    const target=shop.contains(previous.focus) ? previous.focus : cursor;
    target.focus({preventScroll:true});
  };
  tray.onkeydown=event=>{
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target=toolbarTarget(event.target,event.key);
    if (!target) return;
    event.preventDefault();
    hover=null; // Home or End may already be focused.
    target.focus();
  };
  const request=new AbortController();
  const {signal}=request;
  function failed() {
    if (signal.aborted) return;
    request.abort();
    turn=null;
    fallback=paintCanvas(12);
    fallback.className='paint-fallback';
    enamelCar(fallback,driver,kit,color,seat);
    stage.prepend(fallback);
    status.textContent='Vue 3D indisponible';
  }
  const timeout=setTimeout(failed,12000);
  signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
  showroom(driver.id,kit,signal,{factoryPaint:driver.factoryPaint,color,editable:true}).then(draw=>{
    if (signal.aborted) return;
    clearTimeout(timeout);
    const bodywork=element('span',kit==='raid'?'Raid':kit==='sprint'?'Sprint':'Série');
    turn=displayModel(stage,crewDescription(driver),(angle,width)=>draw(angle,width,color),signal,failed,
      {status,bodywork,pose:{angle:0},afterTurn:()=>{hover=null;}});
  }).catch(failed);
  return request;
}

export function vehicleKits(catalog,showroom) {
  const lines=[
    ['classic','Série','Carrosserie d’origine'],
    ['raid','Raid','Termine une spéciale ou gagne 3 étoiles.'],
    ['sprint','Sprint','Termine la saison ou gagne 9 étoiles.']
  ];
  const picks=['classic','classic'];
  const colors=catalog.paints ?? [];
  const finishes=[{},{}];
  for (const [owner,profile] of finishes.entries()) {
    try {
      const saved=JSON.parse(localStorage.getItem('turbo-ui-paint-'+owner));
      for (const driver of catalog.drivers) {
        const color=saved?.[driver.id];
        if (color && colors.some(c=>c.color===color)) profile[driver.id]=color;
      }
    } catch { /* Missing or corrupt paint choices leave the factory finish. */ }
  }
  const paints=owner=>owner===2 ? [] : [finishes[owner],finishes[1-owner]];
  function markPaint(driver,seat,profile,kit,duel) {
    const preview=byId('crew-'+seat);
    const color=profile?.[driver.id];
    showCrew(byId(seat===2?'second-image':'vehicle-image'),driver,kit,color,duel ? seat : null);
    if (color) {
      preview.dataset.paint=colors.find(item=>item.color===color).name;
      preview.title=preview.dataset.paint;
      preview.style.setProperty('--swatch',chip(color));
    } else {
      delete preview.dataset.paint;
      preview.removeAttribute('title');
      preview.style.removeProperty('--swatch');
    }
    describePreview(driver,seat);
  }
  let preview;
  try { for(let i=0;i<2;i++) picks[i]=localStorage.getItem('turbo-ui-kit-'+i) || 'classic'; } catch {}
  const panel=element('dialog',null,'workshop');
  function stopPreview() {
    preview?.abort();
    preview=null;
  }
  panel.addEventListener('close',()=>{ if (!panel.open) stopPreview(); });
  panel.setAttribute('aria-labelledby','workshop-title');
  panel.setAttribute('closedby','any');
  document.body.append(panel);
  const chosen=(owner,p)=>unlocks(p)[picks[owner]]===true?picks[owner]:'classic';
  function update(owner,p,d,second) {
    const selected=chosen(owner,p);
    const [firstPaint,secondPaint]=paints(owner);
    markPaint(d,1,firstPaint,selected,!!second);
    if (second) markPaint(second,2,secondPaint,'classic',true);
    const trigger=byId('workshop');
    trigger.dataset.kit=selected;
    byId('workshop-kit').textContent=selected==='classic'?'Atelier':lines.find(([id])=>id===selected)[1];
    // Include the visible kit name for voice control. Keep the workshop
    // name and the kit in separate nodes for live language changes.
    if (selected==='classic') trigger.removeAttribute('aria-labelledby');
    else trigger.setAttribute('aria-labelledby','workshop-kit workshop');
    // A save in another tab can change both availability and the effective
    // kit. Keep the buttons, focus and loaded pictures, and bind activation
    // to this snapshot. An open paint trial owns its turntable until close.
    function refreshChoices() {
      const picture=panel.querySelector('.kit-hero img');
      if (!picture) return;
      showCrew(picture,d,selected,firstPaint?.[d.id],second ? 1 : null);
      const toy=panel.querySelector('.paint-actions canvas');
      if (toy) enamelCar(toy,d,selected,firstPaint?.[d.id],second ? 1 : null);
      const available=unlocks(p);
      for (const [id,,rule] of lines) {
        const control=panel.querySelector('[data-kit="'+id+'"]');
        const open=available[id];
        const detail=id==='raid'?'Orange mandarine · phares de rallye':id==='sprint'?'Bleu cobalt · aileron de piste':rule;
        if (!open || owner===2) control.setAttribute('aria-disabled','true');
        else control.removeAttribute('aria-disabled');
        control.setAttribute('aria-pressed',String(selected===id));
        if (!open && id!=='classic') control.setAttribute('aria-description',detail);
        else control.removeAttribute('aria-description');
        control.querySelector('small').textContent=open?detail:rule;
        control.querySelector('b').textContent=!open?'Verrouillé':selected===id?'Équipé':'Équiper';
        control.onclick=()=>{
          if (!open || owner===2) return;
          picks[owner]=id;
          try { localStorage.setItem('turbo-ui-kit-'+owner,id); } catch {}
          panel.close();
          update(owner,p,d,second);
        };
      }
    }
    if (panel.open) refreshChoices();
    trigger.onclick=()=>{
      stopPreview();
      const heading=element('div',null,'gp-heading');
      const title=element('h2','Atelier des bolides');title.id='workshop-title';
      heading.append(title,button('Fermer',()=>panel.close()));
      const hero=element('div',null,'kit-hero');
      const picture=element('img');
      const bio=element('div');
      bio.append(element('strong',crewName(d)),element('b',d.vehicleName),element('p',d.title),element('p',d.quote));
      hero.append(picture,bio);
      const note=owner===2?'Choisis un profil pour débloquer les carrosseries.':
        'Les performances restent identiques.';
      panel.replaceChildren(heading,hero,element('p',note));
      // One baked strip per crew, requested only when the workshop opens.
      // The race canvas stays in place, including for locked previews.
      const strip=gameAssetURL('./art/kits/'+d.id+'.webp');
      for(const [id,label] of lines) {
        // Locked cards stay in keyboard and controller reading order.
        const control=button('',null,'kit-choice');
        control.dataset.kit=id;
        const swatch=element('i');
        const view=element('img');
        view.alt='';
        view.onerror=()=>{
          if (!view.isConnected) return;
          // Keep locked kits comparable offline, with the current paint.
          const toy=paintCanvas(3);
          if (enamelCar(toy,d,id,firstPaint?.[d.id],second ? 1 : null)) view.replaceWith(toy);
          else view.remove();
        };
        view.src=strip;
        swatch.append(view);
        control.append(swatch,element('strong',label),element('small'),element('b'));
        panel.append(control);
      }
      if (owner!==2 && colors.length) {
        const shops=element('div',null,'paint-actions');
        for (const [slot,driver] of (second ? [d,second] : [d]).entries()) {
          const seat=second ? slot+1 : null;
          const index=slot ? 1-owner : owner;
          const profile=finishes[index], kit=()=>slot ? 'classic' : trigger.dataset.kit;
          const color=profile[driver.id] ?? 0;
          const go=button('',()=>{
            preview=paintShop(panel,showroom,colors,{
              driver,kit:kit(),profile,index,seat,
              changed:()=>markPaint(driver,slot+1,profile,kit(),!!second),
              close:()=>{stopPreview();panel.close();}
            });
          });
          const miniature=paintCanvas(4);
          if (slot) enamelCar(miniature,driver,kit(),color,seat);
          const label=element('span',paintLabel(seat));
          label.append(element('small',colors.find(item=>item.color===color).name));
          go.append(miniature,label);
          go.setAttribute('aria-description',crewDescription(driver));
          go.style.setProperty('--swatch',chip(color || driver.factoryPaint));
          shops.append(go);
        }
        panel.append(shops);
      }
      refreshChoices();
      panel.showModal();
    };
  }
  return {chosen,update,paints};
}

export function awardNotices(previous,p,content) {
  const now=achievements(p);
  const fresh=now.filter(([,got],i)=>got&&!previous[i][1]);
  if(fresh.length)content.push(element('p','Succès · '+fresh.map(([label])=>label).join(' · '),'award'));
  const unlocked=[];
  if(!previous[1][1]&&!previous[5][1] && (now[1][1]||now[5][1])) unlocked.push('Raid');
  if(!previous[2][1]&&!previous[6][1] && (now[2][1]||now[6][1])) unlocked.push('Sprint');
  if(unlocked.length) content.push(element('p','Nouvelle carrosserie · '+unlocked.join(' + '),'award'));
}
