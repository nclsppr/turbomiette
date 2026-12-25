// A working brake light can still disappear behind a solid tail panel.
// Probe the shipped meshes at race scale after mounting the Studio body.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3, Matrix4, Raycaster, Texture, Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {installCrew} from '../src/crew-art.js';
import {garageRatings,showroomSide} from '../src/studio.js';
import {makeGaragePlinth} from '../src/garage-plinth.js';
import {frameShowroom,mountShowroomKit,portraitPose,showroomCamera} from '../src/showroom.js';
import {makeTireContact} from '../src/tire-contact.js';
import {bakePaint,bodyKit,paintPanels,simplifyModel} from '../src/studio-models.js';
import {createEngine} from '../src/engine.js';
import {artwork} from './bake-garage-backdrop.mjs';
import backdrop from '../../Sources/TurboMiette/GarageBackdrop.json' with {type:'json'};

const asset = path => readFile(new URL('../public/'+path,import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const {catalog} = engine;
// One set of compiled stencils for the static Web texture and SwiftUI.
assert.deepEqual(backdrop,artwork,'Run node web/scripts/bake-garage-backdrop.mjs');
assert.deepEqual(Object.keys(backdrop.drivers).sort(),catalog.drivers.map(d=>d.id).sort());
const teams=Object.values(backdrop.drivers);
for (const part of ['halo','mark']) {
  assert.equal(new Set(teams.map(team=>JSON.stringify(team[part]))).size,teams.length);
}
function checkStencils(paths) {
  assert(paths.length>0);
  for (const path of paths) {
    assert(path.length>=6 && path.length%2===0 && path.every(Number.isFinite));
  }
}
const ink=/^[0-9A-F]{6}$/;
for (const {halo,accent,foil,mark} of teams) {
  assert(halo.length===3 && [...halo,accent,foil].every(c=>ink.test(c)));
  checkStencils(mark);
  for(const ring of mark) for(let i=0;i<ring.length;i+=2) {
    assert(ring[i]>21 && ring[i]<71 && ring[i+1]>0 && ring[i+1]<54,'Pin outside its pennant');
  }
}
assert.equal(backdrop.layers.filter(layer=>!layer.paths).length,1);
for(const layer of backdrop.layers) {
  assert(layer.alpha>0 && layer.alpha<=1 && (ink.test(layer.ink)||['accent','foil'].includes(layer.ink)));
  if(layer.paths) checkStencils(layer.paths);
}

// Same eight base-car scores as the Apple garage, including the two top scores.
assert.deepEqual(Object.fromEntries(catalog.drivers.map(driver=>{
  const {speed,grip}=garageRatings(driver);
  return [driver.id,[speed,grip]];
})),{
  rita:[90,43],bob:[59,80],papi:[45,100],gigi:[69,69],
  prune:[100,31],baron:[55,88],lola:[76,65],malia:[52,96]
});
assert.deepEqual(garageRatings({speed:.7,grip:1.5}),{speed:0,grip:100});

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new Texture()}));

async function model(path) {
  const bytes = await asset(path+'.glb');
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  return scene;
}

// Probe the mounted GLB, including the base car that can hide a transfer.
// Each location is [forward, left] in millimetres. A design must be above
// its support (including the buggy wings), neither flush nor floating.
const transfers = {
  lola:[[119,1],[75,11]], rita:[[223,49],[192,50]],
  gigi:[[198,0],[133,119],[-162,105]], bob:[[200,-3],[181,24],[223,-27]],
  baron:[[159,0],[212,44],[208,61]], prune:[[154,36],[177,44]],
  malia:[[134,88],[215,-88]], papi:[[-90,33],[0,47]]
};
const clearPaint = {
  lola:[179,7], rita:[219,17], gigi:[105,17], prune:[170,0], malia:[175,0], papi:[11,25]
};

