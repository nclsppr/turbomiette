import * as T from 'three/webgpu';
import { preferences } from './race-settings.js';
import { makeDriftSparks } from './drift-effect.js';

const ink = '#10172d', colors = ['#62f5f2','#ffe43b'];
const crumbs = {
  breakfast:0xffcd6f, 'unicorn-bedroom':0xffdfff, 'garage-workshop':0xb1c3d6,
  'sandbox-square':0xf6bf65, 'forest-picnic':0xdeb05b, 'christmas-garden':0xf6faff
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

function humanMarker(scene,i,duel) {
  const ring = new T.Mesh(new T.RingGeometry(.29,.317,40),new T.MeshBasicMaterial({
    color:colors[i], depthTest:false, depthWrite:false, transparent:true, opacity:.84, toneMapped:false
  }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 8; scene.add(ring);
  const label = duel && badge(scene,46,32,'J'+(i+1));
  if (label) label.paint('J'+(i+1),colors[i]);
  const sparks = makeDriftSparks(scene);
  let rumbleAt = -1;
  return (state,input,dt,viewport,driverView,reduced) => {
    const p = state.racers[i], bits = p.events ?? state.events;
    sparks(p,dt,!!(bits & 16),reduced);
    ring.visible = !driverView && !p.falling && !p.eliminated;
    ring.position.set(p.x/100,p.height+.025,-p.y/100);
    if (label) {
      const px = state.camera.height / viewport;
      const tag = label.sprite;
      tag.visible = !p.eliminated && !p.finished;
      tag.scale.set(px*46,px*32,1);
      const other = state.racers[1-i];
      // Stack vertically for a side-by-side pass. Keep each label at the car's x.
      const dy = (other.y-p.y)/100*.966 + (other.height-p.height)*.259;
      const close = !other.finished && Math.abs(other.x-p.x) < 5100*px && Math.abs(dy) < .62+40*px;
      const below = close && (dy > 0 || (dy === 0 && i === 1));
      tag.position.set(p.x/100,p.height+.08,-p.y/100 + (below ? 1 : -1) * (.31+px*18));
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

// A single, bounded instance buffer per scene for both rear axles.
function wheelDust(scene,state,light) {
  const capacity = light ? 8 : 32;
  const mesh = new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:crumbs[state.track],toneMapped:false}),capacity);
  mesh.name = 'Wheel dust'; mesh.frustumCulled = false; mesh.visible = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  const pool = Array.from({length:capacity},()=>({age:1}));
  const temp = new T.Object3D();
  let next = 0, clock = 0, side = 1;
  return (state,dt,hide,low) => {
    if (hide) {
      if (mesh.visible) for (const grain of pool) grain.age=1;
      mesh.visible = false;
      return;
    }
    clock -= dt;
    if (clock <= 0 && state.phase === 'racing') {
      clock = low ? .095 : .045;
      side *= -1;
      for (let i=0; i<(state.duel ? 2 : 1); i++) {
        const p = state.racers[i];
        if (p.finished || p.falling || p.eliminated || p.jumpHeight>.02 || p.speed<80) continue;
        if (!p.boosting && Math.abs(p.drift)<.09 && p.speed<160) continue;
        const g = pool[next++ % capacity], c=Math.cos(p.heading), s=Math.sin(p.heading);
        g.age=0; g.x=p.x/100-.18*c+side*.12*s; g.z=-p.y/100+.18*s+side*.12*c;
        g.y=p.height+.015; g.vx=-.36*c+.29*s*side; g.vz=.36*s+.29*c*side;
        g.h=.04+(next%4)*.014; g.size=p.boosting ? .029 : .02;
      }
    }
    let count = 0;
    for (const g of pool) {
      if (g.age>=.32) continue;
      g.age+=dt;
      const t=g.age/.32;
      if (t>=1) continue;
      temp.position.set(g.x+g.vx*g.age,g.y+4*t*(1-t)*g.h,g.z+g.vz*g.age);
      temp.rotation.set(t*4,0,t*3); temp.scale.setScalar(g.size*(1-t*t)); temp.updateMatrix();
      mesh.setMatrixAt(count++,temp.matrix);
    }
    mesh.count = count; mesh.visible = count>0;
    if (count) mesh.instanceMatrix.needsUpdate = true;
  };
}

function gateSign(camera,track) {
  const {sprite,paint} = badge(camera,176,34,'Next gate');
  sprite.visible=false;
  return (state,enabled,viewport) => {
    const p=state.racers[0];
    sprite.visible=enabled && state.phase==='racing' && !p.finished && !p.falling && !p.eliminated;
    if (!sprite.visible) return;
    const target=track.checkpoints[p.gates] ?? track.finish;
    const dx=target.x-p.x, dy=target.y-p.y;
    const error=Math.atan2(dy,dx)-p.heading;
    const turn=Math.atan2(Math.sin(error),Math.cos(error));
    // A speed-dependent approach cue. Only suggest slowing when the target
    // needs a significant turn. Do not prescribe a route between the gates.
    const brake=p.speed>115 && Math.abs(turn)>.66 && Math.hypot(dx,dy)<p.speed*1.35;
    const arrow=Math.abs(turn)<.23 ? 0 : turn>0 ? -1 : 1;
    const targetName=target===track.finish ? 'LIGNE' : 'PORTE '+(p.gates+1);
    const text=p.missedCheckpoint ? 'RATÉE' : brake ? 'FREIN' : '';
    paint(text ? targetName+' · '+text : targetName,text ? '#ffb271' : '#ffe43b',arrow);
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
  return (state,input,dt,height,driverView,reduced,low) => {
    const viewport = Math.max(220,Math.min(940,height));
    humans[0](state,input,dt,viewport,driverView,reduced);
    humans[1]?.(state,input.second,dt,viewport,driverView,reduced);
    dust(state,dt,reduced || driverView,low);
    gate?.(state,driverView && preferences.gates,viewport);
  };
}
