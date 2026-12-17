import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {readFile,readdir} from 'node:fs/promises';
import {checkMotion} from './check-scenery-motion.mjs';
import {checkSugarBee} from './check-sugar-bee.mjs';
import {simplifyModel} from '../src/studio-models.js';
import assert from 'node:assert/strict';
// The material still needs its texture transform but this test never
// samples the image. Let Three decode the real, quantized mesh buffers.
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'geometry-only', loadTexture:async()=>new T.Texture()}));
// Test the decoded triangles, including Meshopt quantisation and all node
// transforms. A large face can cross a corner even with every vertex outside.
// Metres, east and north. The pond bank and the skates also need clearance.
const footprints={
  'park-edge':[[0,0,3.2,2.4]],
  'forest-edge':[[0,0,3.7,2.7]],
  'winter-edge':[[0,0,3.5,2.8],[3.48,.472,4.78,2.167],[3.82,2.10,4.16,2.65]]
};
function checkClearance(scene,id) {
  const regions=footprints[id.replace(/-grove|-cottage/,'-edge')];
  if(!regions)return;
  const boxes=regions.map(([x,y,u,v])=>new T.Box3(new T.Vector3(x,-1,-v),new T.Vector3(u,5,-y)));
  const face=new T.Triangle();
  scene.updateMatrixWorld(true);
  scene.traverse(n=>{
    if(!n.isMesh)return;
    const {index,attributes:{position}}=n.geometry;
    for(let i=0;i<index.count;i+=3) {
      face.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
      face.a.applyMatrix4(n.matrixWorld);
      face.b.applyMatrix4(n.matrixWorld);
      face.c.applyMatrix4(n.matrixWorld);
      for(const box of boxes)assert.ok(!box.intersectsTriangle(face),id+' crosses a protected area at '+i/3);
    }
  });
}

// Check the decoded models in millimetres, after meshopt quantisation.
// Shoot inwards from each elevation so hidden or back-facing panels cannot pass the test.
function checkCastle(scene) {
  const up=new T.Vector3(0,1,0), east=new T.Vector3(1,0,0), north=new T.Vector3(0,0,-1);
  const centre=new T.Vector3(-570,0,-190), ray=new T.Raycaster();
  function elevation(base,normal) {
    const across=up.clone().cross(normal);
    return (x,h)=>{
      const eye=base.clone().addScaledVector(across,x).addScaledVector(up,h).addScaledVector(normal,40);
      ray.set(eye.multiplyScalar(.001),normal.clone().negate());
      return 40-ray.intersectObject(scene,true)[0]?.distance*1000;
    };
  }
  const eastWall=elevation(centre.clone().addScaledVector(east,66.5),east);
  const westWall=elevation(centre.clone().addScaledVector(east,-66.5),east.clone().negate());
  const back=elevation(centre.clone().addScaledVector(north,75.5),north);
  const gate=elevation(centre.clone().addScaledVector(north,-78),north.clone().negate());
  assert.ok(eastWall(4.4,35)>4 && eastWall(0,34)>3.6,'sea star and eye');
  assert.ok(westWall(0,26)>5.2 && westWall(0,38)>4.3,'pearl and scallop');
  assert.ok(back(-7.4,35)>4 && back(13,38)>3.2,'whale and tail');
  for (const face of [eastWall,westWall,back]) {
    assert.ok(face(12,49)>3.15 && face(-12,49)>3.15,'diamond stitching');
    assert.ok(Math.abs(face(0,56)-3.55)<.15 && face(0,13)>2.8,'spindle and pointed hem');
  }
  assert.ok(gate(0,53)>2.9 && gate(0,18)<-24,'heart above open arch');
  const mast=centre.clone().addScaledVector(east,-58).addScaledVector(north,68);
  const front=elevation(mast,north.clone().negate()), rear=elevation(mast,north);
  for (const x of [10,17,25,37]) {
    assert.ok(Math.abs(rear(-x,162)+front(x,162)-.76)<.06,'continuous double-sided pennant');
  }
  const towers=[[1,1,113],[-1,1,111],[-1,-1,109],[1,-1,112]];
  for (const [x,z,h] of towers) {
    const tower=centre.clone().addScaledVector(east,58*x).addScaledVector(north,68*z);
    for (const n of [east.clone().multiplyScalar(x),north.clone().multiplyScalar(z)]) {
      const face=elevation(tower,n);
      const pane=(u,v)=>face(u,v)-(21-3*(v-16)/(h-32));
      for (const u of [-2,2]) {
        assert.ok(Math.abs(pane(u,66)-.89)<.05 && Math.abs(pane(u,76)-.72)<.05,'both panes clear the recess');
        assert.ok(pane(u,71.6)>1.04 && pane(0,71.6)>1.28,'raised window cross');
      }
    }
  }
}

// The WebGL convention is X east, Y up, Z south. Use the same footprints
// as the source script, with 0.05 mm of tolerance for compression.
function checkSailboats(scene) {
  scene.updateMatrixWorld(true);
  for(const side of [-1,1]) {
    // Distance above the tapered wall, along a radial ray. Work in mm.
    function relief(u,h) {
      const normal=new T.Vector3(side*Math.sin(u/121),0,side*Math.cos(u/121));
      const origin=normal.clone().multiplyScalar(.16);
      origin.y=h*.001;
      const [hit]=new T.Raycaster(origin,normal.negate(),0,.07).intersectObject(scene,true);
      return hit ? 160-hit.distance*1000-(106.3+.122*h) : -Infinity;
    }
    for(const x of [-26,0,26])assert(relief(x,84)>7,'raised porthole');
    assert(relief(-58,88)>4 && relief(58,88)>4 && relief(0,66)<0,'curved hull above the water');
    assert(relief(0,140)>3 && relief(0,184)>7 && relief(18,184)>4,'mast, star and flag');
    assert(relief(-15,145)>4 && relief(16,149)>5 && relief(-4,130)<0 && relief(4,130)<0,
      'a gap between each sail and the mast');
    assert(relief(25,137)>7 && relief(35,137)>7 && relief(30,137)<6 && relief(30,131)>8,
      'two lobes and a notch above the heart on the sail');

    // Look along the local normal of the paper boat, under the grip.
    function cloth(u,h) {
      const normal=new T.Vector3(.14,0,-.98).normalize().multiplyScalar(side);
      const origin=new T.Vector3(-4-.98*u,190+h,-46-.14*u);
      origin.addScaledVector(normal,14).multiplyScalar(.001);
      const [hit]=new T.Raycaster(origin,normal.negate(),0,.028).intersectObject(scene,true);
      return hit ? 14-hit.distance*1000 : -Infinity;
    }
    assert(cloth(0,95)>1 && cloth(0,130)>2,'toothpick and golden finial');
    assert(cloth(9,114)>1.3 && cloth(9,119)<.8 && cloth(9,119)>.4,
      'raised heart on each side of the pennant');
    assert(side*cloth(34,114)>2 && Number.isFinite(cloth(42,114)) && cloth(48,114)===-Infinity,
      'fold and pointed tip of the pennant');
  }
}

