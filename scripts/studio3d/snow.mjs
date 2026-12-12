// Offline material bake for the Christmas garden, using Node 24 and Sharp 0.35.5.
// Usage: TM_STUDIO_BUILD=/tmp/tm3d node scripts/studio3d/snow.mjs
// No camera lighting or tyre marks are baked into the surface.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const sharp = createRequire(import.meta.url)('sharp');
const output = join(process.env.TM_STUDIO_BUILD || '/tmp/tm3d', 'snow');
await mkdir(output, { recursive: true });

const mix = (a,b,t) => a+(b-a)*t;
const clamp = x => Math.max(0, Math.min(1, x));
function smooth(a,b,x) {
  const t = clamp((x-a)/(b-a));
  return t*t*(3-2*t);
}

// Seeded 2D gradient noise. Coordinates passed into snowField are in metres,
// with (0,0) at the left lantern end and (3.5,2.8) at the far right corner.
const directions = Array.from({length:256}, (_,i) => [
  Math.cos(i*Math.PI/128), Math.sin(i*Math.PI/128)
]);
function hash(x,y) {
  let n = Math.imul(x,0x684da31d) ^ Math.imul(y,0xc0ad4a9d) ^ 0x739c;
  n = Math.imul(n ^ (n>>>16), 0x7feb352d);
  n = Math.imul(n ^ (n>>>15), 0x846ca68b);
  return (n^(n>>>16)) >>> 0;
}
function dot(x,y,u,v) {
  const g = directions[hash(x,y)&255];
  return g[0]*u + g[1]*v;
}
const fade = t => t*t*t*(t*(t*6-15)+10);
function noise(x,y) {
  const i=Math.floor(x), j=Math.floor(y), u=x-i, v=y-j;
  return 1.8*mix(
    mix(dot(i,j,u,v), dot(i+1,j,u-1,v), fade(u)),
    mix(dot(i,j+1,u,v-1), dot(i+1,j+1,u-1,v-1), fade(u)), fade(v));
}

const sx=3.5, sy=2.8;
function snowField(x,y) {
  // Bend the wind around the banks. Blend soft snow, compacted patches and
  // swept streaks at different scales, so no loop runs across the course.
  const bank = Math.min(x,y,sx-x,sy-y);
  const border = smooth(0,.085,bank);
  const shift = .09*noise(x*1.1,y*1.9) + .013*noise(x*5+.35,y*6);
  const u = x + .21*y + shift*.5;
  const v = y - .23*x + shift;
  const packed = smooth(-.43,.7,noise(2.4*x,2.9*y+13)+.29*noise(u*8,v*11));
  const broad = noise(2*u+31,5*v+.47);
  const swept = noise(4*u,13*v) + .4*noise(7*u,21*v+.4);
  const drift = broad + .39*swept + .17*noise(u*2, 1.6*v);
  const lip = smooth(.23,.94,drift);
  const crest = (drift+.53*lip)*(1-.32*packed);
  const crust = .58*noise(29*u,46*v) + .36*noise(54*x+10,77*y);
  const mound = border*(1+.64*smooth(.28,.025,bank));
  const height = mound*(.009*crest+.00064*crust);
  return {height, crest:crest*border, swept:swept*border, crust, packed};
}
function warmTint(x,y) {
  // Diffuse bounce at the windows, tree lights and row of six lanterns.
  const halo = (dx,dy) => Math.exp(-dx*dx-dy*dy);
  const lamp = Math.round((x-.18)/.628);
  return smooth(0,.04, Math.min(y,sy-y)) * (
    .76*halo((x-.18-lamp*.628)/.12,y/.14) +
    .44*halo((x-.56)/.38,(sy-y)/.33) + .46*halo((x-1.40)/.38,(sy-y)/.33) +
    .55*halo((x-2.65)/.36,(y-1.56)/.29));
}

