import {gameAssetURL} from './asset-url.js';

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

export function showCrew(image,driver) {
  image.alt=crewDescription(driver);
  image.src=crewArtwork(driver.id);
}

export function driverPortrait(driver, select) {
  const pick=button('',select,'crew-pick');
  pick.dataset.id=driver.id;
  pick.setAttribute('aria-label',driver.name);
  pick.title=driver.name;
  const portrait=element('img');
  portrait.src='./art/'+driver.id+'.webp';
  portrait.alt='';
  pick.append(portrait);
  return pick;
}

export function previewDriver(driver) {
  showCrew(byId('vehicle-image'),driver);
  byId('speed').value=driver.speed;
  byId('grip').value=driver.grip;
  byId('garage').style.setProperty('--pilot-color',driver.color);
}

// Keep the same selection and saved preference in the garage and in the gallery.
export function crewGallery(drivers,selected,choose) {
  const gallery=element('div',null,'crew-gallery');
  const image=element('img',null,'crew-photo');
  image.width=1024;image.height=768;
  const caption=element('div',null,'crew-caption');
  caption.setAttribute('aria-live','polite');
  const row=element('div',null,'drivers');
  function render(driver) {
    showCrew(image,driver);
    caption.replaceChildren(element('strong',crewName(driver)),element('span',driver.vehicleName));
    for (const item of row.children) item.setAttribute('aria-pressed',String(item.dataset.id===driver.id));
  }
  for (const driver of drivers) {
    const pick=driverPortrait(driver,()=>{ choose(driver.id); render(driver); });
    pick.setAttribute('aria-label',crewDescription(driver));
    row.append(pick);
  }
  render(drivers.find(driver=>driver.id===selected));
  gallery.append(image,caption,row);
  return gallery;
}

export const circuitArtwork = id => gameAssetURL('./art/'+id+'.webp');

export function previewCircuit(course,description) {
  byId('stage-number').textContent = course.title ? 'Épreuve spéciale' : 'Circuit';
  byId('track-name').textContent = course.name;
  byId('track-place').textContent = course.subtitle;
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
  group.append(element('summary','Succès · '+list.filter(([,got])=>got).length+' / '+list.length));
  const grid=element('ul');
  for(const [label,got] of list) {
    const row=element('li',null,got?'unlocked':'');
    const award=element('span',got?'★':'☆');
    award.setAttribute('aria-label',got?'Obtenu':'À gagner');
    row.append(award,label); grid.append(row);
  }
  group.append(grid);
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
    trigger.querySelector('span').textContent=selected==='classic'?'Atelier':lines.find(([id])=>id===selected)[1];
    trigger.onclick=()=>{
      const heading=element('div',null,'gp-heading');
      const title=element('h2','Atelier des bolides');title.id='workshop-title';
      heading.append(title,button('Fermer',()=>panel.close()));
      const hero=element('div',null,'kit-hero');
      const picture=element('img'); showCrew(picture,d);
      const bio=element('div');
      bio.append(element('strong',d.name),element('p',d.title),element('p',d.quote));
      hero.append(picture,bio);
      panel.replaceChildren(heading,hero,element('p','Personnalise le bolide de J1. Les performances restent identiques.'));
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
        control.disabled=!open;
        control.setAttribute('aria-pressed',String(selected===id));
        const text=element('span');
        const detail=id==='raid'?'Orange mandarine · phares de rallye':id==='sprint'?'Bleu cobalt · aileron de piste':rule;
        text.append(element('strong',label),element('small',open?detail:rule));
        control.append(element('i'),text,element('b',!open?'Verrouillé':selected===id?'Équipé':'Équiper'));
        panel.append(control);
      }
      if(owner===2) panel.append(element('p','Choisis un profil pour débloquer les carrosseries.'));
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
