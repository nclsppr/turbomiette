// A small, bounded recording of the last seconds before the first local finish.
// The replay reads poses only and never calls the simulation or writes a score.
export function lastCorner() {
  let frames=[], sealed=false;
  function reset() { frames=[]; sealed=false; }
  function record(s) {
    if (s.phase==='countdown') { if (frames.length) reset(); return; }
    if (sealed || !['racing','finishing'].includes(s.phase)) return;
    if (frames.length && s.roundTime-frames.at(-1).time<.045 && !s.racers[0].finished) return;
    frames.push({time:s.roundTime,cars:s.racers.map(r=>({x:r.x,y:r.y,heading:r.heading,color:r.color,hidden:r.eliminated||r.falling}))});
    while (frames.length>95 || frames[0].time<s.roundTime-4.5) frames.shift();
    sealed=s.racers[0].finished;
  }
  function panel(calm) {
    if (frames.length<3) return null;
    const history=frames.slice();
    const points=history.map(f=>f.cars[0]);
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const west=Math.min(...xs),east=Math.max(...xs),north=Math.max(...ys),south=Math.min(...ys);
    const scale=Math.min(300/Math.max(1,east-west),128/Math.max(1,north-south));
    const xy=p=>[(p.x-(east+west)*.5)*scale+175,((north+south)*.5-p.y)*scale+88];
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
      ctx.clearRect(0,0,350,176);
      // Keep the rest of the route visible even at the first sample.
      ctx.lineJoin='round';
      ctx.beginPath();
      for (let k=i;k<=last;k++) ctx.lineTo(...xy(points[k]));
      ctx.setLineDash([3,4]);
      ctx.strokeStyle='#95abda';ctx.lineWidth=2;ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      for (let k=0;k<=i;k++) ctx.lineTo(...xy(points[k]));
      ctx.strokeStyle='#ffdc48';ctx.lineWidth=3;ctx.stroke();
      for (let n=history[i].cars.length-1;n>=0;n--) {
        const car=history[i].cars[n];
        if(car.hidden)continue;
        ctx.save();ctx.translate(...xy(car));ctx.rotate(-car.heading);
        ctx.fillStyle=car.color;ctx.strokeStyle=n===0?'#ffdc48':'white';ctx.lineWidth=n===0?3:1;
        ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-7,-6);ctx.lineTo(-4,0);ctx.lineTo(-7,6);ctx.closePath();
        ctx.fill();ctx.stroke();ctx.restore();
      }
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