function checkSandToys(scene,points) {
  checkSailboats(scene);
  const castle=[],pail=[],rake=[],pier=[];
  const deck=x=>45*(1-Math.abs(x-100)/420);
  for (const p of points) {
    if (p.z < -509) {
      assert.ok(Math.abs(p.x-100)<=420.05 && Math.abs(p.z+690)<=180.05 &&
        p.y>=-.05 && p.y<=deck(p.x)+1.29,'pier must follow the original wooden hump');
      pier.push(p);
    } else if (p.x < -300) {
      assert.ok(Math.abs(p.x+570)<=80.05 && Math.abs(p.z+190)<=90.05 && p.y<=175.45,'castle limits');
      castle.push(p);
    } else if (p.x > 300) {
      assert.ok(Math.abs(p.x-670)<=200.05 && Math.abs(p.z-460)<=47.55 && p.y<=36.05,'rake limits');
      rake.push(p);
    } else {
      // The original handle pivots extend 0.12 mm beyond the pail.
      assert.ok(Math.hypot(p.x,p.z)<=150.17 && p.y<=363.5,'pail limits');
      pail.push(p);
    }
  }
  // Sample both ends of the varnished area across all twelve planks.
  for (let i=0;i<12;i++) for (const edge of [1,69]) {
    const x=-320+i*70+edge;
    for (const z of [-840,-690,-540]) {
      assert.ok(pier.some(p=>Math.abs(p.x-x)<.05 && Math.abs(p.z-z)<.05 &&
        Math.abs(p.y-deck(x)-.95)<.05),'missing plank at '+[x,z]);
    }
  }
  for (const side of [-1,1]) for (const x of [-54,23,100,177,254]) {
    const lip=pier.filter(p=>Math.abs(p.x-x)<10 && Math.abs(p.z+690-side*179.83)<.05);
    const center=deck(x)*.46;
    assert.ok(lip.some(p=>p.y>center+5) && lip.some(p=>p.y<center-5),'missing porthole at '+[x,side]);
  }
  for (const prop of [castle,pail,rake,pier]) assert.ok(prop.some(p=>p.y<=.05),'sand contact');
  // Exclude the taller pennant at the back, the handle above the paper
  // boat and the old stripe in the middle of the moulded grip.
  assert.ok(castle.some(p=>p.y>137 && Math.abs(p.x+570)<16 && p.z> -202),'crown');
  for (const side of [-1,1]) {
    assert.ok(castle.some(p=>p.y>128.9+side*6 && Math.abs(p.x+570-side*48)<11 && Math.abs(p.z+160)<12),'claw');
  }
  assert.ok(pail.some(p=>p.y>340 && p.z>45 && p.x<0),'whale spout');
  assert.ok(pail.some(p=>p.y>313 && p.x>87 && p.z>0),'tail fluke');
  assert.ok(rake.some(p=>p.y>34 && Math.abs(p.x-796)<4 && p.z<430),'fish bubbles');

  // Probe the visible relief on the packaged turtle, not hidden vertices
  // inside the wooden grip. Its nose points west towards the pail.
  const ray=new T.Raycaster();
  function top(x,offset) {
    ray.set(new T.Vector3(x,40,460+offset).multiplyScalar(.001),new T.Vector3(0,-1,0));
    return 40-ray.intersectObject(scene,true)[0]?.distance*1000;
  }
  function face(y,offset) {
    ray.set(new T.Vector3(450,y,460+offset).multiplyScalar(.001),new T.Vector3(1,0,0));
    return 450+ray.intersectObject(scene,true)[0]?.distance*1000;
  }
  assert.ok(top(540,0)>35.5 && top(549,0)<35,'heart above the shell');
  assert.ok(face(20.4,0)<470.7,'raised smile');
  for(const sign of [-1,1]) {
    assert.ok(face(27,sign*11)<face(27,sign*8),'raised eye');
    for(const x of [511,569]) {
      assert.ok(top(x,sign*36)>8,'paddle');
    }
    assert.ok(Number.isNaN(top(540,sign*36)),'clear gap between paddles');
  }
}

// Coordinates are relative to the fir, in millimetres. The six hangers
// sit between existing bulbs. Only the trunk enters the driving space.
function checkFirNeighbours(scene) {
  const ray=new T.Raycaster();
  // Millimetres from the trunk axis. Check the first surface visible
  // from outside, even if a bough or a cap would hide the detail.
  function probe(angle,x,h,finish,minDepth,start=120) {
    const normal=new T.Vector3(Math.cos(angle),0,-Math.sin(angle));
    const right=new T.Vector3(normal.z,0,-normal.x);
    const origin=new T.Vector3(0,h,0).addScaledVector(normal,start).addScaledVector(right,x);
    ray.set(origin.multiplyScalar(.001),normal.negate());
    const first=ray.intersectObject(scene,true)[0];
    const label='fir detail at '+[angle,x,h];
    assert.equal(first?.object.material.name,finish,label);
    assert.ok(start-first.distance*1000>minDepth,label+' relief');
  }
  probe(-.77,0,102,'Glow',108);       // Door star
  probe(-.77,24,82,'Metal',111);      // Knob
  probe(-.77,0,66,'Soft',107);        // Letter slot
  probe(3.28,0,86,'Soft',106);        // Sash
  probe(3.28,-12,71,'Soft',103.4);    // Kitten
  probe(3.28,-10,72,'Glow',103.8);    // Eye
  probe(3.28,16,99,'Glow',102.9);     // Unobstructed pane
  // The little owl looks out over the ice. At each foot the gold must
  // meet the snow, without a strip of dark hollow visible between them.
  probe(1.21,0,124,'Metal',113.7);    // Beak
  probe(1.21,6,116,'Metal',111.2);    // Scarf star
  for(const s of [-1,1]) {
    probe(1.21,s*7.2,128,'Enamel',111.5);
    probe(1.21,s*7.2-1,129.8,'Soft',111.7); // Catchlight
    probe(1.21,s*11.4,122.8,'Enamel',110);
    probe(1.21,s*12.5,112,'Soft',108.7);
    probe(1.21,s*6,102,'Metal',108.7);
    probe(1.21,s*6,100,'Metal',106);
    probe(1.21,s*6,99,'Soft',106.5);
  }
  // Robin, penguin and fox. Their noses should project beyond the
  // globe and the two enamel eyes should face the same part of the road.
  for(const [animal,angle,h,r,depth] of [
    ['robin',-.5946,235.64,24,379],['penguin',1.6875,332.91,28.95,368],['fox',3.9697,449.42,27.98,344]
  ]) {
    probe(angle,0,h-r*(animal==='fox' ? .19 : .13),'Soft',depth,390);
    for(const s of [-1,1]){
      probe(angle,s*.4*r,h+.15*r,'Enamel',depth-.46*r,390);
      if(animal==='fox')probe(angle,s*.65*r,h+.85*r,'Soft',325,390);
    }
  }
}

function checkFir(points,enamel) {
  assert.ok(points.every(p=>Math.hypot(p.x,p.z)<=380.05 && (p.y>=105 || Math.hypot(p.x,p.z)<=115.05)),
            'fir must clear the road and stay within the former canopy');
  assert.ok(Math.abs(Math.max(...points.map(p=>p.y))-1420)<.05,'star at 1.42 m');

  // Separate by finish before measuring. Needles, snow and the wire can
  // overlap a biscuit in projection but never use its enamel.
  for(const [x,y,z] of [[142,513,324],[96,366,-346]]) {
    const biscuit=enamel.filter(p=>Math.hypot(p.x-x,p.z-z)<67 && p.y>=y-148 && p.y<y+1);
    const hands=biscuit.filter(p=>p.y<y-39 && p.y>y-94);
    const boots=biscuit.filter(p=>p.y<y-106);
    const eyes=biscuit.filter(p=>p.y>y-39);
    for(const [part,width] of [[hands,98],[boots,56],[eyes,25]]) {
      const span=new T.Box3().setFromPoints(part).getSize(new T.Vector3());
      assert.ok(Math.hypot(span.x,span.z)>width,'missing gingerbread detail near '+[x,y,z]);
    }
  }
  for(const [x,y,z] of [[312,523,142],[-281,684,81],[-27,859,-228],[-21,976,193]]) {
    const candy=enamel.filter(p=>Math.hypot(p.x-x,p.z-z)<62 && p.y>y-130 && p.y<y+12);
    const hook=candy.filter(p=>p.y>y-36);
    const span=new T.Box3().setFromPoints(hook).getSize(new T.Vector3());
    assert.ok(Math.hypot(span.x,span.z)>49 && candy.some(p=>p.y<y-98),'missing candy cane near '+[x,y,z]);
  }
  const face=enamel.filter(p=>p.y>1290);
  for(const sign of [-1,1]) {
    const side=face.filter(p=>sign*p.z>6);
    assert.ok(side.some(p=>p.x< -16) && side.some(p=>p.x>16),'star faces both ways');
  }
}

