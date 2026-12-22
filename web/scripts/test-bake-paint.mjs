import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {MeshoptSimplifier} from 'three/addons/libs/meshopt_simplifier.module.js';
import {installCrew} from '../src/crew-art.js';
import {tightenTrackBounds} from '../src/track-culling.js';
import {bakePaint, compactPrimitives, distantRoom, instancePaint, instanceWheels, shareTrackTextures, simplifyModel} from '../src/studio-models.js';
import {carLights} from '../src/car-lights.js';
import {cacheRigidTransforms, updateVehicleMotion} from '../src/vehicle-motion.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(() => ({name:'skipImages', loadTexture:async () => new T.Texture()}));
async function model(path) {
  const bytes = await readFile(new URL('../public/'+path, import.meta.url));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}

// Expand instanced draws back to individual components for comparison.
function physicalParts(car) {
  let count=0;
  const parts=[];
  car.traverseVisible(node=>{
    if (!node.isMesh) return;
    count++;
    const m=node.material, matrix=new T.Matrix4();
    // Independent light bakes have different IDs. Compare every painted
    // attribute and triangle, including normals and RGB values, byte for byte.
    const g=node.geometry;
    const shape=m.isMeshPhongMaterial ? createHash('sha256').update(g.index.array)
      .update(g.attributes.position.array).update(g.attributes.normal.array)
      .update(g.attributes.color.array).digest('hex') : g.id;
    const finish=[shape,m.shininess,m.specular?.getHex(),m.color.getHex(),m.emissive.getHex(),m.emissiveIntensity,
      m.opacity,m.transparent,m.roughness,m.metalness,m.map?.id,node.castShadow,node.receiveShadow].join('/');
    for (let i=0;i<node.count;i++) {
      if (node.isInstancedMesh) node.getMatrixAt(i,matrix);
      parts.push({finish,world:node.matrixWorld.clone().multiply(matrix).elements});
    }
  });
  return {count,parts};
}

function bake(car, reference, physical=false) {
  const root = car.children[0], suspension = new T.Group();
  const wheels = [], heads = [], brakes = [], jets = [];
  car.traverse(node => {
    if (physical && node.isMesh) { node.castShadow=!node.material.transparent; node.receiveShadow=true; }
    const key = node.name.toLowerCase().replace(/[^a-z0-9]/g,'');
    if (node.name.startsWith('wheel-')) wheels.push(node);
    if (['lolastarhelmet','driverhead','maliablondewithtranslucentglasses','pampygoldenretrieverpassenger'].includes(key)) heads.push(node);
    if (key.includes('carbrakelamps')) brakes.push(node);
    if (key.includes('carturboglow')) jets.push(node);
    // Naming the anonymous wrappers preserves the original, unpruned hierarchy
    // while applying the same geometry batching to both copies.
    if (reference && !node.name && node.constructor===T.Object3D) node.name = 'Wrapper';
  });
  assert.equal(wheels.length,4);
  assert(brakes.length && jets.length);
  for (const part of [...root.children]) if (!wheels.includes(part)) suspension.add(part);
  root.add(suspension);
  const pivots = [...wheels,...heads];
  const independent=new Set([...pivots,...brakes,...jets]);
  if (physical) {
    if (!reference) instancePaint(suspension,independent);
  } else {
    const shell=bakePaint(suspension,true,independent);
    const headlamps=shell.filter(mesh=>mesh.geometry.hasAttribute('lensGlow'));
    assert.equal(headlamps.length,1,'keep the headlights in the glossy shell');
    assert(headlamps[0].material.emissiveNode?.isNode);
    for (const pivot of pivots) bakePaint(pivot,true);
  }

  // Exercise the independent transforms and lenses after baking.
  if (!reference) {
    const moving=new Set([suspension,...pivots]);
    cacheRigidTransforms(car,moving);
    car.traverse(node=>assert.equal(node.matrixAutoUpdate,node===car || moving.has(node),node.name));
  }
  car.position.set(2,.45,-9);
  car.rotation.y = .45;
  suspension.rotation.z = .06;
  for (const wheel of wheels) wheel.rotateZ(.9);
  for (const head of heads) head.rotateY(.18);
  carLights(brakes,jets)({boosting:true},{brake:true},true,1/60,100);
  car.updateMatrixWorld(true);
  for (const pivot of [...pivots,...brakes,...jets]) {
    assert(car.getObjectById(pivot.id) && pivot.getObjectByProperty('isMesh',true),pivot.name);
  }
  if (physical) return physicalParts(car);
  const parts = [];
  let count = 0;
  car.traverse(node => {
    count++;
    if (node.isMesh || (node.name && node.name!=='Wrapper')) {
      const g = node.geometry;
      parts.push([node.name,node.matrixWorld.elements,node.material?.emissiveIntensity,
        g?.index?.array,g?.attributes.position.array,g?.attributes.normal?.array,g?.attributes.color?.array]);
    }
  });
  return {count,parts};
}

