// Bundle the official vehicle illustrations for the web garage. As for the
// tvOS icon generator, sharp is a development dependency, never shipped.
const sharp = require('sharp');
const fs = require('node:fs/promises');
const path = require('node:path');
const src = path.resolve(__dirname,'../Resources/Art/Vehicles');
const out = path.resolve(__dirname,'../web/public/art/vehicles');
async function build() {
  await fs.mkdir(out,{recursive:true});
  for (const file of (await fs.readdir(src)).filter(f=>f.endsWith('-vehicle.png'))) {
    await sharp(path.join(src,file)).resize({width:640,withoutEnlargement:true})
      .webp({quality:86,effort:5}).toFile(path.join(out,file.replace('-vehicle.png','.webp')));
  }
}
build().catch(e=>{ console.error(e);process.exitCode=1; });
