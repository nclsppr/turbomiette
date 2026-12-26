import {bridgeDeck} from './garage-bridge.js';
import {materials,baseSurface} from './tire-materials.js';
import {replayCars} from './replay-cars.js';
import {printLandmark} from './replay-landmarks.js';
import {drawGround} from './minimap-ground.js';
import {gateColour} from './gate-palette.js';
import {duelColours} from './duel-colours.js';

const ink='#081639', paper='#f5fbff', gold='#ffe43b';

// One camera for the entire clip. Project each post from Core's direction
// of travel, including the angled bed finish and the three special layouts.
export function finishView(history,state,catalog,focus=0) {
  const points=history.map(f=>f.cars[focus]).filter(p=>!p.hidden);
  if (!points.length) return null;
  const circuit=state.seasonTrack ?? catalog.tracks.find(track=>track.id===state.track);
  const gates=(circuit?.gateGeometry ?? []).map(({x,y,dx,dy,width})=>
    [-width/2,width/2].map(d=>({x:x-d*dy,y:y+d*dx})));
  // A retirement far from the flag should stay centred on the last turn.
  if (gates.length && !history.at(-1).cars[focus].hidden) points.push(...gates.at(-1));
  const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
  const left=Math.min(...xs), right=Math.max(...xs), bottom=Math.min(...ys), top=Math.max(...ys);
  const scale=Math.min(300/Math.max(1,right-left),128/Math.max(1,top-bottom));
  const project=p=>[175+(p.x-(left+right)/2)*scale,88+((top+bottom)/2-p.y)*scale];
  const cars=state.racers.map(car=>{
    const paint=car.paint || catalog.drivers.find(d=>d.id===car.driverID)?.factoryPaint;
    const seat=car.playerIndex;
    const rim=seat==null ? paper : state.duel ? duelColours[seat] : gold;
    return {driverID:car.driverID,bodyKit:car.bodyKit,
      colour:paint==null ? car.color : '#'+paint.toString(16).padStart(6,'0'),seat,rim};
  });
  const posts=gates.map(pair=>pair.map(project));
  const flag=posts.length ? finishFlag(posts.at(-1),history,project) : null;
  return {cars,focus,history,project,scale,circuit,flag,room:circuit?.trackID ?? state.track,courseName:circuit?.title ?? circuit?.name,
    route:(circuit?.route ?? []).map(project),
    gates:posts,path:history.map(({cars})=>cars[focus].hidden?null:project(cars[focus]))};
}

function stroke(ctx,colour,width) {
  ctx.strokeStyle=colour;
  ctx.lineWidth=width;
  ctx.stroke();
}

// Pick a single post for the entire clip. In the workshop a car can
// follow the bend across the upper flag before it reaches the line.
// Include every interpolated pose, but never bridge a rescue gap.
function finishFlag([a,b],history,project) {
  const [top,bottom]=a[1]<b[1]?[a,b]:[b,a];
  const above={x:top[0]+7,y:top[1]-15,below:false};
  const below={x:bottom[0]+7,y:bottom[1]+15,below:true};
  // A retirement may leave a post outside the crop.
  const inside=({x,y})=>x>=9 && x<=340 && y>=7 && y<=169;
  if (!inside(below)) return above;
  if (!inside(above)) return below;
  // A car occupies up to 16 units and the banner fits in another 12.
  // Keep the usual upper post on a tie, including two clear approaches.
  let upperGap=28, lowerGap=28;
  const previous=[];
  for (const {cars} of history) {
    for (let i=0;i<cars.length;i++) {
      if (cars[i].hidden) { previous[i]=null; continue; }
      const point=project(cars[i]);
      const [x,y]=previous[i] ?? point;
      const vx=point[0]-x, vy=point[1]-y;
      upperGap=Math.min(upperGap,clearance(x-above.x,y-above.y,vx,vy));
      lowerGap=Math.min(lowerGap,clearance(x-below.x,y-below.y,vx,vy));
      previous[i]=point;
    }
  }
  return lowerGap>upperGap ? below : above;
}