const files = (await readdir(new URL('../public/models/cars/',import.meta.url))).filter(file=>file.endsWith('.glb'));
assert(files.length >= 8);

// Check the decoded, indexed payload, including UV seams and quantized
// normal padding. A cache hit on another primitive must not renumber it.
function vertexBytes(parts) {
  const buffers=new Set(parts.flatMap(g=>Object.values(g.attributes).map(a=>a.data??a)));
  return [...buffers].reduce((bytes,b)=>bytes+b.array.byteLength,0);
}
function checkPacked(parts) {
  const original=parts.map(g=>({attributes:{...g.attributes},faces:g.index.array.slice(),
    source:g.index.array,box:g.boundingBox.clone(),sphere:g.boundingSphere.clone()}));
  compactPrimitives(parts);
  for(const [i,g] of parts.entries()) {
    const {attributes,faces,source,box,sphere}=original[i], indices=g.index.array;
    assert.deepEqual(source,faces,'shared index cache changed');
    assert.equal(faces.length,indices.length);
    assert.equal(g.attributes.position.count,new Set(faces).size);
    assert(g.boundingBox.equals(box) && g.boundingSphere.equals(sphere));
    for(const [name,a] of Object.entries(attributes)) {
      const b=g.attributes[name], stride=a.data?.stride??a.itemSize;
      assert.equal(b.array.constructor,a.array.constructor);
      assert.equal(b.normalized,a.normalized);
      assert.equal(b.itemSize,a.itemSize);
      assert.equal(b.data?.stride,a.data?.stride);
      assert.equal(b.offset,a.offset);
      for(let j=0;j<faces.length;j++) {
        for(let k=0;k<stride;k++) {
          assert.equal(b.array[indices[j]*stride+k],a.array[faces[j]*stride+k],name);
        }
      }
    }
  }
}
// More than a full cache of distinct rounded blocks. The scratch arrays
// can be recycled, but previously returned faces must never be overwritten.
{
  const root=await model('models/tracks/breakfast.glb');
  const original=new Map(), positions=new Set(), wide=new Set();
  root.traverse(({geometry:g})=>{ if (g?.index) original.set(g,g.index.array); });
  const simplify=MeshoptSimplifier.simplify;
  let parts;
  try {
    MeshoptSimplifier.simplify=(indices,coords,...options)=>{
      assert(indices instanceof Uint32Array,'avoid implicit widening for every part');
      positions.add(coords.buffer);
      wide.add(indices.buffer);
      return simplify(indices,coords,...options);
    };
    parts=await simplifyModel(root,false);
  } finally {
    MeshoptSimplifier.simplify=simplify;
  }
  assert(parts.length>24 && positions.size<parts.length/2 && wide.size<=2,
    'reuse buffers for mixed sphere and block sizes');
  for (const g of parts) {
    const p=g.attributes.position, src=original.get(g);
    const coords=new Float32Array(p.count*3);
    for (let j=0;j<p.count;j++) {
      coords[3*j]=p.getX(j);
      coords[3*j+1]=p.getY(j);
      coords[3*j+2]=p.getZ(j);
    }
    const [expected]=simplify(src,coords,3,3*(src.length===5240*3?1152:512),.002);
    assert.deepEqual(g.index.array,expected,'faces changed after recycling a buffer');
  }

  // Reusing a template must preserve the index width of the source.
  const last=parts.at(-1), group=new T.Group();
  for (const Index of [Uint16Array,Uint32Array,Uint16Array]) {
    const copy=new T.BufferGeometry();
    copy.setAttribute('position',last.attributes.position);
    copy.setIndex(new T.BufferAttribute(new Index(original.get(last)),1));
    group.add(new T.Mesh(copy));
  }
  const [first,middle,third]=await simplifyModel(group,false);
  assert.equal(first.index.array,last.index.array,'warm cache miss');
  assert.equal(third.index.array,first.index.array,'cache entry replaced by a different index width');
  assert.deepEqual(middle.index.array,new Uint32Array(first.index.array));
  console.log('Simplifier inputs',{parts:parts.length,positionBuffers:positions.size,indexBuffers:wide.size});
}

