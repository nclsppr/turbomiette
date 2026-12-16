// Offline material bake for the Christmas garden, using Node 24 and Sharp 0.35.5.
// Usage: TM_STUDIO_BUILD=/tmp/tm3d node scripts/studio3d/snow.mjs
// Inspect checked-in Web and Apple snow maps without rebaking: node scripts/studio3d/snow.mjs --check
// No camera lighting or tyre marks are baked into the surface.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { underIce } from './pond_paint.mjs';

const sharp = createRequire(import.meta.url)('sharp');
const output = join(process.env.TM_STUDIO_BUILD || '/tmp/tm3d', 'snow');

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
const iceWidth=.36, iceDepth=.25; // tree-ice in OutdoorTracks, in metres

// Distance to the actual contacts in OutdoorTracks.christmasGarden.
// Gather powder against the two parcels, the trunk and the rim of tree-ice.
// Do not extend the ice colour or bake a racing line into the second route.
function footprint(x,y) {
  const box = (cx,cy,w,h) => Math.hypot(Math.max(0,Math.abs(x-cx)-w/2), Math.max(0,Math.abs(y-cy)-h/2));
  return Math.min(box(1.44,1.39,.34,.25),box(.74,1.26,.21,.22),
    Math.hypot(x-2.65,y-1.56)-.115, box(2.89,1.79,iceWidth,iceDepth));
}
function snowField(x,y) {
  // Bend the wind around the banks. Blend soft snow, compacted patches and
  // swept streaks at different scales, so no loop runs across the course.
  const bank = Math.min(x,y,sx-x,sy-y);
  const border = smooth(.018,.105,bank);
  const shift = .09*noise(x*1.1,y*1.9) + .013*noise(x*5+.35,y*6);
  const u = x + .21*y + shift*.5;
  const v = y - .23*x + shift;
  const packed = smooth(-.43,.7,noise(2.4*x,2.9*y+13)+.29*noise(u*8,v*11));
  const broad = noise(2*u+31,5*v+.47);
  const swept = noise(4*u,13*v) + .4*noise(7*u,21*v+.4);
  const drift = broad + .39*swept + .17*noise(u*2, 1.6*v);
  const crust = .58*noise(29*u,46*v) + .36*noise(54*x+10,77*y);

  // Short scalloped wind lips with a blue, compacted seam at their foot.
  // Vary the breakup along each crest instead of repeating a grain stamp.
  const softness = 1-.63*packed;
  const cut = drift + .18*noise(8*u+.2,17*v);
  const lip = smooth(.05,.38,cut)*(1-smooth(.38,.67,cut));
  const seam = smooth(-.25,.018,cut)*(1-smooth(.018,.17,cut));
  const torn = smooth(-.48,.62,noise(5*x,6*y+.33)+.42*swept);
  const relief = (lip-.7*seam)*torn*softness;
  const crest = (drift+.48*smooth(.20,.93,drift))*(1-.38*packed);

  const distance = Math.min(bank,footprint(x,y)) + .026*swept + .008*crust;
  const fringe = smooth(.178,.008,distance);
  const ridge = fringe*(.8+.22*swept+.08*crust);
  const height = border*(.010*crest+.005*relief+.012*ridge+.00042*crust);
  return {height, crest, swept, crust, packed, relief, ridge, border};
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
    const {height:z,crest,swept,crust,packed,relief,ridge,border}=snowField(x,y);
    const tint=warmTint(x,y);
    const k=j*width+i, r=hash(i,j)/4294967296;
    const crystal=smooth(.978,1,r)*(1-.58*packed);
    const grain=(r-.5)*(4-2*packed)+14*crystal;
    const powder=18*crest + 3*swept + 4*crust + 24*relief + 20*ridge + grain;
    albedo[3*k]   = 201+border*(1.26*powder+61*tint);
    albedo[3*k+1] = 218+border*(powder+22*tint);
    albedo[3*k+2] = 244+border*(.45*powder-28*tint);
    const a=(j>>1)*w+(i>>1);
    displacement[a]+=(z+border*.00034*(r-.5))*.25;
    if ((i&1)===0 && (j&1)===0)
      roughness[a]=203+border*(12-55*packed+10*crust+14*relief+9*ridge+9*(r-.5)-36*crystal);
  }
  const color=await sharp(albedo,{raw:{width,height,channels:3}})
    .jpeg({quality:90, mozjpeg:true}).toBuffer();
  const normals=await normalMap(displacement,w,h,sx/w,sy/h);
  const matte=await sharp(roughness,{raw:{width:w,height:h,channels:1}})
    .toColourspace('b-w').jpeg({quality:72,mozjpeg:true}).toBuffer();
  await verifySnow(color,normals,matte);
  await save('snow-color.jpg',color);
  await save('snow-normal.jpg',normals);
  await save('snow-roughness.jpg',matte);
}

