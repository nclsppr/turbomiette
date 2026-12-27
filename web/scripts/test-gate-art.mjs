import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';
import {courseArt, loadGateArt} from '../src/course-art.js';
import {lighting} from '../src/light-rig.js';
import {contactInk} from '../src/tire-contact.js';
import {compactPrimitives, simplifyModel} from '../src/studio-models.js';

const asset = path=>readFile(new URL('../public/'+path,import.meta.url));

// Read the studio generator's unfiltered indexed PNG without requiring sharp
// in the web build. Average in linear RGB over one texel at ~26 px wide.
function swatches(png) {
  assert.equal(png.readUInt32BE(0),0x89504e47);
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[24],png[25]],[258,174,8,3]);
  const chunks={},data=[];
  for(let p=8;p<png.length;) {
    const type=png.toString('ascii',p+4,p+8),end=p+8+png.readUInt32BE(p);
    const bytes=png.subarray(p+8,end);
    if(type==='IDAT') data.push(bytes);
    else chunks[type]=bytes;
    p=end+4;
  }
  const rows=inflateSync(Buffer.concat(data));
  const palette=Array.from({length:chunks.PLTE.length/3},(_,i)=>new T.Color(chunks.PLTE.readUIntBE(3*i,3)));
  return (x,y)=>{
    const mean=new T.Color(0);
    for(let v=y-5;v<y+5;v++) {
      assert.equal(rows[v*259],0);
      for(let u=x-5;u<x+5;u++) {
        const index=rows[v*259+1+u];
        assert.equal(chunks.tRNS[index]??255,255,'Translucent paint at '+[u,v]);
        mean.add(palette[index]);
      }
    }
    return mean.multiplyScalar(.01);
  };
}
const luminance=({r,g,b})=>.2126*r+.7152*g+.0722*b;
const contrast=(light,dark)=>(luminance(light)+.05)/(luminance(dark)+.05);
const names=[1,2,3,4].map(n=>'GateApproach-'+n+'.png');
let total=0;
for(const [i,name] of names.entries()) {
  const png=await asset('studio/'+name);
  assert.deepEqual(png,await readFile(new URL('../../Resources/Studio/'+name,import.meta.url)));
  total+=png.length;
  const sample=swatches(png);
  // At 9:1 between opaque rings, at least one contrasts 3:1 with any flat road.
  for(const x of [46,100,154]) for(const [light,dark] of [[18,8],[156,166]]) {
    assert.ok(contrast(sample(x,light),sample(x,dark))>=9,name+' rim at '+[x,dark]);
  }
  for(const x of i===3?[163,210]:[90,147,204]) {
    const tip=sample(x,90);
    assert.equal(tip.getHex(),[0xfff035,0x00dcec,0xff329b,0xfff035][i],name+' gate colour');
    assert.ok(contrast(tip,sample(x-27,87))>=4.5,name+' chevron at '+x);
  }
  if(i===3) for(let y=0;y<5;y++) for(let x=0;x<3;x++) {
    const cell=luminance(sample(65+x*17,52+y*17));
    assert.ok((x+y)%2 ? cell<.05 : cell>.75,'Finish checker at '+[x,y]);
  }
}
assert.ok(total<=21050,'Approach textures exceed the original byte budget');

const engine = await createEngine(await asset('runtime/race.wasm'));
const lettering=[];
globalThis.document={documentElement:{lang:'fr'},createElement:()=>{
  const canvas={layers:[]};
  const context={
    beginPath(){},moveTo(){},lineTo(){},stroke(){},
    roundRect(x,y,w,h){this.rect={x,y,w,h};},
    fill(){canvas.layers.push({...this.rect,paint:this.fillStyle});},
    measureText(label){
      return {actualBoundingBoxAscent:label.length>1?68:84,actualBoundingBoxDescent:2};
    },
    fillText(label,x,y,width){
      lettering.push(label);
      canvas.text={label,x,y,width,paint:this.fillStyle};
    }
  };
  canvas.getContext=()=>context;
  return canvas;
}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' != '+b);
const tracks=[...engine.catalog.tracks,...engine.catalog.season.stages];
let checked=0;
for (const track of tracks) {
  const sources=[];
  const plates=await loadGateArt(track,async name=>{
    sources.push(name);
    return new T.Texture();
  });
  assert.deepEqual(sources,names);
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
  update({racers:[{...one,gates:32},{...two,gates:1.5}]},false);
  assert.deepEqual(active(),[]);
}
assert.equal(checked,36);

