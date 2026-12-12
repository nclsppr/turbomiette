import './check-track-art.mjs';
import './check-model-uv.mjs';
import {lightAtlas} from '../src/light-rig.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import { access, readFile, readdir, stat } from 'node:fs/promises';
const local = new URL('../public/', import.meta.url);
const tracks = ['breakfast', 'unicorn-bedroom', 'garage-workshop', 'sandbox-square', 'forest-picnic', 'christmas-garden'];
const cars = ['rita', 'bob', 'papi', 'gigi', 'prune', 'baron', 'lola', 'malia'];
const medals = [...tracks.map(id => id + '-gold'), 'silver', 'bronze'];
await Promise.all(['runtime/race.wasm', 'runtime/race.wasm.gz', ...tracks.flatMap(id => ['audio/' + id + '.m4a', 'audio/' + id + '-final.m4a']), ...tracks.map(id => 'models/tracks/' + id + '.glb'),
  ...cars.map(id => 'art/vehicles/' + id + '.webp'), ...cars.map(id => 'models/cars/' + id + '.glb'), ...cars.map(id => 'models/cockpits/' + id + '.glb'),
  ...medals.map(id => 'art/medals/' + id + '.webp')].map(file => access(new URL(file, local))));

// A restored empty concept must never silently replace an occupied vehicle.
const vehicles = new URL('../../Resources/Art/Vehicles/',import.meta.url);
const crews = JSON.parse(await readFile(new URL('Crews/manifest.json',vehicles)));
const sha = async url=>createHash('sha256').update(await readFile(url)).digest('hex');
assert.deepEqual(crews.map(c=>c.id).sort(),[...cars].sort());
for (const {id,source,imageset,sha256} of crews) {
  const concept = id+'-vehicle.png';
  const apple = new URL('../../Sources/TurboMiette/Assets.xcassets/'+imageset+'.imageset/',import.meta.url);
  const {images}=JSON.parse(await readFile(new URL('Contents.json',apple)));
  assert.ok(images.some(i=>i.idiom==='universal' && i.filename===concept),imageset);
  assert.equal(await sha(new URL(source,vehicles)),sha256.apple,id+' original');
  assert.equal(await sha(new URL(concept,apple)),sha256.apple,id+' Apple');
  assert.equal(await sha(new URL('art/vehicles/'+id+'.webp',local)),sha256.web,id+' web');
  if (id!=='malia') assert.notEqual(await sha(new URL(concept,vehicles)),sha256.apple,id+' has no driver');
}