// Compare overlapping swaths after JPEG compression at the old 76 cm and
// 152 cm repeats. A perfectly tiled texture scores +1 in each measurement.
async function verifySnow(color,normals,matte) {
  assert.ok(color.length+normals.length+matte.length<=246421,'Exceeded previous compressed snow budget');
  await verifyLayer('color',color,1536,1228,[201,218,244],9);
  await verifyLayer('normal',normals,768,614,[128,128,255],10);
  await verifyLayer('roughness',matte,768,614,[203],14);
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
    assert.ok(Math.abs(r)<.25,'Strong periodicity in snow texture');
  }
}

// At the mirrored boundary, the last two texels should be neutral even
// after JPEG quantization. The relief must still read at overview scale.
async function verifyLayer(name,bytes,w,h,neutral,minContrast) {
  const {data,info:{width,height,channels}}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([width,height],[w,h],name+' dimensions');
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    if (x>=2 && x<w-2 && y>=2 && y<h-2) continue;
    for (let c=0;c<neutral.length;c++) {
      assert.ok(Math.abs(data[(y*w+x)*channels+c]-neutral[c])<=6,name+' edge seam at '+x+','+y);
    }
  }
  // Green carries luminance in the tint, Y in the normal, and roughness.
  const mip=await sharp(bytes).resize(192).extractChannel('green').raw().toBuffer();
  const mean=mip.reduce((sum,x)=>sum+x,0)/mip.length;
  const contrast=Math.sqrt(mip.reduce((sum,x)=>sum+(x-mean)**2,0)/mip.length);
  console.log(name+' overview contrast',contrast.toFixed(2));
  assert.ok(contrast>minContrast,name+' lost contrast at distance');
}

async function save(name,bytes) {
  console.log(name,bytes.length);
  await writeFile(join(output,name),bytes);
}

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

