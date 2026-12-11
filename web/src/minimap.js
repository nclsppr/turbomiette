// Fixed track layer, drawn once per room. Only the next gate and the racers move.
export function makeMinimap(canvas, catalog) {
  const size = 256, pad = 22;
  const backdrop = document.createElement('canvas');
  canvas.width = backdrop.width = size; canvas.height = backdrop.height = 176;
  const ctx=canvas.getContext('2d'), bg=backdrop.getContext('2d');
  let active, point, circuit;
  return (state, visible) => {
    canvas.hidden=!visible;
    if (!visible || !ctx || !bg) return;
    const free = state.mode === 'freeLaps';
    const layout = state.seasonStatus?.signature ?? (state.track + ':' + free);
    if (active !== layout) {
      circuit = state.seasonTrack ?? catalog.tracks.find(track=>track.id===state.track);
      if (!circuit?.route?.length) return;
      active=layout;
      const marks=free ? [{x:0,y:0},circuit.size] : [...circuit.route,...circuit.checkpoints,circuit.finish];
      const xs=marks.map(p=>p.x), ys=marks.map(p=>p.y);
      const west=Math.min(...xs), east=Math.max(...xs), south=Math.min(...ys), north=Math.max(...ys);
      const scale=Math.min((size-2*pad)/Math.max(east-west,1),(canvas.height-2*pad)/Math.max(north-south,1));
      point=({x,y})=>[(x-(east+west)*.5)*scale+size*.5,((north+south)*.5-y)*scale+canvas.height*.5];
      bg.clearRect(0,0,size,canvas.height);
      if (free) {
        bg.textAlign='center'; bg.textBaseline='middle'; bg.fillStyle='#fff'; bg.font='bold 14px sans-serif';
        [...circuit.checkpoints,circuit.finish].forEach((gate,i)=>{
          const [x,y]=point(gate); bg.fillText(i<circuit.checkpoints.length ? String(i+1) : 'F',x,y);
        });
      } else {
        bg.strokeStyle='#e7e8f4';bg.lineWidth=4;bg.lineJoin='round';bg.beginPath();
        circuit.route.forEach((v,i)=>{const [x,y]=point(v); if(i===0)bg.moveTo(x,y);else bg.lineTo(x,y);});
        bg.closePath();bg.stroke();
      }
    }
    ctx.clearRect(0,0,size,canvas.height);ctx.drawImage(backdrop,0,0);
    const target=state.nextGate ? circuit.checkpoints[state.nextGate-1] : circuit.finish;
    if(target) { const [x,y]=point(target);ctx.strokeStyle='#ffe26b';ctx.lineWidth=3;ctx.strokeRect(x-7,y-7,14,14); }
    for (const [i,r] of [...state.racers.entries()].reverse()) {
      if(r.eliminated)continue;
      const [x,y]=point(r);ctx.save();ctx.translate(x,y);ctx.rotate(-r.heading);
      ctx.beginPath();
      if(i===0){ctx.moveTo(10,0);ctx.lineTo(-7,-6);ctx.lineTo(-4,0);ctx.lineTo(-7,6);ctx.closePath();}
      else ctx.arc(0,0,4,0,Math.PI*2);
      ctx.fillStyle=i===0?'#fff':r.color;ctx.fill();ctx.strokeStyle='#102040';ctx.lineWidth=2;ctx.stroke();ctx.restore();
    }
  };
}
