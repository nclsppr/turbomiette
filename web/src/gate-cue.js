import {tr} from './i18n.js';

// A missed gate is still owed until Core registers a forward crossing.
// The return flag changes the instruction, never the lap or checkpoint count.
export function gateStep(car) {
  if (car.finished || car.eliminated) return 'done';
  if (car.falling || car.recovery > 0) return 'fall';
  if (car.rescueMark) return 'land';
  if (!car.nextGate || !car.missedCheckpoint) return 'route';
  return car.returningToGate ? 'return' : 'cross';
}

export function gateMessage(car,step) {
  if (step==='done') return car.finished ? 'Arrivé' : 'Abandon';
  if (step==='fall') return 'Chute !';
  if (step==='land') return 'Retour en piste';
  if (!car.nextGate) return 'Arrivée';
  const gate='Porte '+car.nextGate;
  if (step==='return') return gate+' · Reviens';
  if (step==='cross') return gate+' · Traverse';
  return gate;
}

const symbols={
  finished:'M1 10l3-3 4 4 8-9 3 3L8 17Z',
  dnf:'M2 5l3-3 5 5 5-5 3 3-5 5 5 5-3 3-5-5-5 5-3-3 5-5Z',
  fall:'M8 1h4v7h5l-7 7-7-7h5ZM2 17h16v2H2Z'
};

export function makeGateCue(root, seat) {
  const arrow=root.querySelector('svg'), glyph=arrow.querySelector('path');
  const label=root.querySelector('.gate-text'), reading=root.querySelector('.gate-reading');
  const pointer=glyph.getAttribute('d');
  return (car,cameraMode,duel,finish) => {
    const step=gateStep(car);
    const who=duel ? tr('Joueur '+(seat+1))+' · ' : '';
    const text=finish?.title ?? tr(gateMessage(car,step));
    // Update the whole announcement once, including a simultaneous seat
    // and time change. Only the arrow turns between two instructions.
    const spoken=who+(finish?.spoken ?? text);
    if (reading.textContent!==spoken) reading.textContent=spoken;
    if (label.textContent!==text) label.textContent=text;
    const marker=step==='done' ? (car.eliminated?'dnf':'finished') : step;
    if (root.dataset.step!==marker) {
      root.dataset.step=marker;
      glyph.setAttribute('d',symbols[marker] ?? pointer);
    }
    const bearing=(cameraMode==='cockpit' ? car.heading : Math.PI/2) - car.guideHeading;
    const direction=step!=='done' && step!=='fall' && Number.isFinite(car.guideHeading) && Number.isFinite(bearing);
    arrow.style.display=direction || step==='fall' || step==='done' ? '' : 'none';
    arrow.style.transform=direction ? 'rotate('+bearing+'rad)' : '';
  };
}