function checkTransfers(id, car, crew) {
  const body=crew.getObjectByName('Body');
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  function hits(x,y) {
    ray.ray.origin.set(x/1000,.55,-y/1000);
    return ray.intersectObject(car,true);
  }
  for (const [x,y] of transfers[id]) {
    const sample=hits(x,y);
    const top=sample[0], label=id+' transfer at '+x+','+y;
    assert(top && body.getObjectById(top.object.id),label+' hidden');
    assert.equal(top.object.material.name,'Enamel',label);
    const support=sample.find(hit=>hit.distance>top.distance+.0002);
    assert(support && support.distance-top.distance<.0025,label+' missing support');
  }
  if (clearPaint[id]) {
    const [top]=hits(...clearPaint[id]);
    assert(top && !body.getObjectById(top.object.id),id+' original number or stripe covered');
  }
}

function checkLight(id, crew, light, side) {
  // +X points forward. RacingCarPolish uses a single mesh for both 58 mm
  // brake lenses. The turbo strip is centred on the same longitudinal axis.
  const bounds = new Box3().setFromObject(light,true);
  const center = bounds.getCenter(new Vector3());
  const radius = bounds.getSize(new Vector3()).multiplyScalar(.5);
  if (side) {
    center.z += side*(radius.z-.029);
    radius.z = .029;
  }
  const ray = new Raycaster();
  ray.ray.direction.set(1,0,0);
  // Include the inside edge of each lens. A single ray through the middle
  // would have missed the clipping on the three coupés.
  for (const [scale,count] of [[0,1],[.6,8],[.93,16]]) {
    for (let i=0; i<count; i++) {
      const a = 2*Math.PI*i/count;
      ray.ray.origin.set(-1,center.y+scale*radius.y*Math.cos(a),center.z+scale*radius.z*Math.sin(a));
      const [lens] = ray.intersectObject(light);
      const [panel] = ray.intersectObject(crew);
      const label = id+' '+light.name+' side '+side+' ring '+scale+' sample '+i;
      assert(lens,label+' missing');
      assert(!panel || panel.distance>lens.distance,label+' hidden by '+(crew.name || 'Studio body'));
    }
  }
}

// Over a full turn a vertex at radius r sweeps a horizontal circle.
// In each screen axis it covers an interval, including angles between clicks.
const camera = showroomCamera();
camera.updateMatrixWorld();
// Rotate the real camera into the car's local coordinates for a full turn.
const sides=[
  "Vue de face", "Trois quarts avant droit",
  "Profil droit", "Trois quarts arrière droit",
  "Vue de dos", "Trois quarts arrière gauche",
  "Profil gauche", "Trois quarts avant gauche"
];
for (let deg=-360;deg<=360;deg++) {
  const p=camera.position.clone().applyAxisAngle(new Vector3(0,1,0),-deg*Math.PI/180);
  const sector=Math.round(Math.atan2(p.z,p.x)*4/Math.PI);
  assert.equal(showroomSide(deg),sides[(sector+8)%8],deg+'°');
}
const clip = new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
function checkFraming(root, projection=clip, centre=0) {
  root.updateMatrixWorld(true);
  const point = new Vector3();
  let peak = 0;
  const extent = [0,1].map(i=>Math.hypot(projection[i],projection[i+8]));
  root.traverse(mesh=>{
    if (!mesh.isMesh) return;
    const position = mesh.geometry.attributes.position;
    for (let j=0;j<position.count;j++) {
      point.fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld);
      const radius = Math.hypot(point.x-centre,point.z);
      for(let i=0;i<2;i++) {
        const mid = projection[i]*centre + projection[i+4]*point.y + projection[i+12];
        peak = Math.max(peak,Math.abs(mid) + radius*extent[i]);
      }
    }
  });
  assert(peak>0 && peak<=.95, root.name+' too close to the frame '+peak);
}