// As in scene.load, sample after freezing local transforms but before the
// first scene traversal. Include the rotated outdoor sprints.
for (const track of engine.catalog.tracks) {
  const world=new T.Scene(),model=new T.Group();
  courseArt(world,model,track,track,lighting[track.id],true,[],true);
  const ink=contactInk(model,track.id,world);
  const {x,y,dx,dy,width}=track.gateGeometry[0];
  for (const t of [-.45,0,.45]) {
    const relief=ink((x-t*dy*width)/100,(y+t*dx*width)/100,0);
    assert.ok(relief>=.025 && relief<.030,track.id+' sprint at '+t+' height '+relief);
  }
}
const legacy={gateGeometry:tracks[0].gateGeometry.map(({approach,...gate})=>gate)};
const scene=new T.Scene();
courseArt(scene,new T.Group(),legacy,legacy,{},true,[null]);
assert.ok(scene.getObjectByName('Next crossing 1').material.map.isCanvasTexture);
assert.deepEqual(await loadGateArt({},()=>assert.fail('No geometry')),[]);
courseArt(new T.Scene(),new T.Group(),null,null,{},true)({});

// The former white RGBA texture supplied only its alpha. Keep every
// byte at its texel centre, including the mirrored rows on WebKit.
const shadowAlpha=Uint8Array.from({length:4096},(_,i)=>{
  const r=Math.hypot((i%64-31.5)/32,(Math.floor(i/64)-31.5)/32);
  return 232*Math.max(0,1-r*r)**1.85;
});
const shadowMaps=new Set();
// Count only products on the course artwork, including hidden marks. Check
// every world matrix against a fresh composition without dirtying the cache.
let normalProducts=0, comparisons=0;
function checkTransforms(track,layout,light) {
  const world=new T.Scene(), live=new T.Group(), parts=[], expected=new T.Matrix4();
  world.add(live);
  world.matrixAutoUpdate=false;
  const update=courseArt(world,new T.Group(),track,layout,{direction:[1,1,1]},light);
  assert.ok(live.matrixAutoUpdate);
  const ground=world.getObjectByName('Ground contact');
  assert.equal(ground.count,track.props.length);
  const {alphaMap,opacityNode,opacity}=ground.material;
  assert.ok(opacityNode && alphaMap?.isDataTexture);
  assert.equal(opacity,.76);
  assert.equal(alphaMap.format,T.RedFormat);
  assert.equal(alphaMap.minFilter,T.NearestFilter);
  assert.equal(alphaMap.magFilter,T.LinearFilter);
  assert.deepEqual(alphaMap.image.data,shadowAlpha);
  assert(!shadowMaps.has(alphaMap),'dispose ground masks with their own scenes');
  shadowMaps.add(alphaMap);
  let products=0;
  world.traverse(node=>{
    if (node===world || node===live) return;
    parts.push(node);
    const multiply=node.matrixWorld.multiplyMatrices;
    node.matrixWorld.multiplyMatrices=function(a,b){ products++; return multiply.call(this,a,b); };
  });
  const plates=parts.filter(node=>node.isSprite);
  assert.equal(plates.length,track===layout?0:4);
  function checkWorld(force=false) {
    world.updateMatrixWorld(force);
    for(const node of parts) {
      expected.compose(node.position,node.quaternion,node.scale).premultiply(node.parent.matrixWorld);
      assert.ok(expected.equals(node.matrixWorld),layout.id+' stale pose '+node.name);
    }
  }
  const state={racers:[{playerIndex:0,gates:0}]};
  for (let frame=0;frame<360;frame++) {
    const cockpit=frame>=120 && frame<240;
    state.racers[0].gates=Math.floor(frame/90);
    update(state,cockpit);
    checkWorld();
    for(const [i,plate] of plates.entries()) {
      const board=world.getObjectByName('Cockpit sign '+(i+1));
      assert.equal(board.visible,cockpit);
      assert.equal(plate.visible,!cockpit);
      assert.equal(board.material.map,plate.material.map);
      near(plate.position.y,1.3);
      near(plate.position.z,layout.gateGeometry[i].width/200+.33);
    }
  }
  // Initial render and two camera switches. Keep the legacy fallback
  // separate from the nine layouts in the totals.
  assert.equal(products,parts.length);
  if (track===layout || layout.ribbon) {
    normalProducts+=products;
    comparisons+=360*parts.length;
  }
  world.position.set(3,1,-2);
  world.rotation.y=.35;
  world.updateMatrix();
  checkWorld();
  checkWorld(true);
  assert.equal(products,3*parts.length);
}
for (const track of engine.catalog.tracks) checkTransforms(track,track,true);

