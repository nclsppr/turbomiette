import * as T from 'three/webgpu';
import { materialReference, texture } from 'three/tsl';
import { bakePaint } from './studio-models.js';
import { alignClassicCards, installClassicCards, installStageRibbon, tintClassicArrows } from './stage-ribbon.js';
import { installRouteBorder } from './route-border.js';
import { archColours as palette } from './gate-palette.js';

const ink=0x323441, white=0xf4fbff;
const painted=new Set([...palette,ink,white]);
const signInk=0x102448;

// The outdoor GLBs are batched by material. Their original arches and checker
// strips are the only untextured parts with this exact reserved plastic palette.
// The matching numbers in CockpitEnclosure are separate from the terrain.
function hideOriginalGates(root) {
  function visit(node,enclosure) {
    enclosure ||= node.name==='CockpitEnclosure';
    const m=node.material;
    if (m?.color) {
      const color=m.color.getHex();
      if ((!m.map && painted.has(color)) || (enclosure && (color===signInk || painted.has(color)))) {
        node.visible=false;
      }
    }
    for (const child of node.children) visit(child,enclosure);
  }
  visit(root,false);
}

// The three indoor rooms use a straight rail over the finish checks.
// Its yellow plastic and rounded block are shared with gate 1. Match the
// rail in world space before giving only its batch the six stage stripes.
function stripeIndoorFinish(root,gate) {
  if (!(gate?.width>0)) return;
  // The rail sits .808 scene units above the deck and spans the two
  // post centres just outside the opening. Its long axis is local Z.
  const centre=new T.Vector3(gate.x/100,gate.z/100+.808,-gate.y/100);
  const world=new T.Matrix4(), point=new T.Vector3();
  root.traverse(node=>{
    if (!node.isMesh || node.material?.color?.getHex()!==palette[3] || node.material.map) return;
    const g=node.geometry;
    if (g.attributes.uv) return;
    if (!g.boundingBox) g.computeBoundingBox();
    const {min,max}=g.boundingBox, length=max.z-min.z;
    node.updateWorldMatrix(true,false);
    for (let i=0;i<(node.isInstancedMesh?node.count:1);i++) {
      if (node.isInstancedMesh) node.getMatrixAt(i,world).premultiply(node.matrixWorld);
      else world.copy(node.matrixWorld);
      if (g.boundingBox.getCenter(point).applyMatrix4(world).distanceTo(centre)>.01) continue;
      const span=point.setFromMatrixColumn(world,2).length()*length;
      if (Math.abs(span-gate.width/100-.072)>.01) continue;
      const pos=g.attributes.position, uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
      for (let j=0;j<pos.count;j++) uv.setXY(j,6*(pos.getZ(j)-min.z)/length,.5);
      // Filter the repeating print down to the narrow sign bracket which
      // shares this instance batch in the kitchen and the bedroom.
      const pixels=new Uint8Array(16*4);
      for (let j=0;j<16;j++) {
        const rgb=j>=4 && j<12 ? ink : palette[3];
        pixels.set([rgb>>16,rgb>>8,rgb,255],j*4);
      }
      const map=new T.DataTexture(pixels,16,1);
      map.colorSpace=T.SRGBColorSpace;
      map.wrapS=T.RepeatWrapping;
      map.magFilter=T.LinearFilter;
      map.minFilter=T.LinearMipmapLinearFilter;
      map.generateMipmaps=true;
      map.needsUpdate=true;
      node.geometry=g.clone().setAttribute('uv',uv);
      node.material=node.material.clone();
      node.material.color.setHex(0xffffff);
      node.material.map=map;
      break;
    }
  });
}

