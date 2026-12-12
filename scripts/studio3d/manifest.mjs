// Both engine packages must be refreshed together after a Blender bake.
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const web = new URL('../../web/public/studio/',import.meta.url);
const apple = new URL('../../Resources/Studio/',import.meta.url);
const target = new URL('../../Resources/Art/Studio/',import.meta.url);
const manifest = {};
for (const filename of (await readdir(web)).sort()) {
  const appleName = filename.replace(/\.glb$/,'.usdz');
  const hash = data => createHash('sha256').update(data).digest('hex');
  const glb = await readFile(new URL(filename,web));
  const native = await readFile(new URL(appleName,apple));
  const entry = manifest[filename] = {web:hash(glb),apple:hash(native)};
  if (filename.endsWith('.glb')) {
    const doc = JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
    entry.pivots = doc.nodes.filter(n=>n.name).map(n=>n.name);
    entry.triangles = doc.meshes.flatMap(m=>m.primitives).reduce((sum,p)=>sum+doc.accessors[p.indices].count/3,0);
  }
}
await mkdir(target,{recursive:true});
await writeFile(new URL('manifest.json',target),JSON.stringify(manifest,null,2)+'\n');
