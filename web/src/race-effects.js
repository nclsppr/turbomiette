import * as T from 'three/webgpu';
import { chipGeometry, mixedGeometry, particleBatch, composePose, writePose, uploadRange } from './particle-geometry.js';
import { projectedNorth } from './race-camera.js';
import { preferences } from './race-settings.js';
import { makeDriftSparks } from './drift-effect.js';
import { bedroomRampHeight, nearBedroomEdge, jetFloor, woodFoot, clearParticleTips, onBed, onToast, bridgeDeck, bridgeHeight, plankHeight, rootHeight, rugContactLift, rugTop, rulerEdge, rulerHeight, toastHeight, breadHeight, tableHeight, coffeeHeight, oilEdge, oilHeight } from './tire-contact.js';
import { makeTirePrints } from './tire-prints.js';
import { duelColours as colors } from './duel-colours.js';

const ink = '#10172d';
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
function duelTag(scene,i) {
  const canvas = document.createElement('canvas');
  canvas.width = 46 * 3; canvas.height = 32 * 3;
  const ctx = canvas.getContext('2d');
  ctx.scale(3,3);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(new T.SpriteMaterial({map:texture, transparent:true,
    depthTest:false, depthWrite:false, toneMapped:false}));
  sprite.name = 'J'+(i+1);
  sprite.renderOrder = 20;
  sprite.frustumCulled = false;
  scene.add(sprite);
  let previous;
  function paint(text) {
    if (previous===text) return;
    previous=text;
    ctx.clearRect(0,0,46,32);
    ctx.beginPath(); ctx.roundRect(2,2,42,28,9);
    ctx.fillStyle = colors[i]; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(text,23,16.5,30);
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
  return (ring,p,px,separation,room)=>{
    // At 30 pixels the car is still readable. Keep both original rings in
    // a close pass, even if the camera is still zooming in after a split.
    const size=T.MathUtils.smoothstep(30-.634/px,0,10);
    const frame=Math.round(8*size*T.MathUtils.smoothstep(separation,46,58))-1;
    const t=(frame+1)/8, radius=16+7*t;
    const scale=Math.min(1,room/radius);
    // At the camera's zoom limit, fit the arrow between the HUD and keys.
    // Keep the ground ring if the tip would disappear into the car's nose.
    marker.visible=ring.visible && frame>=0 &&
      (scale===1 || (room>=13 && (14.5+6.5*t)*px*scale>=.38));
    if(!marker.visible) return 0;
    ring.visible=false;
    marker.position.copy(ring.position);
    marker.scale.set(48*px*scale,48*px*scale,1);
    map.offset.set((frame%4)*.25,frame < 4 ? .5 : 0);
    // Project the car's forward vector through the 15° overhead camera.
    marker.material.rotation=Math.atan2(Math.sin(p.heading)*ground,Math.cos(p.heading));
    return radius*scale;
  };
}

// Fold a short nose into the existing annulus. Its centre stays open over
// the driver, and both edges carry ink even on the snow or the ice.
function soloRing() {
  const sides=40, geometry=new T.RingGeometry(.302,.386,sides);
  const {position,uv}=geometry.attributes;
  for(let i=0;i<=sides;i++) {
    const outer=i+sides+1, steps=Math.min(i,sides-i);
    if(steps<2) {
      const angle=i*2*Math.PI/sides, radius=steps===0 ? .532 : .443;
      position.setXY(outer,radius*Math.cos(angle),radius*Math.sin(angle));
    }
    uv.setXY(i,0,.5);
    uv.setXY(outer,1,.5);
  }
  // One radial strip, independent of screen size. No extra mesh or redraw
  // when steering, and the same unlit colours as the two-player markers.
  const edge=[16,23,45,255], aqua=[98,245,242,255];
  const map=new T.DataTexture(new Uint8Array([edge,aqua,aqua,aqua,aqua,edge,edge,edge].flat()),8,1);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  const ring=new T.Mesh(geometry,new T.MeshBasicMaterial({
    map, depthTest:false, depthWrite:false, transparent:true, toneMapped:false
  }));
  ring.name='Solo heading';
  return ring;
}

function humanMarker(scene,i,duel,inkAt) {
  const ring = duel ? new T.Mesh(new T.RingGeometry(.29,.317,40),new T.MeshBasicMaterial({
    color:colors[i], depthTest:false, depthWrite:false, transparent:true, opacity:.84, toneMapped:false
  })) : soloRing();
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 8; scene.add(ring);
  const label = duel && duelTag(scene,i);
  const heading = duel && duelHeading(scene,i);
  const sparks = makeDriftSparks(scene,inkAt);
  let rumbleAt = -1;
  return (state,input,dt,viewport,driverView,reduced,overview) => {
    const p = state.racers[i], bits = p.events ?? state.events;
    const hideSparks=driverView || reduced;
    if(!state.paused || hideSparks)sparks(p,dt,!!(bits & 16),hideSparks,state.track);
    ring.visible = state.camera.height>2 && !driverView && !p.falling && !p.eliminated &&
      !p.rescueMark && !p.finished && (duel || !(p.recovery>0));
    ring.position.set(p.x/100,p.height+.025,-p.y/100);
    if (!duel && ring.visible) {
      ring.rotation.z=p.heading;
      // Aim for a 16 px radius on compact screens, bounded near a pack.
      ring.scale.setScalar(Math.min(1.4,Math.max(1,43*state.camera.height/viewport)));
    } else if (label) {
      label.paint((document.documentElement.lang==='en'?'P':'J')+(i+1));
      const span = overview?.duelSpan || state.camera.height;
      const px = span / viewport;
      const tag = label.sprite;
      tag.visible = ring.visible;
      tag.scale.set(px*46,px*32,1);
      const other = state.racers[1-i];
      // Stack vertically for a side-by-side pass. Keep each label at the car's x.
      const dy = (other.y-p.y)/100*ground + (other.height-p.height)*lift;
      const dx = (other.x-p.x)/100;
      const paired = !other.finished && !other.eliminated && !other.falling && !other.rescueMark;
      const north = projectedNorth(p,state.camera,overview?.deck ?? state.camera.y);
      const top = span*(.5 + (overview?.duelShift ?? 0));
      const ceiling = top - span*(overview?.hudFraction ?? 0);
      const floor = top - span*(1 - (overview?.touchFraction ?? 0));
      const room = Math.min(ceiling-north,north-floor)/px - .25;
      const reach = heading(ring,p,px,paired ? Math.hypot(dx,dy)/px : Infinity,room);
      const gap = Math.max(.31+px*18, (reach+18)*px/ground);
      const close = paired && Math.abs(dx) < 51*px && Math.abs(dy) < 2*gap*ground + 34*px;
      const clearance = gap*ground + 18*px;
      tag.position.copy(ring.position);
      const above = north+clearance <= ceiling;
      const below = north-clearance >= floor;
      if ((!above && !below) || (close && (Math.max(north,north+dy)+clearance > ceiling ||
                                           Math.min(north,north+dy)-clearance < floor))) {
        // Even one driver can run out of space on both sides vertically.
        // Move the label outwards and leave one pixel around its 32 px box.
        const left = dx > 0 || (dx === 0 && i === 0);
        tag.position.x += (left ? -1 : 1) * (Math.max(.317,reach*px)+25*px);
        const pad = Math.min(17*px,(ceiling-floor)/2);
        const center = T.MathUtils.clamp(north,floor+pad,ceiling-pad);
        tag.position.z += (north-center)/ground;
      } else {
        const lower = close ? dy > 0 || (dy === 0 && i === 1) : !above;
        tag.position.z += (lower ? 1 : -1) * gap;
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

// Use the same trajectory at launch and when drawing the debris.
function flight(g,age,t,position) {
  const arc=4*t*(1-t);
  let distance=age*(g.power?1:1-.32*t), height=arc*g.h, flutter=0;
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
  return flutter;
}

// Loose debris from beside the wood can pass below a raised edge.
// Classify the first crossing once, independently of the frame rate.
// Sand and metal never reverse in plan view. A leaf can double back,
// so sample its flutter before refining the first detected crossing.
function clearsWood(g,position) {
  const deck=g.tipFloor(g.x,-g.z);
  if(deck)return g.y>=deck;
  const step=g.surface.flutter ? 1/64 : 1;
  for(let end=step;end<=1;end+=step) {
    flight(g,end*g.life,end,position);
    const support=g.tipFloor(position.x,-position.z);
    if(!support)continue;
    let lo=end-step, hi=end, gap=position.y-support;
    // A fixed bound at launch keeps the error below a millionth of a flight.
    for(let i=0;i<20;i++) {
      const mid=(lo+hi)/2;
      flight(g,mid*g.life,mid,position);
      const y=g.tipFloor(position.x,-position.z);
      if(y) { hi=mid; gap=position.y-y; }
      else lo=mid;
    }
    return gap>=0;
  }
  return false;
}

// Debris keeps the same yaw throughout its flight. Write the three
// scaled XYZ Euler columns directly, in Matrix4.makeRotationFromEuler order.
function writeTumble(buffer,index,position,g,t,flutter,size,mayRound) {
  const x=g.spin+t*4, z=t*3+12*flutter;
  const cx=Math.cos(x), sx=Math.sin(x), cy=g.cosYaw, sy=g.sinYaw;
  const cz=Math.cos(z), sz=Math.sin(z);
  const cc=cx*cz, cs=cx*sz, sc=sx*cz, ss=sx*sz;
  const length=size*g.surface.length, thickness=size*g.surface.thickness;
  const a=buffer.array, j=index*12;
  a[j]=cy*cz*length; a[j+1]=(cs+sc*sy)*length; a[j+2]=(ss-cc*sy)*length;
  a[j+3]=-cy*sz*thickness; a[j+4]=(cc-ss*sy)*thickness; a[j+5]=(sc+cs*sy)*thickness;
  a[j+6]=sy*size; a[j+7]=-sx*cy*size; a[j+8]=cx*cy*size;
  // A dry chip is an octahedron. Its lowest tip lies on the most
  // vertical of the three scaled axes, even as the leaf turns over.
  // Free laps have no printed arrow over the butter. The longest axis
  // also bounds a crumb rounded by the other driver's spray in a duel.
  let floor=g.floor;
  // The chalk is horizontal. Its downhill end can stand above the
  // normal allowance. Cover the grade out to the longest spinning tip.
  if(g.bridgeInk)floor=bridgeDeck(position.x,-position.z)+g.bridgeInk+length/6.5+.001;
  if(g.onBread)floor=Math.max(floor,breadHeight(position.x,-position.z,length)+.001);
  // A tip can reach the crossing or a spill before the centre does.
  if(g.tableTop && position.y-length<g.tableTop+.001) {
    const top=tableHeight(position.x,-position.z,length);
    if(top)floor=Math.max(floor,Math.max(top,g.crustInk)+.001);
  }
  // A metal shaving can turn back over the oil from a dry rear tire.
  // Its longest axis also bounds the rounded silhouette in a mixed spray.
  if(g.surface===surfaces.metal && position.y-length<oilHeight+.001 && oilEdge(position.x,-position.z)<=length)
    floor=Math.max(floor,oilHeight+.001);
  if(floor!=null && position.y<floor+length) {
    // The whole batch can become round beside a drop. Bound that
    // silhouette even for a crumb packed before the first drop.
    const reach=mayRound || g.surface===surfaces.metal ? Math.hypot(a[j+1],a[j+4],a[j+7])
      : Math.max(Math.abs(a[j+1]),Math.abs(a[j+4]),Math.abs(a[j+7]));
    position.y=Math.max(position.y,floor+reach);
  }
  a[j+9]=position.x; a[j+10]=position.y; a[j+11]=position.z;
  // Test only low tips. A fibre just outside the embroidery should
  // keep its usual launch height, even if it later crosses the seam.
  if(g.rug && position.y-length<.056)clearParticleTips(a,j,rugTop);
  // On the plank and the root the longest chip reaches .0313 from
  // its centre, above the .026 launch clearance. After the first 8%
  // the arc and shrinking tips clear both grades without sampling.
  if(g.woodLaunch && t<.08 && (g.woodLaunch!==parquetTop || position.y-length<.0055))
    clearParticleTips(a,j,g.woodLaunch);
  if(g.tipFloor)clearParticleTips(a,j,g.tipFloor);
}

// Keep the two silhouettes in one indexed buffer so a mixed trail stays one draw.
const chipIndices=8*3, dropIndices=20*3;
function grainGeometry(liquids) {
  const geometry=liquids ? mixedGeometry() : chipGeometry();
  geometry.setDrawRange(0,chipIndices);
  return geometry;
}

// Transform the rear wheel into KitchenTrack's spill. Sample the same
// meniscus and pulp as LiquidSurfaces.surfaceMesh, only at emission.
function jamHeight(x,north) {
  const dx=x-5.6, dz=6.8-north, c=Math.cos(.15), s=Math.sin(.15);
  const u=(dx*c-dz*s)/1.52, v=(dx*s+dz*c)/.96;
  const angle=Math.atan2(v,u);
  const rim=.44+.035*Math.sin(3*angle+.7)+.025*Math.cos(5*angle)+.015*Math.sin(7*angle);
  const fraction=Math.hypot(u,v)/rim;
  if(fraction>=1)return 0;
  const pulp=Math.max(0,Math.sin(u*23+1.3)*Math.cos(v*26-.4));
  return .012+1.52*(.002+(1-fraction**5)*(.018+.021*pulp));
}

// ToySurfaceArt.quilt crests at 4.0224, except where the duvet tucks
// flat against the two ramp openings. A fibre can flutter back across
// the seam at 24.4 from the exposed mattress near the pillow.
function bedFibreFloor(x,north) {
  const tucked=(x>8.56 && Math.abs(north-15.2)<.30) ||
    (north<13.44 && Math.abs(x-3.2)<.30);
  return tucked || north>24.7 ? 4.001 : 4.024;
}

// BedroomArt: the long joints repeat every 1.12 units. The short
// joints are staggered on three boards. Leave bare parquet at -.010.
function parquetTop(x,north) {
  const u=(x-.40)/1.12, board=Math.floor(u);
  if(Math.abs(x-(.40+1.12*Math.round(u)))<=.0071)return .0045;
  const offset=north-1.1-(board%3)*2;
  return board>=0 && board<24 && Math.abs(offset-8*Math.round(offset/8))<=.0071 ? .0045 : -.010;
}

const launchHeight=.026;

// Only check the raised surfaces near the launch and landing points.
function crumbHeight(x,north,initial,inkAt) {
  if (x>16.4 && x<18 && north>1.7 && north<3.3) {
    // Match the rotated 12 × 10 cm slice in KitchenTrack. A crumb can
    // return to the crust even after the tire has left it. The arrow
    // overhangs that edge, so keep the raised ink for crumbs from above.
    if (onToast(x,north) || initial>=toastHeight) {
      return Math.max(toastHeight,(inkAt?.(x,north,toastHeight) ?? 0)-launchHeight);
    }
    return 0;
  }
  if (x>=4.87 && x<=6.41 && north>=6.30 && north<=7.38) return jamHeight(x,north);
  // The centre can still be just off the board on the first or last
  // sample. Fade across one crumb radius (.027 × 1.24 × 1.2 at most).
  const edge=rulerEdge(x,north);
  return edge<.041 ? rulerHeight*(1-Math.max(0,edge)/.041) : 0;
}

// Both rear axles share a single draw. Debris leaves the tire at an angle,
// while a boost plume trails along the chassis axis at launch.
function wheelDust(scene,state,light,cars,inkAt) {
  const capacity = light ? 20 : 60;
  const liquids = !light && (state.track==='breakfast' || state.track==='garage-workshop');
  const geometry=grainGeometry(liquids);
  const colors=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  geometry.setAttribute('color',colors);
  const mesh=particleBatch(geometry,capacity,T.FrontSide);
  mesh.name = 'Tire debris'; mesh.frustumCulled = false; mesh.visible = false;
  // Positions are already in world space. Stream only the packed live
  // particles, keeping the same range object after the backend clears it.
  mesh.matrixAutoUpdate = false;
  const matrices=geometry.attributes.poseOrigin.data;
  const live={start:0,count:0}, rgb={start:0,count:0};
  const ground=surfaces[baseSurface[state.track]] ?? surfaces.wood;
  const deckSurface=state.track==='breakfast' ? surfaces.jam : surfaces.wood;
  const deck=state.track==='breakfast' ? jamHeight : state.track==='unicorn-bedroom' ? bedroomRampHeight :
    state.track==='garage-workshop' ? bridgeHeight :
    state.track==='sandbox-square' ? plankHeight : state.track==='forest-picnic' ? rootHeight : null;
  function bedroomSupport(x,north,y) {
    // Keep low chips under the ramps. The tape can also continue
    // across the top joint onto the flat mattress.
    const base=y>3.8 && onBed(x,north) ? 4 : bedroomRampHeight(x,north,y);
    // The grid stores at most .052 above the support.
    return !inkAt || y>base+.054 ? base : base+inkAt(x,north,base);
  }
  const plume=[new T.Color(0x71f8ff),new T.Color(0xffffd6)];
  // DynamicDrawUsage would upload the colours even on frames where only
  // positions change. These palette entries are shared and immutable.
  const tones=new Array(capacity);
  scene.add(mesh);
  const pool = Array.from({length:capacity},()=>({age:1,life:0,rival:false,launch:new T.Matrix4()}));
  const ordered=light ? null : new Array(capacity);
  const axles = Array.from({length:state.duel?2:1},()=>({airborne:false,speed:null,acceleration:0}));
  const up = new T.Vector3(0,1,0), tangent = new T.Vector3();
  const origin = new T.Vector3(), position = new T.Vector3(), scale = new T.Vector3();
  const rotation = new T.Quaternion(), angles = new T.Euler();
  let next=0, untilEmission=0, side=1, limit=capacity;
  // Keep the original slot order (including across wraparound), so the
  // packed colours and draw order stay stable. Most slots are idle.
  const active=new Uint8Array(capacity);
  let total=0;
  function emit(rivalSlot) {
    const slot=rivalSlot ?? next++ % limit, g=pool[slot];
    g.rival=rivalSlot!==undefined;
    // A burst can wrap onto a still-live slot. It is already indexed.
    if(g.age>=g.life) {
      let index=total++;
      while(index>0 && active[index-1]>slot) {
        active[index]=active[index-1];
        index--;
      }
      active[index]=slot;
    }
    return g;
  }
  const roundedLimit=Math.floor(capacity*chipIndices/dropIndices);
  // Fresh particles belong to the latest car pose, even after a stall.
  function nextAge(g,dt) {
    return g.age===0 ? Math.min(dt,.1) : g.age+dt;
  }
  // The whole batch uses one silhouette. When player effects would
  // still fit the round mesh, shorten the oldest rival plumes first.
  function trimPlumes(dt) {
    let players=0, jets=0, liquid=false;
    for(let i=0;i<total;i++) {
      const g=pool[active[i]];
      if(nextAge(g,dt)>=g.life)continue;
      if(g.rival)ordered[jets++]=g;
      else {
        players++;
        if(!g.power && g.surface.stretch)liquid=true;
      }
    }
    if(!liquid || players>roundedLimit || players+jets<=roundedLimit)return;
    // Reuse the quality switch's scratch space. Slot order changes as
    // the pool wraps and is not a reliable indication of a jet's age.
    for(let i=1;i<jets;i++) {
      const jet=ordered[i];
      let j=i;
      while(j>0 && ordered[j-1].age>jet.age) {
        ordered[j]=ordered[j-1];
        j--;
      }
      ordered[j]=jet;
    }
    for(let i=roundedLimit-players;i<jets;i++)ordered[i].life=0;
  }
  let cockpit=false, mayRound=false;
  return (state,dt,driverView,reduced,low,motionDt) => {
    // A change of view must not leave the hidden player's exhaust in
    // front of the camera, or simulate a landing on return to overview.
    if (reduced || driverView!==cockpit) {
      cockpit=driverView;
      mayRound=false;
      if (mesh.visible) for (const grain of pool) grain.life=0;
      for(const axle of axles) { axle.airborne=false; axle.speed=null; }
      mesh.visible=false;
      mesh.count=untilEmission=total=0;
      side=1;
      if (reduced) return;
    }
    if (!(dt>0) || !Number.isFinite(dt) || state.paused) return;
    const budget = low ? 20 : capacity;
    if(budget<limit) {
      // A quality change can happen anywhere around the ring. Keep the
      // newest player trails first, then fill spare slots with rival jets.
      let kept=0, free=limit;
      for(let pass=0;pass<2;pass++) {
        const rivals=pass===1;
        for(let i=1;i<=limit;i++) {
          const g=pool[(next+limit-i)%limit];
          if(g.rival!==rivals)continue;
          if(kept<budget && g.age+dt<g.life) ordered[kept++]=g;
          else { g.life=0; ordered[--free]=g; }
        }
      }
      for(let i=0;i<limit;i++) {
        const slot=i<budget ? (next+budget-1-i)%budget : i;
        pool[slot]=ordered[i];
      }
      total=0;
      for(let i=0;i<budget;i++) if(pool[i].life>0) active[total++]=i;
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
    let searched=0;
    // Only human drivers have tire samples. Check the rest of the grid
    // on emission ticks, after serving the players from the same pool.
    const racerCount=rolling ? state.racers.length : axles.length;
    for(let i=cockpit ? axles.length : 0;i<racerCount;i++) {
      const p=state.racers[i], axle=axles[i];
      if(state.phase!=='racing' || p.finished || p.falling || p.eliminated || p.rescueLift>0) {
        if(axle) { axle.airborne=false; axle.speed=null; }
        continue;
      }
      const jet=rolling && p.boosting;
      let landing=false, emitGrains=false, rivalSlot;
      if(axle) {
        const airborne=p.jumpHeight>=.02;
        landing=axle.airborne && !airborne;
        axle.airborne=airborne;
        // A new display frame can repeat the same physics sample. Keep
        // its acceleration while the grains continue to fly on frame time.
        if(axle.speed===null || motionDt>0) {
          axle.acceleration=axle.speed===null ? 0 : Math.min(1,Math.abs(p.speed-axle.speed)/(motionDt*500));
          axle.speed=p.speed;
        }
        emitGrains=landing || (!airborne && rolling && p.speed>=80 &&
          (p.boosting || Math.abs(p.drift)>=.09 || p.speed>=160));
        if(!emitGrains && !jet)continue;
      } else {
        if(!jet || cars?.get(p.id)?.pose.visible===false)continue;
        // Scan backwards once per tick. Keep the player cursor (and
        // hence the launch scatter) identical to a race without rivals.
        while(searched<limit) {
          const slot=(next+limit-1-searched)%limit;
          searched++;
          if(pool[slot].age>=pool[slot].life) { rivalSlot=slot; break; }
        }
        if(rivalSlot===undefined)break;
      }
      const chassisHeight=p.height+(p.chassisLift??0);
      rotation.setFromEuler(angles.set(p.chassisBank??p.bank??0,p.heading,p.pitch??0,'YZX'));
      if(emitGrains) {
        const c=Math.cos(p.heading),s=Math.sin(p.heading);
        const force=landing ? 1 : Math.min(1,Math.abs(p.drift)+.35*axle.acceleration);
        // A touchdown lifts a short fan from both tires, even between emission ticks.
        const grains=landing ? (low?2:4) : !low && force>.55 ? 2 : 1;
        for(let n=0;n<grains;n++) {
          const wheel=n%2 ? -side : side;
          const material=wheel>0 ? p.rearRightSurface : p.rearLeftSurface;
          if(material===null)continue;
          // Use the same local launch points as RacingVFX, including cross-slope.
          origin.set(-.18,launchHeight,wheel*.146).applyQuaternion(rotation);
          const g=emit();
          g.x=p.x/100+origin.x; g.z=-p.y/100+origin.z;
          g.y=chassisHeight+origin.y;
          // The garage reports "table" on the concrete and the wooden bridge.
          // At the lip, the two tires can still be on different materials.
          const bridge=deck===bridgeHeight && material==='table';
          const support=bridge ? bridgeHeight(g.x,-g.z) : 0;
          // The chip stays within .18 of its launch, inside the ink pad.
          // Save the relative height once. Free laps have no chalk.
          g.bridgeInk=support && inkAt ? inkAt(g.x,-g.z,support) : 0;
          const surface=support>0 ? surfaces.wood : surfaces[material??p.surface]??ground;
          const spin=next*2.399963, variance=Math.sin(spin);
          const spread=surface.spread*(1+force*.65+.16*variance);
          const back=.21+Math.min(1,p.speed/430)*.29+.065*Math.cos(spin);
          g.age=0; g.life=surface.life*(1+.12*variance); g.power=false;
          // The mattress and the rug both shed cloth. Only a rear tire
          // on the bed can launch fibres above the quilt.
          const bed=deck===bedroomRampHeight && material==='cloth' && onBed(g.x,-g.z);
          // A tire beside the plank or root launches at ground level
          // even while the other wheel is lifting the chassis. Older
          // engines without per-wheel data keep the forest body pose.
          if(bridge)g.y=support+launchHeight;
          else if(surface===surfaces.sand) {
            // The whole skip travels less than .19, within the .38 pad
            // of the ink grid. Sample once and keep both arcs continuous.
            g.y=state.track==='sandbox-square'
              ? launchHeight+(inkAt?.(g.x,-g.z,0) ?? 0) : Math.max(launchHeight,g.y);
          }
          else if(material==='earth' && state.track==='forest-picnic')g.y=launchHeight;
          // Table and toast share a palette. Only explicit rear wheel
          // samples can distinguish the two KitchenLayout contact planes.
          else if(state.track==='breakfast' && (material==='table' || material==='toast')) {
            g.y=launchHeight+(material==='toast' ? toastHeight : 0);
          }
          // The centre may already be off the ruler while one rear tire
          // is still on its 4.8 mm deck (KitchenLayout.rulerContactHeight).
          else if(surface===surfaces.ruler)g.y=Math.max(rulerHeight+launchHeight,g.y);
          else if(state.track==='unicorn-bedroom') {
            g.y=bed ? 4+launchHeight : Math.max(rugContactLift(g.x,-g.z)+launchHeight,g.y);
          }
          g.vx=-back*c+spread*s*wheel; g.vy=0; g.vz=back*s+spread*c*wheel;
          const relief=surface===deckSurface ? deck :
            state.track==='breakfast' && (material==='table' || material==='toast') ? crumbHeight : null;
          if(relief) {
            // The rear axle can still be on a ramp with the chassis level,
            // or a drop can fly from the rim back towards thicker pulp.
            // Fit a baseline above both ends of the flight at launch.
            // Horizontal travel is age*(1-.32*t), hence .68*life at t=1.
            const travel=.68*g.life;
            const plane=support || relief(g.x,-g.z,g.y,inkAt);
            // Only a sampled tire can follow the ramp, plank or root down
            // from a level chassis. Zero can also mean under the ramp.
            g.y=material==='wood' && plane>0
              ? plane+launchHeight : Math.max(g.y,plane+launchHeight);
            const end=relief(g.x+g.vx*travel,-g.z-g.vz*travel,g.y,inkAt);
            g.vy=Math.max(0,(end+launchHeight-g.y)/travel);
          }
          g.h=surface.rise*(.76+force*.52+.21*variance);
          g.size=surface.size*(.9+.18*variance+.16*force);
          // The ink grid includes a .38 margin around each triangle.
          // Sample once at emission and clear stale support on slot reuse.
          const onBlanket=surface===surfaces.cloth && state.track==='forest-picnic';
          g.floor=inkAt && (surface===surfaces.earth || surface===surfaces.snow ||
            surface===surfaces.ice || onBlanket) ? inkAt(g.x,-g.z,0) : null;
          // The decoded forest soil sits at .000977 even away from
          // markings. Leave the same .001 clearance as on the root.
          if(surface===surfaces.earth && g.floor===0)g.floor=.002;
          g.onBread=state.track==='breakfast' && material==='toast';
          // A dry crumb travels at most .214 from the axle, plus .041
          // for its longest axis. Skip distant relief for its whole flight.
          g.tableTop=state.track==='breakfast' && material==='table' ? tableHeight(g.x,-g.z,.26) : 0;
          // The .50 ink pad covers the entire flight. Only use this
          // elevated layer once a spinning tip can reach the bread.
          g.crustInk=g.tableTop>=toastHeight && inkAt ? inkAt(g.x,-g.z,toastHeight) : 0;
          if(g.crustInk>g.tableTop)g.tableTop=g.crustInk;
          if(bed)g.floor=bedFibreFloor(g.x,-g.z);
          // The workshop floor is level, but even a bare tile can cut
          // through a long metal shaving. Keep clear of the paint as well.
          if(surface===surfaces.metal)g.floor=(inkAt?.(g.x,-g.z,0) ?? 0)+.001;
          // The longest axis of a drop points down at the puddle when
          // it leaves the tire. Raise the start of the arc, then let the
          // drop shrink back towards its original landing point. Changing
          // the baseline also keeps the long axis tangent to the new arc.
          if(surface.stretch) {
            mayRound=true;
            // Coffee and oil have flat upper bounds in the GLBs.
            // For jam reuse the sampled pulp, allowing for the seeds.
            const film=surface===surfaces.coffee ? coffeeHeight : surface===surfaces.oil ? oilHeight : g.y-launchHeight+.006;
            const floor=Math.max(film,inkAt?.(g.x,-g.z,0) ?? 0);
            const travel=.68*g.life;
            const end=Math.max(floor,g.y+g.vy*travel);
            g.y=Math.max(g.y,floor+g.size*(1+surface.stretch));
            g.vy=(end-g.y)/travel;
          } else if(state.track==='breakfast') {
            // The toast arrow overhangs the table. Select the layer
            // from the rear wheel, even when the chassis is higher.
            const level=g.onBread ? toastHeight : 0;
            g.floor=Math.max(level,inkAt?.(g.x,-g.z,level) ?? 0)+.001;
          }
          g.tone=surface.tones[variance>0?1:0]; g.surface=surface;
          g.spin=spin;
          // Freeze the car's lateral axis at launch, even across a turn.
          if(surface.flutter) { g.rightX=s; g.rightZ=c; }
          g.woodLaunch=surface!==surfaces.wood ? null : deck===bedroomRampHeight ? parquetTop :
            deck===plankHeight || deck===rootHeight ? deck : null;
          // The flight baseline misses tips that clip a bare ramp edge.
          // A wood chip travels less than .14, plus .032 for its spin.
          g.tipFloor=deck===bedroomRampHeight && (inkAt?.(g.x,-g.z,0)>0 ||
            (surface===surfaces.wood && nearBedroomEdge(g.x,-g.z,.18))) ? bedroomSupport : null;
          // Bound the whole skip or flight, including flutter and spin.
          // The metal chip and its tips stay within .22 of the wheel,
          // short of the first chalk dash. Use the bare slope there.
          if((bridge && !support) || surface===surfaces.sand || surface===surfaces.earth) {
            const reach=surface===surfaces.earth ? .40 : .22;
            g.tipFloor=woodFoot(state.track,g.x,-g.z,reach,true);
            if(g.tipFloor && !woodFoot(state.track,g.x,-g.z,reach) && !clearsWood(g,position))
              g.tipFloor=null;
          }
          // Allow for the longest fibre's travel and flutter at the rim.
          g.rug=state.track==='unicorn-bedroom' && g.y<.12 &&
            Math.abs(g.x-14.1)<6.32 && Math.abs(g.z+9)<5.12;
          if(!surface.stretch) {
            const yaw=p.heading+spin;
            g.cosYaw=Math.cos(yaw); g.sinYaw=Math.sin(yaw);
          }
        }
      }
      if(jet) {
        const g=emit(rivalSlot);
        g.age=0;g.life=.22;g.power=true;
        // The nozzle and thrust follow the smoothed chassis pose across
        // crests. Build the axes just once, before the car moves on.
        g.jetFloor=jetFloor(state.track,p);
        g.launch.makeRotationFromQuaternion(rotation);
        origin.set(-.32,.09,side*.08).applyQuaternion(rotation);
        g.x=p.x/100+origin.x; g.y=chassisHeight+origin.y; g.z=-p.y/100+origin.z;
        position.set(-.67,0,0).applyQuaternion(rotation);
        g.vx=position.x; g.vy=position.y; g.vz=position.z; g.h=.022;
        g.tone=plume[side<0?0:1];
      }
    }
    // Keep sampling the axles even at rest. An empty pool still has to
    // detect a landing between emission ticks, or a boost in mid-air.
    if (!mesh.visible && !total) { mesh.count=0; return; }
    if(liquids && !low && total>roundedLimit)trimPlumes(dt);
    let count=0, first=limit, last=-1, hasDrop=false;
    for(let i=0;i<total;i++) {
      const slot=active[i], g=pool[slot];
      g.age=nextAge(g,dt);
      if(g.age>=g.life)continue;
      const t=g.age/g.life;
      // Compact in place, in step with the packed vertex data.
      active[count]=slot;
      const flutter=flight(g,g.age,t,position);
      if(g.power) {
        scale.set(.18*(1-t),.032*(1-t*t),.023*(1-t));
        writePose(matrices,count,position,g.launch,scale);
        if(g.jetFloor)clearParticleTips(matrices.array,count*matrices.stride,g.jetFloor,null,inkAt);
      } else {
        const size=g.size*(1-t*t);
        if(g.surface.stretch) {
          hasDrop=true;
          // Differentiate the same flight path as the centre. Let the drop
          // round out at the apex, keeping volume as the long axis stretches.
          const travel=1-.64*t, vertical=1-2*t;
          tangent.set(g.vx*travel,4*g.h*vertical/g.life+g.vy*travel,g.vz*travel).normalize();
          rotation.setFromUnitVectors(up,tangent);
          const length=1+g.surface.stretch*vertical*vertical;
          const radius=size/Math.sqrt(length);
          scale.set(radius,size*length,radius);
          composePose(matrices,count,position,rotation,scale);
        } else {
          writeTumble(matrices,count,position,g,t,flutter,size,mayRound && liquids && !low);
        }
      }
      // Expired particles leave gaps in the pool. Compare colours at the
      // packed draw index after skipping those gaps.
      if(tones[count]!==g.tone) {
        tones[count]=g.tone;
        colors.setXYZ(count,g.tone.r,g.tone.g,g.tone.b);
        first=Math.min(first,count);
        last=count;
      }
      count++;
    }
    mayRound=hasDrop;
    total=count;
    mesh.count=count; mesh.visible=count>0;
    if(count) {
      // Never exceed the original 8 triangles per pool slot. Keep the
      // coarser outline on dry ground and after a quality downgrade.
      if(liquids) {
        const smooth=hasDrop && !low && count<=roundedLimit;
        mesh.geometry.setDrawRange(smooth ? chipIndices : 0,smooth ? dropIndices : chipIndices);
      }
      // Every live matrix was rewritten. Even if rendering skipped a frame,
      // the current prefix supersedes the previous one, including on shrink.
      live.count=count*matrices.stride;
      matrices.updateRanges[0]=live;
      matrices.needsUpdate=true;
    }
    uploadRange(colors,rgb,first,last+1);
  };
}

export function raceEffects(scene,state,light,cars,patches,inkAt) {
  const humans = [humanMarker(scene,0,state.duel,inkAt)];
  if (state.duel) humans.push(humanMarker(scene,1,true,inkAt));
  const dust = wheelDust(scene,state,light,cars,inkAt);
  const prints = makeTirePrints(scene,state,patches);
  return (state,input,dt,height,driverView,reduced,low,overview,motionDt=dt) => {
    const viewport = Math.max(220,Math.min(940,height));
    humans[0](state,input,dt,viewport,driverView,reduced,overview);
    humans[1]?.(state,input.second,dt,viewport,driverView,reduced,overview);
    // Prints stay with the axle sample. Airborne debris keeps flying on frame time.
    prints?.(state,dt,reduced || driverView,low,motionDt);
    dust(state,dt,driverView,reduced,low,motionDt);
  };
}
