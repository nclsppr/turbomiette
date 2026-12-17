import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {sceneryMotion} from '../src/scenery-motion.js';
import {checkSugarBee} from './check-sugar-bee.mjs';

const pivots={
  'bedroom-walls':['CurtainA','CurtainB','Mobile'],
  'workshop-walls':['Needle'],
  'kitchen-walls':['Towel','Pendulum'],
  'park-grove':['Bird','BreezeA'],
  'park-edge':['BreezeB','PinwheelA','PinwheelB'],
  'forest-grove':['BreezeA','Owl'],
  'forest-edge':['BreezeB'],
  pond:['Skaters'],
  'winter-cottage':['LightsA','LightsB'],
  'winter-edge':['LightsA','LightsB','Rabbit','Drummer','Mitten']
};

// Look towards the chalet at post five. Coordinates
// relative to the fawn's head are in workshop millimetres.
function checkFawn(body) {
  const ray=new T.Raycaster();
  const origin=new T.Vector3(5*3500/17,724,-2976);
  const north=new T.Vector3(0,0,-1), down=new T.Vector3(0,-1,0), up=new T.Vector3(0,1,0);
  function cast(x,h,d,axis) {
    ray.set(new T.Vector3(x,h,d).add(origin).multiplyScalar(.001),axis);
    return ray.intersectObject(body,true);
  }
  const relief=(x,h)=>200-cast(x,h,200,north)[0]?.distance*1000;
  assert(relief(0,-24)>108 && relief(0,-44)>93,'glazed nose above the muzzle');
  assert(relief(0,-95)>71 && relief(0,-86)>64,'bell and rim above the scarf');
  for(const s of [-1,1]) {
    assert(relief(s*45,1)>83 && relief(s*45-3,6)>85,'eye and catchlight');
    assert(relief(s*74,113)>8 && relief(s*99,87)>8,'both tines of the antler');
    assert(relief(s*126,41)>16,'velvet ear inset');
    // At this depth the rounded toe must partly sink into the snow cap.
    const [toe,snow]=cast(s*44,-74,22,down);
    const [sole]=cast(s*44,-156,22,up);
    assert(toe && snow && sole && toe.point.y>snow.point.y && snow.point.y>sole.point.y &&
      snow.point.y-sole.point.y<.006,'hoof on the snowy post');
  }
}