const tracks=(await readdir(new URL('../public/models/tracks/',import.meta.url))).filter(f=>f.endsWith('.glb'));
assert(tracks.length>=6);
function checkTrackTextures(root,name,light) {
  const slots=light ? ['map','normalMap'] : ['map','normalMap','roughnessMap','metalnessMap'];
  const refs=[];
  root.traverse(node=>{
    for(const slot of slots) {
      const t=node.material?.[slot];
      if(t) refs.push({material:node.material,slot,t});
    }
  });
  const before=new Set(refs.map(r=>r.t));
  shareTrackTextures(root);
  const after=new Set();
  for (const {material,slot,t} of refs) {
    const kept=material[slot];
    after.add(kept);
    assert.equal(kept.source,t.source);
    assert.equal(kept.colorSpace,t.colorSpace);
    assert(kept.repeat.equals(t.repeat) && kept.offset.equals(t.offset));
  }
  assert(after.size<before.size,name+' reuses identical glTF texture transforms');
}
// Compare individual props, including duplicates, before and after crossing
// the detail threshold. Only blocks and spheres may use a shorter index.
function checkDistant(root,name) {
  const scene=new T.Scene(), positions=new Map(), matrix=new T.Matrix4();
  scene.add(root);
  root.traverse(node=>{
    if (/cockpitenclosure|firstpersonroomenclosure/i.test(node.name.replace(/[^a-z]/gi,''))) node.visible=false;
  });
  tightenTrackBounds(root,true);
  function inventory() {
    scene.updateMatrixWorld(true);
    const props=[], meshes=[];
    let triangles=0;
    scene.traverseVisible(m=>{
      if (!m.isMesh) return;
      meshes.push(m.id);
      const g=m.geometry, p=g.attributes.position;
      triangles+=(g.index?.count??p.count)*m.count/3;
      if (!positions.has(p)) positions.set(p,positions.size);
      for (let i=0;i<m.count;i++) {
        if (m.isInstancedMesh) {
          m.getMatrixAt(i,matrix);
          matrix.premultiply(m.matrixWorld);
        } else matrix.copy(m.matrixWorld);
        props.push([m.material.id,positions.get(p),...new Float32Array(matrix.elements)].join(','));
      }
    });
    return {props:props.sort(),meshes,triangles};
  }
  const near=inventory(), update=distantRoom(scene,root);
  const zoom=(width,height)=>{
    update({left:-width/2,right:width/2,top:height/2,bottom:-height/2});
    return inventory();
  };
  // The two cars can be tens of units apart vertically while a
  // portrait screen still shows less than 24 units across the room.
  assert.deepEqual(zoom(11,52),near);
  assert.deepEqual(zoom(80,15),near);
  const far=zoom(80,26);
  assert.deepEqual(far.props,near.props,name+' lost or moved a prop');
  assert(far.meshes.length<near.meshes.length-50 && far.triangles<near.triangles-15000,name);
  assert.deepEqual(zoom(11,15),far);
  assert.deepEqual(zoom(9,52),near);
  assert.deepEqual(zoom(20,52),far);
  assert.deepEqual(zoom(80,13),near);
  assert.deepEqual(zoom(12,16),far);
  console.log('Distant room',name,near.meshes.length-far.meshes.length,'fewer meshes,',near.triangles-far.triangles,'fewer triangles');
}

