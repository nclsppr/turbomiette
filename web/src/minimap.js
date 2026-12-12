// Match RaceMinimap.swift. Positions come from Core, markers use a 176-unit
// canvas height so the active outline stays inside the 22-unit margin.
const ink='#091443', paper='#f5f8ff', yellow='#ffe43b', mint='#b8ed27', cyan='#00dcec';

function badge(ctx, x, y, number, active, passed) {
  ctx.beginPath();
  if (number) ctx.arc(x,y,11,0,Math.PI*2);
  else ctx.rect(x-10,y-7.5,20,15);
  if (active) {
    ctx.strokeStyle=ink;ctx.lineWidth=15;ctx.stroke();
    ctx.strokeStyle=yellow;ctx.lineWidth=10;ctx.stroke();
  }
  ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.stroke();
  ctx.fillStyle=passed ? mint : active ? yellow : paper;
  ctx.fill();
  ctx.fillStyle=ink;
  if (!number) {
    // Four columns by three rows, distinct from all numbered gates.
    for (let row=0;row<3;row++) for (let col=row%2;col<4;col+=2) {
      ctx.fillRect(x-10+5*col,y-7.5+5*row,5,5);
    }
  } else if (passed) {
    ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x-2,y+4);ctx.lineTo(x+6,y-5);ctx.stroke();
  } else ctx.fillText(String(number),x,y);
}

export function makeMinimap(canvas, catalog) {
  const size=256, pad=22;
  const backdrop=document.createElement('canvas');
  canvas.width=backdrop.width=size; canvas.height=backdrop.height=176;
  const ctx=canvas.getContext('2d'), bg=backdrop.getContext('2d');
  const tracks=new Map(catalog.tracks.map(track=>[track.id,track]));
  let cachedCourse, cachedFree, cachedTarget, point;
  return (state, visible) => {
    const circuit=state.seasonTrack ?? tracks.get(state.track);
    canvas.hidden=!visible || !circuit?.route?.length;
    if (canvas.hidden || !ctx || !bg) return;
    const free=state.mode==='freeLaps';
    const player=state.racers[0], count=circuit.checkpoints.length;
    // Core resets the checkpoint count on crossing the finish, including the
    // final lap. Don't send a finished driver back to the first gate.
    const next=player.finished ? count+1 : player.eliminated ? -1 : state.nextGate ? state.nextGate-1 : count;
    // Draw labels and the target ring once per gate, not once per HUD update.
    if (circuit!==cachedCourse || free!==cachedFree || next!==cachedTarget) {
      cachedCourse=circuit; cachedFree=free; cachedTarget=next;
      const marks=free ? [{x:0,y:0},circuit.size] : [...circuit.route,...circuit.checkpoints,circuit.finish];
      const xs=marks.map(p=>p.x), ys=marks.map(p=>p.y);
      const west=Math.min(...xs), east=Math.max(...xs), south=Math.min(...ys), north=Math.max(...ys);
      const scale=Math.min((size-2*pad)/Math.max(east-west,1),(canvas.height-2*pad)/Math.max(north-south,1));
      point=({x,y})=>[(x-(east+west)*.5)*scale+size*.5,((north+south)*.5-y)*scale+canvas.height*.5];
      bg.clearRect(0,0,size,canvas.height);
      bg.lineJoin='round';bg.lineCap='round';
      if (!free) {
        bg.strokeStyle=paper;bg.lineWidth=4;bg.beginPath();
        circuit.route.forEach((v,i)=>{const [x,y]=point(v); if(i===0)bg.moveTo(x,y);else bg.lineTo(x,y);});
        bg.closePath();bg.stroke();
      }
      bg.textAlign='center';bg.textBaseline='middle';bg.font='900 18px system-ui, sans-serif';
      circuit.checkpoints.forEach((gate,i)=>badge(bg,...point(gate),i+1,next===i,i<next));
      badge(bg,...point(circuit.finish),0,next===count,false);
    }
    ctx.clearRect(0,0,size,canvas.height);ctx.drawImage(backdrop,0,0);
    // Draw the player's cyan arrow last even in a crowded start.
    for (let i=state.racers.length-1;i>=0;i--) {
      const r=state.racers[i];
      if(r.eliminated)continue;
      const [x,y]=point(r);ctx.save();ctx.translate(x,y);
      ctx.beginPath();
      if(i===0) {
        ctx.rotate(-r.heading);
        ctx.moveTo(13,0);ctx.lineTo(-9,-9);ctx.lineTo(-6,0);ctx.lineTo(-9,9);ctx.closePath();
      } else ctx.arc(0,0,5,0,Math.PI*2);
      ctx.fillStyle=i===0?cyan:r.color;ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=3;
      ctx.lineJoin='round';ctx.stroke();ctx.restore();
    }
  };
}
