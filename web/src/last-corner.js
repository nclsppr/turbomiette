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
  function panel() {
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
    box.append(title,canvas);
    const ctx=canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(2,2);
    function draw(i) {
      ctx.clearRect(0,0,350,176);
      ctx.beginPath();
      for (let k=0;k<=i;k++) ctx.lineTo(...xy(points[k]));
      ctx.strokeStyle='#ffdc48';ctx.lineWidth=3;ctx.lineJoin='round';ctx.stroke();
      for (let n=history[i].cars.length-1;n>=0;n--) {
        const car=history[i].cars[n];
        if(car.hidden)continue;
        ctx.save();ctx.translate(...xy(car));ctx.rotate(-car.heading);
        ctx.fillStyle=car.color;ctx.strokeStyle=n===0?'#ffdc48':'white';ctx.lineWidth=n===0?3:1;
        ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-7,-6);ctx.lineTo(-4,0);ctx.lineTo(-7,6);ctx.closePath();
        ctx.fill();ctx.stroke();ctx.restore();
      }
    }
    let timer;
    box.ontoggle=()=>{
      cancelAnimationFrame(timer);
      if (!box.open) return;
      const start=performance.now();
      let frame=0;
      function advance(now) {
        if (!box.isConnected || !box.open || !box.closest('dialog[open]')) return;
        const t=history[0].time + (now-start)/1000;
        while(frame+1<history.length && history[frame+1].time<=t) frame++;
        draw(frame);
        if(frame+1<history.length) timer=requestAnimationFrame(advance);
      }
      timer=requestAnimationFrame(advance);
    };
    return box;
  }
  return {reset,record,panel};
}
