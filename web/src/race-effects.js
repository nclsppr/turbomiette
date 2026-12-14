import * as T from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { projectedNorth } from './race-camera.js';
import { preferences } from './race-settings.js';
import { makeDriftSparks } from './drift-effect.js';

const ink = '#10172d', colors = ['#62f5f2','#ffe43b'];
// Small, unlit chips in world units. The palette and proportions belong to
// each particle, so a leaf stays a leaf even as the tire reaches the cloth.
function debris(a,b,life,rise,spread,size,length,thickness,flutter=0,stretch=0) {
  return {tones:[new T.Color(a),new T.Color(b)],life,rise,spread,size,length,thickness,flutter,stretch};
}
function drop(a,b,life,rise,spread,size,stretch) {
  return debris(a,b,life,rise,spread,size,1,1,0,stretch);
}
const surfaces = {
  toast:  debris(0xffcd6f,0xdb8d42,.34,.082,.33,.027,1.2,.8),
  cloth:  debris(0xffdfff,0xc3b5f7,.41,.107,.25,.020,2.1,.42,.025),
  metal:  debris(0xa1b6cb,0xffcf79,.21,.054,.44,.014,3.3,.75),
  sand:   debris(0xf6bf65,0xffe6a3,.26,.068,.48,.021,1,.88),
  earth:  debris(0xdeb05b,0xacc964,.42,.122,.37,.036,1.6,.24,.048),
  snow:   debris(0xf6faff,0xbedaff,.49,.138,.28,.033,1,.86,.021),
  ice:    debris(0xb8edff,0xeaffff,.28,.091,.53,.019,2,.48),
  wood:   debris(0xd89a54,0xffdaa1,.23,.053,.29,.014,1.8,.56),
  ruler:  debris(0xffed9a,0xffcd5a,.19,.040,.24,.012,1.3,.66),
  jam:    drop(0xe82f62,0x971440,.32,.108,.27,.030,.4),
  coffee: drop(0x854020,0xdd8f47,.27,.103,.38,.023,.8),
  oil:    drop(0x3c415c,0x63759c,.24,.074,.31,.024,.6)
};
const baseSurface = {
  breakfast:'toast','unicorn-bedroom':'wood','garage-workshop':'metal',
  'sandbox-square':'sand','forest-picnic':'earth','christmas-garden':'snow'
};

// Keep high contrast against both the snow and the dark garage. Only repaint a
// texture on a change of text. A billboard remains legible as the duel zooms out.
function badge(parent, width, height, name) {
  const canvas = document.createElement('canvas');
  canvas.width = width * 3; canvas.height = height * 3;
  const ctx = canvas.getContext('2d');
  ctx.scale(3,3);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(new T.SpriteMaterial({map:texture, transparent:true,
    depthTest:false, depthWrite:false, toneMapped:false}));
  sprite.name = name;
  sprite.renderOrder = 20;
  sprite.frustumCulled = false;
  parent.add(sprite);
  let previous, tint, direction;
  function paint(text,color,arrow=null) {
    if (previous === text && tint === color && direction === arrow) return;
    previous = text; tint = color; direction = arrow;
    ctx.clearRect(0,0,width,height);
    ctx.beginPath(); ctx.roundRect(2,2,width-4,height-4,9);
    ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + (height - 13) + 'px system-ui, sans-serif';
    if (arrow!==null) {
      ctx.save(); ctx.translate(18,height/2); ctx.rotate(arrow*Math.PI/2);
      ctx.beginPath(); ctx.moveTo(-7,0); ctx.lineTo(0,-7); ctx.lineTo(7,0);
      ctx.moveTo(0,-7); ctx.lineTo(0,8);
      ctx.lineWidth=3.5; ctx.lineCap='round'; ctx.lineJoin='round'; ctx.stroke();
      ctx.restore();
    }
    const gap=arrow===null ? 0 : 25;
    ctx.fillText(text,(width+gap)/2,height/2+.5,width-16-gap);
    texture.needsUpdate = true;
  }
  return {sprite,paint};
}

const ground=Math.cos(Math.PI/12), lift=Math.sin(Math.PI/12);

