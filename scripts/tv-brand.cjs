#!/usr/bin/env node
// Compile the original game art into a tvOS brand asset catalog.
// Xcode consumes the committed exports. This tool is only needed to regenerate them.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');

const root = path.join(__dirname, '..', 'Resources');
const catalog = 'TV.xcassets';
const brand = catalog + '/TurboMietteTV.brandassets';
const check = process.argv.includes('--check');
const info = {author: 'xcode', version: 1};
const sources = {}, outputs = {};
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');

async function write(file, bytes) {
  const full = path.join(root, file);
  if (check) {
    if (!(await fs.readFile(full)).equals(bytes)) throw new Error('Different export: ' + file);
  } else {
    await fs.mkdir(path.dirname(full), {recursive: true});
    await fs.writeFile(full, bytes);
  }
  outputs[file] = sha(bytes);
}

async function source(file) {
  const bytes = await fs.readFile(path.join(root, file));
  sources[file] = sha(bytes);
  return bytes;
}

const metadata = (folder, value) => write(folder + '/Contents.json', json({...value, info}));
const canvas = (width, height) => sharp({create: {width, height, channels: 4, background: '#00000000'}});
const vector = (w, h, content) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${content}</svg>`);
const png = image => image.png({compressionLevel: 9, adaptiveFiltering: true}).toBuffer();

// The solid bottom layer extends through the entire focus movement.
function background(w, h) {
  return vector(w, h, `
  <defs>
    <radialGradient id="sky" cx="47%" cy="28%" r="80%">
      <stop stop-color="#237CFF"/><stop offset=".5" stop-color="#1336C5"/><stop offset="1" stop-color="#08135B"/>
    </radialGradient>
    <pattern id="grid" patternUnits="userSpaceOnUse" width="${h/5}" height="${h/5}" patternTransform="skewX(-19) rotate(-8)">
      <path fill="#92EFFF" d="M0 0h${h/10}v${h/10}H0zM${h/10} ${h/10}h${h/10}v${h/10}h-${h/10}z"/>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#sky)"/>
  <rect width="100%" height="100%" fill="url(#grid)" opacity=".07"/>`);
}

function ribbons(w, h) {
  const unit = h/720;
  return vector(w,h,`<g transform="translate(${w/2} ${h/2}) scale(${unit}) rotate(-14)">
    <path d="M-3000 -70 H-430 L-365 -135 H3000" fill="none" stroke="#12EEFD" stroke-width="16"/>
    <path d="M-3000 -40 H-408 L-344 -104 H3000 V-49 H-290 L-363 41 H-3000Z" fill="#F8088B"/>
    <path d="M-3000 58 H-348 L-280 -28 H3000 V10 H-236 L-308 92 H-3000Z" fill="#FFDF2A"/>
    <path d="M-3000 129 H-260 L-185 47 H3000" stroke="#1EDFF4" stroke-width="9" fill="none"/>
    <path d="M-444 -186 l106 -29 -48 60 82 -18 -134 99 40 -66 -68 25z
             M366 116 l106 -29 -48 60 82 -18 -134 99 40 -66 -68 25z" fill="#FFEC49"/>
  </g>`);
}

function centered(input,w,h,size) {
  return sharp(input).resize(size,size,{fit:'inside'}).png().toBuffer({resolveWithObject:true})
    .then(({data,info}) => ({input:data,left:Math.round((w-info.width)/2),top:Math.round((h-info.height)/2)}));
}

async function imageSet(folder, base, scales, render) {
  const images=[];
  for (const scale of scales) {
    const filename = base + (scale===1?'':'@2x') + '.png';
    await write(folder+'/'+filename, await render(scale));
    images.push({filename, idiom:'tv',scale:scale+'x'});
  }
  await metadata(folder,{images});
}

async function stack(name,width,height,scales,lola) {
  const folder=brand+'/'+name+'.imagestack';
  const layers=[];
  // Xcode orders the layers front to back.
  for (const id of ['Lola','Ribbons','Cobalt']) {
    const filename=id+'.imagestacklayer';
    layers.push({filename});
    const layer=folder+'/'+filename;
    await metadata(layer,{});
    await imageSet(layer+'/Content.imageset',id,scales,async scale => {
      const w=width*scale, h=height*scale;
      if (id==='Cobalt') return png(sharp(background(w,h)).removeAlpha());
      if (id==='Ribbons') return png(sharp(ribbons(w,h)));
      return png(canvas(w,h).composite([await centered(lola,w,h,Math.round(h*.89))]));
    });
  }
  await metadata(folder,{layers});
}

async function portrait(driver, color, size) {
  const center=size/2;
  const image=await source('Art/Avatars/driver-'+driver+'.png');
  const circle=(r,fill) => vector(size,size,`<circle cx="${center}" cy="${center}" r="${center*r}" fill="${fill}"/>`);
  const face=await png(sharp(image).resize(size,size).ensureAlpha()
    .composite([{input:circle(.924,'white'),blend:'dest-in'}]));
  return png(sharp(circle(1,'#080F54')).composite([
    {input:circle(.974,color)}, {input:circle(.945,'#0D1894')}, {input:face}
  ]));
}

async function shelf(name,width,emblem) {
  const members=[['rita','#FF5953'],['papi','#FFB641'],['malia','#ED89FF'],['gigi','#B8ED27']];
  await imageSet(brand+'/'+name+'.imageset',name,[1,2],async scale => {
    const w=width*scale, h=720*scale, layers=[{input:ribbons(w,h)}];
    for (const [i,[driver,color]] of members.entries()) {
      const outer=i===0||i===3, side=i<2?-1:1;
      const size=Math.round((outer? .34:.455)*h);
      const offset=outer ? w*.387 : w*.264;
      layers.push({input:await portrait(driver,color,size),
        left:Math.round(w/2+side*offset-size/2),top:Math.round(h*(outer?.46:.54)-size/2)});
    }
    const logo=await sharp(emblem).resize({height:Math.round(h*.82)}).png().toBuffer({resolveWithObject:true});
    layers.push({input:logo.data,left:Math.round((w-logo.info.width)/2),top:Math.round((h-logo.info.height)/2)});
    // Flatten after composition to export a true RGB shelf image.
    const composed=await png(sharp(background(w,h)).composite(layers));
    return png(sharp(composed).removeAlpha());
  });
}

async function main() {
  const lola=await source('Art/IconComposer/02-lola-toast.png');
  const emblem=await source('Art/Title/turbo-miette-title-approved.png');
  await metadata(catalog,{});
  await stack('AppIcon',400,240,[1,2],lola);
  await stack('StoreIcon',1280,768,[1],lola);
  await shelf('TopShelf',1920,emblem);
  await shelf('TopShelfWide',2320,emblem);
  await metadata(brand,{assets:[
    {filename:'StoreIcon.imagestack',idiom:'tv',role:'primary-app-icon',size:'1280x768'},
    {filename:'AppIcon.imagestack',idiom:'tv',role:'primary-app-icon',size:'400x240'},
    {filename:'TopShelfWide.imageset',idiom:'tv',role:'top-shelf-image-wide',size:'2320x720'},
    {filename:'TopShelf.imageset',idiom:'tv',role:'top-shelf-image',size:'1920x720'}
  ]});
  await write('TV-brand-sha256.json',json({sources,outputs}));
  console.log((check?'Verified':'Built')+' tvOS brand assets from '+Object.keys(sources).length+' original illustrations.');
}
main().catch(e=>{ console.error(e);process.exitCode=1; });