// Looking straight down, the arch hides the checkerboard. Sample the actual
// top face in each section, so the finish also reads without its text plate.
const yellow=0xfff035, charcoal=0x323441;
assert.ok(contrast(new T.Color(yellow),new T.Color(charcoal))>=9);
// Use the packed indoor rails, including the tilted bed, the mirrored
// garage and the kitchen's instanced sign bracket. Neither the exporter
// nor a quality change should colour gate 1 or split the finish batch.
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new T.Texture()}));
// Test the seated driver's line of sight against the shipped geometry.
function checkSigns(world,model,layout,update,outdoor,special) {
  const finish=document.documentElement.lang==='en'?'FINISH':'FIN';
  assert.deepEqual(lettering.splice(0),['1','2','3',finish]);
  const crown=special?1.586:outdoor?1.6955:.8455;
  const height=outdoor?.55:.46;
  const plastic=[];
  model.traverseVisible(node=>{
    if (node.isMesh && (node.material.map?.isDataTexture || [0xfff035,0x00dcec,0xff329b,0x323441].includes(node.material.color.getHex()))) plastic.push(node);
  });
  update({racers:[]},true);
  for (const [i,gate] of layout.gateGeometry.entries()) {
    const board=world.getObjectByName('Cockpit sign '+(i+1));
    assert.ok(board?.visible,layout.id+' missing sign '+i);
    assert.equal(board.material.toneMapped,false);
    assert.equal(board.geometry.index.count,72*3);
    const {width,height:h,layers,text}=board.material.map.image;
    assert.deepEqual([width,h],[i<3?160:finish==='FIN'?240:320,128]);
    const at=(x,y)=>layers.findLast(r=>x>=r.x && y>=r.y && x<r.x+r.w && y<r.y+r.h).paint;
    assert.equal(at(width*.08,64),'#101735','no bright mark on the back of the sign');
    assert.equal(at(width/2,3),'#fff9ea');
    assert.equal(text.x,width/2);
    assert.equal(text.y-(i<3?84:68)/2+1,64,'centre the ink, including the descent');
    assert.equal(text.paint,['#fff035','#00dcec','#ff329b','#fff035'][i]);
    assert.ok(contrast(new T.Color(text.paint),new T.Color(at(width/2,64)))>=4.5);
    if (i===3) {
      assert.ok((width-text.width)/2>=42);
      for (let row=0;row<5;row++) for (const x of [21,35]) {
        const y=36+14*row;
        assert.equal(at(x,y),at(width-x,y));
        assert.equal(at(x,y),((x===21)===!!(row%2))?'#fff9ea':'#101735');
      }
    } else {
      for (const x of [27,width-27]) {
        assert.equal(at(x,59),'#fff9ea');
        assert.equal(at(x,64),'#101735');
        assert.ok(Math.abs(text.x-x)>text.width/2+9);
      }
    }
    const group=board.parent, pos=board.getWorldPosition(new T.Vector3());
    near(pos.x,gate.x/100); near(pos.z,-gate.y/100);
    near(pos.y,gate.z/100+crown+.055+height/2);
    const rails=special ? group.children.filter(c=>c.isGroup) : plastic;
    const view=group.localToWorld(new T.Vector3(-3.35,.4,0));
    const ray=new T.Raycaster();
    function aim(y,z=0) {
      const target=group.localToWorld(new T.Vector3(-.04,y,z));
      ray.set(view,target.sub(view).normalize());
    }
    aim(crown-.035,.045);
    assert.ok(ray.intersectObjects(rails,true).length,layout.id+' missing arch control '+i);
    for (const fraction of [-.4,0,.4]) {
      aim(board.position.y+fraction*height,.04);
      const [face]=ray.intersectObject(board,false);
      assert.ok(face && face.uv.x>.5,layout.id+' reversed sign');
      near(face.uv.y,.5+fraction);
      const [arch]=ray.intersectObjects(rails,true);
      assert.ok(!arch || face.distance<arch.distance,layout.id+' obscured sign '+i);
    }
    const back=group.localToWorld(new T.Vector3(1,board.position.y,0));
    ray.set(back,pos.clone().sub(back).normalize());
    near(ray.intersectObject(board,false)[0].uv.x,.08);
  }
  update({racers:[]},false);
  for(let i=1;i<=4;i++) assert.equal(world.getObjectByName('Cockpit sign '+i).visible,false);
}
for (const track of engine.catalog.tracks) {
  const bytes=await asset('models/tracks/'+track.id+'.glb');
  for (const light of [true,false]) {
    const {scene:model}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
    compactPrimitives(await simplifyModel(model,light));
    const rails=[];
    model.traverse(node=>{
      if (node.isMesh && !node.material.map && node.material.color.getHex()===yellow) rails.push(node);
    });
    const budget=()=>rails.map(node=>[node.count,node.geometry.index.count,node.geometry.attributes.position.count]);
    const before=budget();
    const world=new T.Scene();
    document.documentElement.lang=light?'fr':'en';
    lettering.length=0;
    const update=courseArt(world,model,track,track,lighting[track.id],light);
    model.updateMatrixWorld(true);
    world.updateMatrixWorld(true);
    checkSigns(world,model,track,update,lighting[track.id].outdoor,false);
    if (lighting[track.id].outdoor) continue;
    assert.deepEqual(budget(),before);
    const prints=rails.filter(node=>node.material.map);
    assert.equal(prints.length,1,track.id+' one striped rail');
    const map=prints[0].material.map;
    assert.equal(map.colorSpace,T.SRGBColorSpace);
    assert.equal(map.image.data.length,64);
    for (const i of [0,3]) {
      const gate=track.gateGeometry[i];
      for (let section=0;section<24;section++) {
        const t=((section+.5)/12-1)*gate.width/200;
        const top=new T.Vector3(gate.x/100+t*gate.dy,gate.z/100+3,-gate.y/100+t*gate.dx);
        const [hit]=new T.Raycaster(top,new T.Vector3(0,-1,0)).intersectObjects(rails,false);
        assert.ok(hit && Math.abs(hit.point.y-gate.z/100-.845)<.01,track.id+' rail');
        if (i===0) {
          assert.equal(hit.object.material.map,null);
          assert.equal(hit.object.material.color.getHex(),yellow);
        } else {
          assert.equal(hit.object.material.map,map);
          const x=Math.floor(map.transformUv(hit.uv).x*map.image.width);
          const rgb=Buffer.from(map.image.data.buffer).readUIntBE(x*4,3);
          assert.equal(rgb,[1,2].includes(section%4)?charcoal:yellow,track.id+' section '+section);
        }
      }
    }
  }
}