// Probe the compressed static meshes, not the Blender source. Positions
// below are millimetres in Three's Y-up frame, before placing each model.
function checkWinterSet(root,id) {
  root.updateMatrixWorld(true);
  const body=root.getObjectByName('Body');
  let draws=0;
  body.traverse(n=>{ if(n.isMesh)draws++; });
  assert.equal(draws,id==='pond' ? 1 : 4,id+' static material budget');
  const ray=new T.Raycaster();
  const down=new T.Vector3(0,-1,0), north=new T.Vector3(0,0,-1);
  function hits(x,y,z,direction) {
    ray.set(new T.Vector3(x,y,z).multiplyScalar(.001),direction);
    return ray.intersectObject(body,true);
  }
  if(id==='pond') {
    // Six raised stars sit on the panes, below the snow-covered crown.
    // The arched wire and grip must leave room above the holly.
    for(let i=0;i<6;i++){
      const angle=Math.PI*(1+i)/3;
      const inward=new T.Vector3(-Math.cos(angle),0,Math.sin(angle));
      function depth(y){
        const hit=hits(-607-110*inward.x,y,237-110*inward.z,inward)[0];
        return 110-1000*hit.distance;
      }
      assert(Math.abs(depth(143)-75)<.2,'missing lantern star '+i);
      assert(Math.abs(depth(188)-63)<.2,'missing amber pane '+i);
    }
    const loop=hits(-607,420,237,down).map(h=>h.point.y*1000);
    assert(loop[0]>378 && loop[0]<382 && loop.some(h=>h>=279 && h<315),
      'lantern handle or lid missing');
    // Across the front and rear runners the deck must sit above the bank.
    // The higher snow on the ice side buries the top edge of that runner.
    for(const x of [-165,-60])for(const z of [530,626]) {
      const heights=hits(x,420,z,down).map(h=>h.point.y*1000);
      assert(heights.some(h=>Math.abs(h-76)<.3),'missing seat');
      assert(heights.some(h=>Math.abs(h-21)<.3),'missing runner');
      // Probe the snow just inside each runner so we don't hit the steel
      // edge itself. Its bottom must be buried beneath the local surface.
      const surface=hits(x,54,z+(z===530 ? 15 : -15),down)[0];
      const edge=hits(x,-15,z,new T.Vector3(0,1,0))[0];
      assert(surface && edge && edge.point.y<0 && edge.point.y<surface.point.y,
        'sled does not meet the snow');
    }
    assert(hits(-151,390,583,down)[0].point.y>.325,'bear detached from the bank');
    // The full swept volume of the skaters must remain empty.
    const centre=new T.Vector3(),nearest=new T.Vector3();
    const tri=new T.Triangle();
    body.traverse(n=>{
      if(!n.isMesh)return;
      const {index,attributes:{position}}=n.geometry;
      for(let i=0;i<index.count;i+=3){
        tri.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
        tri.a.applyMatrix4(n.matrixWorld);
        tri.b.applyMatrix4(n.matrixWorld);
        tri.c.applyMatrix4(n.matrixWorld);
        // Project each face onto the plane to test the disk. A box would
        // incorrectly include the corners of the irregular shoreline.
        tri.a.y=tri.b.y=tri.c.y=0;
        tri.closestPointToPoint(centre,nearest);
        assert(nearest.length()>.33,'bank crosses the skating area at '+nearest.length());
      }
    });
    return;
  }
  checkFawn(body);
  // Sample both roof slopes, the overlap and the lips in the shipped GLB.
  // The upper corners of OutdoorArt's angled slabs cross the ridge by 45 mm.
  let triangles=0;
  root.traverse(n=>{if(n.isMesh)triangles+=n.geometry.index.count/3;});
  assert(triangles<=23893,'cottage and robin exceed the former triangle budget');
  for(const x of [-808,-307,-45,0,45,220,808]) {
    const offset=Math.abs(x)<=45 ? -Math.abs(x) : Math.abs(x);
    const top=1080+40/Math.cos(.36)+(390-offset)*Math.tan(.36);
    for(const depth of [3065,3250,3440,3700,3815]) {
      const skin=hits(980+x,1500,-depth,down)[0];
      assert(skin && skin.point.y*1000>top+.5 && skin.point.y*1000<top+90,
        'snow must cover roof at '+[x,depth]);
    }
  }
  // A missing print exposes the underlying snow. Excess offset leaves the
  // blue marks floating above the surface from the low camera.
  for(const [x,y,a] of [[139,3153,.8],[228,3221,1.1],[326,3304,.68],[399,3417,.49]]) {
    for(const side of [-1,1]) {
      const [print,surface]=hits(980+x+side*34*Math.cos(a)+25*Math.sin(a),1500,
        -y+side*34*Math.sin(a)-25*Math.cos(a),down);
      assert(print && surface && surface.distance-print.distance>.0009 &&
        surface.distance-print.distance<.0017,'detached robin trail at '+[x,y,side]);
    }
  }
  const facing=new T.Vector3(.342,0,-.94);
  for(const side of [-1,1]) {
    const eye=hits(1489+side*49*.94-180*.342,1638,-3613+side*49*.342+180*.94,facing)[0];
    assert.equal(eye?.object.material.name,'Enamel','missing robin eye');
    // Look through the middle toe from both sides of its contact with
    // the snow. The underside must dip below the cap, the top stay visible.
    const x=1489+side*43*.94-68*.342, z=-3613+side*43*.342+68*.94;
    const [toe,cap]=hits(x,1452,z,down);
    const base=hits(x,1405,z,new T.Vector3(0,1,0))[0];
    assert(toe && cap && base && toe.point.y>cap.point.y && cap.point.y>base.point.y,
      'robin foot must touch the snowy chimney');
  }
  for(const sign of [-1,1]) {
    // Stencils sit behind the folds and in front of the stock glass at
    // 3108. An unobstructed ray between them must reach the wood behind it.
    for(const [dx,h,low,high] of [[47,630,3096,3108],[-59,614,3096,3108],
                                 [16,633,3108,3120],[-112,709,3068,3079]]) {
      const hit=hits(980+sign*(420+dx),h,-3050,north)[0];
      assert(hit && -1000*hit.point.z>low && -1000*hit.point.z<high,'window layers');
    }
  }
  // Stock posts in OutdoorArt extend to height 565. At the join, the
  // original oval of snow reaches 2948 towards the track and 592.5 up.
  // The new cap should be the first visible surface, even at the sides.
  for(let i=0;i<18;i++) {
    const x=i*3500/17;
    for(const dx of [-63,-32,0,32,63]) {
      for(const h of [548,555,565]) {
        const front=hits(x+dx,h,-2850,north)[0];
        const oval=2980-32*Math.sqrt(Math.max(0,1-(dx/75)**2-((h-570)/22.5)**2));
        assert(front && -1000*front.point.z<Math.min(2957.5,oval)-1,'exposed post '+[i,dx,h]);
      }
      const crown=hits(x+dx,680,-2980,down)[0];
      const top=570+22.5*Math.sqrt(1-(dx/75)**2);
      assert(crown && 1000*crown.point.y>top+1,'exposed snow cap '+[i,dx]);
    }
  }
  for(const i of [1,5,9,13,16]) {
    const [star,knot]=hits(i*3500/17,360,-2800,north);
    assert.equal(star.object.material.name,'Glow');
    assert.equal(knot.object.material.name,'Metal');
    assert(star.distance>.03 && star.distance<knot.distance && knot.distance<.05);
  }
}

