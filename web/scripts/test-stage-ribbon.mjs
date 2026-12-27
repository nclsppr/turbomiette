import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import RenderObject from 'three/src/renderers/common/RenderObject.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';
import {courseArt} from '../src/course-art.js';
import {alignClassicCards, installStageRibbon} from '../src/stage-ribbon.js';

const asset = path => readFile(new URL('../public/'+path, import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Keep the actual node names, material parameters and geometry. No raster
// decoder or GPU is needed to exercise the layer switch and fallback signs.
loader.register(() => ({name:'skipImages', loadTexture:async () => new T.Texture()}));
const context = {beginPath(){}, moveTo(){}, lineTo(){}, roundRect(){}, fill(){}, stroke(){}, measureText(){return {actualBoundingBoxAscent:80, actualBoundingBoxDescent:0};}, fillText(){}};
globalThis.document = {documentElement:{lang:'fr'}, createElement:() => ({getContext:() => context})};

// Check the *packed* pegboard, even if someone refreshed the placement JSON
// without baking the mesh. All measurements below are millimetres at the bench.
async function checkWorkshopPlan(track) {
  const bytes = await asset('studio/garage.glb');
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  scene.updateMatrixWorld();
  const points = [];
  scene.traverse(n=>{
    if (!n.isMesh) return;
    const position = n.geometry.attributes.position;
    for (let i=0;i<position.count;i++) {
      const p = new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(n.matrixWorld).multiplyScalar(1000);
      if (p.x < -680 && p.z < -495) points.push(p);
    }
  });
  function hasVertex(x,y,depth,label) {
    const expected = new T.Vector3(-869+(x-track.size.x/2)*.095,519+(y-track.size.y/2)*.095,depth-561);
    assert.ok(points.some(p=>p.distanceTo(expected)<.05),'Workshop plan differs from '+label);
  }
  // Front edge of the chalk stroke, then the centres of the enamel pins.
  for (const [i,p] of track.route.entries()) hasVertex(p.x,p.y,11.4,'route point '+i);
  assert.equal(track.gateGeometry.length,4);
  for (const [i,g] of track.gateGeometry.slice(0,-1).entries()) hasVertex(g.x,g.y,25,'gate '+(i+1));
  // Four corners of the actual transverse chequered stripe.
  const {x,y,dx,dy,width} = track.gateGeometry.at(-1);
  for (const u of [-width/2,width/2]) for (const v of [-width/4,width/4]) {
    hasVertex(x-dy*u+dx*v,y+dx*u+dy*v,17,'finish');
  }
}
await checkWorkshopPlan(engine.catalog.tracks.find(t=>t.id==='garage-workshop'));

// Exercise Three's actual shader cache key, including shadow passes. WebGPU
// rejects a float vertex buffer bound to a cached vec3<u32> position input.
function checkCardShader(before, after, trackID) {
  const key = geometry => RenderObject.prototype.getGeometryCacheKey.call({geometry});
  const source = before.attributes, moved = after.attributes;
  if (source.position.array.constructor !== moved.position.array.constructor) {
    assert.notEqual(key(before), key(after), trackID+' packed and moved cards share a shader');
  }
}

function checkCardLayout(before, after, trackID) {
  checkCardShader(before, after, trackID);
  const source = before.attributes, moved = after.attributes;
  if (source.normal) {
    assert.equal(source.normal.count, moved.normal.count);
    for (let i = 0; i < source.normal.count; i++) {
      const a = new T.Vector3().fromBufferAttribute(source.normal,i);
      const b = new T.Vector3().fromBufferAttribute(moved.normal,i);
      assert.ok(a.distanceTo(b) < 1e-6,trackID+' card normal changed');
    }
  }
}

function checkCardPrint(track, mesh, count, light) {
  const {geometry, material} = mesh, {position, normal, color} = geometry.attributes;
  const inks = [0x447251,0xff2fad,0xfff9e8], layers = [2,1,1,0,0,0,0];
  assert.ok(mesh.isMesh && mesh.visible && material.vertexColors);
  assert.ok(light ? material.isMeshPhongMaterial : material.isMeshStandardMaterial);
  assert.equal(material.color.getHex(),0xffffff,'do not tint the printed inks');
  assert.equal(track.cardPrint.length, count * 7 * 13);
  assert.equal(position.count, count * 28);
  assert.equal(normal.count, position.count);
  assert.equal(color.count, position.count);
  assert.equal(geometry.index.count, count * 42);
  mesh.updateWorldMatrix(true,false);
  const points = Array.from({length:position.count}, (_, i) => {
    const quad = Math.floor(i/4), offset = quad*13, ink = track.cardPrint[offset];
    assert.equal(ink,layers[quad%7]);
    const expected = new T.Vector3().fromArray(track.cardPrint,offset+1+(i%4)*3);
    const p = new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
    assert.ok(p.distanceTo(expected) < .00001, track.id+' misplaced card vertex');
    assert.equal(new T.Color().fromBufferAttribute(color,i).getHex(), inks[ink]);
    assert.ok(normal.getY(i) > .99, track.id+' inverted card normal');
    return p;
  });
  for (let i=0; i<position.count; i+=4) {
    const j = i/4*6;
    const indices = Array.from(geometry.index.array.slice(j,j+6));
    assert.deepEqual(indices, [i,i+1,i+2,i,i+2,i+3]);
    for (const face of [indices.slice(0,3),indices.slice(3)]) {
      const triangle = new T.Triangle(...face.map(k=>points[k]));
      assert.ok(triangle.getNormal(new T.Vector3()).y > .99, track.id+' inverted or collapsed print');
    }
  }
  // The legacy Christmas mesh put a sheet on the opposite verge. Measure
  // each tab and motif in the local axes of its own *rendered* paper.
  for (let i=0; i<points.length; i+=28) {
    const [a,b,c,d] = points.slice(i,i+4), center = a.clone().lerp(c,.5);
    const along = b.clone().sub(a).normalize(), across = d.clone().sub(a).normalize();
    assert.ok(Math.abs(a.distanceTo(b)-.976)<.00001 && Math.abs(a.distanceTo(d)-.736)<.00001);
    for (let j=4; j<28; j++) {
      const offset = points[i+j].clone().sub(center);
      const x = offset.dot(along), y = offset.dot(across);
      if (j<12) {
        const edge = j<8 ? -x : x;
        assert.ok(edge >= .39999 && edge <= .50401 && Math.abs(y)<=.27201,track.id+' detached tab');
        assert.ok(Math.abs(offset.y-.0015)<.00001);
      } else {
        assert.ok(Math.abs(x)<=.40001 && Math.abs(y)<=.36801,track.id+' print outside paper or on tab');
        assert.ok(Math.abs(offset.y-.0025)<.00001);
      }
    }
  }
}

// Older engines use the baked GLB border. Check these strips directly so
// the fallback cannot cross itself or cover a card inside a turn.
function groundTriangles(mesh) {
  mesh.updateWorldMatrix(true,false);
  const g=mesh.geometry, faces=[];
  const points=Array.from({length:g.attributes.position.count},(_,i)=>{
    const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrixWorld);
    return new T.Vector2(p.x,p.z);
  });
  for(let i=0;i<g.index.count;i+=3) {
    const face=[0,1,2].map(j=>points[g.index.getX(i+j)]);
    faces.push({face,bounds:new T.Box2().setFromPoints(face)});
  }
  return faces;
}

function checkBorder(model, track, cards) {
  const faces=[];
  model.traverse(zone=>{
    if (!/^Zone[ _]RouteGuide[ _]/.test(zone.name)) return;
    zone.traverse(m=>{
      if (!m.isMesh || m.material.side!==T.DoubleSide || Math.abs(m.material.roughness-.66)>.001) return;
      faces.push(...groundTriangles(m));
    });
  });
  // One millimetre in the Web scene covers quantization at shared edges.
  const separation=(a,b)=>a.some((p,i)=>{
    const normal=a[(i+1)%3].clone().sub(p);
    normal.set(-normal.y,normal.x).normalize();
    const here=a.map(q=>q.dot(normal)),there=b.map(q=>q.dot(normal));
    return Math.max(...here)<=Math.min(...there)+.001 || Math.max(...there)<=Math.min(...here)+.001;
  });
  assert.ok(faces.length>track.route.length*4,track.id+' missing border');
  for (const [i,a] of faces.entries()) for(let j=0;j<i;j++){
    const b=faces[j];
    if (!a.bounds.intersectsBox(b.bounds)) continue;
    assert.ok(separation(a.face,b.face) || separation(b.face,a.face), track.id+' crossing tape');
  }
  // Test the installed meshes, including tabs, in both the printed and
  // baked paths. The cached GLB alone has the old paper positions.
  for (const mesh of cards) for (const a of groundTriangles(mesh)) {
    for (const b of faces) {
      if (!a.bounds.intersectsBox(b.bounds)) continue;
      assert.ok(separation(a.face,b.face) || separation(b.face,a.face), track.id+' card covering tape');
    }
  }
}

function checkClassicArt(model, track, profile, light) {
  const scene = new T.Scene(), copy = model.clone();
  const before = new Map(), arrows = new Set(), cardLayers = new Set();
  copy.updateMatrixWorld();
  copy.traverse(layer => {
    if (/^Zone[ _]FlatArt[ _]/.test(layer.name)) layer.traverse(n => {
      if (n.isMesh && n.material.side === T.DoubleSide && Math.abs(n.material.roughness - .66) < .001) cardLayers.add(n);
    });
  });
  copy.traverse(node => {
    if (node.isMesh) before.set(node, [node.geometry,node.material,node.material.color.getHex()]);
    if (/^Zone[ _]RouteGuide[ _]/.test(node.name)) node.traverse(mesh => {
      if (mesh.isMesh && [0xfff9e8,0x164ad5].includes(mesh.material.color.getHex())) arrows.add(mesh);
    });
  });
  courseArt(scene,copy,track,track,profile,light);
  assert.equal(scene.getObjectByName('Stage ribbon and cards'),undefined);
  let indices = 0, meshes = 0, paperCount = 0, finishRails = 0;
  const hidden = [];
  const cards = scene.children.filter(node=>node.name==='Classic cards');
  assert.equal(cards.length,track.cardPrint?1:0,track.id+' draw the replacement only once');
  assert.equal(track.cardMoves.length, {
    breakfast:0, 'unicorn-bedroom':2, 'garage-workshop':3,
    'sandbox-square':5, 'forest-picnic':3, 'christmas-garden':3
  }[track.id]);
  const shifts = track.cardMoves.map(() => new Set());
  const panelParts = new Set();
  copy.getObjectByName('CockpitEnclosure').traverse(node => {
    if (node.isMesh && [0x102448,0xfff035,0x00dcec,0xff329b].includes(node.material.color.getHex())) panelParts.add(node);
  });
  assert.equal(panelParts.size,track.id==='breakfast'?11:12);
  copy.traverse(node => {
    if (panelParts.has(node)) assert.equal(node.visible,false,track.id+' duplicate cockpit panel');
    else if (!node.visible) {
      assert.ok(track.cardPrint && cardLayers.has(node),track.id+' unexpected hidden mesh');
      hidden.push(node.material.color.getHexString());
      checkCardShader(node.geometry,cards[0].geometry,track.id);
    }
    if (!node.isMesh) return;
    meshes++;
    const [geometry,material,ink] = before.get(node);
    assert.equal(material.color.getHex(),ink,'keep the cached GLB and shared inks intact');
    if (!material.map && node.material.map?.isDataTexture) {
      finishRails++;
      assert.equal(ink,0xfff035);
      assert.equal(geometry.attributes.uv,undefined,'leave shared blocks unpainted');
      assert.equal(node.geometry.attributes.uv.count,geometry.attributes.position.count);
      assert.deepEqual(node.geometry.index.array,geometry.index.array);
      assert.deepEqual(node.geometry.attributes.position.array,geometry.attributes.position.array);
      assert.deepEqual(node.geometry.attributes.normal.array,geometry.attributes.normal.array);
      return;
    }
    if (cardLayers.has(node) && ink === 0xfff9e8) paperCount += geometry.index.count / 6;
    if (track.cardPrint || !cardLayers.has(node)) assert.equal(node.geometry,geometry);
    else {
      checkCardLayout(geometry, node.geometry, track.id);
      const a = geometry.attributes.position, b = node.geometry.attributes.position;
      assert.equal(a.count, b.count);
      assert.deepEqual(node.geometry.index.array, geometry.index.array);
      const vertex = (pos, i) => new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld);
      for (let i = 0; i < a.count; i++) {
        const expected = vertex(a,i);
        const hit = track.cardMoves.findIndex(({from}) =>
          Math.hypot(expected.x*100-from.x, -expected.z*100-from.y) < 62);
        if (hit !== -1) {
          const {from,to} = track.cardMoves[hit];
          expected.x += (to.x-from.x)/100;
          expected.z -= (to.y-from.y)/100;
          shifts[hit].add(ink);
        }
        assert(expected.distanceTo(vertex(b,i)) < .00001,track.id+' card ink detached or wrong vertex moved');
      }
    }
    if (arrows.has(node)) {
      indices += geometry.index.count;
      assert.equal(node.material.color.getHex(),['christmas-garden','sandbox-square'].includes(track.id) ? 0x164ad5 : ink);
    } else assert.equal(node.material,material,'only route arrows and the finish rail may change');
  });
  assert.equal(finishRails,['breakfast','unicorn-bedroom','garage-workshop'].includes(track.id)?1:0);
  assert.equal(meshes,before.size);
  if (!light) checkBorder(copy,track,track.cardPrint ? cards : cardLayers);
  if (track.cardPrint) {
    assert.deepEqual(hidden.sort(),['447251','ff2fad','fff9e8'],'only replace the three classic card inks');
    checkCardPrint(track,cards[0],paperCount,light);
  } else {
    for (const moved of shifts) assert(moved.size >= 3 && moved.has(0xfff9e8),track.id+' paper, drawing and tabs');
    const installed = [...cardLayers].map(n => n.geometry);
    alignClassicCards(copy, track.cardMoves);
    [...cardLayers].forEach((node,i) => assert.equal(node.geometry, installed[i], 'never move a card twice'));
  }
  assert.equal(paperCount, {breakfast:4, 'unicorn-bedroom':8, 'garage-workshop':7,
    'sandbox-square':6, 'forest-picnic':5, 'christmas-garden':8}[track.id]);
  const expectedArrows = {'christmas-garden':7,'sandbox-square':6,'forest-picnic':4}[track.id];
  if (expectedArrows) assert.equal(indices/12,expectedArrows);
}

