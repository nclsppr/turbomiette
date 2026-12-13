// Bake each entire floor once with Node 24 + Sharp 0.35.5.
// TM_STUDIO_BUILD=/tmp/tm3d node scripts/studio3d/terrain.mjs
// All dimensions are metres in racing coordinates. The first JPEG scanline
// is at the far (positive Y) edge. No camera light or racing line is painted in.
import assert from 'node:assert/strict';
import {hash, noise, smooth, mix} from './material-noise.mjs';
import {roomFloor} from './room-floors.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const sharp = createRequire(import.meta.url)('sharp');
const output = join(process.env.TM_STUDIO_BUILD || '/tmp/tm3d', 'snow');
await mkdir(output, {recursive:true});

const tau = 2*Math.PI;
function playground(sand) {
  const sx=sand?3.2:3.7, sy=sand?2.4:2.7;
  const width=1536, height=2*Math.round(width*sy/sx/2);
  const dx=sx/width, dy=sy/height;
  const albedo = new Uint8ClampedArray(width*height*3);
  const relief = new Float32Array(width*height);
  const rough = new Uint8ClampedArray(width*height);
  let seed=0;
  const random=()=>hash(++seed,sand?34:73);
  const edge=(x,y)=>Math.min(x,y,sx-x,sy-y);

  for (let j=0;j<height;j++) for (let i=0;i<width;i++) {
    const k=j*width+i, x=(i+.5)*dx, y=(height-j-.5)*dy;
    const r=hash(i,j), grain=(r-.5);
    const warp=noise(4*x,4*y);
    const u=x+.051*warp, v=y+.048*noise(4*x+10,3*y);
    const bank=smooth(.23,0,edge(x,y)+.048*warp);
    const broad=noise(2.5*u,2.5*v);
    const clumps=noise(12*u+4,11*v);
    const grit=noise(55*x,55*y);
    const flecks=noise(151*x,151*y);
    if (sand) {
      // Soft ridges of windblown grains give way to damp, compacted patches.
      const packed=smooth(-.52,.62,broad+.38*clumps);
      const ridge=noise(6*u,23*(v-.27*u))+.32*noise(11*x,39*y);
      const dune=.76*ridge+.36*clumps;
      const dust=grain*19+19*smooth(.963,.995,r)-27*smooth(.033,.002,r);
      const light=10*warp+13*dune+5*grit+6*flecks+dust-9*bank;
      albedo[3*k]   = 231+.72*light-13*packed;
      albedo[3*k+1] = 192+.96*light-19*packed;
      albedo[3*k+2] = 125+light-17*packed;
      relief[k]=.0057*dune+.0022*warp+.00089*grit+.00048*flecks+.00075*grain;
      rough[k]=221-32*packed+9*grit+10*grain;
    } else {
      // Cool moss creeps into the edge of a warmer, friable layer of humus.
      const moss=smooth(.18,.92,bank+.38*broad+.29*clumps+.15*grit);
      const damp=smooth(-.1,.94,clumps+.53*broad+.34*grit+.23*flecks);
      const soil=16*warp+11*broad+12*clumps+10*grit+8*flecks+19*grain-12*damp;
      albedo[3*k]   = 157+soil-49*moss;
      albedo[3*k+1] = 103+.86*soil-4*moss;
      albedo[3*k+2] =  65+.69*soil-15*moss;
      relief[k]=.0048*clumps+.0028*warp+.00175*grit+.00081*flecks+.00091*grain;
      rough[k]=216-36*damp+13*moss+8*grit+16*grain;
    }
  }

  // Local signed-distance impressions affect all three maps at matching UVs.
  function stamp(x,y,angle,rx,ry,fn) {
    const c=Math.cos(angle), s=Math.sin(angle);
    const w=rx*Math.abs(c)+ry*Math.abs(s), h=rx*Math.abs(s)+ry*Math.abs(c);
    const i0=Math.max(0,Math.floor((x-w)/dx)), i1=Math.min(width,(x+w)/dx);
    const j0=Math.max(0,Math.floor((sy-y-h)/dy)), j1=Math.min(height,(sy-y+h)/dy);
    for(let j=j0; j<j1; ++j) for(let i=i0; i<i1; ++i) {
      const px=(i+.5)*dx-x, py=(height-j-.5)*dy-y;
      const u=c*px+s*py, v=c*py-s*px;
      if (Math.abs(u)<=rx && Math.abs(v)<=ry) fn(j*width+i,u,v);
    }
  }

  function pressed(k,d,strength) {
    const rim=smooth(.48,.04,Math.abs(d-1.10)), pit=smooth(1.05,.26,d);
    const depth=strength*(.38*rim-pit);
    for(let n=0;n<3;n++) albedo[3*k+n]+=depth*24;
    relief[k]+=depth*.0048;
    rough[k]-=pit*strength*31;
  }

  function impressions() {
    // The six tines at the end of the actual 40 cm rake. The grooves fan
    // out slightly and fade at different lengths as the rake was lifted.
    for (let tooth=0;tooth<6;tooth++) {
      const gap=(tooth-2.5)*.0172;
      const length=.426+.053*random();
      stamp(2.29+length/2,.84+gap,0,length/2,.11,(k,u,v)=>{
        const t=u/length+.5, rise=.076*t*t-.015*Math.sin(t*5)+gap*.22*t;
        const g=.0056*(1+.11*noise(42*u,47*v));
        pressed(k,Math.abs(v-rise)/g,smooth(0,.08,t)*smooth(1,.62,t));
      });
    }
    // A previous scoop next to the blue pail. Sand slumps on one side.
    stamp(1.142,1.116,0,.137,.137,(k,u,v)=>{
      const r=Math.hypot(u,v)+.002*noise(72*u,72*v);
      pressed(k,Math.abs(r-.109)/.010,.72*smooth(-.08,.04,u+v*.54));
    });
    // Small paw pads leading in from the quieter border. Vary angle and stride.
    for (const [x,y,a,s] of [[.14,.28,1.06,.87],[.31,.418,.53,1],
        [.493,.604,.22,.97],[.702,.622,.19,.91],[.925,.761,.46,.74]]) {
      stamp(x,y,a,.066,.055,(k,u,v)=>{
        const toes=Math.abs(v);
        const heel=Math.hypot((u+.014-.007*Math.cos(v*165))/.022,v/.024);
        const inner=Math.hypot((u-.021)/.013,(toes-.011)/.009);
        const outer=Math.hypot((u-.009)/.012,(toes-.030)/.008);
        pressed(k,Math.min(heel,inner,outer),s);
      });
    }
  }

  function lay(k,material,alpha,z,matte,detail=0) {
    for(let n=0;n<3;n++) albedo[3*k+n]=mix(albedo[3*k+n],material[n]+detail,alpha);
    relief[k]+=alpha*z;
    rough[k]=mix(rough[k],matte,alpha);
  }

  function pebble(x,y,r) {
    const shades=sand?[[164,115,72],[252,221,157],[199,144,82],[252,209,127]]:
      [[98,61,40],[168,136,104],[206,154,90],[111,83,60],[193,128,73]];
    const stone=shades[Math.floor(random()*shades.length)];
    const b=r*(.55+.45*random()), phase=random()*tau;
    stamp(x,y,random()*tau,1.5*r,1.5*b,(k,u,v)=>{
      const a=u/r, c=v/b;
      const d=Math.hypot(a,c)+.085*Math.sin(3*Math.atan2(c,a)+phase);
      const cover=smooth(1.12,.78,d);
      if (cover>0) lay(k,stone,cover*.88,Math.min(.004,r*.42)*(1-d*d*.84),178,12*(1-d));
      else if(d<1.38) for (let n=0;n<3;n++) albedo[3*k+n]-=8;
    });
  }

  function twig(x,y,length,angle) {
    const bend=(random()-.5)*.016, rad=.0018+.0022*random();
    const bark=random()<.6?[97,55,31]:[142,76,41];
    stamp(x,y,angle,length*.56,.017,(k,u,v)=>{
      const t=u/length+.5;
      const stem=v-bend*Math.sin(4*t);
      const d=Math.hypot(Math.max(0,Math.abs(u)-length*.5),stem)/(rad*(1.15-.46*t));
      if (d>=1.38) return;
      lay(k,t<.044||t>.97?[212,160,91]:bark,smooth(1.38,.56,d),
          .0043*(1-d*.64),204,7*Math.sin(710*u)+15*(1-d));
    });
  }

  function leaf(x,y,scale) {
    const a=scale*(.018+.025*random()), b=a*(.38+.30*random());
    const palette=[[178,88,36],[136,65,23],[184,123,53],[140,127,46],
      [214,140,51],[202,92,36],[121,71,42],[157,63,29],[116,113,36]];
    const color=palette[Math.floor(random()*palette.length)];
    const bite=random()*.91-.22, notch=random()*.58;
    const curl=random()*.36-.18, lobes=3+Math.floor(random()*3);
    const end=random()<.35?.33+random()*.5:1;
    stamp(x,y,random()*tau,a*1.35,b*1.28,(k,u,v)=>{
      const t=u/a, s=v/b-curl*(1-t*t);
      if (t<-1 && Math.abs(s)<.073) {
        lay(k,color,.90,.0011,201,31);
        return;
      }
      if (t<-1 || t>end+.051*Math.sin(s*9)) return;
      const serration=.091*Math.cos(lobes*t*Math.PI);
      const torn=s>0 ? notch*smooth(.25,0,Math.abs(t-bite)) : 0;
      const rim=(1-t*t)*(.92+serration)-torn;
      const edge=rim-Math.abs(s);
      if (edge<=-.11) return;
      const mid=smooth(.15,.024,Math.abs(s));
      const vein=smooth(.63,.98,Math.cos(6*Math.PI*(t-.49*Math.abs(s))));
      const fold=mid*.0011+.0017*(1-Math.abs(s))+.0005*vein;
      lay(k,color,smooth(-.11,.07,edge),.0014+fold,194,mid*31+vein*10+12*s+7*t);
    });
  }

  if(sand) impressions();
  for(let i=0;i<(sand?2020:5110);i++) {
    const x=random()*sx, y=random()*sy;
    const r=.0016+(sand ? .0058 : .0098)*random()**3;
    pebble(x,y,r);
  }
  if(!sand) {
    // Group the loose material in pockets at the roots and across the bank.
    for(let i=0;i<480;i++){
      const x=random()*sx,y=random()*sy;
      if(edge(x,y)>.23 && random()>.29) continue;
      const angle=tau*random(), length=.024+.082*random();
      twig(x,y,length,angle);
      if (random()<.33) twig(x+.13*length*Math.cos(angle+.85),
        y+.13*length*Math.sin(angle+.85),length*.45,angle+.85);
    }
    for(let i=0;i<590;i++) {
      const x=random()*sx,y=random()*sy;
      const bank=smooth(.29,.034,edge(x,y)+.07*noise(6*x,6*y));
      if(random()>.10+.82*bank) continue;
      const count=1+Math.floor((1.1+4*bank)*random());
      for(let j=0;j<count;j++) leaf(x+.142*(random()-.5),y+.105*(random()-.5),.44+.74*random());
    }
  }
  return {albedo,relief,rough,width,height,dx,dy};
}