// Linear tangent-space OpenGL normals. As raster rows run south, the sign
// of the green derivative is the opposite of the horizontal one.
function normalMap(height,w,h,dx,dy) {
  const pixels=new Uint8ClampedArray(w*h*3);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const k=j*w+i;
    const nx=(height[i===0?k:k-1]-height[i+1===w?k:k+1])/(2*dx);
    const ny=(height[j+1===h?k:k+w]-height[j===0?k:k-w])/(2*dy);
    const scale=127.5/Math.hypot(nx,ny,1);
    pixels[3*k] = 127.5+nx*scale;
    pixels[3*k+1] = 127.5+ny*scale;
    pixels[3*k+2] = 127.5+scale;
  }
  return sharp(pixels, {raw:{width:w,height:h,channels:3}})
    .jpeg({quality:86, chromaSubsampling:'4:4:4',mozjpeg:true}).toBuffer();
}
async function snow() {
  const w=768, h=614, width=2*w, height=2*h;
  const albedo = new Uint8ClampedArray(width*height*3);
  const displacement=new Float32Array(w*h), roughness=new Uint8ClampedArray(w*h);
  for (let j=0;j<height;j++) for (let i=0;i<width;i++) {
    const x=(i+.5)*sx/width, y=(height-j-.5)*sy/height;
    const {height:z,crest,swept,crust,packed}=snowField(x,y);
    const tint=warmTint(x,y);
    const k=j*width+i, r=hash(i,j)/4294967296;
    const crystal=smooth(.978,1,r)*(1-.58*packed);
    const grain=(r-.5)*(7-3*packed)+20*crystal;
    const powder=12*crest + 2.6*swept + 4*crust + grain;
    albedo[3*k]   = 201+1.15*powder+46*tint;
    albedo[3*k+1] = 218+powder+14*tint;
    albedo[3*k+2] = 244+.55*powder-22*tint;
    const a=(j>>1)*w+(i>>1);
    displacement[a]+=(z+.00058*(r-.5))*.25;
    if ((i&1)===0 && (j&1)===0)
      roughness[a]=212-47*packed+10*crust+7*swept+13*(r-.5)-55*crystal;
  }
  const color=await sharp(albedo,{raw:{width,height,channels:3}})
    .jpeg({quality:90, mozjpeg:true}).toBuffer();
  const normals=await normalMap(displacement,w,h,sx/w,sy/h);
  const matte=await sharp(roughness,{raw:{width:w,height:h,channels:1}})
    .toColourspace('b-w').jpeg({quality:72,mozjpeg:true}).toBuffer();
  await verifySnow(color);
  await save('snow-color.jpg',color);
  await save('snow-normal.jpg',normals);
  await save('snow-roughness.jpg',matte);
}

