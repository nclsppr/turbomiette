import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {readFile,readdir} from 'node:fs/promises';
import {simplifyModel} from '../src/studio-models.js';
import assert from 'node:assert/strict';
// The material still needs its texture transform but this test never
// samples the image. Let Three decode the real, quantized mesh buffers.
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'geometry-only', loadTexture:async()=>new T.Texture()}));
let repaired=0, authored=0, tris=0;
for(const folder of ['models/cockpits','models/tracks','models/cars','studio']){
 const dir=new URL('../public/'+folder+'/',import.meta.url);
 for(const id of await readdir(dir)){
  if(!id.endsWith('.glb'))continue;
  const b=await readFile(new URL(id,dir));
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  const original=new Map(),fixed=new Set();
  scene.traverse(n=>{if(n.isMesh&&n.material.map)original.set(n,n.geometry.attributes.uv)});
  await simplifyModel(scene,false);
  for(const [mesh,uv] of original){
   const g=mesh.geometry;
   if(uv){assert.equal(uv,g.attributes.uv);authored++;continue}
   if(fixed.has(g))continue;
   fixed.add(g);repaired++;
   assert(g.attributes.uv.array.every(Number.isFinite));
   assert(g.attributes.uv.count===g.attributes.position.count);
   assert.equal(mesh.material.map.repeat.x,1);
   const p=g.attributes.position,q=g.attributes.uv;
   for(let i=0;i<p.count;i+=3){
    const ps=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,i+j));
    const uvs=[0,1,2].map(j=>new T.Vector2().fromBufferAttribute(q,i+j));
    const area=ps[1].sub(ps[0]).cross(ps[2].sub(ps[0])).length();
    const tex=Math.abs(uvs[1].sub(uvs[0]).cross(uvs[2].sub(uvs[0])));
    if(area>1e-9){assert(tex>0,id+' zero UV area');tris++;}
   }
  }

 }
}
assert.ok(authored>0,'Expected authored texture coordinates');
console.log('Mapped primitives', {repaired,authored,tris});
