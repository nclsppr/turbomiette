// Run with Node 24 after editing the track meshes, the placements or the sun.
// Rasterise static silhouettes once. The browser only draws one textured batch.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {deflateSync,inflateSync,crc32} from 'node:zlib';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {installStudio} from '../src/studio-art.js';
import {lighting,lightAtlas} from '../src/light-rig.js';

const root=new URL('../public/',import.meta.url);
const props=JSON.parse(await readFile(new URL('../../scripts/studio3d/placements.json',import.meta.url)));
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Texture contents are irrelevant to the silhouettes. Keep the loader's
// original nodes and instance transforms, including KHR_mesh_quantization.
loader.register(()=>({name:'geometry-only',loadTexture:async()=>new T.Texture()}));
async function get(path) {
  const b=await readFile(new URL(path,root));
  return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
}
async function course(id) {
  const {scene}=await get('models/tracks/'+id+'.glb');
  const loads=[];
  const models={loadAsync(url){const task=get(url);loads.push(task);return task;}};
  await installStudio(scene,'tracks/'+id,{props:props[id]},models,{loadAsync:async()=>new T.Texture()},root.href);
  for(const {scene:part} of await Promise.all(loads))assert.ok(part.parent,'Detached object in '+id);
  scene.userData.track=id;
  scene.updateMatrixWorld(true);
  return scene;
}

// Coordinates in pixel centres. Scanlines accept either winding, including
// the undersides of elevated props. Store the highest blocker along each ray.
function raster(data,w,h,a,b,c) {
  const det=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  if(Math.abs(det)<1e-8)return;
  const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),right=Math.min(w-1,Math.floor(Math.max(a.x,b.x,c.x)));
  const top=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))),bottom=Math.min(h-1,Math.floor(Math.max(a.y,b.y,c.y)));
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++) {
    const s=((x-a.x)*(c.y-a.y)-(y-a.y)*(c.x-a.x))/det;
    const t=((y-a.y)*(b.x-a.x)-(x-a.x)*(b.y-a.y))/det;
    if(s<0||t<0||s+t>1)continue;
    const z=a.z+s*(b.z-a.z)+t*(c.z-a.z), i=y*w+x;
    if(z>.065 && z>data[i])data[i]=z;
  }
}
function project(scene,tile,[dx,dy,dz]) {
  const {x,y,w,h,z,tw,th}=tile;
  const heights=new Float32Array(tw*th);
  const transform=new T.Matrix4(), world=new T.Vector3();
  // Gates move between the main route and the three special stages.
  const gateColours=new Set([0xfff035,0x00dcec,0xff329b,0x323441,0xf4fbff]);
  function visit(n) {
    // The skaters leave their initial positions. Only bake the fixed bank.
    if(n.name==='LiveSkaters')return;
    if(/^(Zone_(Surroundings|FlatArt|RouteGuide)|CockpitEnclosure|FirstPersonRoomEnclosure|Studio.*(Base|Ground|Apron))/.test(n.name))return;
    if(n.isMesh && !n.material.transparent && (n.material.map||!gateColours.has(n.material.color.getHex()))){
      const {attributes:{position:p},index}=n.geometry;
      const points=Array.from({length:p.count},()=>new T.Vector3());
      for(let j=0;j<(n.isInstancedMesh?n.count:1);j++){
        if(n.isInstancedMesh){n.getMatrixAt(j,transform);transform.premultiply(n.matrixWorld);}
        else transform.copy(n.matrixWorld);
        for(let i=0;i<p.count;i++){
          world.fromBufferAttribute(p,i).applyMatrix4(transform);
          const height=world.y-z;
          points[i].set((world.x-x-dx*height/dy)*tw/w-.5,(h+y+world.z-dz*height/dy)*th/h-.5,height);
        }
        if(points.every(p=>p.z<.065))continue;
        // Do not project a room wall across the window that is our light source.
        if(!lighting[scene.userData.track].outdoor && points.some(p=>p.z+z>14))continue;
        const idx=index.array;
        for(let i=0;i<idx.length;i+=3)raster(heights,tw,th,points[idx[i]],points[idx[i+1]],points[idx[i+2]]);
      }
    }
    for(const child of n.children)visit(child);
  }
  visit(scene);
  return heights;
}

// Three separable box passes approximate the penumbra of an area light.
// Tall objects soften more than the feet of the same model.
function filtered(data,w,h,r) {
  const tmp=new Float32Array(data.length);
  function blur(src,dst,cols,rows) {
    for(let y=0;y<rows;y++){
      let total=0;
      const start=y*cols;
      for(let i=-r;i<=r;i++)total+=src[start+Math.max(i,0)];
      for(let x=0;x<cols;x++){
        dst[x*rows+y]=total/(2*r+1);
        total+=src[start+Math.min(cols-1,x+r+1)]-src[start+Math.max(0,x-r)];
      }
    }
  }
  for(let i=0;i<3;i++){blur(data,tmp,w,h);blur(tmp,data,h,w);}
  return data;
}