// Last leaves of autumn trapped between two freezes. Air pockets and
// folded leaves are below the cracks, so they never perturb the normals.
async function inclusions(w,h) {
  const leaf='M0 24 Q-6 19 -26 21 L-23 15 -39 3 -32 0 -35 -11 -21 -8 -19 -16 -10 -9 -12 -31 -5 -27 0 -42 8 -26 14 -29 11 -8 21 -17 21 -10 34 -14 31 -2 38 1 21 14 24 19 Q10 18 0 24Z';
  const maple=(pose,dark,light)=>`
    <g transform="${pose}">
      <path d="${leaf}" transform="translate(3 6)" fill="#124e86" opacity=".53"/>
      <path d="${leaf}" fill="${light}" stroke="#ffe097" stroke-width="1.6"/>
      <path d="M0 24L-23 15 -39 3 -10 11 -19 -16 -5 3 0 -42 0 13 21 -17 9 11 38 1 21 14 24 19Z" fill="${dark}"/>
      <path d="M-6 39 Q1 30 0 17 L0 -30 M-30 4L0 17 29 4 M-17 -7L0 17 16 -7"
        fill="none" stroke="#ffefaf" stroke-linecap="round" stroke-width="2.1"/>
    </g>`;
  const air=[[66,64,6],[82,56,3],[74,79,2],[112,186,4],[121,194,2],[143,203,6],
    [166,46,4],[179,40,2],[283,170,7],[299,164,3],[274,185,2],[244,207,4],[321,127,3]];
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${2*w}" height="${2*h}" viewBox="0 0 384 256">
    ${maple('translate(81 141) rotate(-32) scale(.91)','#cb3c21','#ff9a27')}
    ${maple('translate(298 78) rotate(58) scale(.67)','#ef7114','#ffd245')}
    ${air.map(([x,y,r])=>`<g transform="translate(${x} ${y}) scale(${r})">
      <circle cy=".32" r="1" fill="#143f8c" opacity=".45"/>
      <circle r="1" fill="#76e5ff" stroke="#ccfaff" stroke-width=".24"/>
      <circle cx="-.29" cy="-.35" r=".35" fill="white"/>
    </g>`).join('')}
  </svg>`;
  return sharp(Buffer.from(svg)).resize(w,h).raw().toBuffer();
}

// Check the compressed image, including the transparent gaps around the rim.
async function verifyIce(bytes,normals) {
  assert.ok(bytes.length+normals.length<=55486,'Exceeded previous ice texture budget');
  const {data,info:{width,height}}=await sharp(bytes).extractChannel('alpha').raw().toBuffer({resolveWithObject:true});
  const normal=await sharp(normals).metadata();
  assert.deepEqual([width,height,normal.width,normal.height],[384,256,384,256]);
  for (let j=0;j<height;j++) for (let i=0;i<width;i++) {
    if (data[j*width+i]) continue;
    // Test the point in each transparent texel nearest the centre of the patch.
    const x=Math.max(0,Math.abs(2*i+1-width)-1)/width;
    const y=Math.max(0,Math.abs(2*j+1-height)-1)/height;
    assert.ok(x**6+y**6>=.92**6,'Invisible ice inside the driving surface');
  }
  // At one eighth scale both leaves must still read, without painting
  // over the broad cold centre that signals a slippery surface.
  const small=await sharp(bytes).resize(48,32).raw().toBuffer();
  let red=0,gold=0,blue=0;
  for(let y=3;y<29;y++) for(let x=4;x<44;x++){
    const k=4*(y*48+x),r=small[k],g=small[k+1],b=small[k+2];
    if (r>b+20 && x<18 && y>9) red++;
    if (r>b+20 && x>30 && y<16) gold++;
    if (b>r+95 && b>g+35) blue++;
  }
  assert.ok(red>=22 && gold>=11 && blue>=850,'Frozen leaves or blue ice lost at racing scale');
}

async function ice() {
  const w=384, h=256;
  const trapped=await inclusions(w,h);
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
    const bubbles=smooth(.61,.93,flakes)*smooth(.14,.7,depth);
    const frost=clamp(.88*rim+.27*rim*flakes+.96*crack+.65*bubbles);
    // Pale shallows and a deeper blue centre, like the nearby skating pond.
    const shallow=smooth(.43,.08,edge+.1*veins);
    const water=[24+51*depth+21*shallow,109+61*depth+67*shallow,198+36*depth+26*shallow];
    const warp=veins+.24*flakes;
    const offset=4*(j*w+Math.max(0,Math.min(w-1,Math.round(i+warp*1.5))));
    const clarity=(.86+.12*warp)*trapped[offset+3]/255;
    for(let c=0;c<3;c++){
      const layer=mix(water[c],trapped[offset+c],clarity);
      albedo[4*k+c]=mix(layer,c===0?237:255,frost);
    }
    albedo[4*k+3] = opacity*(221+26*frost);
    relief[k] = opacity*(.00042*depth+.00009*veins+.00063*rim-.00026*crack+.00012*flakes*rim);
  }
  const color=await sharp(albedo,{raw:{width:w,height:h,channels:4}})
    .png({palette:true,colours:128,dither:0,compressionLevel:9}).toBuffer();
  const normals=await normalMap(relief,w,h,iceWidth/w,iceDepth/h);
  await verifyIce(color,normals);
  await save('ice-color.png',color);
  await save('ice-normal.jpg',normals);
}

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
  // The clockwork pair shares a circle of radius 115 mm. Both blades
  // follow it, so break up the frost rather than drawing a painted ring.
  const d = Math.hypot(780*x,540*y)-115;
  const circle = smooth(4,0,Math.abs(d))+.45*smooth(3,0,Math.abs(d-7+3*drift));
  return circle+turn(x+.27,y+.28*x-.065)+turn(.95*(.26-x),.82*y-.15*x+.02);
}

async function verifyPond(color) {
  const {data,info:{width,height}}=await sharp(color).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([width,height],[572,396]);
  // Count warm pigments on the compressed sheet. Leave the 115 mm
  // skate circle free of both fish, including their tails.
  function warm(cx,cy){
    let count=0;
    for(let y=cy-48;y<=cy+48;y++) for(let x=cx-48;x<=cx+48;x++){
      const i=(y*width+x)*4;
      if(data[i]>data[i+2]+24 && data[i+3]>200) count++;
    }
    return count;
  }
  assert(warm(146,183)>2000 && warm(433,164)>2000,'Both koi must show through the ice');
  assert.equal(warm(286,198),0,'Colour spilled across the skate marks');
}

async function pond() {
  const w=572, h=396;
  const fish=await underIce(sharp,w,h);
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
    // Refraction below the sheet. The amber tint fades from the lantern
    // at (-607,-237) mm and stops well short of the skating circle.
    const light=.48*smooth(295,47,Math.hypot(780*x+607,540*y+237));
    const wave=veins+.23*flakes;
    const px=Math.max(0,Math.min(w-1,Math.round(i+wave*1.2)));
    const offset=4*(j*w+px);
    const visibility=(.85+.10*wave)*fish[offset+3]/255;
    const water=[44+56*depth+13*shallow,130+43*depth+60*shallow,195+44*depth+27*shallow];
    for(let ch=0;ch<3;ch++){
      const glaze=mix(water[ch], [255,183,64][ch],light);
      albedo[4*k+ch]=mix(mix(glaze,fish[offset+ch],visibility),ch===0?237:255,frost);
    }
    albedo[4*k+3] = opacity*(231+22*frost);
    relief[k] = opacity*(.00088*current+.00021*veins+.0017*rim-.00058*seam-.00025*scratch+.00025*flakes*rim);
  }
  const color=await sharp(albedo,{raw:{width:w,height:h,channels:4}})
    .png({palette:true,colours:128,dither:0,compressionLevel:9}).toBuffer();
  const normals=await normalMap(relief,w,h,1.56/w,1.08/h);
  await verifyPond(color);
  await save('pond-color.png',color);
  await save('pond-normal.jpg',normals);
}
if (process.argv.includes('--check')) {
  async function shared(name) {
    const web=await readFile(new URL('../../web/public/studio/'+name,import.meta.url));
    const apple=await readFile(new URL('../../Resources/Studio/'+name,import.meta.url));
    assert.ok(web.equals(apple),name+' differs on Web and Apple');
    return web;
  }
  const layers=await Promise.all(['color','normal','roughness'].map(layer=>shared('snow-'+layer+'.jpg')));
  await verifySnow(...layers);
  await verifyIce(await shared('ice-color.png'),await shared('ice-normal.jpg'));
  await verifyPond(await shared('pond-color.png'));
} else {
  await mkdir(output, { recursive: true });
  const onlyIce=process.argv.includes('--ice'), onlyPond=process.argv.includes('--pond');
  assert.ok(!(onlyIce && onlyPond),'Choose a single ice surface or bake the whole garden');
  if (!onlyIce && !onlyPond) await snow();
  if (!onlyPond) await ice();
  if (!onlyIce) await pond();
}
