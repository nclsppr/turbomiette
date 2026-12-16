// Load the actual Meshopt cars. Check the tyre from outside the hub rather
// than trusting a count of polygons that could be buried inside the rubber.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {updateVehicleMotion} from '../src/vehicle-motion.js';
import profiles from '../../Sources/TurboMiette/KitProfiles.json' with {type:'json'};
import {bodyKit, kitGeometry} from '../src/studio-models.js';
import {installWheelArt} from '../src/wheel-art.js';
import {installCrew} from '../src/crew-art.js';
import {createEngine} from '../src/engine.js';

const asset=path=>readFile(new URL('../public/'+path,import.meta.url));
const {catalog}=await createEngine(await asset('runtime/race.wasm'));
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new T.Texture()}));
async function model(file) {
  const b=await asset(file+'.glb');
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')).scene;
}

async function nativeWheels() {
  const temp=await mkdtemp(join(tmpdir(),'turbo-wheel-'));
  try {
    const bin=join(temp,'check');
    execFileSync(process.env.SWIFTC || 'swiftc',[
      '-parse-as-library','Sources/TurboMiette/DieCastMesh.swift','Sources/TurboMiette/WheelArt.swift',
      'Sources/TurboMiette/KitArt.swift','scripts/check-wheel-art.swift','-o',bin
    ],{cwd:fileURLToPath(new URL('../../',import.meta.url)),stdio:'inherit'});
    return JSON.parse(execFileSync(bin,[],{cwd:fileURLToPath(new URL('../../',import.meta.url)),maxBuffer:4*1024*1024}));
  } finally {
    await rm(temp,{recursive:true,force:true});
  }
}

function compare(part,mesh) {
  const {position,normal}=part.geometry.attributes;
  assert.deepEqual(Array.from(part.geometry.index.array),mesh.indices);
  for (const [buffer,expected,tolerance] of [[position,mesh.positions,1e-6],[normal,mesh.normals,1e-4]]) {
    assert.equal(buffer.count,expected.length);
    for (const [i,point] of expected.entries()) {
      const distance=new T.Vector3().fromBufferAttribute(buffer,i).distanceTo(new T.Vector3(...point));
      assert.ok(distance<tolerance,part.name+' vertex '+i+' delta '+distance);
    }
  }
}

