import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';
import {courseArt} from '../src/course-art.js';
import {installRouteBorder} from '../src/route-border.js';

const asset = path => readFile(new URL('../public/'+path,import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages', loadTexture:async()=>new T.Texture()}));
const context = {beginPath(){}, moveTo(){}, lineTo(){}, roundRect(){}, fill(){}, stroke(){}, measureText(){return {actualBoundingBoxAscent:80, actualBoundingBoxDescent:0};}, fillText(){}};
globalThis.document = {documentElement:{lang:'fr'}, createElement:()=>({getContext:()=>context})};
const styles = {
  breakfast:'straw', 'unicorn-bedroom':'yarn', 'garage-workshop':'chalk',
  'sandbox-square':'sand', 'forest-picnic':'earth', 'christmas-garden':'snow'
};
const borderName = 'Handmade route border';
const stride = 13; // piece, start, end and two left vectors from tm_route_border

// Match the actual installed sections to the Swift cuts. Inspecting indices
// also catches a strip stretched across a deliberate gap between two pieces.
function checkMesh(mesh, circuit, low) {
  const {style,segments,profile:{rows}} = circuit.border;
  const {geometry, material} = mesh;
  const {position, normal, color, uv} = geometry.attributes;
  assert.ok(mesh.visible && mesh.receiveShadow && !mesh.castShadow && !mesh.matrixAutoUpdate);
  mesh.updateWorldMatrix(true,false);
  assert.ok(low ? material.isMeshPhongMaterial : material.isMeshStandardMaterial);
  assert.ok(material.vertexColors && material.map.isDataTexture && material.map.generateMipmaps);
  assert.equal(geometry.groups.length,0);
  assert.equal(segments.length%stride,0);
  assert.ok(segments.length/stride>circuit.route.length);
  const perSegment = (rows.length-1)*6;
  assert.equal(geometry.index.count,perSegment*segments.length/stride);
  assert.ok(geometry.index.count<20000*3, circuit.id+' border triangle budget');
  for (const a of [position,normal,color,uv]) {
    assert.equal(a.count,position.count);
    assert.ok(a.array.every(Number.isFinite));
  }
  const round = style==='straw' || style==='yarn';
  const furrow = !round && style!=='chalk';
  const vector = i=>new T.Vector3().fromArray(segments,i);
  const face = new T.Triangle(), up = new T.Vector3();
  let start=0, bends=0;
  for (let i=0; i<segments.length; i+=stride) {
    const piece = segments[i];
    if (i && piece===segments[i-stride]) {
      assert.notEqual(style,'straw','each straw has straight sides and two open ends');
      if (piece<1000) { // Exclude the drawings near the start.
        const incoming=vector(i+1).sub(vector(i+1-stride)), outgoing=vector(i+4).sub(vector(i+1));
        incoming.y=outgoing.y=0;
        const angle=incoming.angleTo(outgoing);
        assert.ok(angle<Math.PI/8,circuit.id+' angular join at segment '+i/stride);
        if (angle>.01) bends++;
      }
    } else if (i) start+=rows.length;
    const first = i/stride*perSegment;
    for (let j=first; j<first+perSegment; j+=3) {
      const a=geometry.index.getX(j), b=geometry.index.getX(j+1), c=geometry.index.getX(j+2);
      assert.ok(Math.min(a,b,c)>=start && Math.max(a,b,c)<start+2*rows.length,circuit.id+' bridge across a gap');
      // Smoothed normals can hide an inverted triangle on a tight inside bank.
      face.setFromAttributeAndIndices(position,a,b,c).getNormal(up);
      assert.ok(round ? up.lengthSq()>.99 : up.y>0, circuit.id+' folded segment '+i/stride);
    }
    for (const end of [0,1]) {
      const center=vector(i+1+3*end), left=vector(i+7+3*end);
      for (const [j,row] of rows.entries()) {
        const k=start+end*rows.length+j;
        const delta = new T.Vector3().fromBufferAttribute(position,k).applyMatrix4(mesh.matrixWorld)
          .sub(center).addScaledVector(left,-row.x);
        // The loose material along the lip can vary in height from cut to cut.
        const tolerance=furrow && row.y>0 ? .5*row.y : .00001;
        assert.ok(Math.hypot(delta.x,delta.z)<.00001 && Math.abs(delta.y-row.y)<tolerance,circuit.id+' detached section');
        assert.equal(new T.Color().fromBufferAttribute(color,k).getHex(),piece%2 ? row.alternateColor : row.color);
      }
    }
    start+=rows.length;
  }
  assert.equal(position.count,start+rows.length);
  if (furrow) {
    // A fingertip leaves a hollow bed between two displaced banks.
    assert.ok(rows.some(r=>Math.abs(r.x)<.4 && r.y<0),circuit.id+' missing trough');
    for (const sign of [-1,1]) assert.ok(rows.some(r=>r.x*sign>.5 && r.y>0),circuit.id+' missing bank');
  }
  if (style!=='straw') assert.ok(bends>circuit.route.length,circuit.id+' must turn gradually');
  if (!low) console.log(circuit.id,style,geometry.index.count/3,'border triangles in one draw');
}

function checkLayout(model, track, circuit, profile) {
  const {border}=circuit;
  assert.equal(border?.style,styles[track.id]);
  if (track!==circuit) assert.notDeepEqual(border.segments,track.border.segments,'use the special route');
  for (const low of [false,true]) {
    const copy=model.clone(), scene=new T.Scene();
    courseArt(scene,copy,track,circuit,profile,low);
    const borders=scene.children.filter(n=>n.name===borderName);
    assert.equal(borders.length,1,circuit.id+' draw one border');
    checkMesh(borders[0],circuit,low);
    if (track!==circuit) continue;
    // The packed garage shares a single yellow ink between its arrows
    // and the old side strips. Other tracks keep the separate arrow mesh.
    const garage=border.style==='chalk';
    let hidden=0;
    copy.traverse(zone=>{
      if (!/^Zone[ _]RouteGuide[ _]/.test(zone.name)) return;
      zone.traverse(node=>{
        if (!node.isMesh || node.visible) return;
        hidden++;
        assert.equal(node.material.side,T.DoubleSide);
        if (!garage) assert.ok(![0xfff9e8,0x164ad5].includes(node.material.color.getHex()));
      });
    });
    assert.equal(hidden,2,track.id+' retire both packed strips');
    if (garage) {
      const arrows=scene.getObjectByName('Garage arrows');
      assert.ok(arrows?.visible && arrows.geometry.index.count>0);
      assert.equal(arrows.geometry.index.count,border.arrows.length/13*6);
    }
  }
}

for (const track of engine.catalog.tracks) {
  const stage=engine.catalog.season.stages.find(s=>s.trackID===track.id);
  const profile={direction:[1,1,1],outdoor:!!stage};
  const bytes=await asset('models/tracks/'+track.id+'.glb');
  const {scene:model}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const play={track:track.id, seed:42};
  engine.start({...play,mode:'freeLaps'});
  assert.equal(track.border,undefined,'no route build in free laps');
  engine.start(play);
  engine.step(0);
  checkLayout(model,track,track,profile);
  const {border}=track;
  const broken={...border,segments:border.segments.slice(1)};
  const scene=new T.Scene(), copy=model.clone();
  assert.equal(installRouteBorder(scene,copy,broken,false),false);
  assert.equal(scene.children.length,0);
  copy.traverse(node=>assert.ok(node.visible,'invalid cuts must keep the original tape'));
  engine.start({...play,mode:'freeLaps'});
  courseArt(scene,copy,track,track,profile,true,[],false,true);
  assert.equal(scene.getObjectByName(borderName),undefined,'no cached border in free laps');
  assert.equal(scene.getObjectByName('Garage arrows'),undefined);
  if (stage) {
    engine.start({...play,mode:'special',specialStageID:stage.id});
    const circuit=engine.step(0).seasonTrack;
    checkLayout(model,track,circuit,profile);
    assert.equal(engine.step(.25).seasonTrack.border,circuit.border);
  }
  engine.start(play);
  assert.equal(track.border,border,'reuse classic artwork after changing mode');
}
