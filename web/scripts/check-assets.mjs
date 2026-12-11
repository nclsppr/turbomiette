import { access } from 'node:fs/promises';
const local = new URL('../public/', import.meta.url);
const tracks = ['breakfast', 'unicorn-bedroom', 'garage-workshop'];
const cars = ['rita', 'bob', 'papi', 'gigi', 'prune', 'baron', 'lola', 'malia'];
await Promise.all(['runtime/race.wasm', 'runtime/race.wasm.gz', 'audio/bedroom.m4a', 'audio/arcade.m4a', ...tracks.map(id => 'models/tracks/' + id + '.glb'),
  ...cars.map(id => 'models/cars/' + id + '.glb'), ...cars.map(id => 'models/cockpits/' + id + '.glb')].map(file => access(new URL(file, local))));