const decks = {
  'seau-express': [[1.55,1.99,.84,.36]],
  'grand-detour': [[2.05,2.18,.44,.38],[1.08,.60,1.65,.80]],
  'etoile-polaire': [[2.89,1.79,.30,.20]]
};
for (const track of engine.catalog.tracks) {
  const stage = engine.catalog.season.stages.find(t=>t.trackID===track.id);
  const bytes = await asset('models/tracks/'+track.id+'.glb');
  const model = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
  engine.start({track:track.id, seed:42});
  assert.equal(engine.step(0).seasonTrack, undefined);
  const profile = {direction:[1,1,1], outdoor:!!stage};
  if (stage) assert.ok(track.cardPrint?.length,track.id+' missing outdoor print');
  else assert.equal(track.cardPrint,undefined,track.id+' keep indoor artwork');
  for (const light of [false,true]) {
    // Test both generations of the card layout with the baked border.
    const baked = {...track,border:undefined};
    if (stage) checkClassicArt(model,{...baked,cardPrint:undefined},profile,light);
    checkClassicArt(model,baked,profile,light);
  }
  if (!stage) continue;

  engine.start({mode:'special',specialStageID:stage.id,seed:42});
  const circuit = engine.step(0).seasonTrack;
  const {ribbon} = circuit;
  assert.equal(circuit.id, stage.id);
  assert.equal(ribbon.length % 13,0);
  assert.ok(ribbon.every(Number.isFinite));
  assert.equal(engine.step(.25).seasonTrack.ribbon,ribbon,'reuse the cached stage');
  const fallback = new T.Scene();
  courseArt(fallback,model.clone(),track,{...circuit,border:undefined,ribbon:undefined},profile,true);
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

  // Both the banks of the new brush strokes and the remaining flat
  // artwork must clear the same decks and ice as the old ribbon.
  const checkDecks = (x,y) => {
    for (const [cx,cy,w,h] of decks[stage.id]) {
      assert.ok(Math.abs(cx-x)>w/2 || Math.abs(cy-y)>h/2,stage.id+' paint on a hazard');
    }
  };
  const {position} = scene.getObjectByName('Handmade route border').geometry.attributes;
  for (let i=0; i<position.count; i++) checkDecks(position.getX(i)/8,-position.getZ(i)/8);
  const inks = [0,0,0];
  let arrows = 0;
  for (let i=0; i<ribbon.length; i+=13) {
    inks[ribbon[i]]++;
    if (ribbon[i]===2) {
      // The paper centre must clear the crossing line and post bases after
      // the WASM bridge converts to scene units and flips the ground axis.
      const cx=(ribbon[i+1]+ribbon[i+7])*50, cy=-(ribbon[i+3]+ribbon[i+9])*50;
      for (const g of stage.gateGeometry) {
        const x=cx-g.x, y=cy-g.y;
        const outside=Math.max(0,Math.abs(x*g.dy-y*g.dx)-g.width/2);
        assert.ok(Math.hypot(x*g.dx+y*g.dy,outside)>=96-.001,stage.id+' card on crossing');
      }
    }
    for (let j=i+1; j<i+13; j+=3) checkDecks(ribbon[j]/8,-ribbon[j+2]/8);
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
  assert.equal(inks[2],{'seau-express':7,'grand-detour':6,'etoile-polaire':8}[stage.id],'keep every paper card');
  assert.ok(arrows>0 && arrows%2===0);
  // The border has its own mesh. Only the arrows, stencil and two tabs
  // per sheet should remain here, with no overlapping flat strips.
  assert.equal(inks[0],4*inks[2]+arrows);
  assert.equal(inks[1],2*inks[2]);
  console.log(stage.id, geometry.index.count/3,'triangles in one draw,',inks[2],'cards,',arrows/2,'arrows');
}