// In millimetres relative to the veneer on OutdoorArt's four bench boards.
// Check both ends of each tyre's flat contact, not just the bounding box
// of the plane. A ten-sided tyre left an air gap under the main gear.
function checkParkBench(scene,points) {
  const seat = points.map(p=>[p.x-960, -p.z-2890, p.y-353.25]);
  function near(x,y,z,r) {
    return seat.some(([a,b,c])=>Math.abs(a-x)<r && Math.abs(b-y)<r && Math.abs(c-z)<.08);
  }
  for (const [x,y,r,board] of [[-272.2,-39.6,29,-40],[-165,-120,29,-125],[-104.6,72.2,14,45]]) {
    for (const side of [-1,1]) {
      const a=x+4.8*side, b=y-3.6*side;
      assert.ok(Math.abs(b-board)<37 && near(a,b,0,.1),'biplane wheel off the bench at '+x);
    }
    const tread=seat.filter(([a,b,c])=>Math.hypot(a-x,b-y)<r+2 && c>0.1 && c<2*r+.1);
    assert.ok(tread.length>12 && near(x+4.8,y-3.6,2*r,.1),'missing round tyre at '+x);
  }
  assert.ok(near(176,9,0,.1),'schoolbag base');
  // Pampy faces the sand, while the fuselage is diagonal. Probe the
  // silhouette from the front in mm, just behind the upper wing.
  const ray=new T.Raycaster();
  function front(x,h,depth,label) {
    ray.set(new T.Vector3(816.4+x,560.25+h,-2855).multiplyScalar(.001),new T.Vector3(0,0,-1));
    const hit=ray.intersectObject(scene,true)[0];
    assert.ok(hit && Math.abs(2910.2+hit.point.z*1000-depth)<.5,'Pampy '+label);
  }
  front(0,0,54,'nose');
  front(0,-23,45,'tongue');
  front(-5.4,-47,38.7,'heart above scarf');
  for (const s of [-1,1]) {
    front(15*s,9,35,'eye');
    front(15*s-1.7,12,35.6,'catchlight');
    front(33*s,0,14.5,'ear');
    // Both paws must protrude from the cockpit, 125 mm above the bench.
    ray.set(new T.Vector3(802.6+80*s,478.25,-2891.8+60*s).multiplyScalar(.001),
      new T.Vector3(-.8*s,0,-.6*s));
    const paw=ray.intersectObject(scene,true)[0];
    assert.ok(paw && Math.abs(100-paw.distance*1000-30.2)<.5,'Pampy paw over rim');
    assert.ok(near(176+126*s,-17,387,.1),'fox ear');
    assert.ok(seat.some(([x,y,z])=>
      Math.abs(x-420*s)<20 && Math.abs(y-130)<20 && z>447 && z<460),'bench finial');
  }
}

// The cream wall must meet the underside of each cap with no daylight.
// Cast from the clearing on all three sides after compression, in mm.
function checkWoodlandPost(scene) {
  const ray=new T.Raycaster();
  function surface(x,y,z,dx,dz) {
    ray.set(new T.Vector3(x,y,z).multiplyScalar(.001),new T.Vector3(dx,0,dz));
    return ray.intersectObject(scene,true)[0]?.distance*1000;
  }
  for (const [x,z,dx,dz,h] of [[345,183,0,1,194],[3883,-860,1,0,241],[3390,-2883,0,-1,224]]) {
    for (const side of [-.2,0,.2]) {
      for(let height=49;height<=72;height++) {
        const depth=surface(x-h*(.65*dx+side*dz),height*h/100,z-h*(.65*dz-side*dx),dx,dz);
        const near=height<58 ? .28 : .09;
        assert.ok(depth>near*h && depth<.47*h,'open roof on cabin '+[x,z,side,height]);
      }
    }
  }
  const east=(north,height)=>3700+surface(3700,height,-north,1,0);
  // The folded letter protrudes below the slot. The second envelope
  // travels above the shell, between the lip of the bag and the bank.
  assert.ok(east(988,82)+2<east(988,92) && east(988,92)<3772,'letter in pillar box');
  assert.ok(east(1261,205)<3842,'letter on shell');
  for (const north of [1031,1148]) {
    assert.ok(east(north,216)<3850,'courier antenna '+north);
  }
  // Sample both turns of the raised spiral against the shell ellipsoid.
  for(const i of [3,10,18,24,33,39]) {
    const a=.65+.294*i,r=.035+.0235*i;
    const x=east(1209-91*r*Math.cos(a),105+92*r*Math.sin(a));
    const relief=3862-69*Math.sqrt(1-r*r)-x;
    assert.ok(relief>3 && relief<7,'spiral detached or buried at '+i);
  }
}

// The ducks are all part of the fixed shore mesh. Cast down through its
// decoded triangles, including the material split between water and grass.
function checkPond(scene,points) {
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  function height(x,z) {
    ray.ray.origin.set(x/1000,1,z/1000);
    const [hit]=ray.intersectObject(scene);
    assert.ok(hit,'Missing pond at '+[x,z]);
    return hit.point.y*1000;
  }
  for(const [x,z] of [[1660,837],[1510,662],[1680,1010],[2000,660]]) {
    assert.ok(Math.abs(height(x,z)+48)<.1,'Water at '+[x,z]);
  }
  for(const [x,z,r,top] of [[1415,788,1,245],[1753,932,.79,155],[2040,785,.74,140]]) {
    const hull=points.filter(p=>Math.hypot(p.x-x,p.z-z)<126*r && p.y< -49);
    assert.ok(hull.length>=10 && hull.every(p=>Math.abs(p.y+48+4*r)<.1),
      'Moulded hull must meet the waterline at '+[x,z]);
    const high=Math.max(...points.filter(p=>Math.hypot(p.x-x,p.z-z)<103*r).map(p=>p.y));
    assert.ok(high>top && high<top+12,'Missing bonnet or tuft at '+[x,z]);
  }
  for(const [x,z] of [[1275,586],[2096,610]]) {
    assert.ok(Math.abs(height(x,z)+20)<.1,'Lily at '+[x,z]);
  }
  // The caps of both sandstone sizes must face up. A reversed ring still
  // has the same extent, but only the low bank is visible from above.
  for(const [x,z,a,b] of [[2527,865,2507,802],[2279,563,2225,526],
      [1032,499,997,555],[965,737,944,800],[899,969,920,1031],
      [1220,1242,1281,1267],[1769,1297,1832,1276],[2339,1086,2399,1058]]) {
    assert.ok(Math.abs(height(x,z)+2.24)<1,'Large pond stone at '+[x,z]);
    assert.ok(Math.abs(height(a,b)+15.29)<1,'Small pond stone at '+[a,b]);
  }
  for(const [x,z] of [[1180,1048],[1227,1041],[2205,981]]) {
    assert.ok(points.some(p=>Math.hypot(p.x-x,p.z-z)<5 && Math.abs(p.y+48)<.1),
      'Bulrush stem at '+[x,z]);
  }
}

