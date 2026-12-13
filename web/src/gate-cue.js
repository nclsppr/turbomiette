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

export function makeGateCue(root, seat) {
  const arrow=root.querySelector('svg'), glyph=arrow.querySelector('path');
  const label=root.querySelector('.gate-text'), player=root.querySelector('.gate-seat');
  const pointer=glyph.getAttribute('d');
  return (car,cameraMode,duel) => {
    const step=gateStep(car);
    const who=duel ? tr('J'+(seat+1))+' · ' : '';
    const text=tr(gateMessage(car,step));
    // Keep the live region quiet while only the bearing is changing.
    if (player.textContent!==who) player.textContent=who;
    if (label.textContent!==text) label.textContent=text;
    if (root.dataset.step!==step) {
      root.dataset.step=step;
      glyph.setAttribute('d',step==='fall' ? 'M8 1h4v7h5l-7 7-7-7h5ZM2 17h16v2H2Z' : pointer);
    }
    const bearing=(cameraMode==='cockpit' ? car.heading : Math.PI/2) - car.guideHeading;
    const direction=step!=='done' && step!=='fall' && Number.isFinite(car.guideHeading) && Number.isFinite(bearing);
    arrow.style.display=direction || step==='fall' ? '' : 'none';
    arrow.style.transform=direction ? 'rotate('+bearing+'rad)' : '';
  };
}
