// Exercise the shipped Meshopt data, including quantized positions and node
// transforms. Millimetres in the layout, Z up, origin on the play surface.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3, Matrix4, Raycaster, SRGBColorSpace, Texture, Triangle, Vector3} from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {installStudio} from '../src/studio-art.js';
import {simplifyModel} from '../src/studio-models.js';
import {createEngine} from '../src/engine.js';

const asset = path => readFile(new URL('../public/'+path,import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new Texture()}));

async function unpack(name, maxBatches, maxTriangles=Infinity, clearance, inspect) {
  const data = await asset('studio/'+name+'.glb');
  const {scene} = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  scene.updateMatrixWorld();
  const points=[];
  let batches=0,triangles=0;
  scene.traverse(mesh=>{
    if (!mesh.isMesh) return;
    batches++;
    triangles+=mesh.geometry.index.count/3;
    const a=mesh.geometry.attributes.position;
    if(clearance) {
      const tri=new Triangle(), index=mesh.geometry.index;
      for(let i=0;i<index.count;i+=3) {
        tri.setFromAttributeAndIndices(a,index.getX(i),index.getX(i+1),index.getX(i+2));
        tri.a.applyMatrix4(mesh.matrixWorld);
        tri.b.applyMatrix4(mesh.matrixWorld);
        tri.c.applyMatrix4(mesh.matrixWorld);
        assert(!clearance.intersectsTriangle(tri),name+' blocks the tunnel');
      }
    }
    for(let i=0;i<a.count;i++) {
      const v=new Vector3().fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);
      points.push({x:v.x*1000,y:-v.z*1000,z:v.y*1000});
    }
  });
  assert(batches>0 && batches<=maxBatches,name+' material budget');
  assert(triangles<=maxTriangles,name+' triangle budget');
  inspect?.(scene,points);
  return points;
}

// The felt toys must stay inside the parcel silhouette, including the
// previous bow height. Probe the compressed mesh from the front of each face
// so a flat sticker, hidden eyes or a detached hat fails the same test.
for (const [name,w,d,top,scale,budget] of [
  ['ribbon',170,125,268.63,.90,13150],
  ['square',105,110,172.34,.64,13780]
]) {
  const fox=name==='ribbon', lid=2*w*.61;
  await unpack(name,3,budget,undefined,(scene,points)=>{
    assert(points.every(p=>Math.abs(p.x)<=w+2.4 && Math.abs(p.y)<=d+2.4 &&
      p.z>=-.01 && p.z<=top),name+' parcel bounds');
    const center=new Vector3(-w*.61,lid+scale*(fox?39:38),d*.57+scale).multiplyScalar(.001);
    const up=new Vector3(0,Math.cos(.42),-Math.sin(.42));
    const front=new Vector3(0,Math.sin(.42),Math.cos(.42));
    function probe(x,y,depth,finish) {
      const target=center.clone().addScaledVector(up,y*scale/1000);
      target.x+=x*scale/1000;
      const origin=target.clone().addScaledVector(front,.10);
      const [hit]=new Raycaster(origin,front.clone().negate()).intersectObject(scene);
      const label=name+' face '+x+','+y;
      assert(hit && Math.abs((.10-hit.distance)*1000/scale-depth)<.7,label);
      assert.equal(hit.object.material.name,finish,label);
    }
    for(const side of [-1,1])probe(side*8,1,fox?18.2:19.7,'Enamel');
    if(fox) {
      probe(0,-4,21,'Enamel');
      for(const side of [-1,1])probe(side*17,20,4,'Soft');
    } else {
      probe(0,-4.6,22.8,'Soft');
      probe(-14,24,6.6,'Soft');
    }
  });
}

// The garage artwork uses negative Z for depth. A reversed yaw used to
// push alternate blocks up to 31 mm past the 310 mm spare wheel.
function checkTread(scene,tire) {
  const coreToWorld=1/100, radius=tire.width*coreToWorld/2;
  const center=new Vector3(tire.x*coreToWorld,.09*8,-tire.y*coreToWorld);
  const origin=new Vector3(), vertex=new Vector3(), matrix=new Matrix4();
  const slots=new Set();
  scene.traverse(node=>{
    if(!node.isInstancedMesh)return;
    const {geometry}=node;
    geometry.computeBoundingBox();
    for (let i=0;i<node.count;i++) {
      node.getMatrixAt(i,matrix);
      matrix.premultiply(node.matrixWorld);
      geometry.boundingBox.getCenter(origin).applyMatrix4(matrix).sub(center);
      if(Math.abs(origin.y)>.002 || Math.abs(origin.length()-radius-.004)>.002)continue;
      const angle=Math.atan2(origin.z,-origin.x);
      const step=Math.round(40*angle/(2*Math.PI));
      assert(Math.abs(angle-step*Math.PI/20)<.001,'tread spacing');
      const slot=(step+40)%40;
      assert(!slots.has(slot),'duplicate block');
      slots.add(slot);
      for(let corner=0;corner<8;corner++) {
        const {min,max}=geometry.boundingBox;
        vertex.set((corner&1?max:min).x,(corner&2?max:min).y,(corner&4?max:min).z);
        vertex.applyMatrix4(matrix).sub(center);
        const r=Math.hypot(vertex.x,vertex.z);
        assert(r>=radius-.003*8 && r<=radius+.005*8,'block '+slot+' leaves the tyre');
      }
    }
  });
  assert.equal(slots.size,40,'complete spare tyre');
}