function checkSkates(scene,points) {
  // Probe the packed GLB from the front of each skate. The shoes have
  // independent headings and the two heads tilt in opposite directions.
  const rad=T.MathUtils.degToRad;
  for (const [x,y,angle,sleeping] of [[-124,-72.4,-23,false],[-74,75.6,-34,true]]) {
    const boot=new T.Matrix4().makeRotationX(-Math.PI/2)
      .multiply(new T.Matrix4().makeTranslation(x,y,0))
      .multiply(new T.Matrix4().makeRotationZ(rad(angle)));
    const head=boot.clone().multiply(new T.Matrix4().makeTranslation(-45.5,0,sleeping?298:305))
      .multiply(new T.Matrix4().makeRotationX(rad(sleeping?-13:6)))
      .multiply(new T.Matrix4().makeRotationY(rad(sleeping?4:-9)));
    function depth(frame,across,up) {
      const origin=new T.Vector3(100,across,up).applyMatrix4(frame).multiplyScalar(.001);
      const ray=new T.Raycaster(origin,new T.Vector3(-1,0,0).transformDirection(frame));
      const [hit]=ray.intersectObject(scene,true);
      return hit ? 100-hit.distance*1000 : -Infinity;
    }
    const local=boot.clone().invert();
    const shoe=points.map(p=>p.clone().applyMatrix4(local)).filter(p=>Math.abs(p.y)<75);
    assert.ok(shoe.some(p=>Math.abs(p.z)<.1),'blade on snow '+angle);
    assert.ok(shoe.some(p=>Math.abs(p.z-212.5)<.1 && Math.abs(p.x+45.5)<35),
      'plush seated below the rolled cuff '+angle);
    assert.ok(depth(head,0,-6)>47,'nose projects past muzzle '+angle);
    assert.ok(depth(head,-25,62)>0,'left ear '+angle);
    assert.ok(depth(head,sleeping?36:25,sleeping?55:62)>0,'right ear '+angle);
    assert.ok(depth(head,0,62)===-Infinity,'space between ears '+angle);
    assert.ok(depth(boot,28.5,255)>20,'paw over cuff '+angle);
    if(!sleeping)assert.ok(depth(boot,-61,284)>-8,'raised paw above the left side of the cuff');
    // Start just outside the badge so the other boot cannot hide it.
    for (const side of [-1,1]) {
      const normal=new T.Vector3(0,-side,0).transformDirection(boot);
      function relief(u,v) {
        const origin=new T.Vector3(-60+u,67*side,167.8+v).applyMatrix4(boot).multiplyScalar(.001);
        const [hit]=new T.Raycaster(origin,normal).intersectObject(scene,true);
        return hit ? 67-hit.distance*1000 : -Infinity;
      }
      for (const x of [-4.6,4.6]) assert.ok(relief(x,1.9)>56,'star eye '+angle+' / '+side);
      assert.ok(relief(0,-2.8)>56,'star smile '+angle+' / '+side);
    }
  }
  // Vertical probes in each mitten's own frame (mm), through the
  // front-facing triangles of the packed appliqué, not its bounding box.
  for (const [x,y,angle,side] of [[106.9,-13.2,-12,-1],[213.4,5.4,15,1]]) {
    const frame=new T.Matrix4().makeRotationX(-Math.PI/2)
      .multiply(new T.Matrix4().makeTranslation(x,y,0))
      .multiply(new T.Matrix4().makeRotationZ(rad(angle)));
    function height(u,v) {
      const origin=new T.Vector3(u,v,130).applyMatrix4(frame).multiplyScalar(.001);
      const [hit]=new T.Raycaster(origin,new T.Vector3(0,-1,0)).intersectObject(scene,true);
      return hit ? 130-hit.distance*1000 : -Infinity;
    }
    assert.ok(height(6*side,8.8)>80 && height(0,-13.8)>78,'pom-pom and hat brim '+side);
    assert.ok(height(-5.6*side,-30)>76 && height(5.6*side,-30)<73,'inward carrot '+side);
    for (const sign of [-1,1]) {
      const eye=height(9.6*sign,-24.9);
      assert.ok(side<0 ? eye>75 : eye>73 && eye<74 && height(9.6*sign,-26.3)>74,
        'awake and sleeping snowmen '+side);
      assert.ok(height(29.9*sign,-8.8)>72,'snow crystal '+side);
    }
    assert.ok(height(0,-42.5)>66 && height(0,-50)<59,'scarf above the patterned hem '+side);
    assert.ok(height(26*side,-51)>57 && height(-26*side,-51)<55,'scarf towards thumb '+side);
  }
}

// Probe the first surface seen from the road, not just the location of
// the fittings. An overlapping bract could otherwise hide an entire pane.
function checkLadybirdHome(scene) {
  const ray=new T.Raycaster();
  function depth(angle,x,h) {
    const normal=new T.Vector3(Math.cos(angle),0,-Math.sin(angle));
    const start=new T.Vector3(-Math.sin(angle)*x,h,-Math.cos(angle)*x);
    ray.set(start.addScaledVector(normal,100).multiplyScalar(.001),normal.negate());
    return 100-ray.intersectObject(scene,true)[0]?.distance*1000;
  }
  const front=-1.82;
  const door=(x,h)=>depth(front,x,h);
  assert.ok(door(0,2)>73 && door(0,9)<65,'step below door');
  assert.ok(door(1,51)>67 && door(1,39)<65,'heart above the letter');
  assert.ok(door(17,31)>68 && door(17,19)<64,'raised handle');
  assert.ok(door(2,20)>door(2,25)+3 && door(2,25)>65,'letter tucked inside slot');
  for(const angle of [front-1.42,front+1.42]) {
    const at=(x,h)=>depth(angle,x,h);
    assert.ok(at(0,57)>68.8 && at(6,63)<68 && at(18,57)>71,'window frame and recessed pane');
    assert.ok(at(0,25)>68.8 && at(0,17)<67,'planter lip');
    for(const x of [-11,0,11])assert.ok(at(x,x===0?32:31)>69,'flower centre');
  }
}

// Undo the basket's fit on both sides. A probe measures the first face
// seen from outside, including any ribbon passing over the clasp.
function checkButterfly(scene) {
  // Read the two faces of the folded wings in the tilted frame of the
  // butterfly. Fit its front rim to the same scale as the hamper.
  const ray=new T.Raycaster();
  const normal=new T.Vector3(.6*12*1.011/13,5/13,.8*12*.884/13);
  function relief(x,y,side=1) {
    const r=22-5*y/13;
    const p=new T.Vector3((167+.8*x+.6*r)*1.011,415+12*y/13-.89,(37-.6*x+.8*r)*.884);
    ray.set(p.addScaledVector(normal,50*side).multiplyScalar(.001),normal.clone().normalize().multiplyScalar(-side));
    const [hit]=ray.intersectObject(scene,true);
    return hit ? side*(50-hit.distance*1000/normal.length()) : NaN;
  }
  assert.ok(relief(0,14)>11 && relief(0,14,-1)<-7,'rounded head above the flask');
  for (const s of [-1,1]) {
    assert.ok(relief(s*18,35)>2.5 && relief(s*5,15)>12,'feelers and eyes');
    const spot=s*32;
    assert.ok(Math.abs(relief(spot,-10)+11.31)<.12 && Math.abs(relief(spot,-10,-1)+17.55)<.12,
      'raised eyespot on both sides of the hindwing');
    assert.ok(Math.abs(relief(s*38,16)+10.02)<.12 && Math.abs(relief(s*38,16,-1)+14.92)<.12,
      'gold cell on both sides of the forewing');
    assert.ok(relief(s*54,32)>-16.5 && relief(s*20,0)-relief(s*20,0,-1)>6,
      'dotted tip and layered wing roots');
  }
}