for(const light of [false,true]) {
  for(const [folder,names] of [['tracks',tracks],['cars',files]]) {
    let before=0, after=0;
    for(const name of names) {
      const root=await model('models/'+folder+'/'+name);
      const parts=await simplifyModel(root,light);
      if(folder==='tracks') checkTrackTextures(root,name,light);
      before+=vertexBytes(parts);
      checkPacked(parts);
      if (light && ['breakfast.glb','garage-workshop.glb','unicorn-bedroom.glb'].includes(name)) checkDistant(root,name);
      after+=vertexBytes(parts);
    }
    assert(after<before*.5,folder+' should discard unused vertex data');
    console.log('Simplified vertex bytes',folder,light?'light':'full',before,'->',after);
  }
}

// A shared interleaved buffer can have other consumers. Remap neither a
// live mesh nor a custom stream that isn't part of the rigid GLB format.
for (const kind of ['dynamic','morph','custom']) {
  const g=new T.BufferGeometry();
  const position=new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Uint16Array(16),4),3,0);
  g.setAttribute('position',position);
  g.setIndex([3,0,1]);
  if (kind==='dynamic') position.data.setUsage(T.DynamicDrawUsage);
  if (kind==='morph') g.morphAttributes.position=[position];
  if (kind==='custom') g.setAttribute('weight',new T.Float32BufferAttribute([1,2,3,4],1));
  compactPrimitives([g]);
  assert.equal(g.attributes.position,position);
  assert.deepEqual([...g.index.array],[3,0,1]);
}

for (const studio of [false,true]) {
  let before = 0, after = 0, draws = 0, batched = 0;
  const fullWheels=[], lightWheels=[];
  for (const file of files) {
    const car = await model('models/cars/'+file);
    if (studio) assert(installCrew(car,file.slice(0,-4),await model('studio/'+file)));
    fullWheels.push(checkWheels(car.clone(true)));
    const full=bake(car.clone(true),true,true), grouped=bake(car.clone(true),false,true);
    assert(grouped.count < full.count,file);
    draws+=full.count;
    batched+=grouped.count;
    for (const {finish,world} of grouped.parts) {
      const index=full.parts.findIndex(p=>p.finish===finish && p.world.every((n,i)=>Math.abs(n-world[i])<1e-6));
      assert(index>=0,file+' changed finish or transform');
      full.parts.splice(index,1);
    }
    assert.equal(full.parts.length,0,file+' missing parts');
    const light=car.clone(true);
    const reference = bake(car.clone(true),true), result = bake(car,false);
    assert.deepEqual(result.parts,reference.parts,file);
    assert(result.count < reference.count,file);
    before += reference.count;
    after += result.count;
    // Object3D clones share geometries. Simplify only after checking the
    // unmodified reference hierarchy and its original full meshes.
    compactPrimitives(await simplifyModel(light,true));
    lightWheels.push(checkWheels(light,true));
  }
  for (const results of [fullWheels,lightWheels]) {
    const count=results.reduce((n,x)=>n+x.total,0);
    const writes=results.reduce((n,x)=>n+x.unique,0);
    if (studio) assert(writes<count);
    console.log('Wheel matrix writes for',files.length,studio?'Studio':'fallback','cars',
      results===fullWheels?'full':'light',count,'->',writes);
  }
  console.log(files.length,studio?'Studio':'fallback','cars, identical painted parts and transforms, nodes',before,'->',after,'physical draws',draws,'->',batched);
}