// Follow the orange 10 mm lead from the reel to the far side of the bridge.
// The GLB batches the cylinders in arbitrary order, with local Y along each one.
function checkCable(scene,reel) {
  const rods=[], matrix=new Matrix4();
  scene.traverse(node=>{
    if (!node.isMesh || node.material.color.getHex()!==0xff791a) return;
    const g=node.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const box=g.boundingBox;
    for (let i=0;i<(node.isInstancedMesh?node.count:1);i++) {
      if (node.isInstancedMesh) {
        node.getMatrixAt(i,matrix);
        matrix.premultiply(node.matrixWorld);
      } else matrix.copy(node.matrixWorld);
      const size=box.getSize(new Vector3()).multiply(new Vector3().setFromMatrixScale(matrix)).multiplyScalar(125);
      if (Math.abs(size.x-10)>.1 || Math.abs(size.z-10)>.1) continue;
      const ends=[box.min.y,box.max.y].map(y=>
        box.getCenter(new Vector3()).setY(y).applyMatrix4(matrix).multiplyScalar(125));
      assert(ends.every(p=>Math.abs(p.y-5)<.2),'cable rests on resin');
      rods.push(ends);
    }
  });
  assert.equal(rods.length,5,'keep five cable sections');
  const bridge=new Vector3(795,5,-1765), across=new Vector3(550,0,-370).normalize();
  let tip=new Vector3(reel.x*1.25,5,-reel.y*1.25);
  while (rods.length) {
    if (rods.length===1) {
      assert(tip.distanceTo(bridge.clone().addScaledVector(across,-200))<.25,'bend before the near rail');
    }
    const matches=rods.filter(pair=>pair.some(p=>p.distanceTo(tip)<.25));
    assert.equal(matches.length,1,'one continuous cable at '+tip.toArray());
    const [pair]=matches;
    tip=pair[0].distanceTo(tip)<.25 ? pair[1] : pair[0];
    rods.splice(rods.indexOf(pair),1);
  }
  assert(tip.distanceTo(bridge.clone().addScaledVector(across,380))<.25,'far cable end unchanged');
}

// Sample the actual exported floor, not an idealised plane. One room
// is rotated through π and the other extends 2 cm beyond the play area.
for (const [id,name,border] of [['garage-workshop','resin',0],['unicorn-bedroom','parquet',.16]]) {
  const data=await asset('models/tracks/'+id+'.glb');
  const track=engine.catalog.tracks.find(t=>t.id===id);
  for (const light of [false,true]) {
    const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
    await simplifyModel(scene,light);
    scene.updateMatrixWorld(true);
    if (id==='garage-workshop') {
      checkTread(scene,track.props.find(p=>p.id==='spare-tire'));
      checkCable(scene,track.props.find(p=>p.kind==='cableReel'));
    }
    const original=new Map(), originalUV=new Map(), released=[];
    scene.traverse(n=>{
      if (!n.isMesh) return;
      original.set(n,n.material);
      originalUV.set(n,n.geometry.attributes.uv);
    });
    let missing=true;
    const textures={loadAsync:async path=>{
      if (missing && path.endsWith('-normal.jpg')) throw Error('404');
      const t=new Texture();
      t.name=path.split('/').pop();
      t.addEventListener('dispose',()=>released.push(t.name));
      return t;
    }};
    if (name==='parquet') {
      // Keep the floor details within the plinth on the open right side.
      // Check each copy, including those batched with shorter in-room rows.
      const bounds=new Box3(), transform=new Matrix4();
      for (const mesh of original.keys()) {
        for(let i=0;i<mesh.count;i++) {
          if (mesh.isInstancedMesh) {
            mesh.getMatrixAt(i,transform);
            transform.premultiply(mesh.matrixWorld);
          } else transform.copy(mesh.matrixWorld);
          bounds.copy(mesh.geometry.boundingBox).applyMatrix4(transform);
          if (bounds.min.y<.2) assert(bounds.max.x<=track.size.x/100+border+.01,
            mesh.name+' protrudes past the open side of the bedroom');
        }
      }
    }
    const install=()=>installStudio(scene,'tracks/'+id,track,{loadAsync:async()=>null},
      textures,'https://example.invalid/game/');
    await install();
    assert.deepEqual(released.sort(),[name+'-color.jpg',name+'-roughness.jpg']);
    for(const [n,m] of original) assert.equal(n.material,m,'partial set keeps the original floor');
    missing=false;
    await install();
    const changed=[...original.keys()].filter(n=>original.get(n)!==n.material);
    assert.equal(changed.length,1,id+' changes only the floor material');
    // These GLBs share a single rounded box across many pieces of furniture.
    for (const [mesh,uv] of originalUV) {
      if (mesh!==changed[0]) assert(mesh.geometry.attributes.uv===uv,id+' changed UVs of '+mesh.name);
    }
    const [{material}]=changed;
    const maps=[material.map,material.normalMap,material.roughnessMap];
    assert.deepEqual(maps.map(t=>t.name),['color','normal','roughness'].map(s=>name+'-'+s+'.jpg'));
    assert.equal(material.map.colorSpace,SRGBColorSpace);
    for(const t of maps) t.updateMatrix();
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
    for (let i=0;i<17;i++) for (let j=0;j<17;j++) {
      const u=.04+.92*i/16, v=.04+.92*j/16;
      ray.ray.origin.set(u*(track.size.x/100+2*border)-border,1,border-(1-v)*(track.size.y/100+2*border));
      const [hit]=ray.intersectObject(changed[0],false);
      assert(hit?.uv,id+' continuous floor');
      for (const t of maps) {
        const q=t.transformUv(hit.uv.clone());
        assert(Math.abs(q.x-u)<.00005 && Math.abs(q.y-v)<.00005,t.name+' registration');
      }
    }
  }
}

