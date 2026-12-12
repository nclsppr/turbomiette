import {tr} from './i18n.js';

// A missed gate is still owed until Core registers a forward crossing.
// The return flag changes the instruction, never the lap or checkpoint count.
function cue(car) {
  if (car.finished) return ['done','Arrivé'];
  if (car.eliminated) return ['done','Abandon'];
  if (car.falling || car.recovery > 0) return ['fall','Chute !'];
  if (car.rescueMark) return ['land','Retour en piste'];
  if (!car.nextGate) return ['route','Arrivée'];
  const gate='Porte '+car.nextGate;
  if (!car.missedCheckpoint) return ['route',gate];
  if (car.returningToGate) return ['return',gate+' · Reviens'];
  return ['cross',gate+' · Traverse'];
}

export function makeGateCue(root, seat) {
  const arrow=root.querySelector('svg'), glyph=arrow.querySelector('path');
  const label=root.querySelector('.gate-text'), player=root.querySelector('.gate-seat');
  const pointer=glyph.getAttribute('d');
  return (car,cameraMode,duel) => {
    const [step,message]=cue(car);
    const who=duel ? tr('J'+(seat+1))+' · ' : '';
    const text=tr(message);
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