// All nine layouts use the same radial falloff. Evaluate one octant,
// then mirror the bytes before upload to keep the original filtering.
function groundMask() {
  const pixels=new Uint8Array(64*64);
  for(let y=0;y<32;y++) {
    const v=(y-31.5)/32;
    for(let x=0;x<=y;x++) {
      const u=(x-31.5)/32;
      pixels[y*64+x]=pixels[x*64+y]=232*Math.max(0,1-u*u-v*v)**1.85;
    }
  }
  for(let row=0;row<32*64;row+=64) {
    for(let x=0;x<32;x++) pixels[row+63-x]=pixels[row+x];
    pixels.copyWithin(63*64-row,row,row+64);
  }
  return pixels;
}
const groundAlpha=groundMask();

function floorShadows(scene,props,profile) {
  if (!props?.length) return;
  // Share immutable pixels, not the texture disposed with each track.
  const map=new T.DataTexture(groundAlpha,64,64,T.RedFormat);
  map.needsUpdate=true;map.magFilter=T.LinearFilter;
  const material=new T.MeshBasicNodeMaterial({color:0x2a2058,alphaMap:map,transparent:true,opacity:.76,depthWrite:false});
  material.opacityNode=materialReference('opacity','float').mul(texture(map).r);
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,props.length);
  const pose=new T.Object3D();
  for(const [i,p] of props.entries()) {
    const spread=p.ellipse?1.7:1.92;
    const shift=Math.min(p.width,p.depth)*.00165;
    pose.position.set(p.x/100-profile.direction[0]*shift,p.z/100+.009,-p.y/100-profile.direction[2]*shift);
    pose.rotation.set(-Math.PI/2,p.rotation,0,'YXZ');
    pose.scale.set(p.width/100*spread+.15,p.depth/100*spread+.15,1);
    pose.updateMatrix();
    shadows.setMatrixAt(i,pose.matrix);
  }
  shadows.name='Ground contact';
  scene.add(shadows);
}

// The track GLBs keep the head-on sign separate from the top-facing number.
// Replace only complete sets of four backs, inserts and raised labels.
function replaceCockpitSigns(root) {
  const parts=[];
  let backs=0, labels=0, inserts=0;
  root.getObjectByName('CockpitEnclosure')?.traverse(node=>{
    if (!node.isMesh) return;
    const tint=node.material.color.getHex();
    // The kitchen shares a single instance batch between two signs.
    if (tint===signInk && node.isInstancedMesh) backs+=node.count;
    else if (tint===signInk && !node.material.map) labels++;
    else if (palette.includes(tint)) inserts++;
    else return;
    parts.push(node);
  });
  if (backs!==8 || labels!==4 || inserts!==4) return false;
  for (const part of parts) part.visible=false;
  return true;
}

// One moulded plate per crossing. Local +Z reads left to right when driving
// along +X. Only the approach face carries a number. The edge, back and stem
// sample the solid navy inside the border, never a backwards numeral.
function boardGeometry(width,height) {
  const post=new T.BoxGeometry(.052,.16,.075);
  post.translate(0,-height/2-.04,0);
  const positions=Array.from(post.attributes.position.array), indices=Array.from(post.index.array);
  const uv=[];
  function back() { uv.push(.08,.5); }
  for (let i=0;i<post.attributes.position.count;i++) back();
  const start=positions.length/3, radius=height*.29, count=16;
  for (let corner=0;corner<4;corner++) {
    for (let j=0;j<4;j++) {
      const angle=(corner+j/3)*Math.PI/2;
      const y=(corner<2?1:-1)*(height/2-radius)+radius*Math.sin(angle);
      const z=(corner===0||corner===3?1:-1)*(width/2-radius)+radius*Math.cos(angle);
      positions.push(-.04,y,z, .04,y,z);
      uv.push(.5+z/width,.5+y/height);
      back();
    }
  }
  // Duplicate the front rim for the casing so its UVs stay constant.
  const edge=positions.length/3;
  for (let i=0;i<count;i++) {
    const a=start+2*i, b=start+2*((i+1)%count);
    positions.push(-.04,positions[3*a+1],positions[3*a+2]);
    back();
    const next=edge+(i+1)%count;
    indices.push(edge+i,a+1,next, next,a+1,b+1);
    if (i>0 && i<count-1) indices.push(start,a,b, start+1,b+1,a+1);
  }
  return new T.BufferGeometry().setIndex(indices)
    .setAttribute('position',new T.Float32BufferAttribute(positions,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2));
}