const kitchen=await unpack('kitchen-furniture',3,23380);
const breakfast=engine.catalog.tracks.find(t=>t.id==='breakfast');
const table=breakfast.size;
const mm=1000/800;
// Probe the shipped boards one millimetre either side of each edge.
// The marks stand above the 4.8 mm deck and the tape lies below it.
{
  const data=await asset('models/tracks/breakfast.glb');
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  scene.updateMatrixWorld();
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.1);
  function raised(x,y) {
    ray.ray.origin.set(x/125,.1,-y/125);
    return ray.intersectObject(scene,true)[0]?.point.y*125>4.7;
  }
  for(const y of [210,890]) for(const side of [-1,1]) {
    assert(raised(1410,y+59*side) && !raised(1410,y+61*side),'120 mm deck at '+y);
    assert(raised(1420+149*side,y+30) && !raised(1420+151*side,y+30),'300 mm length at '+y);
  }
  for(const prop of breakfast.props.filter(p=>p.kind==='cereal')) {
    assert(raised(prop.x*mm-6,prop.y*mm) && raised(prop.x*mm+6,prop.y*mm),
      prop.id+' ring aligned with collision shape');
  }
}
assert(kitchen.every(p=>p.x<0 || p.y<0 || p.x>table.x*mm || p.y>table.y*mm),
  'furniture must stay outside the tabletop');
// Six crests, at the actual upright centres of the stock kitchen GLB.
// The cutaway camera looks north with a 15° tilt. Even the two raised
// crests nearest the camera must project entirely below the near edge.
for(const [x,y] of [[560,-571],[1830,-571],[560,1671],[1830,1671],[-581,550],[2981,550]]) {
  const crest=kitchen.filter(p=>Math.hypot(p.x-x,p.y-y)<235 && p.z>100);
  assert(crest.length>20 && Math.max(...crest.map(p=>p.z))<160,'chair crest at '+[x,y]);
}
assert(kitchen.filter(p=>p.y<0).every(p=>p.y+p.z*Math.tan(Math.PI/12)<-100));
assert(kitchen.some(p=>Math.abs(p.x-250)<525 && p.z>1300 && p.y>3068 && p.y<3085),
  'garden stays behind the crossbars and in front of the glass');

// Authored geometry after Meshopt decoding, in KitchenLayout millimetres.
// A detail is present only if its relief reaches the expected front plane.
const portrait=kitchen.filter(p=>p.x<-700 && p.z>175 && p.z<500);
assert(portrait.length>0 && portrait.every(p=>p.x>=-1036 && p.x<-710 &&
  p.z>220 && p.z<510 && p.y>=2503.9 && p.y<=2553.1),'portrait must fit below the note on the door');
assert(portrait.some(p=>p.y>=2550) && portrait.some(p=>p.y<2520 && p.x<-900) &&
  portrait.some(p=>p.y<2505 && p.x>-820) && portrait.some(p=>p.y<2509 && p.z<300),
  'magnet backing, glasses, muzzle and shared heart');
const toaster=kitchen.filter(p=>p.x>1850 && p.x<2290 && p.y>2540 && p.y<2780 && p.z>148);
assert(toaster.length>0 && toaster.every(p=>p.x>=1930 && p.x<2262 &&
  p.y>2560 && p.y<2755 && p.z>=149.9 && p.z<425),'clearance at hob, recipe book and bread bin');
for(const side of [-1,1]) {
  assert(toaster.some(p=>Math.abs(p.x-2070-side*94)<16 && Math.abs(p.z-150)<.1),
    'each rail must meet the counter');
  assert(toaster.some(p=>Math.abs(p.y-2665-side*30)<12 && p.z>384+side*15),
    'both slices must clear the lid');
}
const bird=kitchen.filter(p=>Math.abs(p.x)<145 && p.z>700 && p.z<900 && p.y<3067);
assert(bird.length>0 && bird.every(p=>p.y>2910 && p.y<3055),'bird must stay in front of the window');
assert(bird.some(p=>p.z>875) && bird.some(p=>p.y<2920) && bird.some(p=>p.x<-105),
  'crest, beak and tail');
for (const side of [-1,1]) {
  assert(bird.some(p=>Math.abs(p.x-8-side*22)<13 && p.y>=2991 && p.y<=3020 && Math.abs(p.z-701.5)<.1),
    'both feet must rest on the sill');
}

// Read the relief on the actual compressed triangles. Probe from the
// outside so a flipped face or decoration buried in the pat fails here.
function breakfastRelief(scene) {
  for(const prop of breakfast.props.filter(p=>p.kind==='sugar' || p.kind==='butter')) {
    const c=Math.cos(prop.rotation), s=Math.sin(prop.rotation);
    function world(x,y,z) {
      const dx=x*prop.width, dy=y*prop.depth;
      return new Vector3((prop.x+c*dx-s*dy)*mm,.625+z*prop.width*mm,
        -(prop.y+s*dx+c*dy)*mm).multiplyScalar(.001);
    }
    function relief(x,y,z,axis,min,max,label) {
      const start=world(x,y,z), end=world(...[x,y,z].map((value,i)=>i===axis?0:value));
      const line=end.sub(start), unit=line.length();
      const [hit]=new Raycaster(start,line.normalize(),0,unit).intersectObject(scene);
      assert(hit,prop.id+' missing '+label);
      const depth=1-hit.distance/unit;
      assert(depth>=min && depth<=max,prop.id+' '+label+' at '+depth);
    }
    if(prop.kind==='butter') {
      // The highest knife mark on the pat reaches .2855. The panel faces
      // the folded end, where the heart must sit proud of the gold seal.
      relief(.243,-.026,1,2,.309,.313,'chalet roof');
      relief(.158,.17,1,2,.298,.303,'sun');
      relief(1,0,.164,0,.424,.428,'seal');
      for(const sign of [-1,1]) for(const x of [.15,.231,.312]) {
        relief(x,sign,.166,1,.369,.375,'daisy');
      }
    } else {
      // Icing must project beyond the sugar (.455) within the footprint
      // (.50). The second cube has a chocolate wink in place of a pupil.
      for(const sign of [-1,1]) {
        relief(sign*.257,-1,.385,1,.465,.49,'cheek');
        relief(sign*.181,-1,sign>0 && prop.id==='sugar-two' ? .483 : .497,1,.464,.49,'eye');
      }
      relief(0,-1,.337,1,.467,.49,'smile');
    }
  }
}

