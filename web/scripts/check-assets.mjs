import './check-track-art.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import { access, readFile, stat } from 'node:fs/promises';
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

// The standard and free-lap renderers select different layers of the same model.
for (const id of tracks) {
  const bytes = await readFile(new URL('models/tracks/' + id + '.glb', local));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  // Count each transferred texture once per course, including shared materials
  // on a cold first visit. Cars, cockpit and music load separately.
  const textureFiles = new Set((gltf.images ?? []).map(image => image.uri));
  const sizes = await Promise.all([...textureFiles].map(uri => stat(new URL('models/tracks/' + uri, local))));
  const courseBytes = sizes.reduce((sum, info) => sum + info.size, bytes.length);
  if (courseBytes > 4 * 1024 * 1024) throw new Error(id + ' model and referenced textures exceed 4 MiB: ' + courseBytes);
  if (!gltf.extensionsRequired?.includes('EXT_meshopt_compression')) throw new Error('Uncompressed model ' + id);
  console.log(id + ': ' + courseBytes + ' bytes for GLB and ' + textureFiles.size + ' material maps');
  const nodes = gltf.nodes.map(node => node.name ?? '');
  if (['sandbox-square', 'forest-picnic', 'christmas-garden'].includes(id)) {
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