function gatePlates(parent,index,color,outdoor,stageSpan) {
  const end=index===3, special=stageSpan!==undefined;
  const finish=document.documentElement.lang==='en'?'FINISH':'FIN';
  const canvas=document.createElement('canvas');
  canvas.width=end?(finish==='FIN'?240:320):160;
  canvas.height=128;
  const ctx=canvas.getContext('2d');
  // A rolled edge and two recessed fasteners, printed in the existing
  // face texture. Leave (.08,.5) on plain navy for the casing and stem.
  const w=canvas.width, navy='#101735', cream='#fff9ea';
  function enamel(x,y,width,height,r,paint) {
    ctx.beginPath();
    ctx.roundRect(x,y,width,height,r);
    ctx.fillStyle=paint;
    ctx.fill();
  }
  enamel(0,0,w,128,38,cream);
  enamel(6,6,w-12,116,32,'#5276a1');
  enamel(6,10,w-12,112,32,'#080e29');
  enamel(7,11,w-14,106,30,navy);
  if (end) {
    // Checker strips distinguish the finish from the first yellow sign,
    // even before the lettering is legible in the distance.
    for (let row=0;row<5;row++) {
      const x=row%2 ? 14 : 28;
      for (const left of [x,w-14-x]) enamel(left,29+14*row,14,14,0,cream);
    }
  } else {
    for (const x of [27,w-27]) {
      enamel(x-9,56,18,19,9,'#050923');
      enamel(x-7,57,14,14,7,'#92b8d6');
      enamel(x-5,57,10,5,2.5,cream);
      enamel(x-5,63,10,3,1.5,navy);
    }
  }
  // Centre the ink, including fonts whose middle baseline sits low.
  const label=end ? finish : String(index+1);
  ctx.font='900 '+(end?90:112)+'px system-ui, sans-serif';
  ctx.textAlign='center';
  ctx.textBaseline='alphabetic';
  const metrics=ctx.measureText(label);
  const centre=64+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
  ctx.fillStyle='#'+color.toString(16).padStart(6,'0');
  ctx.fillText(label,w/2,centre,w-(end?92:80));
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  // Clearance above the crown, not the posts. The special's quadratic
  // tube and the classic sine arch reach different heights at mid-span.
  const crown=special?1.586:outdoor?1.6955:.8455;
  const height=outdoor?.55:.46;
  const board=new T.Mesh(boardGeometry(height*canvas.width/128,height),
    new T.MeshBasicMaterial({map:texture,toneMapped:false}));
  board.name='Cockpit sign '+(index+1);
  board.position.y=crown+.055+height/2;
  board.visible=false;
  parent.add(board);
  if (!special) return cockpit=>{ board.visible=cockpit; };
  const plate=new T.Sprite(new T.SpriteMaterial({map:texture,depthWrite:false,toneMapped:false}));
  plate.scale.set(end?1.06:.72,.61,1);
  plate.position.set(0,1.3,stageSpan+.33);
  parent.add(plate);
  return cockpit=>{
    board.visible=cockpit;
    plate.visible=!cockpit;
  };
}