// Compare overlapping swaths after JPEG compression at the old 76 cm and
// 152 cm repeats. A perfectly tiled texture scores +1 in each measurement.
async function verifySnow(color) {
  const {data,info:{width,height}}=await sharp(color).greyscale().raw().toBuffer({resolveWithObject:true});
  for (const step of [.76,1.52]) for (const horizontal of [true,false]) {
    const dx=horizontal?Math.round(step*width/sx):0, dy=horizontal?0:Math.round(step*height/sy);
    let count=0,x=0,y=0,xx=0,yy=0,xy=0;
    for (let j=0;j<height-dy;j++) for (let i=0;i<width-dx;i++) {
      const a=data[j*width+i], b=data[(j+dy)*width+i+dx];
      x+=a; y+=b; xx+=a*a; yy+=b*b; xy+=a*b; count++;
    }
    const r=(count*xy-x*y)/Math.sqrt((count*xx-x*x)*(count*yy-y*y));
    console.log(`Snow correlation ${step} m ${horizontal?'X':'Y'} = ${r.toFixed(4)}`);
    assert.ok(Math.abs(r)<.5,'Strong periodicity in snow texture');
  }
}
async function save(name,bytes) {
  console.log(name,bytes.length);
  await writeFile(join(output,name),bytes);
}
await snow();
// Hairline fractures radiating from the banks, in UV coordinates. The last
// segment tapers towards the centre of the ice. Subpixel jitter is added below.
const cracks = [
  [[.00,.28],[.15,.42],[.25,.4],[.29,.49],[.44,.55]],
  [[.15,.42],[.18,.55],[.23,.59]],
  [[.29,.49],[.33,.45],[.36,.3]],
  [[.27,1],[.32,.81],[.43,.74],[.45,.59]],
  [[.32,.81],[.35,.86],[.47,.84]],
  [[.74,.01],[.69,.2],[.7,.31],[.59,.48]],
  [[.69,.2],[.6,.24],[.54,.18]],
  [[.7,.31],[.78,.41],[.84,.39]],
  [[.98,.49],[.89,.61],[.82,.61],[.73,.73],[.62,.69],[.53,.76]],
  [[.73,.73],[.7,.82],[.71,.9]]
];
function fracture(x,y,w,h,branches=cracks) {
  let intensity=0;
  for (const chain of branches) {
    for (let k=1;k<chain.length;k++) {
      const [a,b]=chain[k-1], [c,d]=chain[k];
      const u=(x-a)*w, v=(y-b)*h, dx=(c-a)*w, dy=(d-b)*h;
      const t=clamp((u*dx+v*dy)/(dx*dx+dy*dy));
      const distance2 = (u-dx*t)**2 + (v-dy*t)**2;
      if (distance2>49) continue;
      const taper=1-(k-1+t)/(chain.length-1);
      const width=.35+taper;
      const line=.78*smooth(1.7*width,0,Math.sqrt(distance2))+.22*Math.exp(-distance2/12);
      intensity=Math.max(intensity,line*width*.84);
    }
  }
  return intensity;
}

// The patch occupies the same 30 x 20 cm rectangle as tree-ice in OutdoorTracks.
async function ice() {
  const w=384, h=256;
  const albedo = new Uint8ClampedArray(w*h*4);
  const relief = new Float32Array(w*h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const k=j*w+i, x=(i+.5)/w, y=(j+.5)/h;
    const veins=noise(12*x,9*y);
    const flakes=noise(67*x,48*y);
    const distort=noise(x*6+2,y*4)*.045+veins*.026+flakes*.01;
    const edge=.964-((2*x-1)**6+(2*y-1)**6)**(1/6)+distort;
    const opacity=smooth(0,.045,edge);
    const rim=smooth(.14,.02,edge+.035*flakes);
    const depth=smooth(-.62,.76,noise(3*x,3*y)+veins*.29);
    const crack=fracture(x+.005*veins+.001*flakes,y+.006*noise(17*x,13*y)+.002*flakes,w,h);
    const bubbles=smooth(.74,1,flakes)*smooth(.14,.7,depth);
    const frost=clamp(.84*rim+.25*rim*flakes+.92*crack+.58*bubbles);
    albedo[4*k]   = mix(81+56*depth+9*veins,239,frost);
    albedo[4*k+1] = mix(157+53*depth+7*veins,254,frost);
    albedo[4*k+2] = mix(225+21*depth+3*veins,255,frost);
    albedo[4*k+3] = opacity*(221+26*frost);
    relief[k] = opacity*(.00032*depth+.00005*veins+.0005*rim-.00019*crack+.00005*flakes*rim);
  }
  const color=await sharp(albedo,{raw:{width:w,height:h,channels:4}})
    .png({palette:true,colours:128,dither:0,compressionLevel:9}).toBuffer();
  const normals=await normalMap(relief,w,h,.30/w,.20/h);
  await save('ice-color.png',color);
  await save('ice-normal.jpg',normals);
}
await ice();
// Decorative pond on the apron outside the physics boundary. Keep this
// normalized contour in step with shoreline() in pond.py. North is +Y.
function shoreline(a) {
  return .878+.072*Math.sin(3*a+.55)-.041*Math.cos(2*a-.2)+.052*Math.sin(5*a+.7)+.018*Math.sin(8*a-1.6);
}