const native=process.argv.includes('--swift') ? await nativeWheels() : null;
for (const [id,budget] of [['raid',3148],['sprint',1856]]) {
  for (const {name,outline,sides,sections,at,open} of profiles[id]) {
    // Both generators fan the caps from vertex zero. Concave or clockwise
    // outlines would produce the same broken triangles on both platforms.
    assert.ok(at.length && sections.length>=2 && sections.every(([,s])=>s>0),name);
    if (!open) assert.ok(sections[0][0]<sections.at(-1)[0],name+' inverted end caps');
    if (!outline) {
      assert.ok(Number.isInteger(sides) && sides>=3,name);
      continue;
    }
    assert.ok(outline.length>=3 && sides===undefined,name);
    for (const [i,[x,y]] of outline.entries()) {
      const [u,v]=outline[(i+1)%outline.length];
      for (const [j,[a,b]] of outline.entries()) {
        if (j!==i && j!==(i+1)%outline.length)
          assert.ok((u-x)*(b-y)>(v-y)*(a-x),name+' non-convex or reversed outline');
      }
    }
  }
  const assembled=bodyKit(id,false);
  assert.equal(assembled.children.length,2,'two paint batches per kit');
  assert.ok(triangles(assembled)<=budget,id+' triangle budget');
  for (const finish of ['paint','trim','graphite','alloy']) {
    const geometry=kitGeometry(id,finish);
    const {position,normal}=geometry.attributes;
    assert.ok(position.count>0 && normal.array.every(Number.isFinite),id+' '+finish);
    for (let i=0;i<normal.count;i++) {
      assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5,'degenerate face');
    }
    if (native) compare({name:id+' '+finish,geometry},native.kits[id][finish]);
  }
  console.log(id,triangles(assembled),'triangles in two draws');
}
const parts=['Turned bead','Forged spokes','Tyre ink','Moulded tyre tread'];
let oldTriangles=0,newTriangles=0,prints=0;
function checkTread(mesh,id) {
  const buggy=id==='gigi', brick=id==='malia';
  const pairs=buggy?10:11, {position,normal}=mesh.geometry.attributes;
  // No mirrored chevrons. Top and four walls, with the open foot inside
  // the tyre. The old mould's box corners define the maximum radius.
  assert.ok(mesh.matrix.equals(new T.Matrix4()),id+' reversed tread');
  assert.equal(position.count,pairs*2*5*4);
  const limit=buggy?Math.hypot(.5115,.066):Math.hypot(.5025,.0125);
  const rows=[[],[]];
  for (let start=0;start<position.count;start+=20) {
    const side=Math.sign(position.getY(start));
    const cap=[];
    for (let i=start;i<start+20;i++) {
      const v=new T.Vector3().fromBufferAttribute(position,i);
      const n=new T.Vector3().fromBufferAttribute(normal,i);
      assert.ok(Math.abs(n.length()-1)<1e-5,id+' degenerate tread');
      assert.ok(v.y*side>.045 && v.y*side<=(buggy?.471:.426),id+' drainage channel or shoulder');
      v.y=0;
      assert.ok(v.length()<=limit,id+' increased tyre radius');
      if (i<start+4) {
        assert.ok(n.dot(v)>.49,id+' inverted tread cap');
        cap.push(v);
      } else if ((i-start)%4<2) assert.ok(v.length()<.5,id+' floating tread');
    }
    // Even the chord between the furthest corners clears the rubber.
    for (const a of cap) for (const b of cap)
      assert.ok(a.clone().lerp(b,.5).length()>.5,id+' buried tread');
    const [inner,outer]=side>0 ? cap : cap.reverse();
    const sweep=Math.atan2(inner.z*outer.x-inner.x*outer.z,inner.dot(outer));
    assert.ok(brick?Math.abs(sweep)<1e-6:sweep>.09,id+' tread profile');
    rows[side>0?1:0].push(inner.normalize());
  }
  assert.deepEqual(rows.map(r=>r.length),[pairs,pairs]);
  for (const [i,v] of rows[0].entries()) {
    const offset=v.angleTo(rows[1][i]);
    assert.ok(Math.abs(offset-(brick?Math.PI/pairs:0))<1e-5,id+' block stagger');
  }
}

