import {duelColours} from './duel-colours.js';
import {mapSurfaces} from './route-surfaces.js';
import {gateColour} from './gate-palette.js';
import {gateStep,gateMessage,surfaceHint} from './gate-cue.js';
import {drawGhostMarker} from './ghost-marker.js';
import {drawGround} from './minimap-ground.js';

// Match RaceMinimap.swift. Positions come from Core, markers use a 176-unit
// canvas height so the active outline stays inside the 22-unit margin.
const ink='#091443', paper='#f5f8ff', yellow='#ffe43b', mint='#b8ed27', cyan='#00dcec';

function badge(ctx, x, y, number, active, passed, returning=false) {
  ctx.beginPath();
  if (number) ctx.arc(x,y,11,0,Math.PI*2);
  else ctx.rect(x-10,y-7.5,20,15);
  if (active) {
    ctx.strokeStyle=ink;ctx.lineWidth=15;ctx.stroke();
    // A broken halo means the driver must return to the entry side.
    // Close it again when the same gate can be crossed head-on.
    if (returning) {
      ctx.save();
      ctx.lineCap='butt';
      ctx.setLineDash([11*Math.PI/4,11*Math.PI/4]);
    }
    ctx.strokeStyle=yellow;ctx.lineWidth=10;ctx.stroke();
    if (returning) ctx.restore();
  }
  ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.stroke();
  // Keep the yellow route ring outside the dark edge of the enamel disc.
  ctx.fillStyle=passed ? mint : active ? gateColour(number) : paper;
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

// A fixed notch in the active line shows the legal direction, even in a
// monochrome view. Use a real segment tangent, never a chord across a bend.
function chevron(ctx, leg, gates, active, badges, occupied) {
  // The finish halo reaches 20 units. Leave 14 for the outlined notch
  // and one clear. Keep the original midpoint wherever it fits.
  let best=35*35, mark, tight, scale=1;
  function consider(a,b,t,offset=0) {
    const dx=b[0]-a[0], dy=b[1]-a[1];
    let cx=a[0]+t*dx, cy=a[1]+t*dy;
    if (offset) {
      // Slide perpendicular to this straight, keeping the same heading.
      const k=offset/Math.hypot(dx,dy);
      cx-=dy*k; cy+=dx*k;
      // The outlined arrow fits a radius of 14. Reserve one clear unit
      // even at the rounded corners of the smallest canvas (radius 29).
      const cornerX=Math.max(29-cx,0,cx-(256-29));
      const cornerY=Math.max(29-cy,0,cy-(176-29));
      if (Math.hypot(cornerX,cornerY)>14) return;
    }
    let gap=Infinity;
    for (const [gx,gy] of gates) gap=Math.min(gap,(cx-gx)**2+(cy-gy)**2);
    if (gap>=best) {
      best=gap;
      mark={cx,cy,dx,dy};
    } else if (!mark) {
      // On a crowded leg, project the tip and wings toward each badge.
      // Reserve the outline (5) and one clear unit, as in MinimapFrame.
      const length=Math.hypot(dx,dy);
      let required=0;
      for (const [i,[gx,gy]] of gates.entries()) {
        const x=gx-cx, y=gy-cy, distance=Math.hypot(x,y);
        if (!distance) return;
        const tip=4*(x*dx+y*dy)/(length*distance);
        const wing=8*Math.abs(x*dy-y*dx)/(length*distance)-tip;
        const radius=(i===gates.length-1?12.5:11)+(i===active?7.5:2);
        required=Math.max(required,(radius+6+Math.max(tip,wing))/distance);
      }
      if (required<=scale) {
        scale=required;
        tight={cx,cy,dx,dy};
      }
    }
  }
  for (let i=1;i<leg.length;i++) {
    const a=leg[i-1], b=leg[i];
    if (Math.hypot(b[0]-a[0],b[1]-a[1])>=12) consider(a,b,.5);
  }
  function scan(offset) {
    // Try the shoulders of each straight on the handful of crowded legs.
    // The tip and tail extend four units. Keep both inside the segment.
    for (let i=1;i<leg.length;i++) {
      const a=leg[i-1], b=leg[i], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if (length<12) continue;
      for (let d=5;d<=length-5;d++) consider(a,b,d/length,offset);
    }
  }
  if (!mark) scan(0);
  // A pair of close badges can cover the entire bend. Only then place
  // the arrow alongside the ribbon (6 units of border + 14 for the mark).
  if (!mark && !tight) {
    scan(20);
    scan(-20);
  }
  mark ??= tight;
  if (!mark) return;
  const {cx,cy,dx,dy}=mark, length=Math.hypot(dx,dy);
  occupied?.push([cx,cy,14]);
  const fx=dx/length, fy=dy/length;
  const at=(u,v)=>[cx+u*fx-v*fy,cy+u*fy+v*fx];
  ctx.beginPath();
  ctx.moveTo(...at(-4,-8));
  ctx.lineTo(...at(4,0));
  ctx.lineTo(...at(-4,8));
  ctx.strokeStyle=ink;ctx.lineWidth=10;ctx.stroke();
  ctx.strokeStyle=yellow;ctx.lineWidth=5;ctx.stroke();

  // Cut just the V out of the competitor layer. The five-unit extension
  // stays inside the dark stroke and clear of every existing badge hole.
  const area=new Path2D(badges);
  area.moveTo(...at(-9,-8));
  area.lineTo(...at(-4,-13));
  area.lineTo(...at(9,0));
  area.lineTo(...at(-4,13));
  area.lineTo(...at(-9,8));
  area.lineTo(...at(-1,0));
  area.closePath();
  return area;
}

// The 11 CSS px inner corner radius spans at most 29 drawing units on
// the smallest (98 px content) canvas. Keep the full outline inside the arc.
function pinMarker(point, large, width, height) {
  const inset=large?18:7, radius=29, limit=radius-(large?16.5:6.5);
  const x=Math.max(inset,Math.min(width-inset,point[0]));
  const y=Math.max(inset,Math.min(height-inset,point[1]));
  const cx=Math.max(radius,Math.min(width-radius,x));
  const cy=Math.max(radius,Math.min(height-radius,y));
  const dx=x-cx, dy=y-cy;
  // Reuse the fresh projection, never the original pose from Core.
  if (dx*dx+dy*dy<=limit*limit) {
    point[0]=x; point[1]=y;
  } else {
    const k=limit/Math.hypot(dx,dy);
    point[0]=cx+k*dx; point[1]=cy+k*dy;
  }
  return point;
}

// Keep the rival’s paint at the centre of the crown, even for a yellow
// car. The tips and their outline fit the same corners as the player.
let crown;
function rivalMarker(ctx, colour, position, first) {
  ctx.save();
  ctx.translate(...position);
  ctx.strokeStyle=ink;
  if (first) {
    crown ??= new Path2D('M-9 9L-11-9L-5-4L0-13L5-4L11-9L9 9Z');
    ctx.lineJoin='round';
    ctx.lineWidth=4;
    ctx.fillStyle=yellow;
    ctx.stroke(crown);
    ctx.fill(crown);
  }
  ctx.beginPath();
  ctx.arc(0,0,5,0,Math.PI*2);
  ctx.fillStyle=colour;ctx.fill();ctx.lineWidth=3;ctx.stroke();
  ctx.restore();
}

// A displaced label on the ribbon could suggest a different race position.
// Leave space for the six-unit outer stroke and the marker's outline.
function onRibbon(route,sprint,x,y,reach) {
  for (let i=sprint?1:0;i<route.length;i++) {
    const [a,b]=route[i-1] ?? route.at(-1);
    const dx=route[i][0]-a, dy=route[i][1]-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy || 1)));
    if ((x-a-t*dx)**2+(y-b-t*dy)**2<(6+reach)**2) return true;
  }
  return false;
}

