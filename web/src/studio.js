import {gameAssetURL} from './asset-url.js';
import {toolbarTarget} from './pad-menu.js';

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

function renderRatings(container,driver) {
  const {speed,grip}=garageRatings(driver);
  container.replaceChildren();
  for (const [label,score] of [['Vitesse',speed],['Tenue',grip]]) {
    const item=element('span',label+' ');
    item.append(element('b',score+'/100'));
    container.append(item);
  }
}

function showCrew(image,driver) {
  image.alt=crewDescription(driver);
  image.src=crewArtwork(driver.id);
}

export function driverPortrait(driver, select, full=false) {
  const pick=button('',select,'crew-pick');
  pick.dataset.id=driver.id;
  pick.setAttribute('aria-label',full?crewDescription(driver):driver.name);
  const detail=full?'':driver.vehicleName+(driver.id==='malia'?' · Pampy':'')+' · ';
  pick.dataset.details=detail+describeRatings(driver);
  pick.setAttribute('aria-description',pick.dataset.details);
  pick.title=crewDescription(driver);
  const portrait=element('img');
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
    const {numbers,description}=garageSeats(id,driver,secondDriver,pick.dataset.details);
    const previous=pick.querySelector('.crew-seats');
    if (!numbers.length && !previous) continue;
    previous?.remove();
    pick.setAttribute('aria-description',description);
    if (!numbers.length) continue;
    const badges=element('span',null,'crew-seats');
    badges.setAttribute('aria-hidden','true');
    for (const seat of numbers) badges.append(element('span','J'+seat,'seat-'+seat));
    pick.append(badges);
  }
}

export function previewDriver(driver,seat=1) {
  showCrew(byId(seat===2?'second-image':'vehicle-image'),driver);
  const description=crewDescription(driver)+' · '+describeRatings(driver);
  byId('crew-'+seat).setAttribute('aria-description',description);
  if (seat===2) {
    byId('second-vehicle-name').textContent=driver.vehicleName;
    renderRatings(byId('second-ratings'),driver);
    byId('second-driver').setAttribute('aria-description',description);
    return;
  }
  for (const [id,score] of Object.entries(garageRatings(driver))) {
    const meter=byId(id);
    meter.value=score;
    meter.setAttribute('aria-valuetext',score+' sur 100');
    meter.nextElementSibling.textContent=score;
  }
  byId('garage').style.setProperty('--pilot-color',driver.color);
}

// As in ShowcaseRotation, the camera starts 48° to the right of +X.
const views=[
  "Vue de face", "Trois quarts avant droit",
  "Profil droit", "Trois quarts arrière droit",
  "Vue de dos", "Trois quarts arrière gauche",
  "Profil gauche", "Trois quarts avant gauche"
];
export function showroomSide(degrees) {
  const bearing=(degrees%360+360+48)%360;
  return views[Math.round(bearing/45)%8];
}

// Only the stopped race can lend out this canvas. Return it synchronously on
// every exit, even if a GLB is still loading when the player starts a race.
function displayModel(stage, label, draw, signal, onError, {status,bodywork,pose}) {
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
  let frame, drag;
  function paint() {
    frame=0;
    try {
      const {angle}=pose;
      draw(angle,stage.clientWidth);
      canvas.dataset.angle=String(angle);
      const value=Math.round(angle)%360+'°';
      if (value!==degrees.textContent) {
        degrees.textContent=value;
        const view=showroomSide(Math.round(angle));
        side.textContent=view+' · ';
        canvas.setAttribute('aria-description',view+' · '+value);
        home.setAttribute('aria-description',home.textContent);
      }
    } catch { onError(); }
  }
  function rotate(value) {
    pose.angle=(value%360+360)%360;
    if (!frame) frame=requestAnimationFrame(paint);
  }
  const step=delta=>rotate(pose.angle+delta);
  // Keep the shortcuts available after activating the 3D toggle or choosing
  // a different driver. Never consume modified browser or VoiceOver commands.
  stage.closest('.crew-gallery').addEventListener('keydown',event=>{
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
    for (const name of ['driver','kit','angle']) delete canvas.dataset[name];
    parent.insertBefore(canvas,sibling);
  },{once:true});
  paint();
  return step;
}

