import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {createEngine} from '../src/engine.js';
import {rescuePrints, rescueTemplate, updateRescue} from '../src/rescue-art.js';

const load = path=>readFile(new URL(path,import.meta.url));
const engine = await createEngine(await load('../public/runtime/race.wasm'));
const pngs = await Promise.all(rescuePrints.map(async name=>{
  const web = await load('../public/studio/'+name);
  assert.deepEqual(web,await load('../../Resources/Studio/'+name));
  assert.equal(web.readUInt32BE(0),0x89504e47);
  assert.deepEqual([web.readUInt32BE(16),web.readUInt32BE(20)],[256,256]);
  return web;
}));
assert.notDeepEqual(pngs[0],pngs[1]);

const maps = rescuePrints.map(()=>new T.Texture());
const template = rescueTemplate(maps);
const marker = template.clone();
const visible = group=>{
  const draws = [];
  group.traverseVisible(node=>{if (node.isMesh) draws.push(node);});
  return draws;
};
assert.deepEqual(visible(marker),[]);

// Steer off the rulers for a tenth of a second. Use the actual bridge clock, including the
// gap with no marker after the fall and the static reduced-motion variant.
for (const reduced of [false,true]) {
  engine.start({track:'breakfast',driver:'bob',mode:'timeTrial',seed:42});
  const phases = [];
  for (let tick=0; tick<90; tick++) {
    const racer = engine.step(.1,{steering: tick===50 ? -1 : 0},1.6,reduced).racers[0];
    updateRescue(marker,racer);
    const draws = visible(marker);
    const mark = racer.rescueMark;
    const phase = !mark ? 'off' : racer.falling ? 'fall' : 'return';
    if (phase!==phases.at(-1)) phases.push(phase);
    assert.equal(draws.length,mark?1:0);
    if (!mark) continue;
    const [draw] = draws;
    assert.equal(draw.material.map,maps[racer.falling?0:1]);
    assert.equal(draw.material.depthWrite,false);
    assert.equal(draw.geometry.index.count,6);
    assert.equal(draw.geometry,template.children[0].geometry);
    assert.deepEqual(marker.position.toArray(),[mark.x,mark.y+.05,mark.z]);
    assert.deepEqual(marker.scale.toArray(),Array(3).fill(reduced?1:mark.scale));
  }
  assert.deepEqual(phases,['off','fall','off','return','off']);
}

// A missing asset must not disable the other phase, and two drivers may
// be in different phases. Their geometry is shared, their visibility isn't.
const rescueMark = {x:1,y:.012,z:-1,scale:1};
for (const missing of [0,1]) {
  const first = rescueTemplate(maps.map((m,i)=>i===missing?null:m));
  const second = first.clone();
  updateRescue(first,{rescueMark,falling:missing===0});
  updateRescue(second,{rescueMark,falling:missing!==0});
  assert.equal(visible(first).length,1);
  assert.ok(visible(first)[0].geometry.index.count/3<664);
  assert.equal(visible(second).length,1);
  assert.equal(visible(second)[0].material.map,maps[1-missing]);
}
console.log('Rescue rings, live WASM fall and return, reduced motion and offline fallback OK');