// On a frozen map two drivers can share a pixel. Anchor the callout
// at the car, moving only the diamond (14) or larger symbol (16.5).
function markerSpot([x,y],here,occupied,route,sprint,reach) {
  function clear(u,v) {
    const dx=Math.max(29-u,0,u-(256-29)), dy=Math.max(29-v,0,v-(176-29));
    return dx*dx+dy*dy<=(29-reach)**2 && !occupied.some(([a,b,r])=>(a-u)**2+(b-v)**2<(r+reach)**2);
  }
  if (clear(x,y)) return [x,y];
  const away=here ? Math.atan2(y-here[1],x-here[0]) : -Math.PI/2;
  let nearest;
  // Try both sides of the outward direction. On a tight bend, keep
  // the leader line short even if only the ribbon has space.
  for (let radius=16;radius<=96;radius+=8) {
    if (radius>48 && nearest) break;
    for (let i=0;i<16;i++) {
      const angle=away+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8;
      const u=x+radius*Math.cos(angle), v=y+radius*Math.sin(angle);
      if (!clear(u,v)) continue;
      if (!onRibbon(route,sprint,u,v,reach)) return [u,v];
      nearest ??= [u,v];
    }
  }
  return nearest ?? [x,y];
}

function pauseMarker(ctx,anchor,here,occupied,route,sprint,reach) {
  if (here) occupied.push([...here,16.5]);
  const position=markerSpot(anchor,here,occupied,route,sprint,reach);
  const [x,y]=anchor, [u,v]=position;
  if (x!==u || y!==v) {
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
    ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle=paper;ctx.lineWidth=2;ctx.stroke();
  }
  return position;
}