// WorldArt places the oak at -0.5 mm. The feet extend 0.05 mm into it.
const details=await unpack('breakfast-details',3,23890,undefined,breakfastRelief);
const oak=-.5, tolerance=.1;
assert(details.every(p=>p.z>=oak-tolerance),'breakfast props must not sink through the oak');
const contacts=details.filter(p=>p.z<=oak+tolerance);
for(const prop of breakfast.props) {
  if(prop.kind==='napkin') continue;
  // Undo the prop rotation and measure in fractions of its width and depth.
  const c=Math.cos(prop.rotation), s=Math.sin(prop.rotation);
  function local(p) {
    const dx=p.x/mm-prop.x, dy=p.y/mm-prop.y;
    return {x:(c*dx+s*dy)/prop.width,y:(c*dy-s*dx)/prop.depth};
  }
  if(prop.kind==='cup') {
    // Restore WorldArt's offset bowl. Its rolled lip goes from radius .321
    // to .349 at heights .642 to .635. Check contact inside the porcelain.
    const angle=prop.id==='tea-cup' ? -2.6 : 1.18;
    const nx=Math.cos(angle), ny=Math.sin(angle);
    const rim=details.filter(p=>p.z>79 && Math.hypot(p.x-prop.x*mm,p.y-prop.y*mm)<100).map(p=>{
      const {x,y}=local(p);
      assert(Math.hypot(x,y)<.5,prop.id+' decoration leaves the collision ellipse');
      return {side:-ny*(x+.07)+nx*y,depth:nx*(x+.07)+ny*y-.31,
              radius:Math.hypot(x+.07,y),height:(p.z-.625)/(prop.width*mm)};
    });
    for(const sign of [-1,1]) {
      const half=rim.filter(p=>p.side*sign>0);
      assert(half.some(p=>p.height>(prop.id==='tea-cup' ? .995 : .91)),prop.id+' missing ear');
      assert(half.some(p=>Math.abs(p.side*sign-.062)<.014 && Math.abs(p.height-.788)<.019 && p.depth>.048),
        prop.id+' missing chocolate eye');
      assert(half.some(p=>Math.abs(sign*p.side-.08)<.03 && p.depth>0 &&
        p.radius>.321 && p.radius<.349 && p.height>.61 && p.height<.635),prop.id+' detached paw');
    }
    assert(rim.some(p=>p.depth<-.063 && Math.abs(p.side)<.035 && Math.abs(p.height-.781)<.035),
      prop.id+' missing initial on the back');
  }
  if(prop.kind==='sugar') {
    const grains=contacts.map(local).filter(({x,y})=>Math.hypot(x,y)>.52 && Math.hypot(x,y)<.72);
    for(let i=0;i<6;i++) {
      assert(grains.some(({x,y})=>Math.cos(Math.atan2(y,x)-2.4*i)>.995),
        prop.id+' crystal '+i+' must touch the oak');
    }
    assert(details.some(p=>Math.hypot(p.x/mm-prop.x,p.y/mm-prop.y)<prop.width*.08 &&
      (p.z-.625)/(mm*prop.width)>.91),prop.id+' piped heart');
  }
  const feet=contacts.map(local).filter(p=>Math.abs(p.x)<.5 && Math.abs(p.y)<.5);
  if(prop.kind==='spoon') {
    assert(feet.some(p=>p.x<-.2) && feet.some(p=>p.x>.35),'spoon bowl and handle meet the oak');
  } else {
    const center=prop.kind==='cup' ? -.07 : 0;
    for(const side of [-1,1]) {
      assert(feet.some(p=>side*(p.x-center)>.2) && feet.some(p=>side*p.y>.2),
        prop.id+' rests on the oak on all four sides');
    }
  }
}

// Audit the real supports, including instances split between tiles in the
// packed track. The new sleeves have to sit on the same 20 mm uprights.
const bedroom=engine.catalog.tracks.find(t=>t.id==='unicorn-bedroom');
// The wall facing the starting grid is visible only in the driver's view.
// Probe the static relief independently of the three suspended decorations.
await unpack('bedroom-walls',4,23791,undefined,scene=>{
  const wall=scene.getObjectByName('Body');
  const ray=new Raycaster(), east=new Vector3(1,0,0);
  function layer(s,h) {
    ray.set(new Vector3(3150,h,s-3800).multiplyScalar(.001),east);
    const hit=ray.intersectObject(wall,true)[0];
    return hit ? 250-1000*hit.distance : 0;
  }
  const near=(s,h,d)=>Math.abs(layer(s,h)-d)<.16;
  for (let i=0;i<6;i++) {
    assert(near(1650,1176-39*i,6),'paper arch strip '+i);
  }
  assert(near(928,487,25) && near(2372,487,25),'two raised clouds over the ends');
  assert(near(1810,730,10) && near(1880,603,14),'both folds of the paper plane');
  const door=(x,y,d)=>near(3070+x,1490+y,d);
  assert(door(34,22,42) && door(26,28,44),'Pampy’s nose and highlight');
  assert(door(34,110,40) && door(34,146,32),'cream brim above the cap');
  assert(door(-31,-45,54) && door(99,-91,54),'both paws rest on the moon');
  assert(door(0,-121,46) && layer(3086,1332)>54,'raised heart on the crescent');
  for (const [x,y] of [[-96,284],[72,411],[-58,559]]) {
    assert(near(3070+x,y,18),'paw print at '+y);
  }
  assert(layer(3360,990)===0,'leave the stock doorknob clear');
});
console.log('Bedroom cockpit wall: rainbow, letter, sleeping Pampy and three paw prints passed.');