// Check the final JPEG at the actual repeat distances of the old materials.
async function checkRepeats(name,jpeg,dx,dy) {
  const {data,info:{width,height}}=await sharp(jpeg).greyscale().raw().toBuffer({resolveWithObject:true});
  // A board is a metre long. Along its grain the same dark seam and
  // tint persist over several periods. Compare changes in luminance over
  // 1 cm in that direction to catch repeating fibres, knots and pores.
  const offset=name==='parquet' ? Math.round(.01/dy)*width : 0;
  const period=name==='parquet' ? [.43,.32] : name==='resin' ? [.5,.5] : [.91,.91];
  for (const multiple of [1,2]) for (const horizontal of [true,false]) {
    const step=multiple*period[horizontal?0:1];
    const sx=horizontal?Math.round(step/dx):0, sy=horizontal?0:Math.round(step/dy);
    const delta=horizontal ? 0 : offset;
    let count=0,x=0,y=0,xx=0,yy=0,xy=0;
    for (let j=0;j<height-sy-delta/width;j++) for (let i=0;i<width-sx;i++) {
      const p=j*width+i, q=p+sy*width+sx;
      const a=delta ? data[p+delta]-data[p] : data[p];
      const b=delta ? data[q+delta]-data[q] : data[q];
      x+=a; y+=b; xx+=a*a; yy+=b*b; xy+=a*b; count++;
    }
    const r=(count*xy-x*y)/Math.sqrt((count*xx-x*x)*(count*yy-y*y));
    console.log(name,step,horizontal?'X':'Y',r.toFixed(4));
    assert.ok(Math.abs(r)<.5,'Strong periodicity in terrain texture');
  }
}