function checkPortrait(id,crew) {
  crew.updateWorldMatrix(true,true);
  const lens=frameShowroom(showroomCamera(),id,0);
  assert(lens.zoom>2,id+' should be visibly closer');
  lens.updateMatrixWorld();
  // Camera follows the seat around the turntable. Find its horizontal
  // centre on the car's longitudinal axis from the first camera matrix.
  const matrix=new Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
  const centre=-matrix.elements[12]/matrix.elements[0];
  const pose=portraitPose(crew);
  const heads=[crew.getObjectByName('Driver head')];
  if(id==='malia') heads.push(crew.getObjectByName('Pampy golden retriever passenger'));
  const rest=heads.map(h=>h.quaternion.clone());
  for(const head of heads) checkFraming(head,matrix.elements,centre);
  pose(0,true);
  const initial=heads.map(h=>h.quaternion.clone());
  // A slight roll away from Malia, with her own helmet level.
  if(id==='malia') {
    assert(new Vector3(0,1,0).applyQuaternion(initial[1]).z<-.10);
    assert(Math.abs(new Vector3(0,1,0).applyQuaternion(initial[0]).z)<.01);
  }
  const up=new Vector3(0,1,0), start=lens.position.clone().setX(lens.position.x-centre);
  for(let deg=0;deg<360;deg++) {
    const angle=deg*Math.PI/180;
    frameShowroom(lens,id,angle);
    const origin=new Vector3(centre,0,0).applyAxisAngle(up,angle);
    const offset=lens.position.clone().sub(origin);
    assert(offset.distanceTo(start)<1e-8,id+' lost the seat at '+deg);
    const v=offset.applyAxisAngle(up,-angle);
    const sector=Math.round(Math.atan2(v.z,v.x)*4/Math.PI);
    assert.equal(showroomSide(deg,true),sides[(sector+8)%8],id+' '+deg+'°');
    pose(angle,true);
    for(const [i,head] of heads.entries()) {
      const face=new Vector3(1,0,0).applyQuaternion(head.quaternion);
      assert(face.x>.97 && face.y>=0 && face.z*v.z>=0,id+' wrong bearing '+deg);
      if(v.x>.38 && Math.abs(v.z)>.5) assert(Math.abs(face.z)>.06,id+' not looking at viewer');
      if(v.x<-1.03) assert(head.quaternion.angleTo(rest[i])<.003,id+' rear view');
      // Include both maximum turns and the intermediate drag positions.
      if(deg%15===0) checkFraming(head,matrix.elements,centre);
    }
  }
  pose(Math.PI*2,true);
  for(const [i,head] of heads.entries()) assert(initial[i].angleTo(head.quaternion)<1e-6,id+' drift');
  pose(Math.PI/4,false);
  for(const [i,head] of heads.entries()) assert(rest[i].equals(head.quaternion),id+' rest pose');
  crew.updateWorldMatrix(true,true);
  frameShowroom(lens);
  assert(lens.projectionMatrix.equals(camera.projectionMatrix) && lens.position.equals(camera.position) &&
    lens.quaternion.equals(camera.quaternion),id+' restore the original view');
}