// Check whole decoded triangles. A ribbon spanning the tunnel could pass
// a vertex-only check with both endpoints on the walls. Use metres, Y up.
const [left,right]=['left','right'].map(side=>bedroom.props.find(p=>p.id==='dollhouse-'+side+'-rooms'));
const cx=(left.x+right.x)*mm/2, cy=left.y*mm;
const clearance=new Box3(
  new Vector3((left.x+left.width/2)*mm,0,-cy-205).multiplyScalar(.001),
  new Vector3((right.x-right.width/2)*mm,180,-cy+205).multiplyScalar(.001)
).expandByScalar(-.0001); // 0.1 mm tolerance for Meshopt
// BedroomArt places the glass at 30.124 and the front of the crossbars
// at 30.03 world units, with 125 mm per unit. Test the decoded mesh so
// coincident paper layers and unsupported pieces also fail after packing.
function checkMorningTrain(scene,points) {
  const ray=new Raycaster(), front=new Vector3(0,0,-1);
  function north(x,z) {
    ray.set(new Vector3(x,z,-3500).multiplyScalar(.001),front);
    const hit=ray.intersectObject(scene,true)[0];
    assert(hit,'missing relief at '+[x,z]);
    return 3500+hit.distance*1000;
  }
  const pane=points.filter(p=>p.y>3500 && p.x>2200 && p.z>900);
  assert(pane.length && pane.every(p=>Math.abs(p.x-2687.5)<441 && p.y>3753.75 &&
    p.y<3761.6 && p.z>984 && p.z<2065),'panorama between the sky and the frame');
  const layer=(x,z)=>3761-north(2687.5+x,985+z);
  for(const x of [-354,-264,-171,-81,43,133,241,328]) {
    assert(layer(x,188)>6.2 && layer(x+17,188)<5.9,'wheel hub at '+x);
    assert(layer(x,158)>4.7 && layer(x,117)<4.5,'rail at '+x);
  }
  for(let arch=0;arch<6;arch++) {
    const x=144*(arch-2.5);
    assert(layer(x,12)<3.6 && layer(x,132)>4.2,'open viaduct arch '+arch);
  }
  assert(layer(207,850)>3 && layer(-139,790)>1.9,'balloon heart and sun face');
  const shelf=points.filter(p=>p.y>3500 && p.x<1000 && p.z>900);
  const board=11.67*125;
  assert(shelf.length && shelf.every(p=>p.z>board-.1 && p.y<3800),'bookshelf limits');
  for(const x of [332.25,590.25,600,728,830,920]) {
    assert(shelf.some(p=>Math.abs(p.x-x)<19 && Math.abs(p.z-board)<.1),'shelf contact at '+x);
  }
  for(let i=0;i<7;i++) {
    const x=(2.85+i*.28)*125;
    ray.set(new Vector3(x,1500,-3730).multiplyScalar(.001),new Vector3(0,-1,0));
    const top=ray.intersectObject(scene,true)[0]?.point.y*1000;
    assert(Math.abs(top-board-9)<.1,'continuous support for volume '+i);
    assert(north(x,board+19)<3681,'gold stripe in front of book '+i);
  }
  assert(north(664,1495)<3667 && north(875,1537.5)<3702,'tunnel and clock pin');
}
const baseRoom=await asset('models/tracks/unicorn-bedroom.glb');
const {scene:room}=await loader.parseAsync(baseRoom.buffer.slice(
  baseRoom.byteOffset,baseRoom.byteOffset+baseRoom.byteLength),'');
room.updateMatrixWorld(true);
// Compare the embossed edges against the actual baked book boxes. Their
// scaled axes are orthogonal even on the two tilted volumes. Sampling both
// ends catches the wedge of cover that used to cut across the page block.
function checkBindings(studio,base) {
  const piles=bedroom.props.filter(p=>p.kind==='bookStack');
  assert.equal(piles.length,2);
  const ray=new Raycaster();
  for(const pile of piles)for(const layer of [0,1,2]) {
    const angle=(layer-1)*.11, w=pile.width*mm, d=pile.depth*mm;
    const frame=new Matrix4().makeTranslation(pile.x*mm,0,-pile.y*mm)
      .multiply(new Matrix4().makeRotationY(pile.rotation))
      .multiply(new Matrix4().makeTranslation(w*.05*(layer%2),layer*w*.18,0))
      .multiply(new Matrix4().makeRotationY(Math.atan2(d*Math.sin(angle),w*Math.cos(angle))));
    const label=pile.id+' volume '+(layer+1);
    function reach(scene,nx,nz,offset,h) {
      const scale=scene===base ? .008 : .001;
      const normal=new Vector3(nx,0,nz).transformDirection(frame);
      const start=new Vector3(nz*offset,h,-nx*offset).applyMatrix4(frame).addScaledVector(normal,125);
      ray.set(start.multiplyScalar(scale),normal.negate());
      const hit=ray.intersectObject(scene,true)[0];
      if (!hit) return -Infinity;
      return 125-hit.distance/scale;
    }
    for(const [x,z] of [[1,0],[0,1],[0,-1],[-1,0]])for(const offset of [-58,58]) {
      for(const height of [10,20,28]) {
        const delta=reach(studio,x,z,offset,height)-reach(base,x,z,offset,height);
        assert.ok(delta>.45 && delta<4,label+' buried or floating edge '+[x,z,offset,height,delta]);
      }
    }
    for(let i=0;i<=layer;i++) {
      const y=(layer/2-i)*26;
      assert.ok(reach(studio,-1,0,-y,18)>114.8,label+' missing foil star '+i);
    }
    if(layer===1) {
      const mark=pile.id==='bedtime-books'?23:-26;
      const front=(x,h)=>reach(studio,0,1,mark+x,h);
      assert.ok(front(0,7)>front(7,7)+.6,label+' raised bookmark emblem');
      assert.ok(front(-8,-5)>92 && front(8,-5)>92 && front(0,-5)<88,label+' forked ribbon');
    }
  }
}
// Both passengers are cut from the same wardrobe panel. Follow the actual
// obstacle and measure the *frontmost* layer of the packed mesh, in mm.
function checkBalloonRiders(scene) {
  const wardrobe=bedroom.props.find(p=>p.id==='bedroom-wardrobe');
  const panel=(wardrobe.y-wardrobe.depth/2)*mm-13;
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.04);
  for (const [name,side,offset,height] of [['Malia',-1,43,815],['Pampy',1,-39,755]]) {
    const x=(wardrobe.x+side*wardrobe.width/4)*mm+offset;
    function relief(u,z,expected,feature) {
      ray.ray.origin.set(x+u,height-122+z,40-panel).multiplyScalar(.001);
      const [hit]=ray.intersectObject(scene,true);
      const depth=hit && 40-1000*hit.distance;
      assert(hit && Math.abs(depth-expected)<.4,name+' '+feature+' depth '+depth);
    }
    const eye=name==='Malia' ? 2 : 5;
    for(const sign of [-1,1]) {
      relief(10*sign,eye-1,13,'eye');
      relief(10*sign-1,eye+2,14,'catchlight');
      relief(18*sign,-28,14,'hands or paws on basket');
      if(name==='Malia') relief(10*sign,eye+8.7,14.6,'glasses');
      else relief(28*sign,1,9,'ear');
    }
    if(name==='Malia') {
      relief(0,2,14,'bridge');
      relief(0,-12,12,'smile');
    } else {
      relief(0,-3,17,'nose');
      relief(6,-7,15,'muzzle');
      relief(0,-16,13,'tongue');
    }
    relief(0,-48,10,'heart');
    relief(20,-48,7,'basket');
  }
}