function arch(parent,index,span,color,light) {
  const group=new T.Group();
  function add(shape,x,y,z,tint) {
    shape.clearGroups();
    const mesh=new T.Mesh(shape,new T.MeshStandardMaterial({color:tint,roughness:.27}));
    mesh.position.set(x,y,z);group.add(mesh);
    return mesh;
  }
  for(const s of [-1,1]){
    const z=s*(span+.064);
    add(new T.CylinderGeometry(.13,.16,.075,14),0,.04,z,ink);
    add(new T.CylinderGeometry(.063,.063,1.22,14),0,.61,z,color);
    for(let i=0;i<4;i++)add(new T.CylinderGeometry(.069,.069,.083,14),0,.32+i*.2,z,white);
    add(new T.SphereGeometry(.094,12,8),0,1.2,z,ink);
  }
  const curve=new T.QuadraticBezierCurve3(
    new T.Vector3(0,1.2,-span-.064),new T.Vector3(0,1.81,0),new T.Vector3(0,1.2,span+.064));
  const tube=new T.TubeGeometry(curve,24,.081,8,false);
  if (index===3) {
    // Six dark bands distinguish the finish from gate 1, even when the
    // tube hides the floor checks. Split only the existing triangle indices.
    // bakePaint reunites both finishes in a single draw with sharp edges.
    const dark=[],yellow=[],row=tube.index.count/tube.parameters.tubularSegments;
    for (let i=0;i<tube.parameters.tubularSegments;i++) {
      const indices=i%4===1 || i%4===2 ? dark : yellow;
      indices.push(...tube.index.array.subarray(i*row,(i+1)*row));
    }
    add(new T.BufferGeometry().copy(tube).setIndex(dark),0,0,0,ink);
    tube.setIndex(yellow);
  }
  add(tube,0,0,0,color);
  // These 24 squares are flat paint. Keep their top faces at the exact
  // old height and spend the hidden box faces on the moulded sign.
  const height=.018, halfWidth=.084;
  group.userData.stageChecks={span,height,halfWidth};
  const square=new T.PlaneGeometry(halfWidth,span/6).rotateX(-Math.PI/2);
  for(let j=0;j<12;j++) for(let i=0;i<2;i++) {
    add(square,(i-.5)*halfWidth,height,(j-5.5)*span/6,(i+j)%2?white:index===3?ink:color);
  }
  bakePaint(group,light);
  parent.add(group);
  return gatePlates(parent,index,color,true,span);
}

// Paint on the approach side only. The arrows point through the physics
// plane, including on an alternative stage whose racing line has changed.
function fallbackArrows(color) {
  const canvas=document.createElement('canvas');
  canvas.width=192;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.lineJoin='round';ctx.lineCap='round';
  for(let i=0;i<3;i++) {
    const x=22+57*i;
    ctx.beginPath();ctx.moveTo(x,18);ctx.lineTo(x+38,64);ctx.lineTo(x,110);
    ctx.strokeStyle='#192042';ctx.lineWidth=29;ctx.stroke();
    ctx.strokeStyle='#'+color.toString(16).padStart(6,'0');ctx.lineWidth=16;ctx.stroke();
  }
  return new T.CanvasTexture(canvas);
}

export function loadGateArt(circuit,load) {
  if(circuit?.gateGeometry?.length!==4)return [];
  return Promise.all(circuit.gateGeometry.map((_,i)=>load('GateApproach-'+(i+1)+'.png')));
}

function approach(index,gate,texture) {
  // Layouts from an older WASM keep the original marker size and lift.
  const {distance,length,lift}=gate.approach ?? {distance:.86,length:.72,lift:.017};
  const map=texture ?? fallbackArrows(palette[index]);
  map.colorSpace=T.SRGBColorSpace;
  // Retain the rim when looking across the road at a grazing angle.
  map.anisotropy=4;
  const mark=new T.Mesh(new T.PlaneGeometry(length,length*58/86),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false}));
  mark.name='Next crossing '+(index+1);
  mark.position.set(-distance,lift,0);
  mark.rotation.x=-Math.PI/2;
  mark.visible=false;
  return mark;
}