function checkHamper(scene) {
  const ray=new T.Raycaster();
  function depth(x,h,rear=false) {
    const fit=rear ? -.957 : .884;
    const eye=new T.Vector3(x*1.011,h-.89,250*fit);
    ray.set(eye.multiplyScalar(.001),new T.Vector3(0,0,rear ? 1 : -1));
    return 250-ray.intersectObject(scene,true)[0]?.distance*1000/Math.abs(fit);
  }
  function height(x,y) {
    const eye=new T.Vector3(x*1.011,500-.89,-y*(y>0 ? .957 : .884));
    ray.set(eye.multiplyScalar(.001),new T.Vector3(0,-1,0));
    return 500-ray.intersectObject(scene,true)[0]?.distance*1000;
  }
  const tie=(x,h)=>depth(x,h,true)-175-.048*h;
  for (const s of [-1,1]) {
    assert.ok(depth(s*10,153)>207.4 && depth(s*7,144)>207.4,'ladybird spots');
    assert.ok(depth(s*6,166)>206.5 && depth(s*16,182)>201,'eyes and antennae');
    assert.ok(Math.abs(depth(s*21,155)-205)<.08,'brass rim clear of the loops');
    assert.ok(depth(s*56,78)>182 && depth(s*73,90)>182 && depth(s*70,78)<179,'forked ribbon');
    assert.ok(tie(s*18,167)>7.8 && tie(s*11,167)<5,'buckle and leather inset');
    assert.ok(height(0,s*48.6)>443.7 && height(s*18,0)>444,'daisy on the wide grip');
  }
  assert.ok(tie(0,167)>8.6 && tie(0,178)<5.2,'heart inside the frame');
  assert.ok(height(0,0)>450.4 && height(0,0)<451,'central daisy under the original crown');
}

// Look towards the bird from the far corner of the hamper. Undo the
// fitted width and depth of the basket so the probes read in workshop mm.
function checkBlueTit(scene) {
  const forward=new T.Vector3(.8*1.011,0,-.6*.957);
  const ray=new T.Raycaster();
  function relief(x,h) {
    const point=new T.Vector3((205-.6*x)*1.011,228+h-.89,-(141+.8*x)*.957);
    ray.set(point.addScaledVector(forward,90).multiplyScalar(.001),forward.clone().normalize().negate());
    return 90-ray.intersectObject(scene,true)[0]?.distance*1000/forward.length();
  }
  assert.ok(relief(0,85)>55 && relief(0,89)>47,'two sides of the beak');
  assert.ok(relief(6,45)>66 && relief(6,24)<32,'cherry above the breast');
  assert.ok(relief(6,62)>54 && relief(-10,66)>54,'stem and leaf');
  for(const s of [-1,1]) {
    assert.ok(relief(s*20,91)>41 && relief(s*20,108)<32,'eye below the blue crown');
    assert.ok(relief(s*32,48)>6,'folded wing');
    assert.ok(relief(s*14,3)>20,'foot on the rim');
  }
}

function checkPlush(scene,points) {
  const body=scene.getObjectByName('Body'), head=scene.getObjectByName('Head');
  assert.ok(head.position.distanceTo(new T.Vector3(.037605,.123457,0))<.00005,'keep the head joint');
  assert.ok(points.every(p=>Math.abs(p.x)<150.05 && Math.abs(p.z)<92.25 &&
    p.y>-.05 && p.y<280),'stay inside the original plush bounds');
  const ray=new T.Raycaster();
  for (const side of [-1,1]) {
    // The feathers and fastening must stay on the body in either pose.
    function relief(x,y) {
      ray.set(new T.Vector3(x,y,side*120).multiplyScalar(.001),new T.Vector3(0,0,-side));
      const hit=ray.intersectObject(body,true)[0];
      return hit ? 120-hit.distance*1000 : 0;
    }
    const fan=[relief(-37,181),relief(-49,157),relief(-33,134)];
    assert.ok(fan[0]>74 && fan[1]>fan[0]+3 && fan[2]>fan[1]+2,'three overlapping feathers');
    const notch=relief(12,126);
    assert.ok(notch>68 && Math.min(relief(6,122),relief(18,122))>notch+6 &&
      relief(12,108)>83,'two lobes and the point of the padded heart');
    assert.ok(Math.abs(relief(-42,94)-73.4)<1,'exposed gold star');
  }
}

function checkChick(scene,id) {
  // Probe the exported, quantised icing in millimetres. Each plate has
  // its own heading, and the tips of the two swirls lean opposite ways.
  const asleep=id==='tartine.glb';
  const [x,z,angle]=asleep ? [71,18,-1.19] : [-22,69,-.83];
  const origin=new T.Vector3(x,0,z);
  const front=new T.Vector3(Math.cos(angle),0,-Math.sin(angle));
  const right=new T.Vector3(-Math.sin(angle),0,-Math.cos(angle));
  const up=new T.Vector3(0,1,0);
  function depth(across,height,fromAbove=false) {
    const axis=fromAbove ? up : front;
    const offset=fromAbove ? 45 : 20;
    const p=origin.clone().addScaledVector(right,across).addScaledVector(up,height)
      .addScaledVector(axis,offset).multiplyScalar(.001);
    const [hit]=new T.Raycaster(p,axis.clone().negate()).intersectObject(scene,true);
    return hit ? offset-hit.distance*1000 : -Infinity;
  }
  const tip=asleep ? -6 : 6;
  assert.ok(depth(tip,0,true)>36.5 && depth(-tip,0,true)<32,id+' piped tip');
  assert.ok(depth(0,21.8)>16 && depth(0,14.4)>17,id+' beak and bow knot');
  for (const side of [-1,1]) {
    assert.ok(depth(side*6,4.3)>17 && depth(side*16,11)>4,id+' feet and wings');
    assert.ok(depth(side*5.3,14.4)>15.8,id+' bow loop facing outwards');
    const lid=depth(side*5.3,23.3), brow=depth(side*5.3,25.1);
    assert.ok(asleep ? lid>11.9 && lid<12.4 && brow<11.6 : lid>12.7 && brow>12.4,
      id+' chocolate eyes');
  }
}

// In the exported Y-up frame, shoot from the front of the train or
// the dolls. Stop before the next row of toys in this shared mesh.
function checkBedroom(scene,id) {
  const depth=(x,y,z=0)=>{
    const p=new T.Vector3(x,y,z+60).multiplyScalar(.001);
    const [hit]=new T.Raycaster(p,new T.Vector3(0,0,-1),0,.08).intersectObject(scene,true);
    return hit ? 60-hit.distance*1000 : -Infinity;
  };
  if(id==='nursery.glb') {
    assert(depth(169,157)>6 && depth(161,164)>8,'cotton seated in the chimney');
    assert(depth(149,174)>6 && depth(129,200)>6 && depth(149,209)>-2,
      'large heart, point and both lobes');
    assert(depth(138,205)===-Infinity && depth(164,181)===-Infinity,
      'notch and gap between the two hearts');
    assert(depth(176,181)>4 && depth(185,181)>2 && depth(173,174)>5,
      'smaller heart leaning forwards');
    return;
  }
  // The original shoe ends 40 mm in front of the doll. The trim wraps
  // around it, with the knot standing proud of the two bow loops.
  for(const [cx,z] of [[962.5,-612.5],[2025,-2250]])for(const foot of [-32,32]) {
    const x=cx+foot;
    assert(depth(x,11,z)>40 && depth(x,29,z)>37,'rounded sole and heart clasp');
    for(const edge of [-9,9])assert(depth(x+edge,26,z)>34,'both loops of the bow');
  }
}

function checkRadio(scene) {
  scene.updateMatrixWorld(true);
  // In the handle's local frame (mm), facing the front of the radio.
  const a=-.11,front=new T.Vector3(Math.sin(a),0,Math.cos(a));
  const depth=(x,z)=>{
    x-=32; // Clip offset along the handle.
    const origin=new T.Vector3(450+x*Math.cos(a),z,-170-x*Math.sin(a));
    origin.addScaledVector(front,95).multiplyScalar(.001);
    const [hit]=new T.Raycaster(origin,front.clone().negate(),0,.18).intersectObject(scene,true);
    return hit ? 95-hit.distance*1000 : -Infinity;
  };
  assert(depth(0,261)>14 && depth(0,300)>52,'handle and pink nose');
  assert(depth(0,338)>43 && depth(0,363)===-Infinity && depth(0,373)>-2,
    'raised centre stripe, space over the crown and padded headband');
  for(const s of [-1,1]) {
    assert(depth(s*25,261)>25 && depth(s*26,268)>28,'paw curled around the strap');
    assert(depth(s*37,351)>22 && depth(s*44,371)>14,'ear lining and pointed tip');
    assert(depth(s*22,312)>47 && depth(s*7,294)>49,'eye and muzzle');
    assert(depth(s*67,310)>18 && depth(s*60,330)>11 && depth(s*83,310)===-Infinity,
      'earpiece, cushion and clearance at the side');
  }
}