// The skaters make a full turn around the centre of the ice. Check the
// swept disk, including the scarf and tail, on the decoded production GLB.
function checkSkaters(root,joint,update) {
  root.updateMatrixWorld(true);
  const point=new T.Vector3(), contact=new Set();
  let draws=0;
  joint.traverse(mesh=>{
    if(!mesh.isMesh)return;
    draws++;
    const positions=mesh.geometry.attributes.position;
    for(let i=0;i<positions.count;i++) {
      const {x,y,z}=point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
      const radius=Math.hypot(x,z);
      assert.ok(radius<.33 && y>=.0013 && y<.33,'skater outside the pond');
      if(y<=.0015) {
        assert.ok(Math.abs(radius-.115)<.005,'blade misses the skate marks');
        contact.add(Math.sign(x));
      }
    }
  });
  assert.equal(draws,1);
  assert.deepEqual(contact,new Set([-1,1]),'one blade on the ice per toy');
  let last=0;
  for(let i=1;i<=100;i++) {
    update(.1,false,false,null);
    const arc=joint.rotation.y;
    assert.ok(arc>last+.05 && arc<last+.075,'irregular push');
    last=arc;
  }
  assert.ok(Math.abs(last-2*Math.PI)<1e-6,'one turn in ten seconds');
  update(0,true,false,null);
}