const toys=await unpack('bedroom-details',1,23290,clearance,(scene,points)=>{
  checkMorningTrain(scene,points);
  checkBalloonRiders(scene);
  checkBindings(scene,room);
});
const house=toys.filter(p=>Math.abs(p.x-cx)<360 && Math.abs(p.y-cy)<240);
assert(house.length>0 && house.every(p=>Math.abs(p.x-cx)<=325.1 && p.z<=606.35),
  'roof stays within original overhang and ridge');
// Each tieback meets the gathered waist, nine millimetres below the
// window centre. Check all sixteen after packing, including the back wall.
for(const wing of [left,right]) for(const floor of [105,315]) {
  for(const face of [-1,1]) for(const side of [-1,1]) {
    const x=wing.x*mm+side*43, y=cy+face*(wing.depth*mm/2+21.5);
    assert(house.some(p=>Math.hypot(p.x-x,p.y-y,p.z-(floor-9))<.2),
      'curtain tieback at '+[x,y,floor-9]);
  }
}
for(const sign of [-1,1]) {
  const wall=house.filter(p=>(p.x-cx)*sign>310 && p.z<400);
  assert(wall.some(p=>p.z>330) && wall.some(p=>p.z<80),'arched night window and sill on each side');
  const face=house.filter(p=>(p.y-cy)*sign>185 && Math.abs(p.x-cx)<60);
  assert(face.some(p=>p.z>562 && p.z<564),'cat clock on each gable');
}
const rails=await unpack('rails',1);
const posts=[];
room.traverse(mesh=>{
  if(!mesh.isMesh) return;
  for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++) {
    const matrix=new Matrix4();
    if(mesh.isInstancedMesh) mesh.getMatrixAt(i,matrix);
    const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(matrix.premultiply(mesh.matrixWorld));
    const size=bounds.getSize(new Vector3()).multiplyScalar(125);
    const pos=bounds.getCenter(new Vector3()).multiplyScalar(125);
    if(Math.abs(bounds.min.y)>.001 || Math.abs(size.x-20)>.1 || Math.abs(size.z-20)>.1) continue;
    posts.push([pos.x,-pos.z,size.y]);
  }
});
assert.equal(posts.length,12,'six posts per rainbow ramp');
for(const [x,y,h] of posts) {
  const foot=rails.filter(p=>Math.abs(p.z)<.15 && Math.hypot(p.x-x,p.y-y)<25);
  assert.equal(foot.length,10,'ten floor contacts around the post at '+x+', '+y);
  for(const p of foot)assert(Math.abs(Math.hypot(p.x-x,p.y-y)-22)<.15,'off-centre ramp foot');
  const top=rails.filter(p=>Math.hypot(p.x-x,p.y-y)<25 && p.z>h-3 && p.z<h);
  assert(top.length>=10,'upright under the deck');
  assert(rails.every(p=>Math.hypot(p.x-x,p.y-y)>25 || p.z<h+1 || p.z>h+20),
    'keep the ramp surface clear');
}
// The large flat panel must not share a plane with the headboard. Its
// lower edge clears the five original star tips at 747.5 + 23.75 mm.
const head=bedroom.props.find(p=>p.id==='bed-head-rail');
const back=(head.y+head.depth/2)*mm;
const seam=rails.filter(p=>Math.abs(p.z-797)<.15 && Math.abs(p.x-head.x*mm)<=421 && p.y<=back+.1);
assert(seam.length>=57 && seam.every(p=>back-p.y>3.5),'headboard front clearance');
const chest=bedroom.props.find(p=>p.id==='rainbow-toy-chest');
for(const p of rails) {
  const dx=p.x-chest.x*mm, dy=p.y-chest.y*mm;
  const x=Math.cos(chest.rotation)*dx+Math.sin(chest.rotation)*dy;
  const y=Math.cos(chest.rotation)*dy-Math.sin(chest.rotation)*dx;
  if(Math.abs(x)<315 && Math.abs(y)<215)
    assert(p.z<.625*chest.width*mm,'chest hardware touches the painted slats');
}