// Seat height, helmet scale and passenger shelf, in Blender millimetres.
// The packaged body is expressed in helmet units around the driver's seat.
const cabins={
  'bob.glb':[196,102,209.44],
  'prune.glb':[185,90,199.23],
  'baron.glb':[196,94,205.59]
};
function checkCabin(scene,id) {
  const [seat,scale,shelf]=cabins[id];
  scene.updateMatrixWorld(true);
  let draws=0;
  scene.traverse(n=>{if(n.isMesh)draws++});
  assert.equal(draws,7,id+' body and head batches');
  const body=scene.getObjectByName('Body');
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(-1,0,0));
  // Look through the windscreen. The keepsake sits 65 mm forward and
  // 73 mm across from the seat. A clear gap should reveal the backrest.
  function depth(u,v) {
    ray.ray.origin.set(200,shelf+v-seat,73-u).divideScalar(scale);
    const [glass,hit]=ray.intersectObject(body,true);
    assert.equal(glass?.object.material.name,'Glass',id+' windscreen');
    assert.ok(hit && (hit.distance-glass.distance)*scale>40,id+' glass clearance');
    return hit.point.x*scale-65;
  }
  assert.ok(depth(73,5)>20 && depth(73,5)>depth(73,7)+2,id+' instrument hood');
  if(id==='bob.glb') {
    assert.ok(depth(-3,24)>13 && depth(4,16)>14,'whale and cheek');
    assert.ok(depth(-27,33)>0 && depth(-25,28)<-80,'raised tail');
    assert.ok(depth(2,44)>0 && depth(2,46)<-80,'spout');
  } else if(id==='prune.glb') {
    assert.ok(depth(-20,12)>3 && depth(-9,38)>-9 && depth(0,41)<-80,'tilted map');
    assert.ok(depth(8,38)<-13 && depth(15,38)>-13,'fold and finish flag');
  } else {
    assert.ok(depth(0,59)>3 && depth(0,51)>4.5 && depth(13,47)<-80,'crown and gem');
    assert.ok(depth(0,31)>12 && depth(0,16)>11 && depth(13,12)>9,'moustache and bow');
  }
}

function checkMiniature(scene,id) {
  if(cabins[id])return checkCabin(scene,id);
  if(id==='garage.glb')return checkRadio(scene);
  const pastry=id==='croissant.glb' || id==='tartine.glb';
  if (!pastry && !['plush.glb','fir.glb','forest-edge.glb','winter-edge.glb','picnic.glb','pinecone.glb','sandbox.glb','park-edge.glb','park-grove.glb','skates.glb'].includes(id)) return;
  const basket=id==='picnic.glb';
  const points=[],enamel=[],p=new T.Vector3();
  let faces=0,draws=0;
  scene.updateMatrixWorld(true);
  scene.traverse(n=>{
    if (!n.isMesh) return;
    draws++;
    faces+=n.geometry.index.count/3;
    const {position}=n.geometry.attributes;
    for (let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(n.matrixWorld).multiplyScalar(1000);
      points.push(p.clone());
      if (id==='fir.glb' && n.material.name==='Enamel') enamel.push(points.at(-1));
    }
  });
  if (pastry) {
    assert.ok(faces<9000 && draws===2,id+' pastry budget');
    assert.ok(points.every(p=>Math.hypot(p.x,p.z)<109.1 && p.y>=-.05),id+' dish footprint');
    if(id==='tartine.glb')checkSugarBee(scene,id);
    return checkChick(scene,id);
  }
  if (id==='forest-edge.glb') {
    assert.ok(faces<=23893 && draws===2,id+' previous mesh budget including the moving birch');
    return checkWoodlandPost(scene);
  }
  if (id==='plush.glb') {
    assert.ok(faces<=11892 && draws===4,id+' original budget including the moving head');
    return checkPlush(scene,points);
  }
  if (id==='park-edge.glb') {
    assert.ok(faces<=23936 && draws===5,id+' existing mesh budget including tree and pinwheels');
    return checkPond(scene,points);
  }
  if (id==='park-grove.glb') {
    assert.ok(faces<=23298 && draws===3,id+' previous mesh budget including bird and breeze');
    return checkParkBench(scene,points);
  }
  if (id==='winter-edge.glb') {
    assert.ok(faces<=23553 && draws===7,id+' previous mesh budget including moving parts');
    return;
  }
  const bounds=new T.Box3().setFromPoints(points);
  assert.ok(bounds.min.y>=-.05 && bounds.min.y<.25,id+' ground contact');
  if (id==='skates.glb') {
    assert.ok(faces<=18000 && draws===3,'skating set mesh budget');
    assert.ok(new T.Box3(new T.Vector3(-246,-.05,-169),new T.Vector3(293,400,169))
      .containsBox(bounds),'skating set stays inside the bank');
    return checkSkates(scene,points);
  }
  if (id==='fir.glb') {
    assert.ok(faces<=23706 && draws===4,id+' previous mesh budget');
    checkFirNeighbours(scene);
    return checkFir(points,enamel);
  }
  if (id==='sandbox.glb') {
    assert.ok(faces<=23562 && draws<=2,id+' previous mesh budget');
    checkCastle(scene);
    return checkSandToys(scene,points);
  }
  assert.ok(faces<=(basket?23564:5810) && draws<=(basket?3:2),id+' previous mesh budget');
  const extent=basket ? new T.Box3(new T.Vector3(-265,-.05,-185),new T.Vector3(265,451,185))
                      : new T.Box3(new T.Vector3(-92,-.05,-96),new T.Vector3(105,175,75));
  assert.ok(extent.containsBox(bounds),id+' scenery limits');
  if (basket) {
    checkBlueTit(scene);
    checkHamper(scene);
    checkButterfly(scene);
    // The original handle also reaches this height, but is centred on x=0.
    const ears=points.filter(p=>p.x< -80 && p.y>417 && p.z>60);
    assert.ok(ears.some(p=>p.x< -185) && ears.some(p=>p.x> -115),id+' both ear tufts');
    assert.ok(points.every(p=>p.x> -80 || p.y<430),id+' lower than the handle');
  } else {
    // Only the foliage and the fallen acorn may extend outside the cone.
    checkLadybirdHome(scene);
    for(const p of points)if(p.y>26)assert.ok(Math.hypot(p.x,p.z)<=75.05,id+' footprint above the acorn');
    for (const p of points) if (p.y>145) assert.ok(Math.hypot(p.x,p.z)<30,id+' perched on cone');
    const tips=points.filter(p=>p.y>174);
    assert.ok(tips.some(p=>p.x< -14) && tips.some(p=>p.x>5),id+' both antennae');
  }
}

// The pigments use the existing finish of each die-cast shell.
const helmetFinish={
  lola:'Enamel',papi:'Enamel',baron:'Enamel',bob:'Metal',
  gigi:'Enamel',malia:'Enamel',prune:'Metal',rita:'Enamel'
};
export const paintChartCounts={
  ...Object.fromEntries(Object.keys(helmetFinish).map(id=>[id,1])),
  'park-edge':5,'park-grove':6,'forest-edge':6,'forest-grove':19,
  fir:6,'winter-edge':12,plush:8,'bedroom-details':5,nursery:6,
  garage:6,'garage-details':6,bicycle:5,
  skates:6,picnic:6,sandbox:6,croissant:6,tartine:6,'breakfast-details':6
};