// Probe the fronts that a driver actually sees, in the Y-up exported GLB.
// A flipped paper cut-out still has the right extent but fails the ray test.
function checkLibrary(root,owl,update) {
  root.updateMatrixWorld(true);
  const body=root.getObjectByName('Body');
  const north=new T.Vector3(0,0,-1), down=new T.Vector3(0,-1,0);
  const ray=new T.Raycaster();
  function first(x,y,z,dir=north) {
    ray.set(new T.Vector3(x,y,-z).multiplyScalar(.001),dir);
    const hit=ray.intersectObject(body,true)[0];
    assert(hit,'missing oak library relief');
    return (dir===north ? -hit.point.z : hit.point.y)*1000;
  }
  for(const x of [1325-36,1325+36]) {
    assert(Math.abs(first(x,263,3000)-3353)<.1,'both pages of the door emblem must face the clearing');
  }
  assert(Math.abs(first(1325,263,3000)-3351)<.1,'bookmark above the paper');
  for(const [z,h] of [[3139,116],[3200,150],[3250,184]]) {
    assert(Math.abs(first(1325,470,z,down)-h)<.1,'steps up to the door');
  }
  for(const height of [110,165,217]) {
    const cover=first(1655,height,3000);
    assert(cover>3090 && cover<3110,'missing book spine');
  }
  // The reader sits on the third cover. Probe both sides of the join
  // independently so a floating foot cannot pass the support check.
  let draws=0, triangles=0;
  root.traverse(n=>{
    if(n.isMesh){draws++;triangles+=n.geometry.index.count/3;}
  });
  assert(draws===3 && triangles<=23809,'oak grove mesh budget');
  const up=down.clone().negate(), front=(x,h)=>first(1663+x,243+h,2900);
  // On the opposite oak, cast from inside the wood and inside the plush.
  // The two surfaces must overlap slightly at the chin and at the belly.
  for(const [x,z] of [[2330,3450],[2418,3472]]) {
    const underside=first(x,430,z,up), branch=first(x,500,z,down);
    assert(underside>460 && branch>underside && branch-underside<20,'dormouse resting on the branch');
  }
  const heart=first(2424,501,3200);
  for(const side of [-1,1]) {
    const cushion=first(2424+side*20,501,3200), paw=first(2424+side*35,493,3200);
    assert(heart<3363 && heart+7<cushion && paw+7<cushion && cushion<3373,
      'felt heart and both paws stand out from the star');
  }
  assert(first(2348,524,3200)+6<first(2318,523,3200),'dormouse nose above the cheek');
  assert(first(2480,597,3200)<3410,'brush curls over the back');
  const seal=front(0,44), flap=front(0,64), nose=front(0,138);
  assert(seal<flap-1 && flap<3109,'wax heart stands proud of the folded letter');
  for(const side of [-1,1]) {
    const x=1663+57*side;
    const cover=first(x,244,3142,down), sole=first(x,242,3142,up);
    assert(Math.abs(cover-243)<.12 && Math.abs(sole-cover)<.12,'feet on the cloth cover');
    const eye=front(37*side,151);
    assert(nose+12<eye && eye+12<front(55*side,131),'both eyes clear of the cheeks');
    assert(front(51*side,52)<seal,'paws in front of the envelope');
  }
  // The owl can nod and turn at once. Bound the pages and the folded
  // cover, excluding the chest behind them. Sample more than one full
  // turn cycle and intersect whole triangles of the moving face.
  const book=new T.Box3(), point=new T.Vector3();
  body.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const positions=mesh.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
      if(Math.abs(point.x-.582)<.135 && point.y>.47 && point.y<.64 && point.z>-3.377)
        book.expandByPoint(point);
    }
  });
  assert(book.min.x<.48 && book.max.x>.68 && book.max.y>.575,'open book held between the wings');
  book.expandByScalar(.001);
  const tri=new T.Triangle();
  const rest=owl.quaternion.clone();
  for(let frame=0;frame<65;frame++) {
    update(.1,false,false,null);
    owl.updateMatrixWorld(true);
    owl.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const {index,attributes:{position}}=mesh.geometry;
      for(let i=0;i<index.count;i+=3) {
        tri.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
        tri.a.applyMatrix4(mesh.matrixWorld);
        tri.b.applyMatrix4(mesh.matrixWorld);
        tri.c.applyMatrix4(mesh.matrixWorld);
        assert(!book.intersectsTriangle(tri),'owl head enters the open book');
      }
    });
  }
  update(.1,true,false,null);
  root.updateMatrixWorld(true);
  assert(owl.quaternion.equals(rest),'return to the reading pose with reduced motion');
}

// Probe the compressed model along the two different axes of the sled
// and its passenger. Distances are in Core mm, measured from the seat.
function checkSled(root) {
  root.updateMatrixWorld(true);
  const body=root.getObjectByName('Body'), up=new T.Vector3(0,1,0);
  const base=new T.Vector3(2460,81,450), along=new T.Vector3(.94,0,-.34).normalize();
  const front=new T.Vector3(.36,0,-.93).normalize(), center=base.clone().addScaledVector(along,-19);
  function depth(origin,axis,side,height) {
    const start=origin.clone().addScaledVector(up,height).addScaledVector(up.clone().cross(axis),side)
      .addScaledVector(axis,300).multiplyScalar(.001);
    const hits=new T.Raycaster(start,axis.clone().negate()).intersectObject(body,true);
    return hits.map(hit=>300-hit.distance*1000);
  }
  for(const sign of [-1,1]) {
    const [runner,seat]=depth(base,along,65*sign,54);
    assert(Math.abs(runner-200)<2 && Math.abs(seat-136)<1,'curled runner ahead of the seat');
    const [eye,mask,head]=depth(center,front,31*sign,244);
    assert(Math.abs(eye-95)<2 && eye-mask>5 && mask-head>4,'eye and cheek clear the hood');
  }
  const [beak,face]=depth(center,front,0,229);
  assert(beak-face>16 && beak<112,'beak above the mask');
  const [star,cuff]=depth(center,front,-43,300);
  assert(star-cuff>3 && star<82,'star above the hat band');
}