// The upper deck must stay just below the contact decal. Count real
// triangles and pair the edges by position, across UV and normal splits.
// Only the lower lip of this single-sided turntable should be open.
function checkPlinth(kit,accent,team) {
  const plinth=makeGaragePlinth(kit,team);
  checkFraming(plinth);
  const {position,normal,uv}=plinth.geometry.attributes;
  const indices=plinth.geometry.index.array;
  assert.equal(indices.length/3,1440);
  const edges=new Map();
  const key=p=>[p.x,p.y,p.z].join('/');
  const point=i=>new Vector3().fromBufferAttribute(position,i);
  for(let i=0;i<indices.length;i+=3) {
    const [a,b,c]=[...indices.subarray(i,i+3)].map(point);
    const face=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a)).normalize();
    for(let j=0;j<3;j++) {
      const vertex=indices[i+j];
      assert(face.dot(new Vector3().fromBufferAttribute(normal,vertex))>.999);
      assert(uv.getX(vertex)>=0 && uv.getX(vertex)<=1 && uv.getY(vertex)>0 && uv.getY(vertex)<1);
    }
    for(const [p,q] of [[a,b],[b,c],[c,a]]) {
      const edge=key(p)+' '+key(q);
      assert(!edges.has(edge),'overlapping triangles');
      if(!edges.delete(key(q)+' '+key(p)))edges.set(edge,p.y);
    }
  }
  assert.equal(edges.size,96);
  for(const y of edges.values())assert(Math.abs(y+.0705)<1e-6,'open seam');
  const surface=new Raycaster();
  surface.ray.direction.set(0,-1,0);
  for(let turn=0;turn<360;turn++) {
    const a=turn*Math.PI/180;
    surface.ray.origin.set(.22*Math.cos(a),1,.22*Math.sin(a));
    const [top]=surface.intersectObject(plinth);
    assert(top && Math.abs(top.point.y-.0025)<1e-6,'unsupported tire');
  }
  const {data,width,height}=plinth.material.map.image;
  assert.equal(width,128);assert.equal(height,128);
  function ink(x,y) {
    const offset=((height-y-1)*width+x)*4;
    return data[offset]<<16|data[offset+1]<<8|data[offset+2];
  }
  for(let x=0;x<width;x++) {
    assert.equal(ink(x,35),accent);
    assert.notEqual(ink(x,46),ink(x,57));
  }
  let badge='';
  if(team) {
    const stripe=parseInt(team.accent,16), foil=parseInt(team.foil,16);
    assert.equal(ink(45,102),stripe);
    assert.equal(ink(82,107),stripe);
    // Compare the silhouettes independently of paint. A single recoloured
    // star wouldn't distinguish eight teams. Leave room around each badge.
    for(let y=93;y<117;y++)for(let x=55;x<73;x++) {
      const stamped=ink(x,y)===foil;
      if(stamped)assert(x>55 && x<72 && y>93 && y<116,'Clipped badge');
      badge+=stamped?'#':'.';
    }
    assert(badge.includes('#'));
  } else {
    assert.equal(ink(64,104),accent);
    assert.notEqual(ink(80,104),accent);
  }
  const deck=ink(64,24);
  plinth.geometry.dispose();
  plinth.material.map.dispose();
  plinth.material.dispose();
  return {badge,deck};
}
for(const [kit,accent] of [['classic',0xffd06b],['raid',0xfff0cf],['sprint',0x48eedc]]) {
  const stock=checkPlinth(kit,accent);
  const panels=teams.map(team=>checkPlinth(kit,accent,team));
  assert.equal(new Set(panels.map(panel=>panel.badge)).size,teams.length);
  assert.equal(new Set([stock,...panels].map(panel=>panel.deck)).size,teams.length+1);
}
console.log('Enamel garage plinth, 8 team badges, 3 finishes, 360 tire positions, closed seams and framing OK');

