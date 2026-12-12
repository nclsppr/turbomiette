import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';
import {courseArt} from '../src/course-art.js';
import {installStageRibbon} from '../src/stage-ribbon.js';

const asset = path => readFile(new URL('../public/'+path, import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Keep the actual node names, material parameters and geometry. No raster
// decoder or GPU is needed to exercise the layer switch and fallback signs.
loader.register(() => ({name:'skipImages', loadTexture:async () => new T.Texture()}));
const context = {beginPath(){}, moveTo(){}, lineTo(){}, roundRect(){}, fill(){}, stroke(){}, fillText(){}};
globalThis.document = {documentElement:{lang:'fr'}, createElement:() => ({getContext:() => context})};

const decks = {
  'seau-express': [[1.55,1.99,.84,.36]],
  'grand-detour': [[2.05,2.18,.44,.38],[1.08,.60,1.65,.80]],
  'etoile-polaire': [[2.89,1.79,.30,.20]]
};
for (const stage of engine.catalog.season.stages) {
  const track = engine.catalog.tracks.find(t=>t.id===stage.trackID);
  const bytes = await asset('models/tracks/'+track.id+'.glb');
  const model = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
  engine.start({track:track.id, seed:42});
  assert.equal(engine.step(0).seasonTrack, undefined);
  const classic = new T.Scene();
  const profile = {direction:[1,1,1]};
  courseArt(classic,model,track,track,profile,false);
  assert.equal(classic.getObjectByName('Stage ribbon and cards'),undefined);
  model.traverse(n => assert.ok(n.visible));

  engine.start({mode:'special',specialStageID:stage.id,seed:42});
  const circuit = engine.step(0).seasonTrack;
  const {ribbon} = circuit;
  assert.equal(circuit.id, stage.id);
  assert.equal(ribbon.length % 13,0);
  assert.ok(ribbon.every(Number.isFinite));
  assert.equal(engine.step(.25).seasonTrack.ribbon,ribbon,'reuse the cached stage');
  const fallback = new T.Scene();
  courseArt(fallback,model.clone(),track,{...circuit,ribbon:undefined},profile,true);
  assert.ok(fallback.getObjectByName('Stage directions')?.count);
  assert.equal(fallback.getObjectByName('Stage ribbon and cards'),undefined);

  const copy = model.clone();
  assert.ok(installStageRibbon(new T.Scene(),copy,ribbon,false));
  const hidden = [];
  copy.traverse(n => { if (!n.visible) hidden.push(n.material.color.getHexString()); });
  assert.deepEqual(hidden.sort(),['447251','ff2fad','fff9e8'],'only replace the three classic card inks');
  const scene = new T.Scene();
  courseArt(scene,model,track,circuit,profile,true);
  assert.equal(scene.getObjectByName('Stage directions'),undefined);
  const {geometry} = scene.getObjectByName('Stage ribbon and cards');
  assert.equal(geometry.index.count,6*ribbon.length/13);
  assert.ok(geometry.index.count < 1500*3);
  assert.ok(geometry.attributes.normal.array.every((n,i)=>i%3!==1 || n>.99));
  for (const [i,g] of stage.gateGeometry.entries()) {
    assert.deepEqual(scene.getObjectByName('Crossing '+(i+1)).position.toArray(),[g.x/100,g.z/100,-g.y/100]);
  }

  const inks = [0,0,0];
  let arrows = 0;
  for (let i=0; i<ribbon.length; i+=13) {
    inks[ribbon[i]]++;
    for (let j=i+1; j<i+13; j+=3) {
      const x=ribbon[j]/8, y=-ribbon[j+2]/8;
      for (const [cx,cy,w,h] of decks[stage.id]) {
        assert.ok(Math.abs(cx-x)>w/2 || Math.abs(cy-y)>h/2,stage.id+' paint on a hazard');
      }
    }
    const height=ribbon[i+2];
    if (Math.abs(height-.013)<1e-6) {
      // The first half of each arrow ends at its centre, behind the tip.
      if (arrows++ % 2) continue;
      const x=ribbon[i+10]*100, y=-ribbon[i+12]*100;
      const dx=ribbon[i+7]*100-x, dy=-ribbon[i+9]*100-y;
      assert.ok(stage.route.some((p,j)=>{
        const q=stage.route[(j+1)%stage.route.length];
        return Math.hypot(x-p.x-.45*(q.x-p.x),y-p.y-.45*(q.y-p.y))<.001 &&
               dx*(q.x-p.x)+dy*(q.y-p.y)>0;
      }),stage.id+' reversed arrow');
      assert.ok(stage.gateGeometry.every(g=>Math.hypot(g.x-x,g.y-y)>=155));
    }
  }
  assert.ok(inks[0]>100 && inks[1]>100 && inks[2]>=3 && arrows>0 && arrows%2===0);
  console.log(stage.id, geometry.index.count/3,'triangles in one draw,',inks[2],'cards,',arrows/2,'arrows');
}