// Keep the same selection and saved preference in the garage and in the gallery.
export function crewGallery(drivers,selected,choose,showroom,kit,lineup) {
  const gallery=element('div',null,'crew-gallery');
  const stage=element('div',null,'crew-stage');
  const image=element('img',null,'crew-photo');
  image.width=1024;image.height=768;
  const caption=element('div',null,'crew-caption');
  caption.setAttribute('aria-live','polite');
  const row=element('div',null,'drivers');
  const status=element('span',null,'crew-status');
  status.setAttribute('role','status');
  status.setAttribute('aria-atomic','true');
  const bodywork=element('span',kit==='raid'?'Raid':kit==='sprint'?'Sprint':'Série');
  // Carry only the exact turntable angle across swaps, never the renderer
  // or an old request. A new 3D visit (including J2) starts from rest.
  const pose={angle:0};
  let current, request, turn;
  const toggle=button('',()=>request ? stop() : preview(),'crew-toggle');
  const left=button('',()=>turn(-45),'crew-left');
  const right=button('',()=>turn(45),'crew-right');
  for (const control of [left,right]) {
    control.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3v7h-7M21 10a9 9 0 1 0-.7 6"/></svg>';
  }
  left.setAttribute('aria-label','Tourner le bolide à gauche');
  right.setAttribute('aria-label','Tourner le bolide à droite');
  function stop() {
    request?.abort();
    request=turn=null;
    image.hidden=false;
    left.hidden=right.hidden=true;
    toggle.textContent='Voir en 3D';
    toggle.setAttribute('aria-label',toggle.textContent);
    status.textContent='';
  }
  async function preview() {
    if (!request) pose.angle=0;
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
      const draw=await showroom(current.id,kit,signal);
      if (signal.aborted) return;
      clearTimeout(timeout);
      turn=displayModel(stage,crewDescription(current),draw,signal,failed,{status,bodywork,pose});
      if (signal.aborted) return;
      Object.assign(byId('screen').dataset,{driver:current.id,kit});
      image.hidden=true;
      left.hidden=right.hidden=false;
    } catch { failed(); }
  }
  function render(driver) {
    current=driver;
    showCrew(image,driver);
    const ratings=element('div',null,'crew-ratings');
    renderRatings(ratings,driver);
    caption.replaceChildren(element('strong',crewName(driver)),element('span',driver.vehicleName),ratings);
    markDrivers(row,driver.id,lineup());
    if (request) void preview();
    else stop();
  }
  for (const driver of drivers) {
    row.append(driverPortrait(driver,()=>{ choose(driver.id); render(driver); },true));
  }
  row.addEventListener('keydown',event=>{
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Horizontal arrows and Home still rotate the car after picking a
    // driver in 3D. Up and Down can always move between portrait rows.
    if (request && event.key!=='ArrowUp' && event.key!=='ArrowDown') return;
    const next=toolbarTarget(event.target,event.key);
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
  render(drivers.find(driver=>driver.id===selected));
  const content=element('div',null,'crew-content');
  // The keyboard and gamepad follow DOM order across the three controls.
  stage.append(image,left,status,right);
  content.append(stage,caption,row);
  gallery.append(toggle,content);
  return {gallery,stop,toggle};
}

export const circuitArtwork = id => gameAssetURL('./art/'+id+'.webp');

export function previewCircuit(course,description) {
  byId('track-name').textContent = course.name;
  byId('track-place').textContent = course.subtitle;
  byId('track-name').parentElement.querySelector('.stage-laps')?.remove();
  if (course.title) byId('track-name').after(element('span',course.laps+' tours','stage-laps'));
  const image = byId('track-image');
  image.alt = description;
  image.src = circuitArtwork(course.id);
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
export function honours(player) {
  const list=achievements(player);
  const group=element('details',null,'honours');
  const summary=element('summary','Succès · '+list.filter(([,got])=>got).length+' / '+list.length);
  summary.id='honours-title';
  const grid=element('ul');
  grid.tabIndex=0;
  // Keep the list semantics in Safari when the stars replace the bullets.
  grid.setAttribute('role','list');
  grid.setAttribute('aria-labelledby',summary.id);
  for(const [label,got] of list) {
    const row=element('li',null,got?'unlocked':'');
    const award=element('span',got?'★':'☆');
    award.setAttribute('role','img');
    award.setAttribute('aria-label',got?'Obtenu':'À gagner');
    row.append(award,label); grid.append(row);
  }
  group.append(summary,grid);
  return group;
}
export function vehicleKits() {
  const lines=[
    ['classic','Série','Carrosserie d’origine'],
    ['raid','Raid','Termine une spéciale ou gagne 3 étoiles.'],
    ['sprint','Sprint','Termine la saison ou gagne 9 étoiles.']
  ];
  const picks=['classic','classic'];
  try { for(let i=0;i<2;i++) picks[i]=localStorage.getItem('turbo-ui-kit-'+i) || 'classic'; } catch {}
  const panel=element('dialog',null,'workshop');
  panel.setAttribute('aria-labelledby','workshop-title');
  panel.setAttribute('closedby','any');
  document.body.append(panel);
  const chosen=(owner,p)=>unlocks(p)[picks[owner]]===true?picks[owner]:'classic';
  function update(owner,p,d) {
    const selected=chosen(owner,p);
    const trigger=byId('workshop');
    trigger.dataset.kit=selected;
    byId('workshop-kit').textContent=selected==='classic'?'Atelier':lines.find(([id])=>id===selected)[1];
    // Include the visible kit name for voice control. Keep the workshop
    // name and the kit in separate nodes for live language changes.
    if (selected==='classic') trigger.removeAttribute('aria-labelledby');
    else trigger.setAttribute('aria-labelledby','workshop-kit workshop');
    trigger.onclick=()=>{
      const heading=element('div',null,'gp-heading');
      const title=element('h2','Atelier des bolides');title.id='workshop-title';
      heading.append(title,button('Fermer',()=>panel.close()));
      const hero=element('div',null,'kit-hero');
      const picture=element('img'); showCrew(picture,d);
      const bio=element('div');
      bio.append(element('strong',crewName(d)),element('b',d.vehicleName),element('p',d.title),element('p',d.quote));
      hero.append(picture,bio);
      const note=owner===2?'Choisis un profil pour débloquer les carrosseries.':
        'Personnalise le bolide de J1. Les performances restent identiques.';
      panel.replaceChildren(heading,hero,element('p',note));
      // One baked strip per crew, requested only when the workshop opens.
      // The race canvas stays in place, including for locked previews.
      const strip=gameAssetURL('./art/kits/'+d.id+'.webp');
      for(const [id,label,rule] of lines) {
        const open=unlocks(p)[id];
        const control=button('',()=>{
          if(!open || owner===2) return;
          picks[owner]=id;
          try { localStorage.setItem('turbo-ui-kit-'+owner,id); } catch {}
          update(owner,p,d);
          panel.close();
        },'kit-choice');
        control.dataset.kit=id;
        // Locked cards contain the unlock goals. Keep them in the keyboard
        // and controller reading order, with activation guarded above.
        if (!open || owner===2) control.setAttribute('aria-disabled','true');
        control.setAttribute('aria-pressed',String(selected===id));
        const detail=id==='raid'?'Orange mandarine · phares de rallye':id==='sprint'?'Bleu cobalt · aileron de piste':rule;
        if (!open && id!=='classic') control.setAttribute('aria-description',detail);
        const swatch=element('i');
        const view=element('img');
        view.alt='';
        view.onerror=()=>view.remove();
        view.src=strip;
        swatch.append(view);
        control.append(swatch,element('strong',label),element('small',open?detail:rule),
          element('b',!open?'Verrouillé':selected===id?'Équipé':'Équiper'));
        panel.append(control);
      }
      panel.showModal();
    };
  }
  return {chosen,update};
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