// A striped arch shares a source with sparse references. Check exact sizing,
// mirrored winding and normals, and reuse of the scratch table for a second
// colour and an unindexed insert with a different number of rows.
{
  const group=new T.Group(), panel=new T.BufferGeometry();
  panel.setAttribute('position',new T.Float32BufferAttribute([9,9,9, 0,0,0, 1,0,0, 1,1,0, 0,1,0],3));
  panel.setAttribute('normal',new T.Float32BufferAttribute(Array(5).fill([1,0,0]).flat(),3));
  panel.setIndex([1,2,3,1,3,4]);
  const red=new T.MeshStandardMaterial({color:0xff0000});
  const blue=new T.MeshStandardMaterial({color:0x0000ff});
  const mirror=new T.Mesh(panel,red);
  mirror.scale.x=-1;
  const inset=panel.clone().setIndex([1,2,3]).toNonIndexed();
  const index=panel.index, probe=Object.create(index);
  let reads=0;
  probe.getX=i=>{ reads++; return index.getX(i); };
  panel.setIndex(probe);
  group.add(mirror,new T.Mesh(inset,blue),new T.Mesh(panel,red));
  const [{geometry}]=bakePaint(group,true);
  assert.equal(reads,3*index.count,'size the shared index once, then paint each instance');
  const {position,normal,color}=geometry.attributes;
  for (const attribute of [position,normal,color]) {
    assert.equal(attribute.count,11);
    assert.equal(attribute.array.buffer.byteLength,11*3*4);
  }
  assert.deepEqual([...geometry.index.array],[0,1,2, 3,0,2, 4,5,6, 7,8,9, 7,9,10]);
  assert.deepEqual([...position.array.slice(0,6)],[-1,1,0,-1,0,0]);
  assert.deepEqual([...position.array.slice(-3)],[0,1,0]);
  for (let i=0;i<11;i++) {
    assert.equal(normal.getX(i),i<4?-1:1);
    assert.equal(color.getZ(i),i>=4 && i<7?1:0);
  }
}

// Reserve 0xffff as Three does, even on the exact boundary. The threshold
// applies to the whole batch, not each of its source meshes.
for (const count of [65535,65536]) {
  const group=new T.Group();
  for (const n of [65532,count-65532]) {
    const g=new T.BufferGeometry();
    for (const name of ['position','normal']) g.setAttribute(name,new T.BufferAttribute(new Float32Array(n*3),3));
    if (n===4) g.setIndex([0,1,2,2,1,3]);
    group.add(new T.Mesh(g,new T.MeshStandardMaterial()));
  }
  const [{geometry}]=bakePaint(group,false);
  assert.equal(geometry.attributes.position.count,count);
  assert.equal(geometry.index.array.constructor,count===65535?Uint16Array:Uint32Array);
  assert.equal(geometry.index.array.at(-1),count-1);
}

// Stop at anonymous assembly roots too. Leave unrelated empty siblings alone.
const scene = new T.Group(), root = new T.Object3D(), wrapper = new T.Object3D(), empty = new T.Object3D();
scene.add(root);
root.add(wrapper);
wrapper.add(new T.Object3D().add(new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial())));
scene.add(empty);
bakePaint(root,true);
assert.equal(root.parent,scene);
assert.equal(wrapper.parent,null);
assert.equal(empty.parent,scene);
assert(root.children[0].isMesh);

// Only ordinary opaque leaves with the same paint and shadow flags may share a draw.
const frame = new T.Group(), bolt = new T.BoxGeometry(), enamel = new T.MeshStandardMaterial();
const make = (material=enamel) => new T.Mesh(bolt,material);
const mirror=make(), shear=make(), shadow=make(), ordered=make(), hidden=make(), layer=make();
mirror.scale.x=-1;
shear.matrixAutoUpdate=false;
shear.matrix.makeShear(.1,0,0,0,0,.1);
shadow.castShadow=true;
ordered.renderOrder=1;
hidden.visible=false;
layer.layers.set(1);
const separate = [mirror,shear,shadow,ordered,hidden,layer,make(enamel.clone())];
for (const options of [{opacity:.8},{transparent:true},{alphaTest:.5},{alphaMap:new T.Texture()},
                       {map:new T.Texture()},{alphaHash:true}]) {
  const material=new T.MeshStandardMaterial(options);
  separate.push(make(material),make(material));
}
frame.add(...separate,make(),make());
instancePaint(frame,new Set());
for (const part of separate) assert.equal(part.parent,frame);
const instances=frame.children.filter(node=>node.isInstancedMesh);
assert.equal(instances.length,1);
assert.equal(instances[0].count,2);
assert.equal(instances[0].material,enamel);
assert.equal(instances[0].geometry,bolt);