const bike=await unpack('bicycle',2,24000);
const garage=engine.catalog.tracks.find(t=>t.id==='garage-workshop');
const wheels=garage.props.filter(p=>p.id.startsWith('bicycle-'));
assert.equal(wheels.length,2);
{
  // Inspect the compressed model in the bell's local frame, with the
  // workshop half-turn undone and the duck facing along the first axis.
  const rear=wheels.find(p=>p.id==='bicycle-rear-wheel');
  const duck=bike.filter(p=>p.z>1028).map(p=>{
    const x=rear.x*mm-p.x-125, y=rear.y*mm-p.y-860;
    return {forward:(3*x+2*y)/Math.sqrt(13),side:(3*y-2*x)/Math.sqrt(13),z:p.z};
  });
  assert(duck.some(p=>Math.abs(p.z-1029)<.1 && Math.abs(p.side)>23),'belly meets bell');
  assert(duck.every(p=>Math.hypot(p.side,p.forward)<81 && p.z<1170),'pilot stays on bell');
  const bill=duck.filter(p=>p.forward>65);
  assert(bill.length && bill.every(p=>p.z>1077 && p.z<1096),'bill is flat and below goggles');
  const front=wheels.find(p=>p.id==='bicycle-front-wheel');
  for(const sign of [-1,1]) {
    assert(bill.some(p=>p.side*sign>13),'both ends of the bill');
    assert(duck.some(p=>p.z>1145 && p.side*sign>42),'both blades clear the helmet');
    const offset=sign*231/Math.SQRT2;
    const y=front.y*mm-offset, z=front.depth*mm/2+offset;
    const badge=bike.filter(p=>Math.hypot(p.y-y,p.z-z)<45);
    assert(badge.some(p=>p.x<front.x*mm-17) && badge.some(p=>p.x>front.x*mm+6),
      'reflector straddles front spoke '+sign);
  }
}
// Shoot through the assembled leather band on both sides of the shoe.
// At the widest point of the Swift ellipsoid the leather used to flicker
// through the upper. At the toe it must tuck *under* the rubber cap.
const detailsData=await asset('studio/garage-details.glb');
const {scene:workshop}=await loader.parseAsync(detailsData.buffer.slice(
  detailsData.byteOffset,detailsData.byteOffset+detailsData.byteLength),'');
workshop.updateMatrixWorld(true);
// Probe the exported parts in millimetres, with the turn applied by GarageArt.
const spare=garage.props.find(p=>p.id==='spare-tire');
const trim=await unpack('garage-details',3,23620);
// The waving robot is part of the reel. Check its attachment and clear
// space on the compressed model, including the open poles of the magnet.
const reel=garage.props.find(p=>p.kind==='cableReel');
const reelX=reel.x*mm, reelY=reel.y*mm;
const mascot=trim.filter(p=>Math.abs(p.x-reelX)<155 && Math.abs(p.y-reelY)<155 && p.z>270);
const atReel=(x,h,d)=>new Vector3(reelX+d,h,-reelY-x).multiplyScalar(.001);
function fromReel(x,h){
  const ray=new Raycaster(atReel(x,h,120),new Vector3(-1,0,0),0,.24);
  const hit=ray.intersectObject(workshop,true)[0];
  return hit && 120-1000*hit.distance;
}
assert(mascot.length>0 && mascot.every(p=>Math.abs(p.x-reelX)<reel.width*mm/2 &&
  Math.abs(p.y-reelY)<reel.depth*mm/2 && p.z<=477.1),'robot stays over the reel');
for(const sign of [-1,1]) {
  const lip=trim.filter(p=>Math.abs(p.x-reelX-22*sign)<.1 &&
    Math.abs(Math.hypot(p.y-reelY,p.z-257)-12)<.1);
  assert(lip.length>=12,'collar around the 24 mm handle');
  assert(Math.abs(fromReel(sign*21,387)-42.6)<.1,'eyes on the visor');
}
assert(Math.abs(fromReel(0,301)-27)<.1,'heart on the chest plate');
assert(fromReel(75,380)>27 && fromReel(101,380)>27 && fromReel(88,380)===undefined,
  'open magnet with two separate poles');

const fromSpare=p=>Math.hypot(p.x-spare.x*mm,p.y-spare.y*mm);
const crew=trim.filter(p=>fromSpare(p)<250);
assert(crew.some(p=>p.z<.15 && fromSpare(p)<80),'overalls touch the floor inside the rim');
assert(crew.every(p=>p.z<=370 && (p.z>=190 || fromSpare(p)<spare.width*mm*.23)),
  'keep the mechanic in the wheel opening below the sidewall');