// Sample both felt tips in the decoded animation. At each strike the
// corresponding stick must pass over the hoop, not through its gold edge.
function checkDrummer(root,update) {
  const sticks=root.getObjectByName('LiveDrummer'), body=root.getObjectByName('Body');
  const feet=new T.Vector3(-498,46,-1010);
  const front=new T.Vector3(Math.cos(.14),0,-Math.sin(.14));
  const up=new T.Vector3(0,1,0), side=new T.Vector3().crossVectors(up,front);
  const center=feet.clone().addScaledVector(front,167);
  const p=new T.Vector3();
  root.updateMatrixWorld(true);
  const skin=new T.Raycaster(center.clone().addScaledVector(up,300).multiplyScalar(.001),up.clone().negate())
    .intersectObject(body,true)[0].point.y*1000-feet.y;
  assert(Math.abs(skin-70)<.1,'drum skin height');
  let draws=0;
  root.traverse(n=>{if(n.isMesh)draws++;});
  assert.equal(draws,7,'winter-edge material budget');
  for(let frame=1;frame<=40;frame++){
    update(.025,false,false,null);
    root.updateMatrixWorld(true);
    const low=[Infinity,Infinity];
    sticks.traverse(n=>{
      if(!n.isMesh)return;
      const attr=n.geometry.attributes.position;
      for(let i=0;i<attr.count;i++) {
        p.fromBufferAttribute(attr,i).applyMatrix4(n.matrixWorld).multiplyScalar(1000).sub(feet);
        if(p.dot(front)<164)continue;
        const hand=Number(p.dot(side)>0);
        low[hand]=Math.min(low[hand],p.y-skin);
      }
    });
    assert(low.every(gap=>gap>=-.1 && gap<15),'both felt tips above skin');
    if(frame===10||frame===30) {
      const hand=Number(frame===30);
      const from=feet.clone().addScaledVector(front,128).addScaledVector(side,hand?56:-56);
      const underside=new T.Raycaster(from.multiplyScalar(.001),up).intersectObject(sticks,true)[0];
      assert(Math.abs(low[hand])<.1 && low[1-hand]>13,'alternate strikes');
      assert(underside && underside.point.y*1000-feet.y>75,'stick above the 74 mm hoop');
    }
  }
  update(.1,true,false,null);
}

// Look west from the track at the door panels and three tins. Probe
// the actual compressed faces in millimetres, including the thin enamel.
function checkPinwheels(root) {
  root.updateMatrixWorld(true);
  const body=root.getObjectByName('Body'), ray=new T.Raycaster();
  const up=new T.Vector3(0,1,0);
  for (const [name,pole,radius] of [
    ['LivePinwheelA',[-305,352,-2650],147],
    ['LivePinwheelB',[3433,256,211],116]
  ]) {
    const rotor=root.getObjectByName(name);
    const hub=rotor.getWorldPosition(new T.Vector3()).multiplyScalar(1000);
    const normal=hub.clone().sub(new T.Vector3(...pole));
    assert(Math.abs(normal.length()-50)<.1,name+' spindle length');
    normal.normalize();
    const right=up.clone().cross(normal).normalize(), vertical=normal.clone().cross(right);
    // Probe the fixed button in its own tilted frame, independently of the
    // moving vanes. Both sizes use the same 147 mm reference pattern.
    const scale=radius/147;
    function height(x,y) {
      const origin=hub.clone().addScaledVector(right,x*scale).addScaledVector(vertical,y*scale)
        .addScaledVector(normal,60*scale);
      ray.set(origin.multiplyScalar(.001),normal.clone().negate());
      return 60-ray.intersectObject(body,true)[0]?.distance*1000/scale;
    }
    if (name==='LivePinwheelA') {
      for (const s of [-1,1]) {
        assert(height(14*s,5)>33.7,'sun eye');
        assert(height(21*s,-6)>31.7,'rosy cheek');
      }
      assert(height(0,-11)>33 && height(48,0)>17,'sun smile and ray');
    } else {
      for (const x of [-6,16]) assert(height(x,2)>33,'sleeping eyelid');
      assert(height(6,21)>33 && height(0,-23)>30 && height(0,-12)<31.3,
        'star and curved edge of the crescent');
    }
    // Rotation about the spindle preserves both radial distance and depth.
    // The closest fold must always stay behind the button's back plate.
    const p=new T.Vector3();
    let front=-Infinity;
    rotor.traverse(node=>{
      if (!node.isMesh) return;
      const pos=node.geometry.attributes.position;
      for (let i=0;i<pos.count;i++) {
        p.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld).multiplyScalar(1000).sub(hub);
        const depth=p.dot(normal);
        if (p.addScaledVector(normal,-depth).length()<54*scale) front=Math.max(front,depth/scale);
      }
    });
    assert(front>6 && front<12,name+' clear rotating fold');
  }
}