// Enriched models load beside the fallback GLBs. Include both on a cold visit.
const studio = new URL('studio/',local);
const native = new URL('../../Resources/Studio/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('../../Resources/Art/Studio/manifest.json',import.meta.url)));
const terrain = name => ['color','normal','roughness'].map(layer=>name+'-'+layer+'.jpg');
const decor = {
  breakfast:['croissant.glb','tartine.glb','breakfast-details.glb','kitchen-walls.glb'],
  'garage-workshop':['garage.glb','garage-details.glb','workshop-walls.glb'],
  'unicorn-bedroom':['plush.glb','nursery.glb','bedroom-details.glb','rails.glb','bedroom-walls.glb'],
  'sandbox-square':['sandbox.glb','park-edge.glb','park-grove.glb', ...terrain('sand')],
  'forest-picnic':['picnic.glb','pinecone.glb','forest-edge.glb','forest-grove.glb', ...terrain('forest')],
  'christmas-garden':['fir.glb','ribbon.glb','square.glb','skates.glb','pond.glb','winter-edge.glb','winter-cottage.glb',
    ...terrain('snow'),'ice-color.png','ice-normal.jpg','pond-color.png','pond-normal.jpg']
};
const fallbackNodes = {
  'unicorn-bedroom':['LegacyBedUnicorn','LegacyFloorUnicorn'],
  'sandbox-square':['LegacySandbox','LegacyGrove','StudioSandGround','StudioSandBase'],
  'forest-picnic':['LegacyPicnic','LegacyGrove','LegacyConeEast','LegacyConeWest','StudioForestBase','StudioForestGround'],
  'christmas-garden':['LegacyFir','LegacyRibbonParcel','LegacySquareParcel',
    'StudioSnowGround','StudioSnowBase','StudioSnowApron','StudioIce']
};
const prints = ['Rescue-Fall.png','Rescue-Return.png', ...[1,2,3,4].map(i=>'GateApproach-'+i+'.png')];
const released = [...prints,...Object.values(decor).flat(),...cars.map(id=>id+'.glb')].sort();
assert.deepEqual(Object.keys(manifest).sort(),released);
assert.deepEqual((await readdir(studio)).sort(),released);
const appleFile = name => name.replace(/\.glb$/,'.usdz');
assert.deepEqual((await readdir(native)).sort(),released.map(appleFile).sort());
const studioBytes = {};
const glbJSON = bytes => JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
// Bounds in metres, Y up. Each swaying crown is packed relative to a
// stationary hinge. Bound its entire arc, not just a particular movie frame.
const clearances = {
  'park-grove':   (lo,hi) => -hi[2] - 2.4,
  'forest-grove': (lo,hi) => -hi[2] - 2.7,
  'park-edge':    lo => lo[0] - 3.2,
  // Include the south edge's projection into the overhead racing camera.
  'forest-edge':  (lo,hi) => lo[2] - .268 * hi[1]
};
function checkWindClearance(doc,id) {
  const pivot = doc.nodes.find(node => node.name === (id.endsWith('grove') ? 'LiveBreezeA' : 'LiveBreezeB'));
  assert.ok(pivot?.children?.length && pivot.translation && !pivot.rotation && !pivot.scale && !pivot.matrix,id);
  for (const child of pivot.children) {
    const node = doc.nodes[child];
    assert.ok(!node.rotation && !node.matrix && node.mesh != null,id);
    for (const mesh of doc.meshes[node.mesh].primitives) {
      const position = doc.accessors[mesh.attributes.POSITION];
      const decode = v => v.map((value,i) => (node.translation?.[i] ?? 0) + value * (node.scale?.[i] ?? 1));
      const min = decode(position.min), max = decode(position.max);
      const radius = Math.hypot(...min.map((v,i) => Math.max(Math.abs(v), Math.abs(max[i]))));
      // Each component moves by at most the sum of the arc lengths around
      // the two axes (scenery-motion.js and RaceWorld.swift).
      const travel = radius * (.012 + .028 * 1.32);
      const lo = min.map((v,i) => pivot.translation[i] + v - travel);
      const hi = max.map((v,i) => pivot.translation[i] + v + travel);
      assert.ok(clearances[id](lo,hi) > 0, id+' canopy can obscure the track');
    }
  }
}
// The studio packer writes one unfiltered RGBA PNG, embedded in both
// formats. Inspect its alpha after gltfpack, not just the source colours.
function checkGlazing(doc, glb, usdz, id) {
  const panes = doc.materials.filter(m=>m.alphaMode==='BLEND');
  assert.deepEqual(panes.map(m=>m.name),['bob','prune','baron','papi','rita'].includes(id)?['Glass']:[],id);
  if (!panes.length) return;
  const {index} = panes[0].pbrMetallicRoughness.baseColorTexture;
  const {sampler,source} = doc.textures[index];
  const {wrapS,wrapT} = doc.samplers[sampler];
  assert.deepEqual([wrapS,wrapT],[33071,33071],id+' clamped glass');
  const {byteOffset=0,byteLength} = doc.bufferViews[doc.images[source].bufferView];
  const start = 28 + glb.readUInt32LE(12) + byteOffset;
  const png = glb.subarray(start,start+byteLength);
  assert.ok(usdz.includes(png),id+' glass differs on Apple');
  const width=png.readUInt32BE(16), height=png.readUInt32BE(20);
  assert.deepEqual([width,height,png[24],png[25]],[128,64,8,6],id);
  assert.equal(png.toString('ascii',37,41),'IDAT');
  const rows = inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  const stride = 1+4*width;
  for (let y=0;y<height;y++) {
    assert.equal(rows[y*stride],0);
    const alpha = x=>rows[y*stride+4*x+4];
    assert.ok(alpha(0)>45 && alpha(width-1)>45,id+' glass edge');
    if (y>=height/4 && y<height*3/4) {
      for (let x=width/4;x<width*3/4;x++) assert.ok(alpha(x)<=16,id+' obscured driver');
    }
  }
}

for (const name of released) {
  const entry = manifest[name];
  const url = new URL(name,studio);
  assert.equal(await sha(url),entry.web,name+' web');
  assert.equal(await sha(new URL(appleFile(name),native)),entry.apple,name+' Apple');
  studioBytes[name] = (await stat(url)).size;
  if (!name.endsWith('.glb')) {
    assert.equal(entry.web,entry.apple,name+' shared texture');
    continue;
  }
  const glb = await readFile(url);
  const doc = glbJSON(glb);
  const id = name.slice(0,-4), driver = cars.includes(id);
  assert.ok(doc.extensionsRequired.includes('EXT_meshopt_compression'),name);
  assert.ok(doc.images.every(image=>image.bufferView!=null),name+' palette');
  const pivots = doc.nodes.filter(n=>n.name).map(n=>n.name);
  assert.deepEqual(pivots,entry.pivots);
  if (clearances[id]) checkWindClearance(doc,id);
  assert.ok(pivots.includes('Body'),name);
  if (driver || id==='plush') assert.ok(pivots.includes('Head'),name);
  if (id==='malia') assert.ok(pivots.includes('Pampy'),name);
  const triangles = doc.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+doc.accessors[p.indices].count/3,0);
  assert.equal(triangles,entry.triangles,name);
  const limit = id==='plush'?12000:driver?18000:24000;
  assert.ok(triangles>0 && triangles<=limit,name+' triangle budget');
  if (driver) {
    checkGlazing(doc,glb,await readFile(new URL(appleFile(name),native)),id);
    const base = await readFile(new URL('models/cars/'+name,local));
    const nodes = glbJSON(base).nodes.map(node=>node.name);
    assert.ok(nodes.includes(['bob','papi','prune','baron'].includes(id)?'LegacyCabin':'LegacyDriver'),name);
    if (['baron','prune'].includes(id)) assert.ok(nodes.includes('RoofNumber'),name);
    assert.ok(base.length+studioBytes[name]<=400*1024,id+' car and passengers exceed 400 KiB');
  }
}