function triangles(wheel) {
  let total=0;
  wheel.traverse(n=>{if(n.isMesh) total+=n.geometry.index.count/3;});
  return total;
}
assert.equal(catalog.drivers.length,8);
for (const [index,{id}] of catalog.drivers.entries()) {
  const car=await model('models/cars/'+id),wheels=[];
  car.traverse(n=>{if (n.name.startsWith('wheel-')) wheels.push(n);});
  assert.equal(wheels.length,4);
  const old=wheels.map(triangles);
  const transforms=wheels.map(w=>w.matrix.clone());
  const partial=car.clone(true);
  // Preserve all original rims even if just one tyre has a different mould.
  partial.getObjectByName(wheels.at(-1).name).getObjectsByProperty('isMesh',true)
    .find(n=>n.material.color.getHex()===0x253247).removeFromParent();
  const rubber=partial.getObjectByName(wheels[0].name).getObjectsByProperty('isMesh',true)
    .find(n=>n.material.color.getHex()===0x172239);
  rubber.matrixAutoUpdate=false;
  rubber.matrix.elements[12]+=.01;
  const fixed=rubber.matrix.clone();
  assert.equal(installWheelArt(partial,id),false);
  assert.equal(partial.getObjectByName(parts[0]),undefined);
  assert.ok(rubber.matrix.equals(fixed),'partial model must keep its manual matrix');
  if (index===0) {
    // Keep authored or shared mounts even after the tread moves to its hub.
    const custom=car.clone(true);
    const mounts=wheels.map(w=>{
      const tread=custom.getObjectByName(w.name).getObjectsByProperty('isMesh',true)
        .find(n=>n.material.color.getHex()===0x253247);
      const mount=new T.Object3D();
      tread.parent.add(mount);
      mount.add(tread);
      return mount;
    });
    mounts[0].name='Authored pivot';
    mounts[1].userData.socket=true;
    mounts[2].animations.push(new T.AnimationClip('Hub',1,[]));
    mounts[3].add(new T.Group());
    assert(installWheelArt(custom,id));
    for (const mount of mounts) assert.equal(custom.getObjectById(mount.id),mount);
  }
  assert.ok(installCrew(car,id,await model('studio/'+id)));
  assert.equal(installWheelArt(car,id),false,'already fitted');
  car.updateMatrixWorld(true);
  // Advance a quarter circumference while hidden, then reveal the car
  // without advancing time. Match the two radii in VehicleMotion.swift.
  const radius=id==='gigi'?7.8:7.4;
  const vehicle={pose:new T.Group(),wheels:wheels.map(node=>({node,rest:node.quaternion.clone()})),
    heads:[],suspension:new T.Group(),wheelAngle:0};
  const racer={speed:5*Math.PI*radius,jumpHeight:0};
  vehicle.pose.visible=false;
  updateVehicleMotion(vehicle,racer,.1,true);
  assert.ok(Math.abs(vehicle.wheelAngle-Math.PI/2)<1e-6,id+' quarter turn');
  vehicle.pose.visible=true;
  updateVehicleMotion(vehicle,racer,0,true);
  for (const {node,rest} of vehicle.wheels) {
    const rolling=new T.Vector3(1,0,0).applyQuaternion(node.quaternion);
    assert.ok(rolling.distanceTo(new T.Vector3(0,-1,0))<1e-6,id+' spin direction');
    node.quaternion.copy(rest);
  }
  car.updateMatrixWorld(true);
  const reference=parts.map(name=>wheels[0].getObjectByName(name));
  if (native) {
    assert.equal(reference[2].material.color.getHex(),native.wheels[index].color,id);
    reference.forEach((part,i)=>compare(part,native.wheels[index].parts[i]));
  }
  const kits=['raid','sprint'].map(key=>bodyKit(key,false));
  car.add(...kits);
  car.updateMatrixWorld(true);
  for (const [i,wheel] of wheels.entries()) {
    assert.ok(wheel.matrix.equals(transforms[i]),'wheel pivot '+id);
    const cost=triangles(wheel);
    oldTriangles+=old[i];
    newTriangles+=cost;
    assert.ok(cost<old[i]-200,'wheel budget '+id);
    checkTread(wheel.getObjectByName('Moulded tyre tread'),id);
    for (const part of reference) {
      const mesh=wheel.getObjectByName(part.name);
      assert.equal(mesh.geometry,part.geometry);
      assert.equal(mesh.material,part.material);
      assert.ok(mesh.matrix.determinant()>0);
    }
    const ink=wheel.getObjectByName('Tyre ink');
    const {position,normal}=ink.geometry.attributes;
    const ray=new T.Raycaster();
    // Check the straight view and both steering stops. Only yaw the
    // front axle. A splitter can cover the rubber even with intact hubs.
    const views=(wheel.position.x>0 ? [0,-.48,.48] : [0]).map(steer=>{
      const pose=new T.Matrix4().makeRotationY(steer);
      pose.setPosition(wheel.position);
      pose.multiply(new T.Matrix4().makeRotationFromQuaternion(wheel.quaternion));
      pose.scale(wheel.scale);
      const world=wheel.parent.matrixWorld.clone().multiply(pose).multiply(ink.matrix);
      return {world,outward:new T.Vector3(0,-1,0).transformDirection(world)};
    });
    // Sample each printed triangle, including every toe and the small badges.
    const indices=ink.geometry.index.array;
    for (let t=0;t<indices.length;t+=3) {
      const p=new T.Vector3();
      for (const v of indices.subarray(t,t+3)) {
        assert.ok(normal.getY(v)<-.99,'outward paint');
        p.add(new T.Vector3().fromBufferAttribute(position,v));
      }
      p.divideScalar(3);
      for (const {world,outward} of views) {
        ray.ray.origin.copy(p).applyMatrix4(world).addScaledVector(outward,.2);
        ray.ray.direction.copy(outward).negate();
        ray.far=.2;
        assert.equal(ray.intersectObjects(kits,true).length,0,id+' kit covers tyre '+t);
      }
      ray.far=Infinity;
      ray.ray.origin.copy(p).applyMatrix4(ink.matrixWorld).addScaledVector(views[0].outward,.2);
      ray.ray.direction.copy(views[0].outward).negate();
      assert.ok(ray.intersectObject(wheel,true)[0]?.object===ink,id+' obscured ink '+t);
      prints++;
    }
  }
}
assert.ok(newTriangles<=78728,'combined budget of the previous 32 wheels');
console.log('32 wheel pivots,',prints,'visible ink triangles,',oldTriangles,'->',newTriangles,'triangles',
  native?'and eight matching Swift models':'');