// Check the first visible triangle after the same paint merge as in the
// workshop, from the rear and both rear quarters of the turntable.
function checkKitLamps(car,id,low) {
  const ray=new Raycaster(), target=new Vector3();
  const back=Math.atan2(camera.position.x,camera.position.z)+Math.PI/2;
  for (const [kit,x,y] of [['raid',-.333,.279],['sprint',-.348,.294]]) {
    const copy=car.clone(true);
    const lamps=copy.getObjectByName('Car_brake_lamps') ?? copy.getObjectByName('Carbrakelamps');
    const lens=lamps.getObjectByProperty('isMesh',true);
    const {emissive,emissiveIntensity}=lens.material;
    const glow=emissive.toArray().map(c=>Math.round(c*emissiveIntensity*255));
    const indices=lens.geometry.index.count;
    mountShowroomKit(copy,kit,low);
    assert.equal(lens.geometry.index.count,indices+18,'six triangles in the existing lens');
    const paint=bakePaint(copy,low);
    assert.equal(paint.length,2,'no extra paint pass for the brake strip');
    for (const angle of [0,-.7,.7]) {
      copy.rotation.y=back+angle;
      copy.updateMatrixWorld(true);
      for (const z of [-.055,0,.055]) {
        const point=copy.localToWorld(target.set(x,y,z));
        ray.setFromCamera(point.clone().project(camera),camera);
        const [hit]=ray.intersectObject(copy);
        const label=id+' '+kit+' rear lens at '+angle+', '+z;
        assert(hit && hit.point.distanceTo(point)<.0001,label+' hidden');
        const tint=hit.object.geometry.attributes.lensGlow;
        assert(tint && glow[0]>glow[1] && glow[0]>glow[2],label+' unlit');
        for (const i of [hit.face.a,hit.face.b,hit.face.c]) {
          assert.deepEqual([tint.getX(i),tint.getY(i),tint.getZ(i)].map(c=>Math.round(c*255)),glow,label);
        }
      }
    }
  }
}

// Compare the indexed faces of the actual lenses, including the separate
// headlamp tints on Rita. A lit material alone is not proof that its light
// survived the merge or that the surrounding paint stayed dark.
async function checkLensPaint(car,id,low) {
  await simplifyModel(car,low);
  checkKitLamps(car,id,low);
  const original=new Map(), merged=new Map();
  const byte=x=>Math.round(x*255);
  let lamps=0;
  car.traverse(({material:m,geometry:g})=>{
    if (!m?.emissive || !m.emissive.getHex()) return;
    const tint=m.emissive.toArray().map(x=>byte(x*m.emissiveIntensity)).join('/');
    original.set(tint,(original.get(tint)??0)+(g.index?.count??g.attributes.position.count));
    lamps++;
  });
  assert.equal(lamps,['rita','gigi'].includes(id)?5:3,id);
  const paint=bakePaint(car,low);
  assert.equal(paint.length,2,id+' keeps two finishes');
  for (const {geometry:g,material:m} of paint) {
    const {color,lensGlow}=g.attributes;
    if (!lensGlow) continue;
    assert(m.emissiveNode?.isNode && (low ? m.isMeshPhongNodeMaterial : m.isMeshStandardNodeMaterial));
    assert.equal(color.array.byteLength+lensGlow.array.byteLength,12*g.attributes.position.count);
    for (const i of g.index.array) {
      assert.equal(color.getW(i),1);
      const r=lensGlow.getX(i), green=lensGlow.getY(i), b=lensGlow.getZ(i);
      if (r || green || b) {
        const tint=[byte(r),byte(green),byte(b)].join('/');
        merged.set(tint,(merged.get(tint)??0)+1);
      }
    }
  }
  assert.deepEqual(merged,original,id+' lens colours and coverage');
}