const clamp=x=>Math.max(0,Math.min(x,1));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const spot=(x,y,w,h)=>Math.exp(-((x/w)**2+(y/h)**2));
function windowPane(x,y,w,h) {
  const a=Math.abs(x), b=Math.abs(y);
  return smooth((w-a)/.68)*smooth((h-b)/.74)*(.35+.65*smooth((a-.08)/.34)*smooth((b-.08)/.34));
}
// Fixed multi-scale canopy. No repeated tile and no noise changing on motion.
function hash(x,y) {
  let n=Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/2147483648-1;
}
function noise(x,y) {
  const i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j);
  return (1-b)*((1-a)*hash(i,j)+a*hash(i+1,j))+b*((1-a)*hash(i,j+1)+a*hash(i+1,j+1));
}
function canopy(x,y) {
  return noise(x*.4,y*.4)*.83+noise(x*.83,y*.83)*.66+noise(x*1.89,y*1.89)*.47+
    noise(x*3.48,y*3.48)*.3+noise(x*7.67,y*7.67)*.14;
}
function wash(id,x,y) {
  switch(id) {
    case 'breakfast':return .16*windowPane(x+.63*y-10,y-4.8,5.1,4.6)+.08*spot(x-7,y-5,6,6)-.08;
    case 'unicorn-bedroom':return .19*windowPane(x-.33*y-9.2,y-14.4,6.1,10.5)+.07*spot(x-5,y-23,5,7)-.085;
    case 'garage-workshop':return .19*windowPane(x-.44*y-6,y-9.5,6.6,6.9)+.25*spot(x-21.7,y-32,3.8,2.4)-.11;
    case 'forest-picnic':return -.22+.28*smooth(.48+.65*canopy(x,y))+.08*spot(x-14,y-10,6,8);
    case 'sandbox-square':return .03-.22*smooth((Math.abs(x-12.8)-6.5+.7*canopy(x,y))/6.4)-.13*smooth((y-14+.9*canopy(x,y))/6);
    case 'christmas-garden':return -.09+.27*spot(x-21.2,y-12.5,5.8,5.2)+.18*spot(x-8.5,y-10.4,4.2,3.3)+.08*spot(x-33,y-16,6,5);
  }
}
function bake(scene,id) {
  const {width,height,tiles}=lightAtlas(id);
  const pixels=Buffer.alloc((width+1)*height);
  for(const tile of tiles) {
    const {x,y,w,h,tw,th,top}=tile;
    const depth=project(scene,tile,lighting[id].direction);
    const layers=[0,.55,2.6].map((lo,i)=>{
      const hi=[.55,2.6,Infinity][i];
      const mask=depth.map(z=>z>lo && z<=hi?1:0);
      return filtered(mask,tw,th,Math.max(1,Math.round([.042,.105,.27][i]*tw/w)));
    });
    for(let b=0;b<th;b++)for(let a=0;a<tw;a++){
      const i=b*tw+a;
      const light=wash(id,x+(a+.5)*w/tw,y+h-(b+.5)*h/th);
      const shadow=clamp(layers[0][i]+layers[1][i]+layers[2][i]);
      // Fade to the continuous outer ground rather than drawing a dark
      // rectangle when a wide camera looks past the last group of trees.
      const edge=tile.apron ? smooth(Math.min(a,b,tw-1-a,th-1-b)*w/tw/6) : 1;
      const value=(light*(1-shadow)-.43*shadow)*edge;
      pixels[(top+b)*(width+1)+4+a]=value<0?Math.round(-value*255):160+Math.round(value*255);
    }
  }
  return indexedPNG(width,height,pixels);
}

// Palette entries encode opacity for a blue shadow or a warm patch of sun.
function indexedPNG(w,h,pixels) {
  const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
  function chunk(name,data){
    const body=Buffer.concat([Buffer.from(name),data]);
    return Buffer.concat([word(data.length),body,word(crc32(body))]);
  }
  const rgb=Buffer.alloc(768),opacity=Buffer.alloc(256);
  for(let i=0;i<256;i++){
    rgb.set(i<160?[21,29,69]:[255,216,137],i*3);
    opacity[i]=i<160?i:i-160;
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,3,0,0,0])])),
    chunk('PLTE',rgb),chunk('tRNS',opacity),chunk('IDAT',deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
// Node builds can ship different zlib revisions. Compare the colour table
// and actual scanlines, not an incidental choice of deflate blocks.
function samples(png) {
  const parts=[];
  for(let offset=8;offset<png.length;){
    const len=png.readUInt32BE(offset),end=offset+8+len;
    assert.equal(crc32(png.subarray(offset+4,end)),png.readUInt32BE(end));
    const type=png.toString('ascii',offset+4,offset+8);
    const data=png.subarray(offset+8,end);
    parts.push(type==='IDAT'?inflateSync(data):data);
    offset=end+4;
  }
  return Buffer.concat(parts);
}
await mkdir(new URL('lighting/',root),{recursive:true});
for(const id of Object.keys(lighting)){
  const png=bake(await course(id),id);
  const url=new URL('lighting/'+id+'.png',root);
  if(process.argv.includes('--check'))assert.ok(samples(png).equals(samples(await readFile(url))),'Rebake '+id);
  else await writeFile(url,png);
  console.log(id,png.length);
}
