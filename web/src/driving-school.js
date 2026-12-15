import {bindings} from './controls.js';
import {tr} from './i18n.js';

const settingsKey='turbo-ui-driving-v1';
const defaults={...bindings};
const actions=['left','right','brake','boost','p2-left','p2-right','p2-brake','p2-boost'];
const primaries=['ArrowLeft','ArrowRight','ShiftLeft','Space','KeyJ','KeyL','KeyM','KeyN'];
const names=['Gauche','Droite','Frein','Turbo'];
const usable=code=>/^(Key[A-Z]|Digit[0-9]|Space|ShiftLeft|ShiftRight|Arrow(Left|Right|Up|Down)|Semicolon)$/.test(code)
  && !['KeyP','KeyC'].includes(code);
// Keep the French source for in-place language switches, including when
// the player edited a shortcut while the garage was in English.
const label=code=>({ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',ShiftLeft:'Maj gauche',ShiftRight:'Maj droite',Space:'Espace',Semicolon:'M / ;'})[code]??code.replace(/^(Key|Digit)/,'');
const defaultsForPads=()=>[{swap:false,gain:1},{swap:false,gain:1}];
let pads=defaultsForPads(), shortcuts=[...primaries];
try {
  const values=JSON.parse(localStorage.getItem(settingsKey));
  if(values?.shortcuts?.length===8 && Array.isArray(values.shortcuts) && values.shortcuts.every(usable) && new Set(values.shortcuts).size===8)
    shortcuts=values.shortcuts;
  for (const [i,pad] of pads.entries()) {
    pad.swap=values?.pads?.[i]?.swap===true;
    if ([.65,.85,1,1.25,1.5].includes(values?.pads?.[i]?.gain))pad.gain=values.pads[i].gain;
  }
} catch {}
function apply() {
  for(const key of Object.keys(bindings)) delete bindings[key];
  for(const [key,name] of Object.entries(defaults)) {
    if(!primaries.includes(key) && shortcuts[actions.indexOf(name)]===primaries[actions.indexOf(name)]) bindings[key]=name;
  }
  shortcuts.forEach((code,i)=>{bindings[code]=actions[i];});
}
apply();
function save() {
  apply();
  try { localStorage.setItem(settingsKey,JSON.stringify({shortcuts,pads})); } catch {}
}
export {pads as padSettings};
export function controlSummary(i) {
  return shortcuts.slice(i*4,i*4+4).map(label).join(' · ');
}

function padButtons(i) {
  return pads[i].swap ? ['✕/A','○/B'] : ['○/B','✕/A'];
}
export function padSummary(i) {
  const [brake,boost]=padButtons(i);
  return 'Frein '+brake+' · Turbo '+boost;
}

// Moving a key can swap both players' bindings. Keep the same table and
// headings so a reader can follow the change without losing its position.
export function updateControlGuide(table) {
  const rows=table.tBodies[0].rows;
  for(const seat of [0,1]) {
    const buttons=padButtons(seat);
    for(let i=0;i<4;i++) {
      rows[i].cells[seat+1].textContent=label(shortcuts[seat*4+i]);
      if(i>=2)rows[i].cells[seat+3].textContent=buttons[i-2];
    }
  }
}

export function controlsPanel(onChange) {
  const box=document.createElement('details');
  box.className='bindings';
  const heading=document.createElement('summary');
  heading.textContent='Personnaliser les commandes';
  const note=document.createElement('p');
  const instructions='Sélectionne une touche puis appuie sur la nouvelle. Échap annule. Les touches C et P sont réservées.';
  note.textContent=instructions;
  note.setAttribute('role','status');
  box.append(heading,note);
  let listening, pendingShift;
  const keys=[];
  function refresh() {
    keys.forEach((b,i)=>{
      b.textContent=label(shortcuts[i]);b.setAttribute('aria-pressed','false');
      b.setAttribute('aria-label','J'+(i<4?1:2)+' · '+names[i%4]+' · '+b.textContent);
    });
    listening=pendingShift=null;
  }
  function announce(button,message) {
    note.textContent=message;
    // Text wrapping can move the focused key outside a short dialog.
    if(document.activeElement===button)button.scrollIntoView({block:'nearest'});
  }
  function cancel(button) {
    if(listening!==button)return;
    refresh();
    announce(button,instructions);
  }
  for(const [i,pad] of pads.entries()) {
    const group=document.createElement('fieldset');
    const title=document.createElement('legend');title.textContent='J'+(i+1);
    const grid=document.createElement('div');grid.className='key-grid';
    for (const name of names) {
      const index=keys.length;
      const wrap=document.createElement('div');wrap.append(name);
      const b=document.createElement('button');b.type='button';
      function assign(code) {
        const other=shortcuts.indexOf(code);
        if(other>=0)shortcuts[other]=shortcuts[index];
        shortcuts[index]=code;save();refresh();onChange();
        announce(b,other>=0 && other!==index?'Touches interverties.':'Commande modifiée.');
      }
      b.onclick=()=>{
        if(listening===b)return cancel(b);
        b.focus();
        listening=b;b.setAttribute('aria-pressed','true');b.textContent='…';
        announce(b,'Appuie sur la nouvelle touche. Échap ou ○/B pour annuler.');
      };
      b.onblur=()=>cancel(b);
      b.onkeydown=event=>{
        if(listening!==b)return;
        if(event.key==='Tab')return cancel(b);
        event.preventDefault();event.stopPropagation();
        if(event.repeat)return;
        const code=event.code;
        pendingShift=null;
        if(event.key==='Escape')return cancel(b);
        if(!usable(code)||event.ctrlKey||event.metaKey||event.altKey) {
          announce(b,'Touche indisponible. Choisis une lettre, un chiffre, une flèche, Maj ou Espace.');return;
        }
        // Shift is itself a valid shortcut. Wait for release so Shift+Tab
        // can move backwards without changing either player's bindings.
        if(event.key==='Shift')pendingShift=code;
        else assign(code);
      };
      b.onkeyup=event=>{
        if(listening===b && pendingShift===event.code)assign(event.code);
      };
      keys.push(b);wrap.append(b);grid.append(wrap);
    }
    const reverse=document.createElement('label');
    const input=document.createElement('input');input.type='checkbox';input.checked=pad.swap;
    input.setAttribute('aria-description',padSummary(i));
    input.onchange=()=>{
      pad.swap=input.checked;save();
      input.setAttribute('aria-description',padSummary(i));
      onChange();
    };
    reverse.append(input,'Inverser frein et turbo sur la manette');
    const sensitivity=document.createElement('label');
    const choice=document.createElement('select');
    for (const val of [.65,.85,1,1.25,1.5]) choice.add(new Option(Math.round(val*100)+' %',String(val)));
    choice.value=String(pad.gain);
    choice.onchange=()=>{pad.gain=Number(choice.value);save();};
    sensitivity.append('Sensibilité du stick',choice);
    group.append(title,grid,reverse,sensitivity);box.append(group);
  }
  const reset=document.createElement('button');reset.type='button';reset.className='gp-button';
  reset.textContent='Rétablir les commandes';
  reset.onclick=()=>{
    shortcuts=[...primaries];pads=defaultsForPads();save();onChange();
    const next=controlsPanel(onChange);next.open=true;box.replaceWith(next);next.querySelector('summary').focus();
  };
  refresh();box.append(reset);
  return box;
}

// Drive the normal first chapter. Each cue advances only after the actual
// control, gate or event is observed, independent of the frame cadence.
export function drivingSchool() {
  const coach=document.getElementById('coach');
  let active=false,done=new Set(),last='',until=0;
  function reset(on=false) {
    active=on;done=new Set();last='';coach.hidden=true;until=0;
    document.getElementById('race').classList.toggle('training',on);
  }
  function drive(input,s) {
    if(!active||s?.phase!=='racing')return;
    if(Math.abs(input.steering)>.25)done.add(0);
    if(input.brake && s.racers[0].speed>1)done.add(1);
  }
  function update(s) {
    if(!active)return;
    if(s.phase!=='racing'){coach.hidden=true;return;}
    const r=s.racers[0];
    if(r.boosting || (r.events & 1))done.add(2);
    if(r.gates || r.laps)done.add(3);
    const prompts=['Tourne pour suivre les flèches.','Freine brièvement dans le virage.','Redresse le bolide et déclenche le turbo.','Passe la porte 1 dans le sens des flèches.'];
    const index=prompts.findIndex((_,i)=>!done.has(i));
    if(index<0 && !until)until=s.roundTime+4;
    if(until && s.roundTime>until){reset();return;}
    const line=index<0?'Bravo ! Continue pour gagner tes étoiles.':prompts[index];
    if(last===line)return;
    last=line;coach.hidden=false;
    coach.textContent='Lola   '+Math.min(done.size+1,4)+'/4   ·   '+tr(line);
  }
  return {reset,drive,update};
}
