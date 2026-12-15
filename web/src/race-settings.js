import './race-settings.css';

// Keep the existing master sound switch independent of the two mix levels.
const key = 'turbo-ui-race-settings';
const defaults = {music:100, effects:100, night:false, haptics:false, calm:false, gates:true, leftHanded:false};
export const preferences = {...defaults};
try {
  const saved = JSON.parse(localStorage.getItem(key));
  for (const [name, value] of Object.entries(defaults)) {
    const v = saved?.[name];
    if (typeof value === 'boolean' ? typeof v === 'boolean' : Number.isInteger(v) && v >= 0 && v <= 100) {
      preferences[name] = v;
    }
  }
} catch { /* The same controls work for a session without persistent storage. */ }

function applyMotion() { globalThis.document?.body?.classList?.toggle('calm',preferences.calm); }
applyMotion();

export function raceSettings() {
  const root = document.createElement('details');
  root.className = 'race-settings';
  const heading = document.createElement('summary');
  heading.textContent = 'Son et confort';
  const grid = document.createElement('div');
  root.append(heading, grid);
  for (const [name,title] of Object.entries({
    music:'Musique', effects:'Effets et moteurs', night:'Mode nuit · pics sonores réduits',
    haptics:'Vibrations sur manette compatible', calm:'Réduire les animations', gates:'Repères de porte en vue pilote',
    leftHanded:'Solo · direction à droite'
  })) {
    const label = document.createElement('label');
    const control = document.createElement('input');
    control.dataset.setting = name;
    control.setAttribute('aria-label',title);
    const level = typeof defaults[name] === 'number';
    const value = document.createElement('span');
    if (level) {
      control.type = 'range'; control.min = '0'; control.max = '100'; control.step = '5';
      label.className = 'mix-level';
      label.append(title,control,value);
    } else {
      control.type = 'checkbox';
      label.append(control,title);
    }
    function sync() {
      if (level) {
        control.value = String(preferences[name]);
        value.textContent = preferences[name] + ' %';
        control.setAttribute('aria-valuetext',value.textContent);
      } else control.checked = preferences[name];
    }
    sync();
    root.addEventListener('toggle',sync);
    control.addEventListener('input',()=>{
      preferences[name] = level ? control.valueAsNumber : control.checked;
      sync();
      if(name==='calm') applyMotion();
      try { localStorage.setItem(key,JSON.stringify(preferences)); } catch {}
    });
    grid.append(label);
  }
  return root;
}