// Painted triangle counts per swatch, independent of material/palette order.
// This catches a missing glove or a single unpainted tower even if its twin
// still references the right pattern.
const surfacePaint={
  'winter-edge.glb': {Soft:[48,48,48,136,272,356,372,390,744,762,804,972], Enamel:[]}, // drum, two knitted bands and fir tips
  'bedroom-details.glb': {Soft:[80,80,576,576,1064], Enamel:[]}, // skirts, two roof slopes, hair
  'nursery.glb': {Soft:[168,448,448], Enamel:[44,132,448]}, // wood, plush faces / boiler, scarf, fourteen treads
  'garage.glb': {Soft:[32,180], Enamel:[44,168,168,320]}, // hammer, strap / tool cup, pliers, radio, shade
  'garage-details.glb': {Soft:[144,192,256,450,480,512], Enamel:[]}, // tins, tyre, shoes
  'bicycle.glb': {Soft:[36,40,260,288,840], Enamel:[]}, // crown, forks, saddle, wheels, grips
  'breakfast-details.glb': {Soft:[24,120,624,672], Enamel:[224,240]}, // tea tag, napkin, butter, foam / citrus, lid
  'croissant.glb': {Soft:[640,640,812,1600], Enamel:[192,256]}, // nine dough folds, porcelain and strawberry
  'tartine.glb': {Soft:[288,396,396,504], Enamel:[192,672]}, // crumb, berry cuts, crust, porcelain and jam
  'skates.glb': {Soft:[432,448,2496], Enamel:[96,160,704]}, // scarf, hands, cuffs / heels, tongues, boots
  'picnic.glb': {Soft:[288,1440], Enamel:[56,320,320,320]}, // bow, bread / flask, three apples
  'sandbox.glb': {Soft:[24,48,128,160,440], Enamel:[80]} // stamps, pine, towers, rake, walls and sand / pail
};

// Apply the quantised GLB texture transform before checking every
// triangle. Its three corners must sample a single paint swatch.
function checkPaintUV(scene,b,id) {
  const doc=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  const {index}=doc.materials.find(m=>m.name!=='Glass').pbrMetallicRoughness.baseColorTexture;
  const {source}=doc.textures[index];
  const image=doc.bufferViews[doc.images[source].bufferView];
  const width=b.readUInt32BE(28+b.readUInt32LE(12)+(image.byteOffset??0)+16);
  const height=b.readUInt32BE(28+b.readUInt32LE(12)+(image.byteOffset??0)+20);
  // A 65th colour would double the atlas dimensions and risk sampling
  // adjacent swatches once the texture coordinates are quantised.
  if (id==='kitchen-furniture.glb') assert.ok(width<=64 && height<=64,id+' paint budget');
  const canopies=paintChartCounts[id.slice(0,-4)];
  const helmet=helmetFinish[id.slice(0,-4)];
  const helmetPanels=helmet ? new Uint16Array(16*11) : null;
  const tileWidth=helmet?256:128, tileHeight=helmet?192:64;
  const patterns=new Set(), enamel=new Set(), foliage=new Set();
  const expected=surfacePaint[id], painted={Soft:new Map(),Enamel:new Map()};
  let enamelFaces=0, portraitFaces=0, skirtFaces=0;
  const roofTiles=id==='bedroom-details.glb' ? new Map() : null;
  const pastry=id==='croissant.glb'||id==='tartine.glb';
  const rim=pastry ? new Uint8Array(96) : null;
  const contacts=id==='nursery.glb' ? new Set() : null;
  const flowers=id==='forest-edge.glb' ? [0,0,0] : null;
  if(pastry || contacts || roofTiles)scene.updateMatrixWorld(true);
  if(contacts || roofTiles)checkBedroom(scene,id);
  if(canopies) assert([256,512].includes(width) && height===width,id+' canopy atlas');
  let gradient=false;
  scene.traverse(n=>{
    if(!n.isMesh || n.material.name==='Glass')return;
    const {index,attributes:{uv}}=n.geometry;
    const map=n.material.map, pos=new T.Vector2();
    map.updateMatrix();
    const cells=new Uint16Array(uv.count), azimuth=new Float32Array(uv.count);
    const arc=helmet ? new Float32Array(uv.count) : null;
    for(let i=0;i<uv.count;i++) {
      pos.fromBufferAttribute(uv,i).applyMatrix3(map.matrix);
      pos.x*=width;
      pos.y*=height;
      if (flowers && pos.y<64 && pos.x>=64) {
        const tile=Math.floor(pos.x/64);
        assert.ok(tile<=3 && Math.hypot(pos.x%64-32,pos.y-32)<27,'woodland button guard');
        cells[i]=0x4000+tile-1;
        continue;
      }
      if (canopies && pos.y>=64) {
        const ornament=id==='fir.glb' && n.material.name==='Metal';
        const enamelPaint = expected && n.material.name==='Enamel';
        if(helmet) {
          assert.equal(n.material.name,helmet,id+' shell finish');
          assert(scene.getObjectByName('Head').getObjectById(n.id),id+' mobile helmet');
        } else if(!ornament && !enamelPaint) assert.equal(n.material.name,'Soft');
        const x=pos.x%tileWidth, y=(pos.y-64)%tileHeight;
        assert(pos.x<width && pos.y<height && x>=3.99 && x<=tileWidth-3.99 && y>=2.99 && y<=tileHeight-2.99,
          id+' canopy tile guard');
        const tile=(width/tileWidth)*Math.floor((pos.y-64)/tileHeight)+Math.floor(pos.x/tileWidth);
        patterns.add(tile);
        (ornament ? enamel : foliage).add(tile);
        cells[i]=0x8000+tile;
        azimuth[i]=x;
        if(helmet) arc[i]=y;
        if(contacts && enamelPaint) {
          // Fourteen bands should still touch the slats after compression.
          const p=new T.Vector3().fromBufferAttribute(n.geometry.attributes.position,i)
            .applyMatrix4(n.matrixWorld).multiplyScalar(1000);
          assert(p.y>=-.05,'toy train tread below the chest');
          if(p.y<.05) contacts.add(Math.round(p.x)+','+Math.round(p.z));
        }
        continue;
      }
      const x=pos.x%8;
      assert.ok(x>=2.49 && x<=5.51 && Math.abs(pos.y%8-4)<.01,id+' atlas edge');
      if(n.material.name==='Glow')assert.ok(x<2.51,id+' shaded lamp');
      else gradient ||= x>3;
      cells[i]=Math.floor(pos.y/8)*(width/8)+Math.floor(pos.x/8);
    }
    for(let i=0;i<index.count;i+=3) {
      const a=cells[index.getX(i)];
      if (flowers && a>=0x4000 && a<0x8000) {
        flowers[a-0x4000]++;
        const [o,u,v]=[0,1,2].map(j=>new T.Vector2().fromBufferAttribute(uv,index.getX(i+j)).applyMatrix3(map.matrix));
        assert(u.sub(o).cross(v.sub(o))<0,'folded or reversed face on a flower');
      }
      if (a>=0x8000) {
        // Fir shoots are triangular, ornaments have nine facets. A printed
        // skirt repeats its swatch every four panels, hair wraps only once.
        const metal=n.material.name==='Metal';
        const dress=id==='bedroom-details.glb';
        // The long straight sides of a rampart span nearly half a strip.
        const rampart=id==='sandbox.glb' && n.material.name==='Soft';
        const sides=metal?9:(id==='fir.glb'||dress)?4:id==='winter-edge.glb'?3:rampart?2:5;
        if(expected) {
          const counts=painted[n.material.name];
          counts.set(a,(counts.get(a)??0)+1);
        }
        if(metal)enamelFaces++;
        const u=[0,1,2].map(k=>azimuth[index.getX(i+k)]);
        if(metal && u.every(x=>x>=44-.02 && x<=84+.02)) portraitFaces++;
        const width=Math.max(...u)-Math.min(...u);
        if(pastry && n.material.name==='Enamel') {
          // Every 30° repeat spans eight quads on the sloped rim of the
          // existing plate. Test the decoded geometry after quantisation.
          const p=new T.Vector3();
          let x=0,z=0;
          for(let j=0;j<3;j++) {
            p.fromBufferAttribute(n.geometry.attributes.position,index.getX(i+j)).applyMatrix4(n.matrixWorld);
            const r=Math.hypot(p.x,p.z)*1000;
            if(r<90)break;
            assert(Math.min(Math.abs(r-96),Math.abs(r-109))<.05,id+' inlay radius');
            assert(Math.abs(1000*p.y-(3.64+.225*(r-93.6)+.78))<.05,id+' inlay height');
            x+=p.x;
            z-=p.z;
            if(j===2) {
              assert(Math.abs(width-15)<.02,id+' porcelain wrap');
              rim[Math.floor((Math.atan2(z,x)/Math.PI+2)*48)%96]++;
            }
          }
        }
        if(helmet) {
          const v=[0,1,2].map(k=>arc[index.getX(i+k)]);
          // Both cheeks mirror the same 16 by 11 panels from brow to nape.
          const stepX=(tileWidth-8)*.9/16, stepY=(tileHeight-6)/11;
          const col=(Math.min(...u)-4-(tileWidth-8)*.05)/stepX, row=(Math.min(...v)-3)/stepY;
          assert(Math.abs(width-stepX)<.02 && Math.abs(Math.max(...v)-Math.min(...v)-stepY)<.02,id+' helmet panel');
          assert(Math.abs(col-Math.round(col))<.01 && Math.abs(row-Math.round(row))<.01,id+' shifted livery');
          helmetPanels[Math.round(row)*16+Math.round(col)]++;
        }
        if(roofTiles) {
          const p=new T.Vector3(), center=new T.Vector3();
          for(let k=0;k<3;k++)center.add(p.fromBufferAttribute(n.geometry.attributes.position,index.getX(i+k)));
          center.multiplyScalar(1/3).applyMatrix4(n.matrixWorld);
          if(center.y>.44) {
            assert(Math.abs(width-15)<.02,'roof strip alignment');
            // Two halves of eight panels, each with a face and rolled lip.
            const side=Math.sign(center.x-2.5);
            if(!roofTiles.has(side)) roofTiles.set(side,a);
            assert.equal(a,roofTiles.get(side),'mixed paint on one roof slope');
          }
        }
        if(dress && width>20) {
          assert(Math.abs(width-30)<.02,'skirt pleat alignment');
          skirtFaces++;
        }
        assert(width<=(tileWidth-8)/sides+.02,id+' crossed paint seam');
      }
      assert.ok(a===cells[index.getX(i+1)] && a===cells[index.getX(i+2)],id+' mixed swatches');
    }
  });
  assert.ok(gradient,id+' missing contact shading');
  // Each of the eight sun buttons has a 12-panel rim and a central fan.
  if(flowers) assert.deepEqual(flowers,[108,72,108],'incomplete woodland flowers');
  if(rim)assert(rim.every(count=>count===2),id+' continuous inlay');
  if(contacts) {
    const axles=[-201,-141,-69,-9,63,124,186];
    assert.deepEqual(contacts,new Set(axles.flatMap(x=>[-49,-40,40,49].map(z=>x+','+z))),
      'both edges of every train tyre must rest on the toy chest');
  }
  if(helmet) assert(helmetPanels.every(count=>count===4),id+' two triangles per side of each panel');
  if(id==='fir.glb') {
    assert.equal(foliage.size,3,'three painted fir greens');
    assert.equal(enamel.size,3,'three painted ornament colours');
    assert.equal(enamelFaces,24*9*10,'24 complete ornaments');
    assert.equal(portraitFaces,3*3*10,'only three baubles wear a portrait');
  }
  if(roofTiles) {
    assert.equal(skirtFaces,2*20*2*2,'two complete printed skirts');
    assert.equal(new Set(roofTiles.values()).size,2,'distinct roof colours');
    for(const swatch of roofTiles.values()) assert.equal(painted.Soft.get(swatch),9*2*8*2*2);
  }
  if(expected) for(const [finish,counts] of Object.entries(painted)) {
    assert.deepEqual([...counts.values()].sort((a,b)=>a-b),expected[finish],id+' incomplete '+finish+' artwork');
  }
  if (canopies) {
    assert.deepEqual(patterns,new Set(Array.from({length:canopies},(_,i)=>i)),id+' missing paint patterns');
  }
}

