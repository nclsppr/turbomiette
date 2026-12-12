import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {projection,projectGate,layoutData} from '../../scripts/track-projection.mjs';

const local = new URL('../public/',import.meta.url);
const sources = new URL('../../Resources/Art/Tracks/',import.meta.url);
const {catalog} = await createEngine(await readFile(new URL('runtime/race.wasm',local)));
const placements = JSON.parse(await readFile(new URL('../../scripts/studio3d/placements.json',import.meta.url)));
assert.deepEqual(placements,Object.fromEntries(catalog.tracks.map(t=>[t.id,t.props])),
  'Prop placements changed. Check new geometry and run node scripts/studio3d/placements.mjs before baking.');
const courses = [...catalog.tracks,...catalog.season.stages];
const {scenes,outputs} = JSON.parse(await readFile(new URL('generation-manifest.json',sources)));
const hash = data=>createHash('sha256').update(data).digest('hex');
const check = async (file,expected)=>assert.equal(hash(await readFile(file)),expected,
  'Run bash scripts/export-track-art.sh for '+file.pathname);
const ids = list=>list.map(t=>t.id).sort();
assert.deepEqual(ids(scenes),ids(catalog.tracks));
assert.deepEqual(ids(outputs),ids(courses));
assert.deepEqual(Object.keys(catalog.artworkDescriptions).sort(),ids(courses));

for (const scene of scenes) {
  await check(new URL(scene.source,sources), scene.sha256);
  const {size} = catalog.tracks.find(t=>t.id===scene.id);
  const project = projection(scene.camera,size);
  // Test the four surveyed points against the actual camera transform.
  const corners = [[0,size.y],[size.x,size.y],[size.x,0],[0,0]];
  for (const [i,p] of corners.entries()) {
    const [x,y] = project(...p), [u,v] = scene.camera.corners[i];
    assert.ok(Math.hypot(x-u,y-v)<.01,scene.id+' corner '+i);
  }
  for (const [x,y,z,u,v] of scene.camera.anchors??[]) {
    const [a,b] = project(800*x,800*y,800*z);
    assert.ok(Math.hypot(a-u,b-v)<.01,scene.id+' ramp or prop');
  }
}
for (const track of outputs) {
  const course = courses.find(c=>c.id===track.id);
  assert.equal(track.scene,course.trackID??course.id);
  const scene = scenes.find(s=>s.id===track.scene);
  const {size} = catalog.tracks.find(t=>t.id===track.scene);
  const project = projection(scene.camera,size);
  assert.equal(track.layout,hash(layoutData(course,scene.camera)),track.id+' changed, regenerate the maps');
  assert.equal(course.gateGeometry.length,4);
  for (const gate of course.gateGeometry) {
    const {center,left,right} = projectGate(gate,project);
    for (const [x,y] of [left,center,right]) {
      assert.ok(x>25 && x<1575 && y>58 && y<990,track.id+' marker outside artwork');
    }
    assert.ok(Math.hypot(left[0]-right[0],left[1]-right[1])>24,track.id+' collapsed gate');
  }
  const set = new URL('../../Sources/TurboMiette/Assets.xcassets/'+track.imageset+'.imageset/',import.meta.url);
  const {images} = JSON.parse(await readFile(new URL('Contents.json',set)));
  assert.ok(images.some(i=>i.idiom==='universal' && i.filename==='poster.jpg'),track.imageset);
  await check(new URL('poster.jpg',set),track.sha256.apple);
  await check(new URL('art/'+track.id+'.webp',local),track.sha256.web);
}
console.log(courses.length+' maps match the engine, Apple catalog and web files');