function checkPitCrew(root) {
  const body=root.getObjectByName('Body');
  const west=new T.Vector3(-1,0,0),down=new T.Vector3(0,-1,0);
  const ray=new T.Raycaster();
  root.updateMatrixWorld(true);
  function front(y,z) {
    ray.set(new T.Vector3(200,z,-y).multiplyScalar(.001),west);
    const hit=ray.intersectObject(body,true)[0];
    return hit ? hit.point.x*1000 : 0;
  }
  let draws=0,triangles=0;
  root.traverse(n=>{
    if(n.isMesh) {
      draws++;
      triangles+=n.geometry.index.count/3;
    }
  });
  assert.equal(draws,3,'door shares the wall materials and keeps the moving needle');
  assert(triangles<=22998,'workshop wall budget before flight panels');
  for(const [y,z,d,label] of [
    [542,919,55,'rudder'],[607,913,56,'stripe'],[678,943,51,'cockpit'],
    [753,918,60,'propeller hub'],[1470,880,50,'exhaust'],
    [1633,923,63,'porthole'],[1639,929,64,'glint'],[1710,947,55,'nose'],
    [1820,941,44,'moon'],[1851,936,45,'crescent cutout']
  ])assert(Math.abs(front(y,z)-d)<.12,'west panel '+label);
  assert.equal(front(1150,919),0,'leave the door seam open');
  for(const y of [670,1630])assert(front(y,1019)<36,'leave the embossed lip clear');
  for(const [y,z,visor,left,right,lid] of [
    [4097,488.5,123,true,false,32], [4240,549.5,130,true,true,32], [4387,456.5,129,false,false,22]
  ]) {
    const near=(actual,expected,label)=>assert(Math.abs(actual-expected)<.12,y+' '+label);
    near(front(y,z+24),visor,'visor');
    near(front(y-12,z+39),visor+1.4,'visor glint');
    for(const [offset,open] of [[-14,left],[14,right]]) {
      near(front(y+offset,z+27),visor+(open?1.4:0),'open eye');
      near(front(y+offset,z+lid),visor+1.4,'eyelid');
    }
    ray.set(new T.Vector3(.074,.7,-y*.001),down);
    const heights=ray.intersectObject(body,true).map(hit=>hit.point.y*1000);
    for(const h of [z+60,z,328.5])
      assert(heights.some(v=>Math.abs(v-h)<.12),y+' missing dome, lid or shelf at '+h);
  }
  assert(Math.abs(front(4097,564.5)-78)<.12,'winding key');
  assert(Math.abs(front(4240,630.5)-84)<.12,'antenna tip');
  assert(front(4328,551.5)>120,'waving mitten');
  for(const y of [4387-29,4387+29])assert(front(y,521.5)>79,'cat ear');
}