async function bake(name, field) {
  const {albedo,relief,rough,width,height,dx,dy}=field;
  const w=width/2,h=height/2;
  const z=new Float32Array(w*h), matte=new Uint8ClampedArray(w*h);
  const normal=new Uint8ClampedArray(w*h*3);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const i=y*w+x, j=2*(y*width+x);
    z[i]=(relief[j]+relief[j+1]+relief[j+width]+relief[j+width+1])*.25;
    matte[i]=(rough[j]+rough[j+1]+rough[j+width]+rough[j+width+1])*.25;
  }
  // OpenGL tangent-space normal. Raster Y points south, the world axis north.
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const i=y*w+x;
    const nx=(z[x===0?i:i-1]-z[x===w-1?i:i+1])/(4*dx);
    const ny=(z[y===h-1?i:i+w]-z[y===0?i:i-w])/(4*dy);
    const r=127.5/Math.hypot(nx,ny,1);
    normal[3*i]=127.5+r*nx;
    normal[3*i+1]=127.5+r*ny;
    normal[3*i+2]=127.5+r;
  }
  const channels = {
    color: await sharp(albedo,{raw:{width,height,channels:3}})
      .jpeg({quality:86,mozjpeg:true}).toBuffer(),
    normal: await sharp(normal,{raw:{width:w,height:h,channels:3}})
      .jpeg({quality:80,mozjpeg:true,chromaSubsampling:'4:4:4'}).toBuffer(),
    roughness: await sharp(matte,{raw:{width:w,height:h,channels:1}})
      .toColourspace('b-w').jpeg({quality:74,mozjpeg:true}).toBuffer()
  };
  await checkRepeats(name,channels.color,dx,dy);
  let total=0;
  for (const [key,bytes] of Object.entries(channels)) {
    const filename=name+'-'+key+'.jpg';
    await writeFile(join(output,filename),bytes);
    console.log(filename,bytes.length);
    total+=bytes.length;
  }
  console.log(name,total);
  return total;
}

const sand=await bake('sand',playground(true));
const forest=await bake('forest',playground(false));
const parquet=await bake('parquet',roomFloor('parquet'));
const resin=await bake('resin',roomFloor('resin'));
assert.ok(Math.max(sand,forest,parquet,resin)<=460000, 'Terrain exceeds material budget');
