import { access, readFile } from 'node:fs/promises';
const local = new URL('../public/', import.meta.url);
const tracks = ['breakfast', 'unicorn-bedroom', 'garage-workshop'];
const cars = ['rita', 'bob', 'papi', 'gigi', 'prune', 'baron', 'lola', 'malia'];
const medals = [...tracks.map(id => id + '-gold'), 'silver', 'bronze'];
await Promise.all(['runtime/race.wasm', 'runtime/race.wasm.gz', ...tracks.flatMap(id => ['audio/' + id + '.m4a', 'audio/' + id + '-final.m4a']), ...tracks.map(id => 'models/tracks/' + id + '.glb'),
  ...cars.map(id => 'models/cars/' + id + '.glb'), ...cars.map(id => 'models/cockpits/' + id + '.glb'),
  ...medals.map(id => 'art/medals/' + id + '.webp')].map(file => access(new URL(file, local))));

// The standard and free-lap renderers select different layers of the same model.
for (const id of tracks) {
  const bytes = await readFile(new URL('models/tracks/' + id + '.glb', local));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  const nodes = gltf.nodes.map(node => node.name ?? '');
  if (!nodes.some(name => name.startsWith('Zone RouteGuide ')) ||
      !nodes.some(name => /^Zone -?\d+ /.test(name)) || !nodes.includes('CockpitEnclosure')) {
    throw new Error('Missing course, route guides or cockpit enclosure in ' + id);
  }
}