let repaired=0, authored=0, tris=0;
for(const folder of ['models/cockpits','models/tracks','models/cars','studio']){
 const dir=new URL('../public/'+folder+'/',import.meta.url);
 for(const id of await readdir(dir)){
  if(!id.endsWith('.glb'))continue;
  const b=await readFile(new URL(id,dir));
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  if(folder==='studio'){
    checkMiniature(scene,id);
    checkPaintUV(scene,b,id);
    checkClearance(scene,id.slice(0,-4));
    checkMotion(scene,id.slice(0,-4),checkClearance);
  }
  const original=new Map(),fixed=new Set();
  scene.traverse(n=>{if(n.isMesh&&n.material.map)original.set(n,n.geometry.attributes.uv)});
  if(folder==='models/tracks'){
    for(const [mesh,uv] of original)assert.ok(uv,id+' '+mesh.name+' missing TEXCOORD_0');
  }
  await simplifyModel(scene,false);
  for(const [mesh,uv] of original){
   const g=mesh.geometry;
   if(uv){assert.equal(uv,g.attributes.uv);authored++;continue}
   if(fixed.has(g))continue;
   fixed.add(g);repaired++;
   assert(g.attributes.uv.array.every(Number.isFinite));
   assert(g.attributes.uv.count===g.attributes.position.count);
   assert.equal(mesh.material.map.repeat.x,1);
   const p=g.attributes.position,q=g.attributes.uv;
   for(let i=0;i<p.count;i+=3){
    const ps=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,i+j));
    const uvs=[0,1,2].map(j=>new T.Vector2().fromBufferAttribute(q,i+j));
    const area=ps[1].sub(ps[0]).cross(ps[2].sub(ps[0])).length();
    const tex=Math.abs(uvs[1].sub(uvs[0]).cross(uvs[2].sub(uvs[0])));
    if(area>1e-9){assert(tex>0,id+' zero UV area');tris++;}
   }
  }

 }
}
// Old caches can still contain a textured primitive with no authored
// coordinates. Keep exercising that recovery even when all releases pass.
const cached=new T.BoxGeometry();
cached.deleteAttribute('uv');
const paint=new T.Texture();
paint.repeat.set(0,0);
const prop=new T.Mesh(cached,new T.MeshStandardMaterial({map:paint}));
const room=new T.Group();
room.add(prop);
await simplifyModel(room,false);
assert.deepEqual(prop.material.map.repeat.toArray(),[1,1]);
assert.deepEqual(paint.repeat.toArray(),[0,0]);
const uv=prop.geometry.attributes.uv;
assert.equal(uv.count,36);
for(let i=0;i<uv.count;i+=3) {
  const [a,b,c]=[0,1,2].map(j=>new T.Vector2().fromBufferAttribute(uv,i+j));
  assert.ok(Math.abs(b.sub(a).cross(c.sub(a)))>0,'degenerate fallback projection');
}
assert.ok(authored>0,'Expected authored texture coordinates');
console.log('Mapped primitives', {repaired,authored,tris});