// Only one of the ground ring and the heading marker is drawn. The eight
// in-between sizes share one small texture. Turning never repaints the canvas.
function duelHeading(scene,i) {
  const canvas=document.createElement('canvas');
  canvas.width=384; canvas.height=192;
  const ctx=canvas.getContext('2d');
  ctx.scale(2,2);
  ctx.lineJoin='round';
  for(let n=0;n<8;n++) {
    const t=(n+1)/8, radius=14.5-2.5*t, line=1.25+1.5*t;
    ctx.save();
    ctx.translate(24+(n%4)*48,24+Math.floor(n/4)*48);
    // Paint the pointer behind the bright rim, leaving the centre transparent.
    ctx.beginPath();
    ctx.arc(0,0,radius,0,Math.PI*2);
    ctx.lineWidth=line+3*t; ctx.strokeStyle=ink; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(radius-2*t,-7*t);
    ctx.lineTo(radius+9*t,0);
    ctx.lineTo(radius-2*t,7*t);
    ctx.closePath();
    ctx.lineWidth=3*t; ctx.stroke(); ctx.fillStyle=colors[i]; ctx.fill();
    ctx.beginPath();
    ctx.arc(0,0,radius,0,Math.PI*2);
    ctx.lineWidth=line; ctx.strokeStyle=colors[i]; ctx.stroke();
    ctx.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.repeat.set(.25,.5);
  const marker=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthTest:false,
    depthWrite:false,toneMapped:false}));
  marker.name='Duel heading '+(i+1);
  marker.renderOrder=8;
  marker.visible=false;
  scene.add(marker);
  return (ring,p,px,separation)=>{
    // At 30 pixels the car is still readable. Keep both original rings in
    // a close pass, even if the camera is still zooming in after a split.
    const size=T.MathUtils.smoothstep(30-.634/px,0,10);
    const frame=Math.round(8*size*T.MathUtils.smoothstep(separation,46,58))-1;
    marker.visible=ring.visible && frame>=0;
    if(!marker.visible) return 0;
    ring.visible=false;
    marker.position.copy(ring.position);
    marker.scale.set(48*px,48*px,1);
    map.offset.set((frame%4)*.25,frame < 4 ? .5 : 0);
    // Project the car's forward vector through the 15° overhead camera.
    marker.material.rotation=Math.atan2(Math.sin(p.heading)*ground,Math.cos(p.heading));
    return 16+7*(frame+1)/8;
  };
}