const kits=['raid','sprint'].map(kit=>bodyKit(kit,false));
const contact=makeTireContact();
const {width, height}=contact.geometry.parameters;
const {data,width:size}=contact.material.alphaMap.image;
function shadow(x,z) {
  const u=Math.floor((.5+x/width)*size), v=Math.floor((.5+z/height)*size);
  return data[v*size+u];
}
for (const kit of kits) checkFraming(kit);
assert.equal(catalog.paints[0].color,0);
assert.equal(new Set(catalog.paints.map(p=>p.color)).size,5);
function runDuel(paints) {
  engine.start({driver:'lola',secondDriver:'lola',seed:42,paints});
  for (let i=0;i<80;i++) engine.step(.1,{},1.65,false,true);
  return engine.step(0).racers;
}
const tints=catalog.paints.slice(1,3).map(p=>p.color);
const custom=runDuel(tints.map(lola=>({lola})));
assert.deepEqual(custom.slice(0,2).map(r=>r.paint),tints);
assert.notEqual(custom[0].color,custom[1].color);
const telemetry=({paint,color,...race})=>race;
assert.deepEqual(custom.map(telemetry),runDuel().map(telemetry),'Paint changed the race');
// Without Studio the helmets and suits may use the same enamel as
// the shell, just like Gigi’s hubs. Keep those parts out of the swatches.
function paintedCopy(car,factoryPaint,tint) {
  const copy=car.clone(true), wheels=[];
  copy.traverse(node=>{ if (node.name.startsWith('wheel-')) wheels.push(node); });
  assert.equal(wheels.length,4);
  const fixed=new Map();
  for (const group of [...wheels,copy.getObjectByName('LegacyDriver')]) {
    group?.traverse(part=>{ if (part.isMesh) fixed.set(part,part.material); });
  }
  const panels=paintPanels(copy,factoryPaint,tint);
  for (const [part,material] of fixed) {
    assert(!panels.has(part),'Wheel or driver in editable paint set: '+part.name);
    assert.equal(part.material,material,'Changed wheel or driver finish: '+part.name);
  }
  return panels;
}
for (const {id,factoryPaint} of catalog.drivers) {
  const [car,crew] = await Promise.all([model('models/cars/'+id),model('studio/'+id)]);
  checkFraming(car);
  const fallback=paintedCopy(car,factoryPaint,tints[0]);
  assert(fallback.size>0,id+' missing fallback paint');
  // LegacyCabin also contains actual body panels on the van and coupé.
  if (id==='papi' || id==='baron') {
    const cabin=car.getObjectByName('LegacyCabin');
    const shell=cabin.getObjectsByProperty('isMesh',true).find(part=>part.material.color.getHex()===factoryPaint);
    assert([...fallback].some(part=>part.geometry===shell.geometry),id+' missing cabin paint');
  }
  assert(installCrew(car,id,crew),id);
  // Two seats may start from the very same GLB, including shared materials.
  const first=paintedCopy(car,factoryPaint,tints[0]);
  const second=paintedCopy(car,factoryPaint,tints[1]);
  assert(first.size>0 && first.size===second.size,id+' missing body paint');
  for (const [panels,paint] of [[first,catalog.paints[1]],[second,catalog.paints[2]]]) {
    for (const part of panels) {
      assert.equal(part.material.color.getHex(),paint.color,id+' seat paint');
      assert(!part.material.map,id+' tinted a texture');
    }
  }
  checkFraming(car);
  let hubs=0;
  car.traverse(node=>{
    if(!node.name.startsWith('wheel-'))return;
    const {x,z}=node.getWorldPosition(new Vector3());
    assert(shadow(x,z)>shadow(0,0),id+' needs a distinct patch under '+node.name);
    hubs++;
  });
  assert.equal(hubs,4);
  checkTransfers(id,car,crew);
  const lamps = car.getObjectByName('Car_brake_lamps') ?? car.getObjectByName('Carbrakelamps');
  const glow = car.getObjectByName('Car_turbo_glow') ?? car.getObjectByName('Carturboglow');
  assert(lamps && glow,id);
  // The original Sprint bumper hid the entire boost strip from behind.
  for (const assembly of [crew,...kits]) {
    for (const side of [-1,1]) checkLight(id,assembly,lamps,side);
    checkLight(id,assembly,glow,0);
  }
  // Simplification edits shared geometries. Use fresh assets for each profile.
  await checkLensPaint(car,id,false);
  checkPortrait(id,car);
  const mobile=await model('models/cars/'+id);
  assert(installCrew(mobile,id,await model('studio/'+id)));
  await checkLensPaint(mobile,id,true);
  checkPortrait(id,mobile);
}
console.log(catalog.drivers.length,'cars and two kits framed at every angle. Studio, Raid and Sprint keep rear lamps and turbo clear.');