// KitchenLayout coordinates in millimetres, facing the east wall. Read the
// shipped GLB, including quantisation and the rest transform of the clock.
function checkKitchen(root,update) {
  const body=root.getObjectByName('Body'),bob=root.getObjectByName('LivePendulum');
  const east=new T.Vector3(1,0,0),down=new T.Vector3(0,-1,0);
  const ray=new T.Raycaster();
  function front(part,y,z) {
    ray.set(new T.Vector3(3100,y,z).multiplyScalar(.001),east);
    const hit=ray.intersectObject(part,true)[0];
    return hit ? 3600-hit.point.x*1000 : 0;
  }
  let draws=0,triangles=0;
  root.traverse(n=>{
    if(n.isMesh) {
      draws++;
      triangles+=n.geometry.index.count/3;
    }
  });
  assert.equal(draws,3,'wall material budget');
  assert(triangles<=23993,'bakery sign exceeds the previous kitchen wall budget');
  root.updateMatrixWorld(true);
  checkSugarBee(body,'kitchen-walls.glb');
  // Look at the fixed relief head-on. The outside probes leave a strip
  // of bare plaster between the trim, the basil and the plate rack.
  function relief(x,y,d,feature) {
    const depth=front(body,869+y,-1428+x);
    assert(Math.abs(depth-d)<.3,feature+' at '+x+','+y+' measured '+depth);
  }
  relief(0,184,112,'heart on the toque');
  relief(0,330,94,'linen');
  relief(2,-38,106,'nose');
  relief(-22,-142,129,'butter');
  for(const sign of [-1,1]) {
    relief(sign*439,0,0,'wall clearance');
    relief(sign*396,0,46,'gold rim');
    relief(sign*402,0,44,'rolled edge');
    relief(sign*93,20,95,'eye');
    relief(sign*179,-178,136,'paw');
    relief(sign*102,-211,114,'fold of pastry');
    relief(sign*129,-302,103,'croissant tip');
  }
  // Keep the original 185 mm markers and both hands clear of the apple.
  for(let i=0;i<12;i++) {
    const t=i*Math.PI/6;
    assert.equal(front(body,1000+154*Math.cos(t),760+154*Math.sin(t)),0,'blocked dial');
    assert(front(body,1000+207*Math.cos(t),760+207*Math.sin(t))>96,'open bezel');
  }
  // The two stands meet the shelf and both pairs of cream hearts face up.
  for(const x of [-620,10])for(const side of [-1,1]) {
    for(const y of [829,920])assert(front(body,y,x+55*side)>80,'missing plate cradle');
  }
  for(const z of [-650,10])for(const side of [-1,1]) {
    ray.set(new T.Vector3(3509,710,z+23*side).multiplyScalar(.001),down);
    const hits=ray.intersectObject(body,true);
    assert(Math.abs(hits[0].point.y*1000-596)<.12,'cream heart');
    assert(hits.some(hit=>Math.abs(hit.point.y*1000-595)<.12),'cocoa below heart');
  }
  for(let i=1;i<=44;i++){
    update(.025,false,false,null);
    root.updateMatrixWorld(true);
    const angle=.22*Math.sin(i*Math.PI/22);
    const y=780-157*Math.cos(angle),z=760-157*Math.sin(angle);
    assert(Math.abs(front(bob,y,z)-125)<.12,'pendulum path at '+i);
    // Check the back of the moving weight against the two utensil pegs.
    for(const dy of [-26,0,26])for(const dz of [-32,0,32]) {
      assert(front(body,y+dy,z+dz)<92,'pendulum hits peg');
    }
  }
  update(.1,true,false,null);
  root.updateMatrixWorld(true);
  assert(Math.abs(front(bob,623,760)-125)<.12,'clock at rest');
}

// Test the same compressed GLBs that ship. A model can be structurally valid
// and still have a hinge stripped by an optimiser or shared bulb materials.
export function checkMotion(root,id,checkClearance) {
  if(!pivots[id])return;
  const joints=[],lamps=[];
  const update=sceneryMotion(root,id,true);
  for(const name of pivots[id]) {
    const node=root.getObjectByName('Live'+name);
    assert.ok(node,id+' missing '+name);
    let mesh;
    node.traverse(n=>{if(n.isMesh)mesh=n;});
    assert.ok(mesh,id+' detached '+name);
    if(name.startsWith('Lights'))lamps.push(mesh.material);
    else joints.push(node);
  }
  if(id==='pond'||id==='winter-cottage')checkWinterSet(root,id);
  if(id==='forest-grove')checkLibrary(root,root.getObjectByName('LiveOwl'),update);
  if(id==='pond')checkSkaters(root,joints[0],update);
  if(id==='winter-edge') {
    checkSled(root);
    checkDrummer(root,update);
  }
  if(id==='kitchen-walls')checkKitchen(root,update);
  if(id==='park-edge')checkPinwheels(root);
  if(id==='workshop-walls')checkPitCrew(root);
  const sample=()=>[...joints.map(n=>n.quaternion.toArray()),...lamps.map(m=>m.emissiveIntensity)];
  const rest=sample();
  for(let i=1;i<=38;i++){
    update(.1,false,false,null);
    if([3,8,15,23,29,38].includes(i))checkClearance(root,id);
    if(i===3) {
      const moving=sample();
      moving.forEach((v,k)=>assert.notDeepEqual(v,rest[k],id+' immobile part '+k));
      if(lamps.length)assert.notEqual(moving.at(-1),moving.at(-2));
      update(0,false,false,null);
      assert.deepEqual(sample(),moving,id+' moved while paused');
    }
  }
  update(.1,true,false,null);
  assert.deepEqual(sample(),rest,id+' reduced motion');
}