// A cached engine predating the shared stage artwork supplies just a route.
// Preserve its directional hints rather than drawing a conflicting classic lap.
function stageDirections(scene,{route,gateGeometry}) {
  if(!route?.length)return;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.beginPath();ctx.moveTo(27,13);ctx.lineTo(66,48);ctx.lineTo(27,83);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle='#243154';ctx.lineWidth=24;ctx.stroke();
  ctx.strokeStyle='#fff4c2';ctx.lineWidth=14;ctx.stroke();
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const guides=new T.InstancedMesh(new T.PlaneGeometry(.47,.47),
    new T.MeshBasicMaterial({map,transparent:true,opacity:.83,depthWrite:false,toneMapped:false}),route.length);
  guides.name='Stage directions';
  const pose=new T.Object3D();
  let count=0;
  for(const [i,p] of route.entries()) {
    const q=route[(i+1)%route.length];
    const x=(p.x+q.x)/2,y=(p.y+q.y)/2;
    if(gateGeometry.some(g=>Math.hypot(g.x-x,g.y-y)<155))continue;
    pose.position.set(x/100,.013,-y/100);
    pose.rotation.set(-Math.PI/2,Math.atan2(q.y-p.y,q.x-p.x),0,'YXZ');
    pose.updateMatrix();
    guides.setMatrixAt(count++,pose.matrix);
  }
  guides.count=count;
  scene.add(guides);
}

export function courseArt(scene,model,original,circuit,profile,light,approaches=[],sprint=false,freeLaps=false) {
  const first=scene.children.length;
  floorShadows(scene,original?.props,profile);
  const changes = circuit && circuit!==original;
  if (!freeLaps) installRouteBorder(scene,model,circuit?.border,light,changes);
  if (!changes) {
    tintClassicArrows(model,original?.id);
    if (!installClassicCards(scene,model,original?.cardPrint,light)) {
      alignClassicCards(model,original?.cardMoves);
    }
    if (!profile.outdoor) stripeIndoorFinish(model,original?.gateGeometry?.[3]);
  }
  const markers=[];
  if (circuit?.gateGeometry?.length===4) {
    if(changes){
      hideOriginalGates(model);
      if (!installStageRibbon(scene,model,circuit.ribbon,light)) stageDirections(scene,circuit);
    }
    const boards=!changes && replaceCockpitSigns(model);
    for(const [index,gate] of circuit.gateGeometry.entries()) {
      const group=new T.Group();
      group.name='Crossing '+(index+1);
      group.position.set(gate.x/100,gate.z/100,-gate.y/100);
      group.rotation.y=Math.atan2(gate.dy,gate.dx);
      scene.add(group);
      if (sprint && index===0) {
        // Match the footprint of the painted finish checks at gate 1.
        const strip=new T.PlaneGeometry(.22,gate.width/100,2,12).rotateX(-Math.PI/2).toNonIndexed();
        const colors=[];
        for (let cell=0;cell<24;cell++) {
          const tint=new T.Color((cell+Math.floor(cell/2))%2 ? ink : white);
          for (let v=0;v<6;v++) colors.push(tint.r,tint.g,tint.b);
        }
        strip.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        const checks=new T.Mesh(strip,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
        checks.name='Sprint checks';
        checks.position.y=.024;
        group.add(checks);
      }
      const color=palette[index];
      const plate=changes ? arch(group,index,gate.width/200,color,light)
        : boards ? gatePlates(group,index,color,profile.outdoor) : null;
      const mark=approach(index,gate,approaches[index]);group.add(mark);
      markers.push({plate,mark});
    }
  }
  // Both views keep rigid artwork. Switching camera only changes visibility.
  for (const part of scene.children.slice(first)) part.traverse(node=>{
    node.updateMatrix();
    node.matrixAutoUpdate=false;
  });
  if (!markers.length) return ()=>{};
  let lastView, lastGates=0;
  return (state,cockpit=false)=>{
    if (lastView!==cockpit) {
      for (const {plate} of markers) plate?.(cockpit);
      lastView=cockpit;
    }
    // One bit per crossing, including when both players share a target.
    let gates=0;
    for (const p of state.racers) {
      if (p.playerIndex!=null && !p.finished && !p.eliminated &&
          Number.isInteger(p.gates) && p.gates>=0 && p.gates<markers.length) gates|=1<<p.gates;
    }
    if (gates===lastGates) return;
    for (let i=0;i<markers.length;i++) markers[i].mark.visible=!!(gates & (1<<i));
    lastGates=gates;
  };
}