const bankCracks = [
  [[.09,.28],[.14,.33],[.185,.31],[.22,.39],[.25,.40]],
  [[.14,.33],[.17,.43],[.16,.47]],
  [[.50,.045],[.48,.14],[.52,.21],[.51,.27]],
  [[.48,.14],[.39,.19],[.32,.16]],
  [[.83,.21],[.78,.31],[.72,.34],[.71,.42]],
  [[.96,.5],[.85,.45],[.8,.51]],
  [[.77,.84],[.72,.8],[.70,.69],[.64,.65],[.59,.67]],
  [[.70,.69],[.74,.61],[.80,.60]],
  [[.48,.96],[.44,.88],[.46,.82],[.43,.74]],
  [[.44,.88],[.38,.83],[.33,.84]],
  [[.14,.71],[.24,.68],[.26,.59],[.32,.57]],
];

// A pair of skates has travelled two long arcs. Leave fine, broken hairlines
// in the top crust, with a much fainter second cut alongside each scratch.
function blade(x,y,drift) {
  const turn = (a,b) => {
    const d = Math.hypot(a,b)-.56+.014*drift;
    const fade = smooth(-.28,.12,a-.4*b);
    return fade*(smooth(.008,0,Math.abs(d))+.52*smooth(.006,0,Math.abs(d+.033)));
  };
  return turn(x+.27,y+.28*x-.065)+turn(.95*(.26-x),.82*y-.15*x+.02);
}

async function pond() {
  const w=572, h=396;
  const albedo = new Uint8ClampedArray(w*h*4);
  const relief = new Float32Array(w*h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const k=j*w+i, u=(i+.5)/w, v=(j+.5)/h, x=2*u-1, y=1-2*v;
    const current=noise(1.9*x,1.67*y);
    const veins=noise(9*x+current,6*y);
    const flakes=noise(58*x,43*y);
    const distance=shoreline(Math.atan2(y,x))-Math.hypot(x,y);
    const edge=distance+.024*veins+.009*flakes;
    if (edge < -.04) continue;
    const opacity=smooth(-.04,.015,edge);
    const rim=smooth(.15,.01,edge+.038*flakes+.045*veins);
    const depth=smooth(-.32,.57,current*.42+.17*veins+edge*.69);
    const seam=fracture(u+.004*veins+.001*flakes,v+.004*noise(x*14,y*9)+.001*flakes,w,h,bankCracks);
    const scratch=blade(x,y,current)*smooth(-.7,.32,veins+.38*flakes);
    const bubble=smooth(.73,.98,flakes)*smooth(.13,.5,edge);
    const frost=clamp(rim*.83+.16*rim*flakes+.93*seam+.5*scratch+.68*bubble);
    const shallow=smooth(.40,.02,edge+.12*current);
    albedo[4*k]   = mix(44+56*depth+13*shallow,237,frost);
    albedo[4*k+1] = mix(130+43*depth+60*shallow,255,frost);
    albedo[4*k+2] = mix(195+44*depth+27*shallow,255,frost);
    albedo[4*k+3] = opacity*(231+22*frost);
    relief[k] = opacity*(.00088*current+.00021*veins+.0017*rim-.00058*seam-.00025*scratch+.00025*flakes*rim);
  }
  const color=await sharp(albedo,{raw:{width:w,height:h,channels:4}})
    .png({palette:true,colours:128,dither:0,compressionLevel:9}).toBuffer();
  const normals=await normalMap(relief,w,h,1.56/w,1.08/h);
  await save('pond-color.png',color);
  await save('pond-normal.jpg',normals);
}
await pond();