for (const stage of engine.catalog.season.stages) {
  engine.start({mode:'special',specialStageID:stage.id,seed:42});
  const circuit=engine.step(0).seasonTrack;
  const track=engine.catalog.tracks.find(t=>t.id===stage.trackID);
  checkTransforms(track,circuit,false);
  checkTransforms(track,{...circuit,ribbon:undefined},true);
  for (const light of [true,false]) {
    const world=new T.Scene();
    document.documentElement.lang=light?'fr':'en';
    lettering.length=0;
    const model=new T.Group();
    const update=courseArt(world,model,{},circuit,{},light);
    const inkAt=contactInk(model,stage.trackID,world);
    for (const {x,y} of circuit.gateGeometry) {
      const relief=inkAt(x/100,y/100,0);
      assert.ok(relief>.018 && relief<.025,stage.id+' checker height '+relief);
    }
    world.updateMatrixWorld(true);
    checkSigns(world,model,circuit,update,true,true);
    for (const [i,gate] of circuit.gateGeometry.entries()) {
      const crossing=world.getObjectByName('Crossing '+(i+1));
      const mark=crossing.getObjectByName('Next crossing '+(i+1)), meshes=[];
      const board=crossing.getObjectByName('Cockpit sign '+(i+1));
      crossing.traverse(node=>{ if (node.isMesh && node!==mark && node!==board) meshes.push(node); });
      assert.equal(meshes.length,1,'one baked arch per gate');
      const [mesh]=meshes;
      assert.ok(light ? mesh.material.isMeshPhongMaterial : mesh.material.isMeshStandardMaterial);
      assert.equal(mesh.geometry.index.count,1440*3);
      assert.ok(mesh.geometry.index.count+board.geometry.index.count<=1680*3,'original triangle budget');
      if (i!==0 && i!==3) continue;
      const radius=gate.width/200+.064;
      for (let section=0;section<24;section++) {
        const z=radius*((section+.5)/12-1);
        const ray=new T.Raycaster(crossing.localToWorld(new T.Vector3(0,3,z)),new T.Vector3(0,-1,0));
        const [hit]=ray.intersectObject(mesh);
        assert.ok(hit?.point.y>1.2,'unbroken arch');
        const dark=i===3 && [1,2].includes(section%4);
        for (const vertex of [hit.face.a,hit.face.b,hit.face.c]) {
          const color=new T.Color().fromBufferAttribute(mesh.geometry.attributes.color,vertex);
          assert.equal(color.getHex(),dark?charcoal:yellow,stage.id+' section '+section);
        }
      }
    }
  }
}
console.log(comparisons,'course poses checked with',normalProducts,'world matrix products');
console.log(checked,'gate approaches, nine layouts, cockpit, duel, striped finishes and cached engine OK');