function peerMarker(ctx,seat,[u,v]) {
  ctx.save();
  ctx.translate(u,v);
  ctx.beginPath();
  ctx.moveTo(0,-10);ctx.lineTo(10,0);ctx.lineTo(0,10);ctx.lineTo(-10,0);ctx.closePath();
  ctx.lineJoin='round';
  ctx.strokeStyle=paper;ctx.lineWidth=6;ctx.stroke();
  ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();
  ctx.fillStyle=duelColours[seat];ctx.fill();
  // One or two pips match the garage, even when a rival has the same paint.
  ctx.fillStyle=ink;
  for (const offset of seat===0 ? [0] : [-3,3]) {
    ctx.beginPath();ctx.arc(offset,0,2,0,2*Math.PI);ctx.fill();
  }
  ctx.restore();
}

function leadingRival(state,player) {
  if (state.phase!=='racing' || state.duel || state.mode==='timeTrial' || state.mode==='sprint' ||
      player.rank===1 || player.finished || player.eliminated) return;
  for (let i=1;i<state.racers.length;i++) {
    const car=state.racers[i];
    if (car.rank===1 && !car.eliminated && !car.finished) return car;
  }
}

function playerMarker(ctx,heading,step,colour=cyan) {
  // A 16-unit radius fits at the pinned corners. Wait until touchdown
  // to show the heading, then keep it inside the re-entry ring.
  const falling=step==='fall', landing=step==='land';
  if (falling || landing) {
    ctx.beginPath();
    ctx.arc(0,0,13,0,Math.PI*2);
    ctx.strokeStyle=paper;ctx.lineWidth=6;ctx.stroke();
    ctx.fillStyle=falling?colour:ink;ctx.fill();
    if (falling) {
      ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle=ink;
      ctx.fillRect(-2.5,-8,5,10);ctx.fillRect(-2.5,4,5,5);
      return;
    }
  }
  ctx.rotate(-heading);
  const tail=landing?7:9;
  ctx.beginPath();
  ctx.moveTo(landing?10:13,0);ctx.lineTo(-tail,-tail);
  ctx.lineTo(landing?-5:-6,0);ctx.lineTo(-tail,tail);ctx.closePath();
  if (!landing) {
    ctx.lineJoin='round';ctx.strokeStyle=paper;ctx.lineWidth=7;ctx.stroke();
  }
  ctx.fillStyle=colour;ctx.fill();
  if (!landing) { ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke(); }
}

// The sprint has no return leg. Its only gate is the finish line.
function sprintMap(track,legs) {
  const route=legs?.[track.id]?.[0];
  if (!route?.length || !track.gateGeometry?.[0]) return;
  return {...track,route,checkpoints:[],finish:track.checkpoints[0],
    mapSurfaces:mapSurfaces({...track,sprintLeg:route})};
}

