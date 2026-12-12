// Export the occupied vehicles, leaving the original garage concepts intact.
// Sharp is a development dependency, never shipped.
const sharp = require('sharp');
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const art = path.resolve(__dirname, '../Resources/Art/Vehicles');
const out = path.resolve(__dirname, '../web/public/art/vehicles');
const catalog = path.resolve(__dirname, '../Sources/TurboMiette/Assets.xcassets');
const sha = data=>createHash('sha256').update(data).digest('hex');
async function build() {
  const manifest = [];
  const concepts = (await fs.readdir(art)).filter(f=>f.endsWith('-vehicle.png')).sort();
  await fs.mkdir(out,{recursive:true});
  for (const file of concepts) {
    const id = file.replace('-vehicle.png','');
    const imageset = 'Vehicle'+id[0].toUpperCase()+id.slice(1);
    // Malia and Pampy were already in the car in the original illustration.
    const source = id==='malia' ? file : 'Crews/'+id+'.png';
    const png = await fs.readFile(path.join(art,source));
    const {width,height,format,hasAlpha} = await sharp(png).metadata();
    if (width!==1448 || height!==1086 || format!=='png' || hasAlpha)
      throw new Error('Expected a full opaque 4:3 portrait for '+id);
    const web = await sharp(png).resize(1024,768).webp({quality:87,effort:5}).toBuffer();
    await fs.writeFile(path.join(catalog,imageset+'.imageset',file),png);
    await fs.writeFile(path.join(out,id+'.webp'),web);
    manifest.push({id,imageset,source,sha256:{apple:sha(png),web:sha(web)}});
  }
  await fs.writeFile(path.join(art,'Crews/manifest.json'),JSON.stringify(manifest,null,2)+'\n');
}
build().catch(e=>{console.error(e);process.exitCode=1;});