assert(crew.some(p=>p.z>360),'missing ears');
const front=new Vector3(.28,0,1).normalize(), across=new Vector3(1,0,-.28).normalize();
function spanner(x) {
  // 102 mm from the hand, then 6 mm into the open jaw.
  const length=Math.hypot(.44,1);
  const start=new Vector3(spare.x*mm,234+(108-.44*x)/length,-spare.y*mm)
    .addScaledVector(across,82+(.44*108+x)/length).addScaledVector(front,173);
  return new Raycaster(start.multiplyScalar(.001),front.clone().negate(),0,.04)
    .intersectObject(workshop,true).length;
}
assert(spanner(-18)>0 && spanner(18)>0 && spanner(0)===0,'both tips and open end of the spanner');
// Depth of the visible surface above a reference plane, in millimetres.
function relief(point, outward) {
  const eye=point.clone().addScaledVector(outward,30).multiplyScalar(.001);
  const hit=new Raycaster(eye,outward.clone().negate(),0,.031).intersectObject(workshop,true)[0];
  return hit && 30-hit.distance*1000;
}
for (const tin of garage.props.filter(p=>p.kind==='paintCan')) {
  const radius=tin.width*mm/2, height=2.16*radius;
  const handle=trim.filter(p=>Math.hypot(p.x-tin.x*mm,p.y-tin.y*mm)<radius && p.z>height+45);
  assert(handle.some(p=>p.z>height+100),tin.id+' brush tip');
  // The legacy metal handle used to break through the middle of the paint.
  const sample=new Vector3(tin.x*mm,height+8,-tin.y*mm).multiplyScalar(.001);
  const paint=new Raycaster(sample,new Vector3(0,-1,0),0,.004);
  assert(paint.intersectObject(workshop,true).length,tin.id+' covers the old wire');
  assert(handle.every(p=>tin.y*mm-p.y>6),tin.id+' brush clear of bail');
  // The old paper reached .54r across and .22h up from its centre.
  // The plate must cover all four corners and return into the curved can.
  const label=new Vector3(tin.x*mm,.53*height,-tin.y*mm+radius);
  const face=(x,z)=>relief(label.clone().add(new Vector3(x, z, 0)),new Vector3(0,0,1));
  for(const sign of [-1,1]) {
    for(const z of [-.22,.22]) assert(face(sign*.54*radius,z*height)>4,tin.id+' covers paper');
    const side=label.clone().add(new Vector3(sign*.62*radius,0,-5));
    assert(Math.abs(relief(side,new Vector3(sign,0,0)))<.1,tin.id+' closed sidewall');
  }
  assert(Math.abs(face(0,.04*radius)-7.95)<.1,tin.id+' raised paint drop');
  assert(face(-.129*radius,.061*radius)>8.6,tin.id+' eye glint');
  assert(face(0,-.086*radius)>8.7,tin.id+' smile');
}
{
  const box=garage.props.find(p=>p.kind==='toolbox');
  const c=Math.cos(box.rotation), s=Math.sin(box.rotation);
  const x=new Vector3(c,0,-s), y=new Vector3(-s,0,-c), up=new Vector3(0,1,0);
  const lift=up.clone().add(y).normalize(), normal=up.clone().sub(y).normalize();
  const depth=box.depth*mm;
  const hinge=new Vector3(box.x*mm,160,-box.y*mm).addScaledVector(y,10-depth/2);
  const pin=hinge.clone().addScaledVector(lift,depth*.574).addScaledVector(normal,-11);
  const badge=(u,v)=>relief(pin.clone().addScaledVector(x,-u).addScaledVector(lift,v),normal.clone().negate());
  assert(Math.abs(badge(0,-6)-9.7)<.1,'Pampy nose');
  for(const sign of [-1,1]) {
    assert(Math.abs(badge(sign*17-2,13)-8.6)<.1,'Pampy eye glint');
    assert(Math.abs(badge(sign*100,14)-1.3)<.1,'chequered ribbon');
    const foot=hinge.clone().addScaledVector(lift,depth/2).addScaledVector(x,80*sign);
    // The original support starts 25 mm out, leaving 14 mm of air above the lid.
    assert(Math.abs(relief(foot,normal)-28)<.1,'grip post meets its socket');
  }
}
const shoes=garage.props.filter(p=>p.kind==='shoe');
assert.equal(shoes.length,2);
for(const shoe of shoes) {
  const c=Math.cos(shoe.rotation), s=Math.sin(shoe.rotation);
  for(const sign of [-1,1]) {
    function layers(x,z) {
      const start=new Vector3(shoe.x*mm+c*x-s*sign*80,z,-shoe.y*mm-s*x-c*sign*80);
      const ray=new Raycaster(start.multiplyScalar(.001),new Vector3(s*sign,0,c*sign),0,.08);
      return ray.intersectObject(workshop,true).map(hit=>80-1000*hit.distance);
    }
    for(const x of [-17,3,33,60]) {
      const halfWidth=shoe.depth*mm*.465*Math.sqrt(1-((x+2)/(shoe.width*mm*.47))**2);
      // Ignore the heel cup inside the shoe and keep the panel and badge.
      const hits=layers(x,58).filter(y=>y>halfWidth-3);
      assert(hits.length && Math.min(...hits)>halfWidth+.25,shoe.id+' upper clearance '+x);
    }
    for(const x of [89,103,117]) {
      const hits=layers(x,42);
      assert(hits.length===2 && hits[0]-hits[1]>1,shoe.id+' rubber cap clearance '+x);
    }
  }
}

const tread=bike.filter(p=>p.z<105);
assert(tread.length>0);
assert(tread.every(p=>p.z>=-.1 && wheels.some(w=>
  Math.abs(p.x-w.x*mm)<=w.width*mm/2+.1 && Math.abs(p.y-w.y*mm)<=w.depth*mm/2+.1)),
  'the tyre contact patches must stay inside the existing wheel footprints');
for(const wheel of wheels) {
  assert(tread.some(p=>p.z<.1 && Math.abs(p.y-wheel.y*mm)<40),wheel.id+' meets the floor');
  const radius=wheel.depth*mm/2;
  // Each of the 48 lugs has a central crest 7 mm proud of the tyre,
  // swept 4 mm to one side. The bottom three flatten against the floor.
  for(let i=0;i<48;i++) {
    const a=i*Math.PI/24;
    const y=wheel.y*mm-(radius+7)*Math.cos(a)-4*Math.sin(a);
    const z=Math.max(0,radius+(radius+7)*Math.sin(a)-4*Math.cos(a));
    assert(bike.some(p=>Math.hypot(p.x-wheel.x*mm,p.y-y,p.z-z)<.1),wheel.id+' lug '+i);
  }
}
console.log('Both room floors, twelve ramp posts, dollhouse tunnel, morning train, Malia and Pampy in the balloons, six book bindings, bookshelf, bedroom fittings, six chair backs, portrait, toaster, songbird, window, tabletop clearance, cup biscuits, folded butter wrapper, sugar smiles and crystals, breakfast supports, shoe panels, forty tread blocks, mechanic, reel robot, continuous cable, paint badges, toolbox pin, lid grip and both bicycle contact patches passed.');
