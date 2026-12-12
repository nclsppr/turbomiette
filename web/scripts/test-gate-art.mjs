import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {createEngine} from '../src/engine.js';
import {courseArt, loadGateArt} from '../src/course-art.js';

const asset = path=>readFile(new URL('../public/'+path,import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const context={beginPath(){},moveTo(){},lineTo(){},roundRect(){},fill(){},stroke(){},fillText(){}};
globalThis.document={documentElement:{lang:'fr'},createElement:()=>({getContext:()=>context})};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' != '+b);
const tracks=[...engine.catalog.tracks,...engine.catalog.season.stages];
let checked=0;
for (const track of tracks) {
  const sources=[];
  const plates=await loadGateArt(track,async name=>{
    sources.push(name);
    const bytes=await asset('studio/'+name);
    assert.equal(bytes.readUInt32BE(0),0x89504e47);
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[258,174]);
    return new T.Texture();
  });
  assert.deepEqual(sources,[1,2,3,4].map(n=>'GateApproach-'+n+'.png'));
  // Stage arches and their transforms are covered by test-stage-ribbon.
  // Isolate the paint pass here so the same checks apply to all 36 planes.
  const scene=new T.Scene();
  const layout={...track,props:[]};
  const update=courseArt(scene,new T.Group(),layout,layout,{},true,plates);
  const markers=track.gateGeometry.map((gate,i)=>{
    const mark=scene.getObjectByName('Next crossing '+(i+1));
    assert.ok(mark && !mark.visible);
    assert.equal(mark.material.map,plates[i]);
    assert.equal(mark.material.map.anisotropy,4);
    assert.equal(mark.material.depthWrite,false);
    assert.equal(mark.material.toneMapped,false);
    assert.equal(mark.geometry.index.count,6);
    const {distance,length,lift}=gate.approach;
    const center=mark.localToWorld(new T.Vector3());
    const tip=mark.localToWorld(new T.Vector3(length/2,0,0));
    near(mark.geometry.parameters.width,length);
    near(mark.geometry.parameters.height,length*58/86);
    near(center.x,gate.x/100-gate.dx*distance);
    near(center.z,-gate.y/100+gate.dy*distance);
    near(center.y,gate.z/100+lift);
    near(tip.x-center.x,gate.dx*length/2);
    near(tip.z-center.z,-gate.dy*length/2);
    checked++;
    return mark;
  });
  const active=()=>markers.flatMap((m,i)=>m.visible?[i]:[]);
  const one={playerIndex:0}, two={playerIndex:1}, rival={playerIndex:null,gates:2};
  for(let i=0;i<4;i++){
    update({racers:[{...one,gates:i},rival]},true);
    assert.deepEqual(active(),[i]);
  }
  update({racers:[{...one,gates:0},{...two,gates:3},rival]},false);
  assert.deepEqual(active(),[0,3]);
  update({racers:[{...one,gates:1},{...two,gates:1}]},false);
  assert.deepEqual(active(),[1]);
  update({racers:[{...one,gates:0,finished:true},{...two,gates:3,eliminated:true},rival]},false);
  assert.deepEqual(active(),[]);
}
assert.equal(checked,36);
const legacy={gateGeometry:tracks[0].gateGeometry.map(({approach,...gate})=>gate)};
const scene=new T.Scene();
courseArt(scene,new T.Group(),legacy,legacy,{},true,[null]);
assert.ok(scene.getObjectByName('Next crossing 1').material.map.isCanvasTexture);
assert.deepEqual(await loadGateArt({},()=>assert.fail('No geometry')),[]);
console.log(checked,'gate approaches, nine layouts, cockpit, duel, finish and cached engine OK');