function gate(ctx,ends,number,finish) {
  const [[x,y],[u,v]]=ends;
  const width=Math.hypot(u-x,v-y), colour=gateColour(number);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(Math.atan2(v-y,u-x));
  if (finish) {
    const columns=Math.max(2,Math.round(width/4)), cell=width/columns;
    ctx.fillStyle=ink;
    ctx.fillRect(0,-5,width,10);
    ctx.fillStyle=paper;
    for (let i=0;i<columns;i++) ctx.fillRect(i*cell,i%2?0:-4,cell,4);
  } else {
    ctx.fillStyle=colour;
    ctx.fillRect(0,-1,width,2);
  }
  for (const end of [0,width]) {
    ctx.beginPath();
    ctx.arc(end,0,finish?4:3,0,Math.PI*2);
    ctx.fillStyle=colour;
    ctx.fill();
    stroke(ctx,ink,1.5);
    ctx.fillStyle=paper;
    ctx.beginPath();
    ctx.arc(end-1,-1,finish ? 1.25 : .9,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
  // Leave a flag above the line even if the leader covers the whole band.
  if (finish) {
    ctx.save();
    ctx.translate(finish.x,finish.y);
    if (finish.below) ctx.scale(1,-1);
    ctx.fillStyle=ink;
    ctx.fillRect(-9,-6,19,13);
    ctx.fillRect(-9,6,4,6);
    ctx.fillStyle=paper;
    ctx.fillRect(-8,-4,2,16);
    for (let i=0;i<4;i++) ctx.fillRect(-6+i*3.5,-4+(i%2)*4.5,3.5,4.5);
    ctx.restore();
  }
}

// Stationery behind the plan mirrors the room, including when a special
// borrows its scenery. The same navy road and seat outlines stay on top.
const boards={
  breakfast:          ['#70364a','#281c40','#ffda98'],
  'unicorn-bedroom':  ['#5d398a','#221742','#ffc9ef'],
  'garage-workshop':  ['#1d3371','#0b1639','#a2d4ff'],
  'sandbox-square':   ['#844025','#391932','#ffd885'],
  'forest-picnic':    ['#155956','#0c2437','#9cedb8'],
  'christmas-garden': ['#16518a','#121842','#bef6ff']
};

function backdrop(ctx,room) {
  const [start,end,tint]=boards[room] ?? boards['garage-workshop'];
  const wash=ctx.createLinearGradient(0,0,350,176);
  wash.addColorStop(0,start);
  wash.addColorStop(1,end);
  ctx.fillStyle=wash;
  ctx.fillRect(0,0,350,176);
  ctx.save();
  ctx.fillStyle=tint;
  ctx.strokeStyle=tint;
  ctx.globalAlpha=.18;
  if (room==='breakfast') {
    ctx.globalAlpha=.085;
    for (let i=0;i<350;i+=32) ctx.fillRect(i,0,16,176);
    for (let i=0;i<176;i+=32) ctx.fillRect(0,i,350,16);
  } else if (room==='garage-workshop') {
    for (let y=8;y<176;y+=16) for (let x=7;x<350;x+=16) ctx.fillRect(x,y,1.5,1.5);
  } else {
    for (let y=12;y<190;y+=32) for (let x=12+(y%64===12?0:24);x<360;x+=48) {
      ctx.save();
      ctx.translate(x,y);
      ctx.beginPath();
      if (room==='unicorn-bedroom') {
        for (let i=0;i<4;i++) {
          ctx.lineTo(0,-7);
          ctx.lineTo(1.6,-1.6);
          ctx.rotate(Math.PI/2);
        }
        ctx.fill();
      } else if (room==='christmas-garden') {
        for (let i=0;i<6;i++) {
          ctx.moveTo(0,0); ctx.lineTo(0,-7);
          ctx.moveTo(-2,-5); ctx.lineTo(0,-3); ctx.lineTo(2,-5);
          ctx.rotate(Math.PI/3);
        }
        ctx.lineWidth=1.2;
        ctx.stroke();
      } else if (room==='forest-picnic') {
        for (let i=0;i<4;i++) {
          ctx.moveTo(3,0); ctx.arc(3,0,2.7,0,2*Math.PI);
          ctx.rotate(Math.PI/2);
        }
        ctx.fill();
      } else {
        // Twin ripples in the sand.
        for (const offset of [-2,2]) {
          ctx.moveTo(-7,offset); ctx.lineTo(-3,offset-2);
          ctx.lineTo(3,offset+1); ctx.lineTo(7,offset-1);
        }
        ctx.lineWidth=1.5;
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function laneWidth(gates) {
  const [[x,y],[u,v]]=gates.at(-1) ?? [[0,0],[36,0]];
  return Math.min(42,Math.max(24,Math.hypot(u-x,v-y)*.85));
}

// Find a clear margin once per crop, before baking its static map.
// Check spans, not just vertices. A passing rival can cross a corner
// between samples, and the focus car may leave the road entirely.
export function landmarkSpot(view) {
  const {route,gates,flag,history,circuit,project,scale}=view;
  const width=laneWidth(gates);
  if (!route.length || !circuit) return;
  const sites=[];
  for (const x of [48,302,82,268,150,200]) {
    for (const y of [47,129,88]) sites.push({x,y,room:35});
  }
  // The kitchen hairpin leaves only narrow corners by the table edge.
  for (const x of [33,317,79,255,175,220]) {
    for (const y of [33,143,76]) sites.push({x,y,room:26});
  }
  function clear([ax,ay],[bx,by],r) {
    for (const p of sites) {
      if (p.room<22) continue;
      const gap=clearance(ax-p.x,ay-p.y,bx-ax,by-ay)-r;
      p.room=Math.min(p.room,gap);
    }
  }
  for (let i=0;i<route.length;i++) clear(route[i],route[(i+1)%route.length],width/2+10);
  for (const [a,b] of gates) clear(a,b,10);
  if (flag) clear([flag.x,flag.y],[flag.x,flag.y],18);
  for (const {center,size,rotation} of circuit.mapSurfaces ?? []) {
    const [x,y]=project(center), c=Math.cos(rotation), s=Math.sin(rotation);
    for (const p of sites) {
      const dx=(p.x-x)*c-(p.y-y)*s, dy=(p.x-x)*s+(p.y-y)*c;
      const gap=Math.hypot(Math.max(0,Math.abs(dx)-size.x*scale/2),Math.max(0,Math.abs(dy)-size.y*scale/2));
      p.room=Math.min(p.room,gap-6);
    }
  }
  const offset=view.cars[1]?.seat===1 && (view.offset ??= seatOffset(view));
  const previous=[];
  for (const {cars} of history) {
    for (let i=0;i<cars.length;i++) {
      const point=cars[i].hidden ? null : project(cars[i]);
      if (point) {
        const from=previous[i] ?? point;
        clear(from,point,26);
        if (offset && i===view.focus) {
          const [dx,dy]=offset;
          const label=[point[0]+dx,point[1]+dy];
          clear([from[0]+dx,from[1]+dy],label,11);
          clear(point,label,5);
        }
      }
      previous[i]=point;
    }
  }
  let best;
  for (const p of sites) if (p.room>=22 && (!best || p.room>best.room)) best=p;
  return best;
}

function course(ctx,view) {
  const {room,route,gates,flag,circuit,project,scale}=view;
  backdrop(ctx,room);
  const width=laneWidth(gates);
  const mark=landmarkSpot(view);
  if (mark) printLandmark(ctx,circuit.id,mark.x,mark.y,mark.room/35);
  ctx.lineJoin='round';
  // Drop a cut edge under the ribbon. Rebuild the centreline only on
  // the static map so the road, surfaces and lap stay registered.
  ctx.save();
  ctx.beginPath();
  for (const [x,y] of route) ctx.lineTo(x,y+3);
  ctx.closePath();
  stroke(ctx,'#050b2f75',width+9);
  ctx.restore();
  ctx.beginPath();
  for (const point of route) ctx.lineTo(...point);
  ctx.closePath();
  stroke(ctx,ink,width+7);
  stroke(ctx,'#5271aa',width+4);
  ctx.setLineDash([9,10]);
  stroke(ctx,(boards[room] ?? boards['garage-workshop'])[2]+'c0',width+4);
  ctx.setLineDash([]);
  stroke(ctx,'#304980',width);
  // Tint the actual footprint, including the part that crosses the road.
  // The lap dashes, posts and chequers must still read above the material.
  if (circuit?.mapSurfaces?.length) {
    ctx.save();
    ctx.globalAlpha=.68;
    drawGround(ctx,circuit,project,scale,{markers:false});
    ctx.globalAlpha=.35;
    stroke(ctx,'#304980',width);
    ctx.restore();
  }
  ctx.setLineDash([5,7]);
  stroke(ctx,'#96b1da',1);
  ctx.setLineDash([]);
  gates.forEach((pair,i)=>gate(ctx,pair,i+1,i===gates.length-1 ? flag : null));
}

// The replay keeps sampled contacts, never a copy of the live particle pool.
// Project each rear wheel onto the miniature once. A seek in either direction
// will replay the same short spray, even with two surfaces under one axle.
const paint=Object.fromEntries(Object.entries(materials).map(([key,m])=>[
  key,m.tones.map(rgb=>'#'+rgb.toString(16).padStart(6,'0'))
]));
const lifetime=Math.max(...Object.values(materials).map(m=>m.life));

function wheelMarks({history,focus,room,path}) {
  const marks=[];
  for (let i=0;i<history.length;i++) {
    const pose=history[i].cars[focus];
    if (!path[i] || !pose.spray) continue;
    const [x,y]=path[i], c=Math.cos(pose.heading), s=Math.sin(pose.heading);
    const pair=[];
    for (const side of [-1,1]) {
      let kind=side<0 ? pose.left : pose.right;
      // The garage reports the same ground on the concrete and bridge.
      // Check each wheel in world units before scaling the car for the plan.
      if (kind==='table') {
        const wood=room==='garage-workshop' &&
          bridgeDeck(pose.x/100-.18*c+side*.146*s,pose.y/100-.18*s-side*.146*c)>0;
        kind=wood ? 'wood' : baseSurface[room];
      }
      if (!Object.hasOwn(materials,kind)) continue;
      const material=materials[kind];
      const seed=Math.sin(i*2.4+side);
      const back=8+3*seed, out=side*material.spread*((pose.landed?29:15)-6*seed);
      pair.push({x:x-6.5*c+side*6*s,y:y+6.5*s+side*6*c,
        dx:-back*c+out*s,dy:back*s+out*c,material,colour:paint[kind][seed<0?0:1]});
    }
    marks[i]=pair;
  }
  return marks;
}

function spray(ctx,view,index,blend) {
  const marks=view.marks ??= wheelMarks(view);
  if (!marks.length) return;
  const {history,path}=view;
  const time=history[index].time;
  const now=blend ? time+blend*(history[index+1].time-time) : time;
  ctx.save();
  for (let i=index;i>=0 && path[i];i--) {
    const age=now-history[i].time;
    if (age>=lifetime) break;
    if (!marks[i]) continue;
    for (const chip of marks[i]) {
      const m=chip.material, t=age/m.life;
      if (t>=1) continue;
      const x=chip.x+t*chip.dx, y=chip.y+t*chip.dy;
      const r=(1.4+m.size*35)*(1-t*.5);
      ctx.globalAlpha=1-t*t;
      ctx.fillStyle=chip.colour;
      if (m.stretch) {
        ctx.beginPath();
        ctx.arc(x,y,r,0,Math.PI*2);
        ctx.fill();
      } else {
        const h=r*Math.max(.5,m.thickness);
        ctx.fillRect(x-r,y-h,2*r,2*h);
      }
    }
  }
  ctx.restore();
}

function trail(ctx,path,from,to,start) {
  ctx.beginPath();
  let connected=!!start;
  if (start) ctx.moveTo(...start);
  for (let i=from;i<=to;i++) {
    if (!path[i]) { connected=false; continue; }
    if (connected) ctx.lineTo(...path[i]);
    else ctx.moveTo(...path[i]);
    connected=true;
  }
}

// Minimum separation over a whole linear move. Use relative motion
// against another car, and just the disc's motion against a fixed post.
function clearance(x,y,vx,vy) {
  const length2=vx*vx+vy*vy;
  const t=length2 ? Math.max(0,Math.min(1,-(x*vx+y*vy)/length2)) : 0;
  return Math.hypot(x+t*vx,y+t*vy);
}

// Pick one callout direction for the whole clip so the number cannot
// jump sides during a pass. Score only once, in the plan's 350 × 176 space.
function seatOffset({path,history,project,focus,gates,flag}) {
  // The label is painted last, above all four cars. Keep the indices
  // stable through a rescue so we never connect two different drivers.
  const rivals=history.map(({cars})=>cars.map((car,j)=>j===focus || car.hidden ? null : project(car)));
  const posts=gates.slice(0,-1).flat();
  const finish=gates.at(-1);
  const [[ax,ay],[bx,by]]=finish ?? [[0,0],[0,0]];
  const u=bx-ax,v=by-ay,length2=u*u+v*v;
  // A clip visiting all four margins still has room for this diagonal.
  let best=[16,15],least=Infinity;
  // Try short leaders first. Allow eight units for the disc and outline,
  // plus the rival's 16-unit envelope, the flag or a post as appropriate.
  // A close finish in the forest can block every direction at 46.
  // Try the two longer leaders only if no shorter one is clear.
  for (const radius of [26,32,39,46,54,62]) {
    for (let k=0;k<16;k++) {
      const dx=Math.round(radius*Math.cos(k*Math.PI/8)),dy=Math.round(radius*Math.sin(k*Math.PI/8));
      let cost=0;
      for (let i=0;i<path.length && cost<least;i++) {
        if (!path[i]) continue;
        const x=path[i][0]+dx, y=path[i][1]+dy;
        if (x<9 || x>341 || y<9 || y>167) { cost=Infinity; break; }
        const end=path[i+1] ?? path[i];
        const vx=end[0]-path[i][0],vy=end[1]-path[i][1];
        for (let j=0;j<rivals[i].length;j++) {
          const other=rivals[i][j];
          if (!other) continue;
          const [rx,ry]=other, [sx,sy]=rivals[i+1]?.[j] ?? other;
          cost+=Math.max(0,24-clearance(x-rx,y-ry,vx-(sx-rx),vy-(sy-ry)));
        }
        for (const [px,py] of posts) cost+=Math.max(0,12-clearance(x-px,y-py,vx,vy));
        if (length2) {
          const t=Math.max(0,Math.min(1,((x-ax)*u+(y-ay)*v)/length2));
          cost+=Math.max(0,13-Math.hypot(x-ax-u*t,y-ay-v*t));
          cost+=Math.max(0,19-clearance(x-flag.x,y-flag.y,vx,vy));
        }
      }
      if (cost<least) { best=[dx,dy]; least=cost; }
      if (!cost) return best;
    }
  }
  return best;
}

function between(a,b,t) {
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}

// Heading can cross ±π. Hold at a broken trail until the recorded
// disappearance, and never interpolate from an invisible rescue pose.
function drawCar(ctx,view,poses,next,i,t,point) {
  const car=poses[i], target=next?.[i];
  if (car.hidden) return;
  let heading=car.heading, lift=car.jump ?? 0;
  if (target && !target.hidden) {
    lift+=t*((target.jump ?? 0)-lift);
    const delta=target.heading-heading;
    heading+=t*Math.atan2(Math.sin(delta),Math.cos(delta));
    point??=between(view.project(car),view.project(target),t);
  }
  // Height changes continuously. Keep the lamps on the recorded tick.
  view.toys(ctx,i,point ?? view.project(car),heading,car,lift);
}

export function drawFinish(ctx,view,index,blend=0) {
  // Allocate the map only when the player opens the replay.
  if (!view.map) {
    const map=document.createElement('canvas');
    map.width=700;map.height=352;
    const bg=map.getContext('2d');
    if (bg) {
      bg.scale(2,2);
      course(bg,view);
      view.map=map;
    }
  }
  if (view.map) ctx.drawImage(view.map,0,0,350,176);
  else course(ctx,view);
  ctx.lineJoin='round';
  const poses=view.history[index].cars;
  const next=blend>0 ? view.history[index+1]?.cars : null;
  const a=view.path[index], b=view.path[index+1];
  const split=next && a && b ? between(a,b,blend) : null;
  const point=split ?? a;
  if (point) spray(ctx,view,index,split ? blend : 0);
  trail(ctx,view.path,split ? index+1 : index,view.path.length-1,split);
  ctx.setLineDash([3,4]);
  stroke(ctx,ink,4);
  stroke(ctx,'#b5eaff',2);
  ctx.setLineDash([]);
  trail(ctx,view.path,0,index);
  if (split) ctx.lineTo(...split);
  stroke(ctx,ink,5);
  stroke(ctx,view.cars[view.focus].rim,3);
  view.toys ??= replayCars(view.cars);
  const car=view.cars[view.focus];
  const offset=point && view.cars[1]?.seat===1 && (view.offset ??= seatOffset(view));
  // Run the leader behind both cars. Keep the selected car on top in
  // a photo finish, even if both players chose the same livery.
  if (offset) {
    ctx.beginPath();
    ctx.moveTo(...point);
    ctx.lineTo(point[0]+offset[0],point[1]+offset[1]);
    stroke(ctx,ink,4);
    stroke(ctx,car.rim,2);
  }
  for (let i=poses.length-1;i>=0;i--) {
    if (i!==view.focus) drawCar(ctx,view,poses,next,i,blend);
  }
  if (!point) return;
  drawCar(ctx,view,poses,next,view.focus,blend,point);
  if (offset) {
    const x=point[0]+offset[0], y=point[1]+offset[1];
    ctx.beginPath();
    ctx.arc(x,y,7,0,Math.PI*2);
    ctx.fillStyle=car.rim;
    ctx.fill();
    stroke(ctx,ink,1.5);
    ctx.fillStyle=ink;
    ctx.font='bold 11px system-ui';
    ctx.textAlign='center';
    ctx.fillText(String(view.focus+1),x,y+4);
  }
}
