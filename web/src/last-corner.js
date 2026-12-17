import {finishView, drawFinish} from './finish-art.js';

const hidden=car=>car.eliminated || car.falling || car.recovery>0;

// A small, bounded recording of the last seconds before the first local finish.
// The replay reads poses only and never calls the simulation or writes a score.
export function lastCorner() {
  let frames=[], sealed=false;
  function reset() { frames=[]; sealed=false; }
  function record(s) {
    if (s.phase==='countdown') { if (frames.length) reset(); return; }
    if (sealed || !['racing','finishing','roundOver','finished'].includes(s.phase)) return;
    const player=s.racers[0], previous=frames.at(-1);
    // Keep both edges of a fall, even inside one sampling interval.
    if (previous && s.roundTime-previous.time<.045 && !player.finished && !player.eliminated &&
        previous.cars[0].hidden===hidden(player)) return;
    frames.push({time:s.roundTime,cars:s.racers.map(r=>({x:r.x,y:r.y,heading:r.heading,hidden:hidden(r)}))});
    while (frames.length>95 || frames[0].time<s.roundTime-4.5) frames.shift();
    sealed=player.finished || player.eliminated;
  }
  function panel(calm,state,catalog) {
    if (frames.length<3) return null;
    const history=frames.slice();
    const view=finishView(history,state,catalog);
    if (!view) return null;
    const box=document.createElement('details'),title=document.createElement('summary'),canvas=document.createElement('canvas');
    box.className='gp-clip';
    title.textContent='Revoir mon arrivée';
    canvas.width=700;canvas.height=352;
    canvas.setAttribute('aria-label','Reconstitution des dernières secondes de course. Ta voiture suit le tracé jaune.');
    canvas.setAttribute('role','img');
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const reduced=()=>calm || motion.matches;
    const controls=document.createElement('div'), playback=document.createElement('button');
    const seek=document.createElement('input'), clock=document.createElement('span');
    controls.className='gp-transport';
    playback.type='button';
    playback.hidden=true;
    seek.type='range';
    seek.min='0';
    seek.value='0';
    seek.max=String(history.length-1);
    seek.setAttribute('aria-label','Position dans l’extrait');
    clock.setAttribute('aria-hidden','true');
    controls.append(seek,playback,clock);
    box.append(title,canvas,controls);
    const ctx=canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(2,2);
    let frame=0, timer;
    const elapsed=i=>(history[i].time-history[0].time).toFixed(2);
    const last=history.length-1;
    function draw(i) {
      frame=i;
      seek.value=String(i);
      const time=elapsed(i)+' / '+elapsed(last)+' s';
      clock.textContent=time;
      seek.setAttribute('aria-valuetext',time);
      drawFinish(ctx,view,i);
    }
    function pause() {
      cancelAnimationFrame(timer);
      timer=undefined;
      playback.hidden=Boolean(calm);
      playback.textContent=frame===last?'Relire l’extrait':'Reprendre';
    }
    function play() {
      if (reduced()) { pause(); return; }
      if (frame===last) draw(0);
      const start=performance.now(), origin=history[frame].time;
      playback.textContent='Pause';
      function advance(now) {
        if (!box.isConnected || !box.open || !box.closest('dialog[open]') || reduced()) {
          pause();
          return;
        }
        const t=origin+(now-start)/1000;
        let next=frame;
        while (next<last && history[next+1].time<=t) next++;
        if (next!==frame) draw(next);
        if (frame<last) timer=requestAnimationFrame(advance);
        else pause();
      }
      timer=requestAnimationFrame(advance);
    }
    seek.oninput=()=>{ draw(seek.valueAsNumber); pause(); };
    playback.onclick=()=>timer===undefined?play():pause();
    box.ontoggle=()=>{
      pause();
      if (!box.open) return;
      if (reduced()) draw(last);
      else { draw(0); play(); }
    };
    return box;
  }
  return {reset,record,panel};
}
