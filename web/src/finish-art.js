import {replayCars} from './replay-cars.js';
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
  return {cars,focus,history,project,room:circuit?.trackID ?? state.track,
    route:(circuit?.route ?? []).map(project),
    gates:gates.map(pair=>pair.map(project)),path:history.map(({cars})=>cars[focus].hidden?null:project(cars[focus]))};
}

function stroke(ctx,colour,width) {
  ctx.strokeStyle=colour;
  ctx.lineWidth=width;
  ctx.stroke();
}

function gate(ctx,[[x,y],[u,v]],number,finish) {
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
  }
  ctx.restore();
  // Leave a flag above the line even if the leader covers the whole band.
  if (finish) {
    const [px,py]=y<v?[x,y]:[u,v];
    ctx.fillStyle=ink;
    ctx.fillRect(px-2,py-21,19,13);
    ctx.fillRect(px-2,py-9,4,6);
    ctx.fillStyle=paper;
    ctx.fillRect(px-1,py-19,2,16);
    for (let i=0;i<4;i++) ctx.fillRect(px+1+i*3.5,py-19+(i%2)*4.5,3.5,4.5);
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

function course(ctx,{room,route,gates}) {
  backdrop(ctx,room);
  ctx.lineJoin='round';
  ctx.beginPath();
  for (const point of route) ctx.lineTo(...point);
  ctx.closePath();
  const [[x,y],[u,v]]=gates.at(-1) ?? [[0,0],[36,0]];
  const width=Math.min(42,Math.max(24,Math.hypot(u-x,v-y)*.85));
  stroke(ctx,ink,width+7);
  stroke(ctx,'#6285bc',width+3);
  stroke(ctx,'#304980',width);
  ctx.setLineDash([5,7]);
  stroke(ctx,'#96b1da',1);
  ctx.setLineDash([]);
  gates.forEach((pair,i)=>gate(ctx,pair,i+1,i===gates.length-1));
}

function trail(ctx,path,from,to) {
  ctx.beginPath();
  let connected=false;
  for (let i=from;i<=to;i++) {
    if (!path[i]) { connected=false; continue; }
    if (connected) ctx.lineTo(...path[i]);
    else ctx.moveTo(...path[i]);
    connected=true;
  }
}

export function drawFinish(ctx,view,index) {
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
  trail(ctx,view.path,index,view.path.length-1);
  ctx.setLineDash([3,4]);
  stroke(ctx,'#b5eaff',2);
  ctx.setLineDash([]);
  trail(ctx,view.path,0,index);
  stroke(ctx,ink,5);
  stroke(ctx,view.cars[view.focus].rim,3);
  const poses=view.history[index].cars;
  const toy=view.toys ??= replayCars(view.cars);
  // The selected car stays legible in a photo finish, even with two
  // identical liveries. Draw its numbered seat above the body in a duel.
  for (let i=poses.length-1;i>=0;i--) {
    if (i!==view.focus && !poses[i].hidden) toy(ctx,i,view.project(poses[i]),poses[i].heading);
  }
  const pose=poses[view.focus], car=view.cars[view.focus];
  if (pose.hidden) return;
  const point=view.project(pose);
  toy(ctx,view.focus,point,pose.heading);
  if (view.cars[1]?.seat===1) {
    const x=point[0], y=point[1]-16;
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