// Compare the real wheel assemblies with and without instancing at several
// phases of steering and roll. The static bounds must include every tire.
function checkWheels(car,light=false) {
  const root=car.children[0], reference=root.clone(true);
  const wheels=model=>model.children.filter(n=>n.name.startsWith('wheel-')).map(node=>({node}));
  const original=wheels(reference), grouped=wheels(root);
  // The two light-mode wheels on a side use one bake. Count actual vertex
  // reads from their shared buffers before either version reaches the GPU.
  const positions=new Map();
  let reads=0;
  if (light) {
    for (const {node} of original) node.traverse(part=>{
      const attributes=part.geometry?.attributes;
      if (!attributes || positions.has(attributes)) return;
      const position=attributes.position;
      positions.set(attributes,position);
      const probe=Object.create(position);
      probe.getX=i=>{ reads++; return position.getX(i); };
      attributes.position=probe;
    });
    for (const {node} of original) bakePaint(node,true);
  }
  const complete=reads;
  reads=0;
  const sync=instanceWheels(root,grouped,light);
  if (light) {
    for (const [attributes,position] of positions) attributes.position=position;
    assert.ok(complete>0);
    assert.equal(reads*2,complete,'each side should be baked only once');
  }
  assert.equal(typeof sync,'function');
  assert(grouped.every(({node})=>!node.children.length && !node.matrixAutoUpdate),
    'no empty quantization wrappers left on the four stock hubs');
  // Even a motionless grid needs one initial write. Later redraws should
  // leave the instance buffers untouched until travel or steering changes.
  const paint=root.children.filter(n=>n.isInstancedMesh);
  const streams=paint.map(n=>n.instanceMatrix);
  const total=streams.reduce((count,s)=>count+s.count,0);
  const unique=[...new Set(streams)].reduce((count,s)=>count+s.count,0);
  if (light) assert.equal(unique,4,'two pairs of mirrored hubs');
  for (const mesh of paint) assert.notEqual(mesh.instanceMatrix.usage,T.DynamicDrawUsage);
  const vehicle={wheels:grouped.map(({node})=>({node,rest:node.quaternion.clone(),front:node.position.x>0})),
    updateWheels:sync, heads:[], suspension:new T.Group(), pose:root,
    wheelAngle:0, steering:0, roll:0, tilt:0, compression:0};
  const frame=(heading,speed,dt=1/60)=>updateVehicleMotion(vehicle,{heading,speed,jumpHeight:0},dt,false);
  const versions=()=>paint.map(mesh=>mesh.instanceMatrix.version);
  const initial=versions();
  frame(0,0,0);
  const parked=versions();
  assert(parked.every((v,i)=>v===initial[i]+1));
  frame(0,0);
  assert.deepEqual(versions(),parked);
  frame(.1,0);
  const steering=versions();
  assert(steering.every((v,i)=>v===parked[i]+1));
  root.visible=false;
  frame(.2,100);
  assert.deepEqual(versions(),steering);
  root.visible=true;
  frame(.2,100,0);
  assert(versions().every((v,i)=>v===steering[i]+1));
  // The first frame back must match Three's ordinary quaternion path,
  // including the front steering angle and distance covered out of view.
  const direct=streams.map(s=>s.array.slice());
  const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-vehicle.wheelAngle);
  const yaw=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),vehicle.steering);
  for (const {node,rest,front} of vehicle.wheels) {
    assert(node.quaternion.equals(rest),'empty hubs skip Euler conversion');
    node.quaternion.multiplyQuaternions(turn,rest);
    if (front) node.quaternion.premultiply(yaw);
  }
  sync();
  assert.deepEqual(streams.map(s=>s.array),direct);
  for (const {node,rest} of vehicle.wheels) node.quaternion.copy(rest);
  // Compare ordinary turns and both crossings of the heading seam with
  // the circular reference. Only the front wheels should pick up the yaw.
  let expectedSteer=vehicle.steering;
  for (const heading of [.22,.19,3.13,-3.14,3.14,3.13,3.13+4*Math.PI+.01]) {
    const delta=heading-vehicle.previousHeading;
    const rate=Math.atan2(Math.sin(delta),Math.cos(delta))*60;
    const target=T.MathUtils.clamp(Math.atan2(.31*rate,2),-.48,.48);
    expectedSteer+=(target-expectedSteer)*(1-Math.exp(-18/60));
    frame(heading,200);
    assert.ok(Math.abs(vehicle.steering-expectedSteer)<1e-14,'steer by the short arc');
    turn.setFromAxisAngle(new T.Vector3(0,0,1),-vehicle.wheelAngle);
    yaw.setFromAxisAngle(new T.Vector3(0,1,0),expectedSteer);
    for (const {node,rest,front} of vehicle.wheels) {
      const spin=turn.clone().multiply(rest);
      const pose=new T.Matrix4().compose(node.position,front?spin.premultiply(yaw):spin,node.scale);
      assert.ok(pose.elements.every((v,i)=>Math.abs(v-node.matrix.elements[i])<1e-14),'hub pose through a bend');
    }
  }
  for (const steer of [0,.48,-.48]) {
    for (const {node} of [...original,...grouped]) {
      node.rotateOnWorldAxis(new T.Vector3(0,0,1),1.1);
      if (node.position.x>0) node.rotateOnWorldAxis(new T.Vector3(0,1,0),steer);
    }
    sync();
    reference.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    const before=physicalParts(reference), after=physicalParts(root);
    if (light) assert.equal(before.count-after.count,4);
    else assert.ok(before.count-after.count>=22);
    for (const {finish,world} of after.parts) {
      const i=before.parts.findIndex(p=>p.finish===finish && p.world.every((n,k)=>Math.abs(n-world[k])<1e-6));
      assert(i>=0,'wheel changed finish or pose');
      before.parts.splice(i,1);
    }
    assert.equal(before.parts.length,0);
    for (const mesh of paint) {
      if (light) {
        assert.equal(mesh.count,2);
        // A thin slice in the empty centre misses both wheels, while the
        // same slice crossing either axle must still include the pair.
        const camera=new T.OrthographicCamera(-.01,.01,.25,-.25,.01,2);
        for (const x of [0,-.155,.155]) {
          camera.position.set(x,0,1);
          camera.updateMatrixWorld();
          const view=new T.Frustum().setFromProjectionMatrix(
            new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
          assert.equal(mesh.intersectsFrustum(view),x!==0);
        }
      }
      for (let i=0;i<mesh.count;i++) {
        const pose=new T.Matrix4();
        mesh.getMatrixAt(i,pose);
        const sphere=mesh.geometry.boundingSphere.clone().applyMatrix4(pose);
        assert.ok(sphere.center.distanceTo(mesh.boundingSphere.center)+sphere.radius<=mesh.boundingSphere.radius);
      }
    }
  }
  return {total,unique};
}