export function makeMinimap(canvas, catalog, {pause=false}={}) {
  const size=256, pad=22;
  // Only the moving HUD needs a cached background. A frozen seat draws
  // straight onto its own canvas, keeping two seats within two buffers.
  const backdrop=pause ? canvas : document.createElement('canvas');
  canvas.width=size; canvas.height=176;
  if (!pause) { backdrop.width=size; backdrop.height=canvas.height; }
  const ctx=canvas.getContext('2d'), bg=backdrop.getContext('2d');
  const tracks=new Map(catalog.tracks.map(track=>[track.id,track]));
  let cachedCourse, cachedFree, cachedTarget, cachedCue, cachedStep, cachedReplay, cachedLeader;
  let point, scale, gates, route, badgeArea, rivalArea;
  let shortCourse;
  return (state, visible, seat=0) => {
    const duel=pause && state.duel;
    const sprint=duel && state.mode==='sprint';
    const track=state.seasonTrack ?? tracks.get(state.track);
    const circuit=sprint && track ? (shortCourse ??= sprintMap(track,catalog.minimapLegs)) : track;
    const hidden=!visible || !circuit?.route?.length;
    if (canvas.hidden!==hidden) canvas.hidden=hidden;
    if (canvas.hidden || !ctx || !bg) return;
    const free=state.mode==='freeLaps';
    const player=duel ? state.racers.find(car=>car.playerIndex===seat) : state.racers[0];
    if (!player) return;
    const count=circuit.checkpoints.length;
    const target=duel ? player.nextGate : state.nextGate;
    // Core resets the checkpoint count on crossing the finish, including the
    // final lap. Don't send a finished driver back to the first gate.
    const next=player.finished ? count+1 : player.eliminated ? -1 : target ? target-1 : count;
    const step=gateStep(player);
    const guided=!free && !player.missedCheckpoint && step==='route';
    const cue=guided ? 'route' : step==='return' ? 'return' : null;
    const layoutChanged=circuit!==cachedCourse || free!==cachedFree;
    const changed=layoutChanged || next!==cachedTarget;
    if (pause || changed || step!==cachedStep) {
      // The live gate cue owns announcements. Describe this image on focus
      // without notifying assistive technology on every animation frame.
      cachedStep=step;
      const label=duel ? 'Joueur '+(seat+1) : pause ? '' : gateMessage(player,step);
      canvas.setAttribute('aria-label',label ? 'Mini-carte · '+label : 'Mini-carte');
    }
    // A friend challenge enables its own replay without changing the
    // saved preference. Keep this description stable between poses.
    const replay=state.mode==='timeTrial' && state.ghostEnabled && state.referenceTime!=null
      ? (state.friendChallenge ? 'Fantôme reçu' : 'Fantôme du record') : null;
    const leader=leadingRival(state,player);
    // The pause canvas can be detached during a language change. Restore
    // its source text on each opening, even when the layout is unchanged.
    if (pause || layoutChanged || cachedReplay!==replay || cachedLeader!==leader?.name) {
      cachedLeader=leader?.name;
      cachedReplay=replay;
      const hints=(circuit.mapSurfaces ?? []).map(p=>surfaceHint(p.kind)?.detail).filter(Boolean);
      // In pause the adjacent text already names the gate and the rival.
      if (!pause && replay) hints.push(replay);
      if (!pause && leader) hints.push('En tête',leader.name);
      if (hints.length) canvas.setAttribute('aria-description',hints.join(' · '));
      else canvas.removeAttribute('aria-description');
    }
    if (layoutChanged) {
      cachedCourse=circuit; cachedFree=free;
      const marks=free ? [{x:0,y:0},circuit.size] : [...circuit.route,...circuit.checkpoints,circuit.finish];
      const xs=marks.map(p=>p.x), ys=marks.map(p=>p.y);
      const west=Math.min(...xs), east=Math.max(...xs), south=Math.min(...ys), north=Math.max(...ys);
      scale=Math.min((size-2*pad)/Math.max(east-west,1),(canvas.height-2*pad)/Math.max(north-south,1));
      point=({x,y})=>[(x-(east+west)*.5)*scale+size*.5,((north+south)*.5-y)*scale+canvas.height*.5];
      gates=[...circuit.checkpoints,circuit.finish].map(point);
      route=free ? [] : circuit.route.map(point);
      // A competitor may cross the target before the player. Let dots
      // travel behind the numbers and the flag, above the route itself.
      badgeArea=new Path2D();
      badgeArea.rect(0,0,size,canvas.height);
      for (let i=0;i<count;i++) {
        const [x,y]=gates[i];
        badgeArea.moveTo(x+12,y);
        badgeArea.arc(x,y,12,0,2*Math.PI);
      }
      const [x,y]=gates[count];
      badgeArea.rect(x-11,y-8.5,22,17);
    }
    const ghost=replay && state.phase==='racing' && state.ghost;
    let here=player.eliminated || (duel && player.finished) ? null : pinMarker(point(player),true,size,canvas.height);
    const occupied=pause ? gates.map(([x,y],i)=>[x,y,i===next?20:15]) : null;
    if (pause || changed || cue!==cachedCue) {
      cachedTarget=next; cachedCue=cue;
      rivalArea=badgeArea;
      bg.clearRect(0,0,size,canvas.height);
      bg.lineJoin='round';bg.lineCap='round';
      drawGround(bg,circuit,point,scale,occupied);
      // Ground signs are fixed for this layout. Cut them out of the stem
      // and rival layer once, just like the gate numbers.
      if (pause && layoutChanged) {
        for (let i=gates.length;i<occupied.length;i++) {
          const [x,y,r]=occupied[i];
          badgeArea.moveTo(x+r,y);
          badgeArea.arc(x,y,r,0,2*Math.PI);
        }
      }
      if (!free) {
        bg.beginPath();
        route.forEach(([x,y],i)=>{if(i===0)bg.moveTo(x,y);else bg.lineTo(x,y);});
        if (!sprint) bg.closePath();
        bg.strokeStyle=ink;bg.lineWidth=8;bg.stroke();
        bg.strokeStyle=paper;bg.lineWidth=4;bg.stroke();
        // Core splits the exact route at each gate. Older offline engines
        // still show the complete route and the active gate ring.
        const leg=next>=0 && next<=count && catalog.minimapLegs?.[circuit.id]?.[next]?.map(point);
        if (leg) {
          bg.beginPath();
          leg.forEach(([x,y],i)=>{if(i===0)bg.moveTo(x,y);else bg.lineTo(x,y);});
          bg.strokeStyle=ink;bg.lineWidth=12;bg.stroke();
          bg.strokeStyle=yellow;bg.lineWidth=8;bg.stroke();
          if (guided) rivalArea=chevron(bg,leg,gates,next,badgeArea,occupied) ?? badgeArea;
        }
      }
      // Wait until both the surface signs and the current leg's chevron
      // have reserved their spots alongside the gates on the frozen map.
      if (here && occupied?.some(([x,y,r])=>Math.hypot(x-here[0],y-here[1])<r+16.5)) {
        bg.save();
        bg.clip(rivalArea,'evenodd');
        here=pauseMarker(bg,here,null,occupied,route,sprint,16.5);
        bg.restore();
      }
      bg.textAlign='center';bg.textBaseline='middle';bg.font='900 21px system-ui, sans-serif';
      for (let i=0;i<count;i++) badge(bg,...gates[i],i+1,next===i,i<next,cue==='return');
      badge(bg,...gates[count],0,next===count,false,sprint && cue==='return');
    }
    if (!pause) {
      ctx.clearRect(0,0,size,canvas.height);
      ctx.drawImage(backdrop,0,0);
    }
    if (state.racers.length>1) {
      let peer;
      ctx.save();
      ctx.clip(rivalArea,'evenodd');
      for (let i=state.racers.length-1;i>=0;i--) {
        const r=state.racers[i];
        if (r===player || r.eliminated || r===leader || (duel && r.finished)) continue;
        if (duel && r.playerIndex!=null) { peer=r; continue; }
        const position=pinMarker(point(r),false,size,canvas.height);
        occupied?.push([...position,6.5]);
        rivalMarker(ctx,r.color,position,false);
      }
      if (peer || leader) {
        const anchor=pinMarker(point(peer ?? leader),!!leader,size,canvas.height);
        const position=pause ? pauseMarker(ctx,anchor,here,occupied,route,sprint,peer ? 14 : 16.5) : anchor;
        if (peer) peerMarker(ctx,peer.playerIndex,position);
        else rivalMarker(ctx,leader.color,position,true);
      }
      ctx.restore();
    }
    if (here) {
      if (ghost) {
        const anchor=pinMarker(point(ghost),true,size,canvas.height);
        // Only separate overlapping markers on a frozen map. A moving
        // callout in the HUD would jump from side to side at every gate.
        if (pause || Math.hypot(anchor[0]-here[0],anchor[1]-here[1])>18) {
          ctx.save();
          ctx.clip(rivalArea,'evenodd');
          const position=pause ? pauseMarker(ctx,anchor,here,occupied,route,sprint,16.5) : anchor;
          ctx.translate(...position);
          drawGhostMarker(ctx);
          ctx.restore();
        }
      }
      // The player's own arrow and rescue symbols always take priority.
      ctx.save();
      ctx.translate(...here);
      playerMarker(ctx,player.heading,step,duel ? duelColours[seat] : cyan);
      ctx.restore();
    }
    if (pause) return {map:canvas, title:circuit.title ?? circuit.name, leader, replay};
  };
}

// Reuse the first seat for solo. Never infer a player's target from the
// other seat, even when both drivers and their paint are identical.
export function makePauseMap(catalog) {
  const views=[];
  function view(seat) {
    if (!views[seat]) {
      const map=document.createElement('canvas');
      map.className='pause-map';
      map.setAttribute('role','img');
      views[seat]=makeMinimap(map,catalog,{pause:true});
    }
    return views[seat];
  }
  return state=>{
    const first=view(0)(state,true);
    if (!state.duel || !first) return first;
    const second=view(1)(state,true,1);
    return second ? {title:first.title,seats:[first.map,second.map]} : null;
  };
}