// Weather must survive the light profile and missing optional scenery.
const root=new T.Group();
root.name='winter-edge';
const motion=sceneryMotion(root,'christmas-garden',false);
const snow=root.getObjectByName('Garden snowfall');
motion(.1,false,false,[8,.34,-4]);
const poses=snow.geometry.attributes.snowPose;
assert.ok(snow.visible && snow.count===192 && poses.array.every(Number.isFinite));
// Each instance carries its centre and its uniform radius.
const initial=poses.array.slice();
for(let i=0;i<snow.count;i++) {
  const {x,y,z,w:r}=new T.Vector4().fromBufferAttribute(poses,i);
  assert(r>=0 && r<=.074 && x>=-3 && x<=31 && y>=0 && y<=10 && z>=-25 && z<=3);
}
const version=poses.version;
motion(.1,false,true,null);
assert.ok(snow.visible && snow.count===96 && version+1===poses.version);
motion(.1,false,false,null);
motion(.1,true,false,null);
assert.ok(!snow.visible);
motion(.1,false,false,initial.subarray(0,3));
assert.equal(poses.getW(0),0,'a flake at the windshield fades away');
motion(.1,true,false,null);
motion(.1,false,false,[8,.34,-4]);
assert.deepEqual(poses.array,initial,'all scales recover when motion resumes');
for(const [id,budget] of [['forest-picnic',12],['christmas-garden',96]]) {
  const scene=new T.Group(), update=sceneryMotion(scene,id,true);
  const [field]=scene.children;
  const leaves=id==='forest-picnic';
  const {poseOrigin,snowPose}=field.geometry.attributes;
  const buffer=leaves ? poseOrigin.data : snowPose;
  function checkFade(i) {
    assert(buffer.array.subarray(i*12,i*12+9).every(n=>n===0),'all three leaf axes must vanish');
  }
  assert.equal(scene.children.length,1);
  assert(leaves ? buffer.isInstancedInterleavedBuffer : buffer.isInstancedBufferAttribute);
  assert(!field.visible && !field.castShadow);
  update(.1,false,true);
  assert(field.visible && field.count===budget);
  const pose=buffer.array.slice(), revision=buffer.version;
  update(0,false,true);
  assert.equal(buffer.version,revision);
  update(.1,false,true);
  if(leaves) {
    assert(poseOrigin.getX(0)>pose[9],'wind moves leaves east');
    assert.notEqual(buffer.array[1],pose[1],'the leaf turns in flight');
  } else assert(buffer.getY(0)<pose[1],'snow falls');
  update(0,true,true);
  assert(!field.visible);
  const origin=leaves ? 9 : 0;
  update(.1,false,true,pose.subarray(origin,origin+3));
  if(leaves) {
    checkFade(0); // No leaves on the windshield.
    const camera=new T.OrthographicCamera(-16,16,13,-13,.1,80);
    camera.position.set(14,9,-11+9*Math.tan(Math.PI/12));
    camera.lookAt(14,0,-11);
    camera.updateMatrixWorld();
    // Put both drivers below the first two leaves, including projection
    // of the leaves' height into the tilted overhead view.
    const players=[0,1].map(i=>({playerIndex:i,x:100*pose[12*i+9],height:0,
      y:100*(-pose[12*i+11]+Math.tan(Math.PI/12)*pose[12*i+10])}));
    update(.1,true,true);
    update(.1,false,true,null,camera,players);
    for(const i of [0,1])checkFade(i); // Clear both projected cars.
  } else assert.equal(buffer.getW(0),0,'no snow on the windshield');
}
const dry=new T.Group();
sceneryMotion(dry,'breakfast',true)(.1,false,true);
assert.equal(dry.children.length,0);