// Sharing a shape does not imply sharing all its paint or its offset.
for (const change of ['colour','offset','glow']) {
  const root=new T.Group(), geometry=new T.PlaneGeometry(), paint=new T.MeshStandardMaterial();
  if (change==='glow') paint.emissive.setHex(0xff0000);
  const wheels=Array.from({length:4},()=>{
    const node=new T.Group();
    node.add(new T.Group().add(new T.Mesh(geometry,paint)));
    root.add(node);
    return {node};
  });
  const special=wheels[3].node.children[0];
  if (change==='offset') special.position.x=.02;
  else {
    special.children[0].material=paint.clone();
    if (change==='glow') special.children[0].material.emissive.setHex(0x00ff00);
    else special.children[0].material.color.setHex(0xffcc00);
  }
  const sync=instanceWheels(root,wheels,true);
  const vehicle={wheels:wheels.map(({node})=>({node,rest:node.quaternion.clone()})),
    updateWheels:sync, heads:[], suspension:new T.Group(), pose:root, wheelAngle:0};
  updateVehicleMotion(vehicle,{speed:180,jumpHeight:0},1/60,true);
  const batch=root.children.find(n=>n.isInstancedMesh);
  assert.equal(batch.count,3);
  assert(wheels[3].node.getObjectByProperty('isMesh',true));
  const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-vehicle.wheelAngle);
  assert(wheels[3].node.quaternion.equals(turn),'the unbatched fourth wheel still turns');
  assert.deepEqual(batch.instanceMatrix.array.slice(0,16),
    new Float32Array(wheels[3].node.matrix.elements),'all four wheels turn together');
}