// The standard and free-lap renderers select different layers of the same model.
for (const id of tracks) {
  const bytes = await readFile(new URL('models/tracks/' + id + '.glb', local));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  // Count each transferred texture once per course, including shared materials
  // on a cold first visit. Cars, cockpit and music load separately.
  const textureFiles = new Set((gltf.images ?? []).map(image => image.uri));
  const sizes = await Promise.all([...textureFiles].map(uri => stat(new URL('models/tracks/' + uri, local))));
  const extra = [...decor[id],...prints].reduce((sum,name)=>sum+studioBytes[name],0);
  const atlas=lightAtlas(id);
  const png=await readFile(new URL('lighting/'+id+'.png',local));
  assert.equal(png.readUInt32BE(0),0x89504e47,id+' light texture');
  assert.equal(png.readUInt32BE(16),atlas.width,id+' lighting width');
  assert.equal(png.readUInt32BE(20),atlas.height,id+' lighting height');
  const courseBytes = sizes.reduce((sum, info) => sum + info.size, bytes.length + extra + png.length);
  if (courseBytes > 4 * 1024 * 1024) throw new Error(id + ' model and referenced textures exceed 4 MiB: ' + courseBytes);
  if (!gltf.extensionsRequired?.includes('EXT_meshopt_compression')) throw new Error('Uncompressed model ' + id);
  console.log(id + ': ' + courseBytes + ' bytes including ' + extra + ' of studio art and ' + png.length + ' of lighting');
  const nodes = gltf.nodes.map(node => node.name ?? '');
  for (const name of fallbackNodes[id]??[]) assert.ok(nodes.includes(name),id+' missing '+name);
  if (['sandbox-square', 'forest-picnic', 'christmas-garden'].includes(id)) {
    assert.ok(nodes.includes('StudioHorizon'),id+' missing panorama');
    const ground = gltf.nodes.find(node => node.name === 'Zone Surroundings');
    if (!ground || !ground.matrix || ground.matrix[0] < 2 || ground.matrix[10] < 2) {
      throw new Error('Missing expanded outdoor terrain in ' + id);
    }
  }
  if (!nodes.some(name => name.startsWith('Zone RouteGuide ')) ||
      !nodes.some(name => /^Zone -?\d+ /.test(name)) || !nodes.includes('CockpitEnclosure')) {
    throw new Error('Missing course, route guides or cockpit enclosure in ' + id);
  }
}
