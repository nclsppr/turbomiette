// Exercise the shipped Meshopt data, including quantized positions and node
// transforms. Millimetres in the layout, Z up, origin on the play surface.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Texture, Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';

const asset = path => readFile(new URL('../public/'+path,import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new Texture()}));

async function unpack(name, maxBatches) {
  const data = await asset('studio/'+name+'.glb');
  const {scene} = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  scene.updateMatrixWorld();
  const points=[];
  let batches=0;
  scene.traverse(mesh=>{
    if (!mesh.isMesh) return;
    batches++;
    const a=mesh.geometry.attributes.position;
    for(let i=0;i<a.count;i++) {
      const v=new Vector3().fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);
      points.push({x:v.x*1000,y:-v.z*1000,z:v.y*1000});
    }
  });
  assert(batches>0 && batches<=maxBatches,name+' material budget');
  return points;
}

const kitchen=await unpack('kitchen-furniture',3);
const table=engine.catalog.tracks.find(t=>t.id==='breakfast').size;
const mm=1000/800;
assert(kitchen.every(p=>p.x<0 || p.y<0 || p.x>table.x*mm || p.y>table.y*mm),
  'furniture must stay outside the tabletop');
// Six crests, at the actual upright centres of the stock kitchen GLB.
// The cutaway camera looks north with a 15° tilt. Even the two raised
// crests nearest the camera must project entirely below the near edge.
for(const [x,y] of [[560,-571],[1830,-571],[560,1671],[1830,1671],[-581,550],[2981,550]]) {
  const crest=kitchen.filter(p=>Math.hypot(p.x-x,p.y-y)<235 && p.z>100);
  assert(crest.length>20 && Math.max(...crest.map(p=>p.z))<160,'chair crest at '+[x,y]);
}
assert(kitchen.filter(p=>p.y<0).every(p=>p.y+p.z*Math.tan(Math.PI/12)<-100));
assert(kitchen.some(p=>Math.abs(p.x-250)<525 && p.z>1300 && p.y>3068 && p.y<3085),
  'garden stays behind the crossbars and in front of the glass');

const bike=await unpack('bicycle',2);
const garage=engine.catalog.tracks.find(t=>t.id==='garage-workshop');
const wheels=garage.props.filter(p=>p.id.startsWith('bicycle-'));
assert.equal(wheels.length,2);
const tread=bike.filter(p=>p.z<105);
assert(tread.length>0);
assert(tread.every(p=>p.z>=-.1 && wheels.some(w=>
  Math.abs(p.x-w.x*mm)<=w.width*mm/2+.1 && Math.abs(p.y-w.y*mm)<=w.depth*mm/2+.1)),
  'the tyre contact patches must stay inside the existing wheel footprints');
for(const wheel of wheels) {
  assert(tread.some(p=>p.z<.1 && Math.abs(p.y-wheel.y*mm)<40),wheel.id+' meets the floor');
  const radius=wheel.depth*mm/2;
  // Each of the 48 lugs has a central crest 7 mm proud of the tyre,
  // swept 4 mm to one side. The bottom three flatten against the floor.
  for(let i=0;i<48;i++) {
    const a=i*Math.PI/24;
    const y=wheel.y*mm-(radius+7)*Math.cos(a)-4*Math.sin(a);
    const z=Math.max(0,radius+(radius+7)*Math.sin(a)-4*Math.cos(a));
    assert(bike.some(p=>Math.hypot(p.x-wheel.x*mm,p.y-y,p.z-z)<.1),wheel.id+' lug '+i);
  }
}
console.log('Six chair backs, window, tabletop clearance and both bicycle contact patches passed.');