function humanMarker(scene,i,duel) {
  const ring = new T.Mesh(new T.RingGeometry(.29,.317,40),new T.MeshBasicMaterial({
    color:colors[i], depthTest:false, depthWrite:false, transparent:true, opacity:.84, toneMapped:false
  }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 8; scene.add(ring);
  const label = duel && badge(scene,46,32,'J'+(i+1));
  const heading = duel && duelHeading(scene,i);
  const sparks = makeDriftSparks(scene);
  let rumbleAt = -1;
  return (state,input,dt,viewport,driverView,reduced,overview) => {
    const p = state.racers[i], bits = p.events ?? state.events;
    if(!state.paused || reduced)sparks(p,dt,!!(bits & 16),reduced);
    ring.visible = state.camera.height>2 && !driverView && !p.falling && !p.eliminated && !p.rescueMark;
    ring.position.set(p.x/100,p.height+.025,-p.y/100);
    if (label) {
      label.paint((document.documentElement.lang==='en'?'P':'J')+(i+1),colors[i]);
      const span = overview?.duelSpan || state.camera.height;
      const px = span / viewport;
      const tag = label.sprite;
      tag.visible = ring.visible && !p.finished;
      tag.scale.set(px*46,px*32,1);
      const other = state.racers[1-i];
      // Stack vertically for a side-by-side pass. Keep each label at the car's x.
      const dy = (other.y-p.y)/100*ground + (other.height-p.height)*lift;
      const dx = (other.x-p.x)/100;
      const paired = !other.finished && !other.eliminated && !other.falling && !other.rescueMark;
      ring.visible = tag.visible;
      const reach = heading(ring,p,px,paired ? Math.hypot(dx,dy)/px : Infinity);
      const gap = Math.max(.31+px*18, (reach+18)*px/ground);
      const close = paired && Math.abs(dx) < 51*px && Math.abs(dy) < 2*gap*ground + 34*px;
      const north = projectedNorth(p,state.camera,overview?.deck ?? state.camera.y);
      const top = span*(.5 + (overview?.duelShift ?? 0));
      const ceiling = top - span*(overview?.hudFraction ?? 0);
      const floor = top - span*(1 - (overview?.touchFraction ?? 0));
      const clearance = gap*ground + 18*px;
      tag.position.copy(ring.position);
      if (close && (Math.max(north,north+dy)+clearance > ceiling ||
                    Math.min(north,north+dy)-clearance < floor)) {
        // Neither name fits between the drivers. Put both on the outside
        // instead of hiding one behind a timer or a touch control.
        const left = dx > 0 || (dx === 0 && i === 0);
        tag.position.x += (left ? -1 : 1) * (Math.max(.317,reach*px)+25*px);
      } else {
        const below = close ? dy > 0 || (dy === 0 && i === 1) : north+clearance > ceiling;
        tag.position.z += (below ? 1 : -1) * gap;
      }
    }
    if (preferences.haptics && Number.isInteger(input?.padIndex) && (bits & 59) && state.roundTime >= rumbleAt) {
      rumbleAt = state.roundTime + .13;
      // Never direct an effect to an unassigned pad or to a phone held by the other player.
      try {
        const actuator = navigator.getGamepads?.()[input.padIndex]?.vibrationActuator;
        const impact = !!(bits & 10);
        actuator?.playEffect?.('dual-rumble',{duration:impact ? 75 : 105,
          weakMagnitude:impact ? .16 : .33, strongMagnitude:impact ? .45 : .10})?.catch(()=>{});
      } catch { /* Optional, including browsers where controller access is restricted. */ }
    }
  };
}

// Debris spins about X and Z, but its heading never changes after launch.
// Reuse the Y half-angle in the same XYZ order as Quaternion.setFromEuler.
function tumble(out, yaw, x, z) {
  const cx=Math.cos(x/2), sx=Math.sin(x/2), cy=yaw.w, sy=yaw.y;
  const cz=Math.cos(z/2), sz=Math.sin(z/2);
  return out.set(sx*cy*cz+cx*sy*sz, cx*sy*cz-sx*cy*sz,
                 cx*cy*sz+sx*sy*cz, cx*cy*cz-sx*sy*sz);
}

// An unlit particle needs no UV seams or face normals. Store the two
// silhouettes in one indexed buffer so a mixed trail stays one draw.
const chipIndices=8*3, dropIndices=20*3;
function grainGeometry(liquids) {
  const chip=new T.OctahedronGeometry(1).getAttribute('position');
  const positions=liquids
    ? [...chip.array,...new T.IcosahedronGeometry(1).getAttribute('position').array]
    : chip.array;
  const raw=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const geometry=mergeVertices(raw);
  geometry.setDrawRange(0,chipIndices);
  return geometry;
}

// Both rear axles share a single draw. Debris leaves the tire at an angle,
// while a boost plume trails along the chassis axis at launch.
function wheelDust(scene,state,light) {
  const capacity = light ? 20 : 60;
  const liquids = !light && (state.track==='breakfast' || state.track==='garage-workshop');
  const mesh = new T.InstancedMesh(grainGeometry(liquids),
    new T.MeshBasicMaterial({toneMapped:false}),capacity);
  mesh.name = 'Tire debris'; mesh.frustumCulled = false; mesh.visible = false;
  // Positions are already in world space. Stream only the packed live
  // particles, keeping the same range object after the backend clears it.
  mesh.matrixAutoUpdate = false;
  const matrices=mesh.instanceMatrix.setUsage(T.StreamDrawUsage);
  // Compose into the packed draw buffer. Cache views once, so each visible
  // particle needs neither a temporary copy of its 16 floats nor a new view.
  const slots=Array.from({length:capacity},(_,i)=>
    matrices.array.subarray(i*matrices.itemSize,(i+1)*matrices.itemSize));
  const live={start:0,count:0};
  const ground=surfaces[baseSurface[state.track]] ?? surfaces.wood;
  const plume=[new T.Color(0x71f8ff),new T.Color(0xffffd6)];
  mesh.setColorAt(0,ground.tones[0]);
  // DynamicDrawUsage would upload the colours even on frames where only
  // positions change. These palette entries are shared and immutable.
  const tones=new Array(capacity);
  scene.add(mesh);
  const pool = Array.from({length:capacity},()=>({age:1,life:0,launch:new T.Quaternion()}));
  const ordered=light ? null : new Array(capacity);
  const axles = Array.from({length:state.duel?2:1},()=>({airborne:false,speed:null}));
  const up = new T.Vector3(0,1,0), tangent = new T.Vector3();
  const origin = new T.Vector3(), position = new T.Vector3(), scale = new T.Vector3();
  const rotation = new T.Quaternion(), angles = new T.Euler(), matrix = new T.Matrix4();
  let next=0, untilEmission=0, side=1, limit=capacity;
  return (state,dt,hide,low) => {
    if (hide) {
      if (mesh.visible) for (const grain of pool) grain.life=0;
      for(const axle of axles) { axle.airborne=false; axle.speed=null; }
      mesh.visible=false;
      mesh.count=untilEmission=0;
      return;
    }
    if (!(dt>0) || !Number.isFinite(dt) || state.paused) return;
    const budget = low ? 20 : capacity;
    if(budget<limit) {
      // A quality change can happen anywhere around the ring. Keep the
      // newest live trail, packing older or expired slots at the next write.
      let kept=0, free=limit;
      for(let i=1;i<=limit;i++) {
        const g=pool[(next+limit-i)%limit];
        if(kept<budget && g.age+dt<g.life) ordered[kept++]=g;
        else { g.life=0; ordered[--free]=g; }
      }
      for(let i=0;i<limit;i++) {
        const slot=i<budget ? (next+budget-1-i)%budget : i;
        pool[slot]=ordered[i];
      }
    }
    limit=budget;
    // Start immediately, then carry the fraction of a tick left at each
    // frame boundary, including when changing quality. A missed whole tick
    // is discarded: we only know the current axle pose after a stall.
    if(untilEmission>0)untilEmission-=dt/(low ? .08 : .04);
    const rolling=untilEmission<=1e-12 && state.phase==='racing';
    if(rolling) {
      untilEmission=untilEmission<=-1 ? 1 : Math.min(1,untilEmission+1);
      side*=-1;
    }
    const previous=next;
    for(let i=0;i<axles.length;i++) {
      const p=state.racers[i], axle=axles[i];
      if(state.phase!=='racing' || p.finished || p.falling || p.eliminated || p.rescueLift>0) {
        axle.airborne=false; axle.speed=null; continue;
      }
      const airborne=p.jumpHeight>=.02, landing=axle.airborne && !airborne;
      const previousSpeed=axle.speed??p.speed;
      axle.airborne=airborne;
      axle.speed=p.speed;
      if(!landing && (!rolling || p.speed<80 || (!p.boosting && Math.abs(p.drift)<.09 && p.speed<160)))continue;
      const jet=rolling && p.boosting;
      if(airborne && !jet)continue;
      const chassisHeight=p.height+(p.chassisLift??0);
      rotation.setFromEuler(angles.set(p.chassisBank??p.bank??0,p.heading,p.pitch??0,'YZX'));
      if(!airborne) {
        const c=Math.cos(p.heading),s=Math.sin(p.heading);
        const acceleration=Math.min(1,Math.abs(p.speed-previousSpeed)/(dt*500));
        const force=landing ? 1 : Math.min(1,Math.abs(p.drift)+.35*acceleration);
        // A touchdown lifts a short fan from both tires, even between emission ticks.
        const grains=landing ? (low?2:4) : !low && force>.55 ? 2 : 1;
        for(let n=0;n<grains;n++) {
          const wheel=n%2 ? -side : side;
          const material=wheel>0 ? p.rearRightSurface : p.rearLeftSurface;
          if(material===null)continue;
          const surface=surfaces[material??p.surface]??ground;
          const g=pool[next++ % limit];
          const spin=next*2.399963, variance=Math.sin(spin);
          const spread=surface.spread*(1+force*.65+.16*variance);
          const back=.21+Math.min(1,p.speed/430)*.29+.065*Math.cos(spin);
          g.age=0; g.life=surface.life*(1+.12*variance); g.power=false;
          // Use the same local launch points as RacingVFX, including cross-slope.
          origin.set(-.18,.026,wheel*.146).applyQuaternion(rotation);
          g.x=p.x/100+origin.x; g.z=-p.y/100+origin.z;
          g.y=chassisHeight+origin.y;
          // The chassis can pitch up near the plank while the rear tires
          // are still on flat sand. Keep the full grain above that floor.
          if(surface===surfaces.sand)g.y=Math.max(.026,g.y);
          g.vx=-back*c+spread*s*wheel; g.vy=0; g.vz=back*s+spread*c*wheel;
          g.h=surface.rise*(.76+force*.52+.21*variance);
          g.size=surface.size*(.9+.18*variance+.16*force);
          g.tone=surface.tones[variance>0?1:0]; g.surface=surface;
          g.spin=spin;
          // Freeze the car's lateral axis at launch, even across a turn.
          if(surface.flutter) { g.rightX=s; g.rightZ=c; }
          if(!surface.stretch)g.launch.setFromAxisAngle(up,p.heading+spin);
        }
      }
      if(jet) {
        const g=pool[next++ % limit];
        g.age=0;g.life=.22;g.power=true;
        // The nozzle and thrust follow the smoothed chassis pose across
        // crests. Keep that pose once the car has moved on.
        g.launch.copy(rotation);
        origin.set(-.32,.09,side*.08).applyQuaternion(rotation);
        g.x=p.x/100+origin.x; g.y=chassisHeight+origin.y; g.z=-p.y/100+origin.z;
        position.set(-.67,0,0).applyQuaternion(rotation);
        g.vx=position.x; g.vy=position.y; g.vz=position.z; g.h=.022;
        g.tone=plume[side<0?0:1];
      }
    }
    // Keep sampling the axles even at rest. An empty pool still has to
    // detect a landing between emission ticks, or a boost in mid-air.
    if (!mesh.visible && next===previous) { mesh.count=0; return; }
    let count=0, first=limit, last=-1, hasDrop=false;
    for(let i=0;i<limit;i++) {
      const g=pool[i];
      if(g.age>=g.life) continue;
      // A fresh particle belongs to the current car pose, even after
      // a stall. Bound its first step like RacingVFX, then age normally.
      g.age+=g.age===0 ? Math.min(dt,.1) : dt;
      const t=g.age/g.life;
      if(t>=1)continue;
      const arc=4*t*(1-t);
      let distance=g.age*(g.power?1:1-.32*t), height=arc*g.h, flutter=0;
      if(!g.power && g.surface===surfaces.sand) {
        // A single skip inside the same lifetime. The second flight takes
        // a third as long, so the same gravity gives a ninth of the rise.
        if(t<.75) {
          const u=t*4/3;
          height=4*u*(1-u)*g.h-.014*u;
        } else {
          const u=4*t-3;
          height=4*u*(1-u)*g.h/9-.014-.006*u;
          // Match the first arc at .75*(1-.32*.75), then brake to rest.
          distance=g.life*(.57+.04*u*(2-u));
        }
      }
      position.set(g.x+g.vx*distance,g.y+g.vy*distance+height,g.z+g.vz*distance);
      if(!g.power && g.surface.flutter) {
        flutter=g.surface.flutter*arc*Math.sin(g.spin+8*t);
        position.x+=g.rightX*flutter;
        position.z+=g.rightZ*flutter;
      }
      if(g.power) {
        scale.set(.18*(1-t),.032*(1-t*t),.023*(1-t));
      } else {
        const size=g.size*(1-t*t);
        if(g.surface.stretch) {
          hasDrop=true;
          // Differentiate the same flight path as the centre. Let the drop
          // round out at the apex, keeping volume as the long axis stretches.
          const travel=1-.64*t, vertical=1-2*t;
          tangent.set(g.vx*travel,4*g.h*vertical/g.life,g.vz*travel).normalize();
          rotation.setFromUnitVectors(up,tangent);
          const length=1+g.surface.stretch*vertical*vertical;
          const radius=size/Math.sqrt(length);
          scale.set(radius,size*length,radius);
        } else {
          tumble(rotation,g.launch,g.spin+t*4,t*3+12*flutter);
          scale.set(size*g.surface.length,size*g.surface.thickness,size);
        }
      }
      // Expired particles leave gaps in the pool. Compare colours at the
      // packed draw index after skipping those gaps.
      if(tones[count]!==g.tone) {
        tones[count]=g.tone;
        mesh.setColorAt(count,g.tone);
        first=Math.min(first,count);
        last=count;
      }
      matrix.elements=slots[count++];
      matrix.compose(position,g.power ? g.launch : rotation,scale);
    }
    mesh.count=count; mesh.visible=count>0;
    if(count) {
      // Never exceed the original 8 triangles per pool slot. Keep the
      // coarser outline on dry ground and after a quality downgrade.
      if(liquids) {
        const smooth=hasDrop && !low && count*dropIndices<=limit*chipIndices;
        mesh.geometry.setDrawRange(smooth ? chipIndices : 0,smooth ? dropIndices : chipIndices);
      }
      // Every live matrix was rewritten. Even if rendering skipped a frame,
      // the current prefix supersedes the previous one, including on shrink.
      live.count=count*matrices.itemSize;
      matrices.updateRanges[0]=live;
      matrices.needsUpdate=true;
    }
    if(last>=0) {
      // Use a single RGB range, also covering any writes not yet rendered.
      const colors=mesh.instanceColor, pending=colors.updateRanges[0];
      const start=first*3, end=(last+1)*3;
      if(pending) {
        const previousEnd=pending.start+pending.count;
        pending.start=Math.min(start,pending.start);
        pending.count=Math.max(end,previousEnd)-pending.start;
      } else colors.addUpdateRange(start,end-start);
      colors.needsUpdate=true;
    }
  };
}

function gateSign(camera,track) {
  const {sprite,paint} = badge(camera,176,34,'Next gate');
  sprite.visible=false;
  return (state,enabled,viewport) => {
    const p=state.racers[0];
    sprite.visible=enabled && state.phase==='racing' && !p.finished && !p.falling &&
      !p.eliminated && !p.rescueMark && !(p.recovery>0);
    if (!sprite.visible) return;
    const target=track.checkpoints[p.gates] ?? track.finish;
    const dx=target.x-p.x, dy=target.y-p.y;
    // Use the same bearing as the HUD, especially around a gap or when
    // approaching from behind. Older WASM only exposed the gate coordinates.
    const bearing=Number.isFinite(p.guideHeading) ? p.guideHeading : Math.atan2(dy,dx);
    const error=bearing-p.heading;
    const turn=Math.atan2(Math.sin(error),Math.cos(error));
    // A speed-dependent approach cue. Only suggest slowing when the target
    // needs a significant turn. Do not prescribe a route between the gates.
    const brake=p.speed>115 && Math.abs(turn)>.66 && Math.hypot(dx,dy)<p.speed*1.35;
    // Eight fixed angles keep the cached badge sharp without a redraw per frame.
    const arrow=Math.round(-turn*4/Math.PI)/2;
    const english=document.documentElement.lang==='en';
    const targetName=target===track.finish ? (english?'FINISH':'LIGNE') : (english?'GATE ':'PORTE ')+(p.gates+1);
    if (p.missedCheckpoint) {
      if (p.returningToGate) paint(english?'GO BACK':'REVIENS','#ffe43b',arrow);
      else paint(english?'DRIVE THROUGH':'TRAVERSE','#66f5e9',arrow);
    } else {
      paint(brake ? targetName+(english?' · BRAKE':' · FREIN') : targetName,brake?'#ffb271':'#ffe43b',arrow);
    }
    const height=2*Math.tan(camera.fov*Math.PI/360);
    const scale=height*Math.min(1/viewport, camera.aspect/218);
    sprite.scale.set(176*scale,34*scale,1);
    sprite.position.set(0,.18*height,-1);
  };
}

export function raceEffects(scene,camera,state,track,light) {
  const humans = [humanMarker(scene,0,state.duel)];
  if (state.duel) humans.push(humanMarker(scene,1,true));
  const dust = wheelDust(scene,state,light);
  const gate = track && !state.duel ? gateSign(camera,track) : null;
  return (state,input,dt,height,driverView,reduced,low,overview) => {
    const viewport = Math.max(220,Math.min(940,height));
    humans[0](state,input,dt,viewport,driverView,reduced,overview);
    humans[1]?.(state,input.second,dt,viewport,driverView,reduced,overview);
    dust(state,dt,reduced || driverView,low);
    gate?.(state,driverView && preferences.gates,viewport);
  };
}