// Emission is linear. A dim tint can have a visible result after gain.
// Leave overbright lamps as independent meshes so they cannot wrap to black.
{
  const root=new T.Group(), panel=new T.PlaneGeometry();
  const dim=new T.MeshStandardMaterial({emissiveIntensity:150});
  dim.emissive.setRGB(.0001,.0001,0);
  const hot=new T.Mesh(panel,new T.MeshStandardMaterial({emissive:0xffffff,emissiveIntensity:3}));
  root.add(new T.Mesh(panel,dim),hot);
  const [paint]=bakePaint(root,true);
  assert.equal(hot.parent,root);
  assert.equal(paint.geometry.attributes.lensGlow.getX(0),4/255);
}

// A matching pose at rest says nothing about which axle will turn. Share
// two front finishes, but never alias a stationary pair at the same origin.
{
  const root=new T.Group(), tire=new T.BoxGeometry(), rim=new T.PlaneGeometry();
  const rubber=new T.MeshStandardMaterial(), alloy=new T.MeshStandardMaterial();
  const rear=new T.MeshStandardMaterial();
  const wheels=Array.from({length:4},(_,i)=>{
    const node=new T.Group();
    if (i<2) node.add(new T.Mesh(tire,rubber),new T.Mesh(rim,alloy));
    else node.add(new T.Mesh(tire,rear));
    root.add(node);
    return {node};
  });
  const sync=instanceWheels(root,wheels);
  const stream=material=>root.children.find(n=>n.material===material).instanceMatrix;
  sync();
  assert.equal(stream(rubber),stream(alloy));
  assert.notEqual(stream(rubber),stream(rear));
  assert.deepEqual(stream(rubber).array,stream(rear).array);
  wheels[0].node.rotateY(.27);
  sync();
  assert.notDeepEqual(stream(rubber).array,stream(rear).array);
}

// Identical selections may share the source GLB. The first driver can
// disappear in cockpit view and must resync without moving the other car.
const twin=(await model('models/cars/malia.glb')).children[0];
await simplifyModel(twin,true);
const [a,b]=[twin,twin.clone(true)].map(root=>{
  const wheels=root.children.filter(n=>n.name.startsWith('wheel-')).map(node=>({node}));
  const sync=instanceWheels(root,wheels,true);
  sync();
  const paint=root.children.filter(n=>n.isInstancedMesh);
  return {root,wheels,sync,paint,matrices:()=>paint.map(n=>n.instanceMatrix.array.slice())};
});
assert(a.paint.every(p=>b.paint.every(q=>p.instanceMatrix!==q.instanceMatrix)));
const rest=b.matrices();
a.root.visible=false;
for (const {node} of a.wheels) node.rotateZ(.4);
assert.equal(physicalParts(a.root).count,0);
a.root.visible=true;
a.sync();
assert.notDeepEqual(a.matrices(),rest);
assert.deepEqual(b.matrices(),rest);
console.log('Light wheels: 8 to 4 draws per car, paint, steering, side culling and twin drivers passed');
