import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEngine} from '../src/engine.js';
import {makeMinimap,makePauseMap} from '../src/minimap.js';
import {mapSurfaces,surfaceSigns} from '../src/route-surfaces.js';
import {mapLegs} from '../src/map-tour.js';
import {projectRoute,routeArrows,routeOutline,routePreview} from '../src/route-preview.js';

const engine=await createEngine(await readFile(new URL('../public/runtime/race.wasm',import.meta.url)));

// Drive through the actual gate crossings, which can be off the centres
// of the numbered pins. Only a full lap joins the last gate to the start.
function checkMapTour(course) {
  const legs=engine.catalog.minimapLegs[course.id];
  const tour=mapLegs(course,legs);
  const plan=projectRoute(course), {project,pins}=plan;
  const arrows=routeArrows(plan), signs=surfaceSigns(course,project);
  assert.equal(tour.length,course.sprintLeg ? 1 : 4);
  assert.ok(arrows.length>=2 && arrows.length<=4,course.id+' directions');
  for (const [x,y] of arrows) {
    assert.ok(pins.every(([a,b])=>Math.hypot(x-a,y-b)>=39),course.id+' arrow on gate');
    assert.ok(signs.every(([a,b])=>Math.hypot(x-a,y-b)>=36),course.id+' arrow on sign');
    clearGround(x,y,15,'arrow');
  }
  function clearGround(x,y,radius,label,stripOnly=false) {
    for (const patch of mapSurfaces(course)) {
      // The checked picnic cloth lies under the road, unlike the
      // coloured strips printed on top of the route.
      if (stripOnly && patch.kind==='cloth') continue;
      const [a,b]=project(patch.center);
      const angle=Math.atan2(y-b,x-a)+patch.rotation, distance=Math.hypot(x-a,y-b);
      const dx=Math.abs(distance*Math.cos(angle))-patch.size.x*plan.scale/2;
      const dy=Math.abs(distance*Math.sin(angle))-patch.size.y*plan.scale/2;
      assert.ok(Math.hypot(Math.max(0,dx),Math.max(0,dy))>=radius,course.id+' '+label+' on '+patch.kind);
    }
  }
  let motif;
  if (!plan.sprint) {
    // The die-cut illustrations fit a 34-unit radius, including their
    // paper rims. Check full spans, not just the vertices at the turns.
    const svg=decodeURIComponent(routePreview(course));
    const match=svg.match(/id="souvenir" transform="translate\((\d+) (\d+)\) scale\(([\d.]+)\)/);
    assert.ok(match,course.id+' missing illustration');
    const [,x,y,k]=match.map(Number), radius=k*34;
    assert.ok(Math.min(x,y,320-x,200-y)>radius+6,course.id+' outside the frame');
    assert.ok([...pins,...signs].every(([a,b])=>Math.hypot(x-a,y-b)>radius+22),course.id+' on a badge');
    motif={x,y,radius};
    clearGround(x,y,radius,'illustration');
    for (const [i,[a,b]] of plan.points.entries()) {
      const [u,v]=plan.points[(i+1)%plan.points.length], dx=u-a, dy=v-b;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy || 1)));
      assert.ok(Math.hypot(x-a-dx*t,y-b-dy*t)>radius+13,course.id+' on a lane');
    }
  }
  for (const [i,leg] of tour.entries()) {
    const points=legs[i].map(project);
    assert.deepEqual(leg.target,pins[i]);
    const name=course.id+' leg '+(i+1);
    assert.ok(leg.crumbs.length>0,name+' has no guide dots');
    for (const [x,y] of leg.crumbs) {
      clearGround(x,y,4,'guide dot',true);
      assert.ok(points.slice(1).some(([u,v],k)=>{
        const [a,b]=points[k], dx=u-a, dy=v-b;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy || 1)));
        return Math.hypot(x-a-dx*t,y-b-dy*t)<=2.001;
      }),name+' guide dot off the road');
      if (plan.sprint) {
        const [a,b]=leg.target;
        assert.ok(Math.abs(x-a)>=20 || Math.abs(y-b+35)>=18,name+' guide dot on sprint flag');
      }
      // Allow two units for the gold dot and its outline. Include
      // the navy rim (stroke 6) and the offset base of each numbered pin.
      for (const [j,[a,b]] of pins.entries()) {
        const dx=Math.abs(x-a);
        if (j===3) {
          const gap=j===i
            ? Math.hypot(Math.max(0,dx-16),Math.max(0,Math.abs(y-b-.5)-12.5))-9
            : Math.hypot(Math.max(0,dx-14),Math.max(0,Math.abs(y-b-2)-10))-4;
          assert.ok(gap>=2,name+' guide dot on finish flag');
        } else if (plan.sprint && j===1) {
          assert.ok(Math.hypot(Math.max(0,dx-10),Math.max(0,Math.abs(y-b)-12))>=11,name+' guide dot on start');
        } else {
          assert.ok(Math.hypot(dx,y-b)>=(i===j?27:21.5),name+' guide dot on gate '+(j+1));
          assert.ok(Math.hypot(dx,y-b-3)>=21,name+' guide dot on gate shadow');
        }
      }
    }
    function clearance(x,y,radius) {
      clearGround(x,y,radius,name+' stop',true);
      if (motif) assert.ok(Math.hypot(x-motif.x,y-motif.y)>=radius+motif.radius,name+' covers drawing');
      for (const [j,[a,b]] of pins.entries()) {
        const dx=Math.abs(x-a), dy=Math.abs(y-b);
        if (j===3) {
          assert.ok(Math.hypot(Math.max(0,dx-16),Math.max(0,dy-12.5))>=radius+(j===i?9:4),name+' covers the flag');
        } else if (course.sprintLeg && j===1) {
          assert.ok(Math.hypot(Math.max(0,dx-19),Math.max(0,dy-21))>=radius,name+' covers the start');
        } else {
          assert.ok(Math.hypot(dx,dy)>=radius+(j===i?25:j<i?18:22),name+' covers gate '+(j+1));
          if (course.sprintLeg) assert.ok(Math.hypot(Math.max(0,dx-18),Math.max(0,Math.abs(y-b+35)-16))>=radius,name+' covers the sprint flag');
        }
      }
      assert.ok(arrows.every(([a,b])=>Math.hypot(x-a,y-b)>=radius+14),name+' covers an arrow');
      assert.ok(signs.every(([a,b])=>Math.hypot(x-a,y-b)>=radius+22),name+' covers a sticker');
    }
    function checkStop(at) {
      const {x,y,angle,scale,distance,anchor}=leg.park(at);
      const actual=leg.pose(distance);
      if (at==null) {
        assert.ok(distance>0 && distance<leg.length,name);
        assert.ok(pins.every(([a,b])=>Math.hypot(a-actual.x,b-actual.y)>21),name);
      } else assert.equal(distance,at,name+' moved on pause');
      assert.equal(angle,actual.angle,name);
      assert.ok(scale>=.64 && scale<=1,name);
      // The studded two-car token fits a 21-unit radius at any heading.
      assert.ok(Math.min(x,y,320-x,200-y)>=21*scale+5,name);
      clearance(x,y,21*scale);
      if (anchor) {
        const dx=x-actual.x, dy=y-actual.y;
        assert.ok(Math.hypot(dx,dy)<=52.01,name);
        // The line may stop at the edge of a sign, but must point at
        // the true position, without crossing a number or a chevron.
        const [u,v]=anchor;
        assert.ok(Math.abs((u-x)*dy-(v-y)*dx)<1e-6,name);
        assert.ok((u-x)*dx+(v-y)*dy<0,name);
        for (let k=0;k<=12;k++) clearance(u+(x-u)*k/12,v+(y-v)*k/12,1.5);
      } else assert.deepEqual([x,y],[actual.x,actual.y],name);
    }
    checkStop();
    for (let d=0;d<leg.length;d+=2) checkStop(d);
    // Tight space between the root, arrow and mushroom, between
    // two regular pause samples.
    if (course.id==='forest-picnic' && i===2) checkStop(43);
    checkStop(leg.length);
    if (!course.sprintLeg) assert.deepEqual(points.at(-1),tour[(i+1)%4].points[0]);
    let distance=0;
    for (const [j,[x,y]] of points.entries()) {
      const car=leg.pose(distance);
      assert.ok(Math.hypot(car.x-x,car.y-y)<1e-6 && Number.isFinite(car.angle),course.id);
      if (j===points.length-1) break;
      const [u,v]=points[j+1];
      const span=Math.hypot(u-x,v-y);
      const mid=leg.pose(distance+span/2);
      assert.ok(Math.hypot(mid.x-(x+u)/2,mid.y-(y+v)/2)<1e-6,course.id);
      // Away from bends the bonnet must point along the straight.
      if (span>10) assert.ok(Math.cos(mid.angle-Math.atan2(v-y,u-x))>.999,course.id);
      distance+=span;
    }
    assert.ok(distance>0 && Math.abs(leg.length-distance)<1e-6);
  }
}

// The paper preview belongs to the layout, not just its room. A sprint
// never closes the loop or points the player towards a second gate.
const plans=new Set(), drawings=new Map();
const surfaces={
  breakfast:['jam','coffee','toast','ruler','ruler'],
  'unicorn-bedroom':['cloth'],'garage-workshop':['oil'],
  'sandbox-square':['wood'],'forest-picnic':['cloth','wood'],'christmas-garden':['ice']
};
const printed=svg=>Array.from(svg.matchAll(/data-surface="(\w+)"/g),m=>m[1]);
// The stripe and its white stitches must stop at the painted edge, even
// in the corners of a rotated patch. Cloth sits entirely under the road.
function checkSurfaceClips(svg) {
  const patches=[...svg.matchAll(/<g data-surface="(\w+)" transform="([^"]+)"[^>]*>\s*(<(?:ellipse|rect) [^>]+\/>)/g)];
  assert.equal(patches.length,printed(svg).length);
  for (const [index,[,kind,transform,shape]] of patches.entries()) {
    const id='patch'+index;
    if (kind==='cloth') {
      assert.ok(!svg.includes('id="'+id+'"'));
      continue;
    }
    const oval=['jam','coffee','oil'].includes(kind);
    assert.ok(shape.startsWith(oval?'<ellipse ':'<rect '),kind+' footprint');
    assert.ok(svg.includes('clip-path="url(#'+id+')"'),kind+' missing cutout');
    assert.ok(svg.includes(`<clipPath id="${id}" transform="${transform}">${shape}</clipPath>`),kind+' edge');
  }
}
for (const course of [...engine.catalog.tracks,...engine.catalog.season.stages]) {
  checkMapTour(course);
  const svg=decodeURIComponent(routePreview(course));
  assert.match(svg,/id="lap" d="M[0-9., ]+Z"/);
  assert.deepEqual([...svg.matchAll(/>([1-3])<\/text>/g)].map(m=>m[1]),['1','2','3']);
  assert.ok(svg.includes('href="#arrow"') && svg.includes('fill="url(#flag)"'));
  assert.ok(!svg.includes('breakfast-tray'));
  assert.ok(!svg.includes('NaN') && !svg.includes('Infinity'));
  const room=course.trackID ?? course.id;
  const cut=svg.match(/id="cut" d="([^"]+)"/)[1];
  if (course.trackID) assert.equal(cut,drawings.get(room),course.id+' keeps the room’s motif');
  else drawings.set(room,cut);
  assert.deepEqual(printed(svg),surfaces[room],course.id);
  checkSurfaceClips(svg);
  const classic=engine.catalog.tracks.find(t=>t.id===room);
  assert.deepEqual(course.mapSurfaces,classic.mapSurfaces);
  // No decorations may reshape the ribbon, change a sign or remove a
  // numbered gate. A cached module with no ground data still has its plan.
  const bare=decodeURIComponent(routePreview({...course,mapSurfaces:undefined}));
  assert.deepEqual(printed(bare),[]);
  assert.ok(svg.includes('<g id="gates">'));
  assert.equal(svg.slice(svg.indexOf('<g id="gates">')),bare.slice(bare.indexOf('<g id="gates">')));
  // The small stamp puts its chequered marker on the first point.
  const {points,pins}=projectRoute(course);
  assert.deepEqual(points[0],pins[3],course.id+' lap line follows the finish gate');
  const outline=routeOutline(course);
  assert.equal(outline,routeOutline({...course,mapSurfaces:undefined}));
  assert.equal(outline,svg.match(/id="lap" d="([^"]+)"/)[1]);
  plans.add(outline);
}
assert.equal(plans.size,9);
assert.equal(new Set(drawings.values()).size,6);
const kitchen=engine.catalog.tracks.find(t=>t.id==='breakfast');
const kitchenLegs=engine.catalog.minimapLegs.breakfast;
const shortCourse={...kitchen,sprintLeg:kitchenLegs[0]};
checkMapTour(shortCourse);
assert.deepEqual(mapLegs(kitchen),[]);
const start=kitchenLegs[0][0];
for (const bad of [[],[start,start],[start,{x:NaN,y:0}],[start,{x:1e9,y:0}],[start,null]]) {
  assert.deepEqual(mapLegs(kitchen,[...kitchenLegs.slice(0,3),bad]),[]);
}
const sprint=decodeURIComponent(routePreview(shortCourse));
assert.match(sprint,/id="lap" d="M[0-9., ]+"/);
assert.equal(sprint.match(/<text /g).length,1);
assert.deepEqual(printed(sprint),['toast','ruler']);
checkSurfaceClips(sprint);
assert.match(sprint,/id="breakfast-tray"/);
assert.doesNotMatch(sprint,/id="souvenir"/);
assert.ok(projectRoute(shortCourse).points.every(([x,y])=>x>180 || y>108),
  'Breakfast illustration stays clear of the sprint line');
const garden=engine.catalog.tracks.find(t=>t.id==='christmas-garden');
const [ice]=garden.mapSurfaces;
const loc=course=>decodeURIComponent(routePreview(course)).match(/data-surface="ice" transform="translate\(([^)]+)\)/)[1].split(' ').map(Number);
const [x,y]=loc(garden);
const [u,v]=loc({...garden,mapSurfaces:[{...ice,center:{x:ice.center.x-100,y:ice.center.y+100}}]});
assert(u<x && v<y && Math.abs((x-u)-(y-v))<.2,'ice follows the ground in the same units on both axes');
assert.equal(routePreview({...kitchen,route:[{},...kitchen.route]}),null);
assert.equal(routeOutline({...kitchen,route:[{},...kitchen.route]}),null);

// Record positions at the 2D canvas boundary, independently of a font or GPU.
function surface() {
  return {
    paints:0, labels:0, descriptions:0, getContext(){return this;},
    setAttribute(name,value){
      if (name==='aria-description') { this.descriptions++;this.description=value;return; }
      if (name==='role') { assert.equal(value,'img');return; }
      assert.equal(name,'aria-label');this.labels++;this.label=value;
    },
    removeAttribute(name){assert.equal(name,'aria-description');this.description=undefined;},
    clearRect(){this.paints++; this.crown=null;this.ghost=null;this.ground=[];this.signs=[];this.fills=[];this.badges=[];this.halos=[];this.numbers=[];this.checks=0;this.route=[];this.leg=[];this.chevron=null;this.lastRotation=null;this.discs=[];this.blocks=[];this.pips=[];this.peer=null;this.stem=null;this.driverStem=null;},
    beginPath(){this.shape=null;this.points=[];},
    moveTo(x,y){this.points.push([x,y]);},
    lineTo(x,y){this.points.push([x,y]);},
    closePath(){if (this.points.length>4) this.route=this.points;},
    arc(x,y,r){
      if (r===2) { assert.ok(this.cut);this.pips.push(x);return; }
      if (r===5) assert.ok(this.cut); else assert.ok(!this.cut);
      this.discs.push([x,y,r]);this.shape=['gate',x,y];this.badges.push([x,y]);
    },
    rect(x,y,w,h){this.shape=['finish',x+w/2,y+h/2];this.badges.push(this.shape.slice(1));},
    fillRect(...box){this.checks++;this.blocks.push(box);},
    fillText(text){this.numbers.push(text);},
    setLineDash(dash){this.dash=dash;},
    stroke(){
      if (this.cut && this.points.length===2) {
        if (this.badges.length) this.stem=this.points;
        else this.driverStem=this.points;
      }
      if (this.strokeStyle!=='#ffe43b') return;
      if (this.shape) {
        this.halos.push(this.shape);
        this.haloDash=this.dash;
      }
      else if (this.lineWidth===5) this.chevron=this.points;
      else { assert.equal(this.lineWidth,8); this.leg=this.points; }
    },
    fill(path){
      if (path) {
        if (this.fillStyle==='#ffe43b' && this.cut) {
          assert.equal(this.crown,null,'only one crown');
          this.crown=this.lastCenter;
        }
        if (this.fillStyle==='#83f6ff') {
          assert.ok(this.cut,'mask gate numbers and finish under the ghost');
          this.ghost=this.lastCenter;
        }
        if (path.patch) this.ground.push([this.lastCenter,this.lastRotation,...path.patch]);
        if (path.discs.length) this.signs.push(this.lastCenter);
        return;
      }
      if (this.cut && this.points.length===4) this.peer=this.lastCenter;
      this.lastFill=this.fillStyle;this.fills.push(this.fillStyle);
    },
    translate(x,y){this.lastCenter=[x,y];},
    rotate(a){assert.ok(!this.cut);this.lastRotation=a;},
    drawImage(){},stack:[],
    save(){this.stack.push([this.cut,this.dash]);},
    restore(){[this.cut,this.dash]=this.stack.pop();},
    clip(path,rule){assert.equal(rule,'evenodd');this.cut=path;this.latest=path;}
  };
}
globalThis.Path2D=class {
  discs=[]; boxes=[]; points=[];
  constructor(path) {
    if (path instanceof Path2D) { this.discs=path.discs.slice();this.boxes=path.boxes.slice(); }
  }
  moveTo(x,y){this.points=[[x,y]];}
  lineTo(x,y){this.points.push([x,y]);}
  closePath(){this.notch=this.points;}
  ellipse(x,y,a,b){this.patch=[2*a,2*b];}
  roundRect(x,y,w,h){this.patch=[w,h];}
  arc(x,y,r){this.discs.push([x,y,r]);}
  rect(...box){this.boxes.push(box);}
};
const canvas=surface(), bg=surface();
globalThis.document={createElement:()=>bg};
const draw=makeMinimap(canvas,engine.catalog);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);

function checkSigns(count) {
  assert.equal(bg.signs.length,count);
  for (const [i,[x,y]] of bg.signs.entries()) {
    // With even-odd clipping, an overlap would let a rival through.
    for (const [u,v] of bg.signs.slice(0,i)) assert.ok(Math.hypot(x-u,y-v)>28,'disjoint surface signs');
    // Leave room for the full disc (14), even in the rounded corners.
    assert.ok(Math.min(x,y,256-x,176-y)>=23);
    for (const [u,v] of bg.badges) assert.ok(Math.hypot(x-u,y-v)>34,'sign clear of gate halo');
    for (let i=0;i<bg.route.length;i++) {
      const [u,v]=bg.route[i], [a,b]=bg.route[(i+1)%bg.route.length];
      const dx=a-u,dy=b-v;
      const t=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy)));
      assert.ok(Math.hypot(x-u-t*dx,y-v-t*dy)>20,'sign clear of highlighted leg');
    }
  }
}

// Only three bends require a side marker. The other 33 stay on the line.
const sideMarks=new Map([['breakfast:3',20],['unicorn-bedroom:1',-20],['garage-workshop:3',-20]]);
const visible=new Set();
function checkDirection(course,index) {
  const [left,tip,right]=bg.chevron;
  const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const back=mid(left,right), center=mid(back,tip);
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  near(dist(left,right),16);
  near(dist(back,tip),8);
  // Recover the foot of the perpendicular from the drawn arrow, then
  // check it against the original segment and the real forward tangent.
  const side=sideMarks.get(course+':'+index) ?? 0;
  const foot=[center[0]+side*(tip[1]-back[1])/8,center[1]-side*(tip[0]-back[0])/8];
  const [x,y]=center;
  assert.ok(Math.hypot(Math.max(0,Math.abs(x-128)-99),Math.max(0,Math.abs(y-88)-59))<=14);
  for (const sign of bg.signs) assert.ok(dist(center,sign)>28,course+' clear of surface signs');
  const j=bg.leg.findIndex((b,i,leg)=>i &&
    Math.abs(dist(leg[i-1],foot)+dist(foot,b)-dist(leg[i-1],b))<1e-6);
  assert.ok(j>0,course+' notch must follow the highlighted route');
  const a=bg.leg[j-1], b=bg.leg[j];
  assert.ok(Math.min(dist(a,foot),dist(b,foot))>=5-1e-6,'clear of bends');
  for(const axis of [0,1]) near(tip[axis]-back[axis],8*(b[axis]-a[axis])/dist(a,b));
  for (const [i,gate] of bg.badges.entries()) {
    const radius=(i===3?12.5:11)+(i===index?7.5:2);
    for (const end of [left,right]) {
      const dx=end[0]-tip[0], dy=end[1]-tip[1];
      const along=((gate[0]-tip[0])*dx+(gate[1]-tip[1])*dy)/(dx*dx+dy*dy);
      const t=Math.min(1,Math.max(0,along));
      assert.ok(dist(gate,[tip[0]+dx*t,tip[1]+dy*t])>=radius+6-1e-6,course+' gate clearance');
    }
  }
  visible.add(course+':'+index);
  return center;
}

for (const course of [...engine.catalog.tracks,...engine.catalog.season.stages]) {
  const config=course.trackID ? {mode:'special',specialStageID:course.id} : {track:course.id};
  engine.start({...config,seed:42});
  const initial=engine.step(0), gates=course.gateGeometry;
  const seen=[];
  const freeze=makeMinimap(surface(),engine.catalog,{pause:true});
  // Derive the projection from the first two distinct route coordinates.
  // Check the whole route, every actual gate and the player's live position.
  draw(initial,true);
  const cut=canvas.latest;
  const discs=[...bg.badges.slice(0,3).map(([x,y])=>[x,y,12]),...bg.signs.map(([x,y])=>[x,y,14])];
  assert.deepEqual(cut.discs,discs,course.id+' live gate and surface mask');
  const [fx,fy]=bg.badges[3];
  assert.deepEqual(cut.boxes,[[0,0,256,176],[fx-11,fy-8.5,22,17]]);
  // Two one-pixel borders on the minimum 100 CSS px canvas.
  const fontSize=Number.parseFloat(bg.font.split(' ')[1]);
  assert.ok(fontSize*(100-2)/canvas.width>=8,'compact gate label');
  near(bg.route.length,course.route.length);
  const start=course.route[0], end=course.route.find(p=>p.x!==start.x);
  const [x,y]=bg.route[0], k=(bg.route[course.route.indexOf(end)][0]-x)/(end.x-start.x);
  assert.ok(k>0);
  const checkPoint=([u,v],p)=>{near(u,x+(p.x-start.x)*k);near(v,y-(p.y-start.y)*k);};
  course.route.forEach((p,i)=>checkPoint(bg.route[i],p));
  // The ground follows the layout projection, including offset and
  // orientation on alternate routes. Signs are above the spill, never
  // part of the gate or racer layers.
  assert.equal(bg.ground.length,course.mapSurfaces.length);
  for (const [i,[pos,angle,w,h]] of bg.ground.entries()) {
    const p=course.mapSurfaces[i];
    checkPoint(pos,p.center);
    near(angle,-p.rotation);
    near(w,p.size.x*k);
    near(h,p.size.y*k);
  }
  const warnings={
    breakfast:'La confiture te ralentit · Café, ça glisse',
    'garage-workshop':'Huile, ça glisse','christmas-garden':'Glace, ça glisse'
  };
  assert.equal(canvas.description,warnings[course.trackID ?? course.id]);
  const signs=canvas.description?.split(' · ').length ?? 0;
  checkSigns(signs);
  const legs=engine.catalog.minimapLegs[course.id];
  assert.equal(legs.length,4);
  // Leaving the route must not move any gate or rotate the driver's arrow.
  const original=bg.route;
  for (const sx of [-1,1]) for (const sy of [-1,1]) {
    const car={...initial.racers[0],x:sx*9000,y:sy*9000,heading:.86};
    const checkCorner=radius=>{
      const [mx,my]=canvas.lastCenter;
      const dx=(mx-(sx<0?29:227))*sx, dy=(my-(sy<0?147:29))*(-sy);
      assert(dx>0 && dy>0);
      near(Math.hypot(dx,dy)+radius,29);
    };
    draw({...initial,racers:[car]},true);
    checkCorner(16.5);
    near(canvas.lastRotation,-car.heading);
    draw({...initial,racers:[{...car,eliminated:true},car]},true);
    checkCorner(6.5);
    assert.deepEqual(bg.route,original);
  }
  // Put the leader behind another car in draw order. The crown and
  // paint must stay together, under the player and above the pack.
  const [driver,other,first]=initial.racers;
  const field=[{...driver,rank:2},{...other,rank:3},{...first,rank:1}];
  const racing={...initial,phase:'racing',racers:field};
  const hints=warnings[course.trackID ?? course.id];
  const leading=car=>[hints,'En tête',car.name].filter(Boolean).join(' · ');
  draw(initial,true);
  const paints=bg.paints, labels=canvas.labels;
  draw(racing,true);
  checkPoint(canvas.crown,first);
  assert.equal(canvas.fills.at(-2),first.color);
  checkPoint(canvas.lastCenter,driver);
  assert.equal(canvas.description,leading(first));
  const writes=canvas.descriptions;
  draw({...racing,racers:field.map(r=>({...r,x:r.x+1}))},true);
  assert.equal(canvas.descriptions,writes,'no per-frame accessible update');
  draw({...racing,racers:[field[0],{...other,rank:1},{...first,rank:3}]},true);
  checkPoint(canvas.crown,other);
  assert.equal(canvas.description,leading(other));
  assert.equal(canvas.labels,labels);
  assert.equal(bg.paints,paints,'the lead does not change the route');
  draw({...racing,racers:[field[0],{...field[2],x:-9000,y:9000}]},true);
  near(Math.hypot(canvas.crown[0]-29,canvas.crown[1]-29)+16.5,29);
  for (const change of [{phase:'countdown'},{duel:true},{mode:'sprint'},{mode:'timeTrial'},
      {racers:[{...driver,rank:1},{...first,rank:2}]},
      {racers:[field[0],{...field[2],eliminated:true}]},
      {racers:[field[0],{...field[2],finished:true}]}]) {
    draw({...racing,...change},true);
    assert.equal(canvas.crown,null);
    assert.equal(canvas.description,hints);
  }
  // The visible cue and the accessible name must follow the same state
  // even when Core keeps the same checkpoint through all of these frames.
  function stage(change,word) {
    const car={...initial.racers[0],heading:.9,...change};
    const state={...initial,racers:[car]};
    draw(state,true);
    assert.equal(canvas.label,'Mini-carte · '+word,course.id);
    assert.equal(bg.chevron,null);
    const paints=bg.paints, labels=canvas.labels;
    draw(state,true);
    assert.equal(canvas.labels,labels);
    assert.equal(bg.paints,paints);
    checkPoint(canvas.lastCenter,car);
  }
  stage({missedCheckpoint:true,returningToGate:true},'Porte 1 · Reviens');
  assert.deepEqual(bg.haloDash,[11*Math.PI/4,11*Math.PI/4]);
  assert.equal(bg.dash,undefined,'dashes must not bleed into the number or the next gate');
  const returning=bg.paints;
  stage({missedCheckpoint:true},'Porte 1 · Traverse');
  assert.equal(bg.paints,returning+1,'close the halo on the same gate');
  assert.equal(bg.haloDash,undefined);
  const back=bg.paints;
  stage({missedCheckpoint:true,falling:true,rescueMark:{}},'Chute !');
  assert.equal(canvas.lastRotation,null);
  assert.deepEqual(canvas.discs,[[0,0,13]]);
  assert.equal(canvas.blocks.length,2);
  stage({recovery:.1},'Chute !');
  assert.equal(canvas.lastRotation,null);
  stage({rescueMark:{}},'Retour en piste');
  near(canvas.lastRotation,-.9);
  assert.deepEqual(canvas.discs,[[0,0,13]]);
  assert.equal(canvas.blocks.length,0);
  assert.equal(bg.paints,back,'Only the marker and name should change during a rescue');
  draw(initial,true);
  assert.ok(canvas.discs.every(disc=>disc[2]===5));
  assert.equal(canvas.label,'Mini-carte · Porte 1');
  for (let frame=0;frame<720;frame++) {
    const state=engine.step(.25,{},1.6,true,true), player=state.racers[0];
    draw(state,true);
    assert.deepEqual(canvas.latest.discs,cut.discs);
    assert.deepEqual(canvas.latest.boxes,cut.boxes);
    assert.equal(canvas.stack.length,0);
    checkPoint(canvas.lastCenter,player);
    near(canvas.lastRotation,-player.heading);
    assert.equal(canvas.lastFill,'#00dcec');
    if (player.finished) {
      assert.deepEqual(bg.halos,[],course.id+' must not point at gate one after finishing');
      assert.deepEqual(bg.leg,[]);
      assert.equal(bg.chevron,null);
      assert.equal(canvas.label,'Mini-carte · Arrivé');
      seen.push('done'); break;
    }
    if (seen.at(-1)===state.nextGate) continue;
    seen.push(state.nextGate);
    const leg=legs[player.gates];
    assert.equal(bg.leg.length,leg.length);
    leg.forEach((p,i)=>checkPoint(bg.leg[i],p));
    assert.equal(bg.checks,6);
    assert.equal(bg.halos.length,1);
    const [kind,...center]=bg.halos[0];
    assert.equal(kind,state.nextGate?'gate':'finish');
    checkPoint(center,gates[player.gates]);
    const colours=['#fff035','#00dcec','#ff329b','#fff035'];
    assert.deepEqual(bg.fills,colours.map((paint,i)=>i===player.gates ? paint :
      i<player.gates?'#b8ed27':'#f5f8ff'),course.id+' active enamel, checked and upcoming gates');
    assert.deepEqual(bg.numbers,['1','2','3'].slice(player.gates));
    assert.equal(canvas.label,'Mini-carte · '+(state.nextGate?'Porte '+state.nextGate:'Arrivée'));
    const paints=bg.paints, labels=canvas.labels, mask=canvas.latest;
    assert.equal(mask.notch.length,6);
    draw(state,true);
    assert.equal(canvas.latest,mask,'reuse one clip for the current leg');
    assert.deepEqual(mask.discs,discs,course.id+' surface mask survives a gate change');
    assert.equal(canvas.labels,labels,'stable accessible label');
    assert.equal(bg.paints,paints,'cache while the same gate remains active');
    assert.ok(bg.chevron,course.id+' to '+state.nextGate);
    const notch=checkDirection(course.id,player.gates);
    // Place the car on each sign and chevron using the measured projection.
    // The live marker stays put. Only the frozen arrow yields to the symbol.
    if (seen.length<=legs.length) for (const [u,v] of [notch,...bg.signs]) {
      const car={...player,x:start.x+(u-x)/k,y:start.y-(v-y)/k};
      const parked={...state,racers:[car]};
      draw(parked,true);
      const {map:c}=freeze(parked,true);
      const gap=Math.hypot(c.lastCenter[0]-u,c.lastCenter[1]-v);
      assert.ok(gap>=30.5,course.id+' leg '+player.gates+' driver clearance '+gap);
      near(c.lastRotation,-car.heading);
      assert.deepEqual(c.driverStem,[canvas.lastCenter,c.lastCenter]);
      assert.deepEqual(c.latest.notch,mask.notch);
      assert.deepEqual(c.latest.discs.slice(gates.length-1),c.signs.map(([a,b])=>[a,b,14]));
      assert.equal(c.stack.length,0);
    }
    const originalMark=bg.chevron;
    for(const change of [{missedCheckpoint:true},{falling:true},{recovery:1},{eliminated:true}]) {
      draw({...state,racers:[{...player,...change},...state.racers.slice(1)]},true);
      assert.equal(bg.chevron,null);
      assert.equal(canvas.latest.notch,undefined,'no hidden marker on recovery');
      draw(state,true);
      assert.deepEqual(canvas.latest.notch,mask.notch);
      assert.deepEqual(bg.chevron,originalMark);
    }
  }
  assert.deepEqual(seen,[...Array(initial.laps).fill([1,2,3,0]).flat(),'done'],course.id);
  if (!course.trackID) {
    // Record a real run, then steer away from it. Project the reference
    // using the same independently recovered coordinates as the gates.
    const trial={track:course.id,mode:'timeTrial',driver:'lola',seed:42};
    engine.start(trial);
    for (let i=0;i<1200;i++) if (engine.step(.25,{},1.6,true,true).phase==='finished') break;
    const record=engine.lastTrialJSON();
    assert.ok(engine.validGhost(record,12),course.id);
    engine.start({...trial,ghost:record});
    let live;
    for (let i=0;i<150;i++) {
      const s=engine.step(.1,{steering:1},1.6,true);
      draw({...s,ghostEnabled:true},true);
      if (canvas.ghost) { live=s; break; }
    }
    assert.ok(live,course.id+' missing replay');
    checkPoint(canvas.ghost,live.ghost);
    checkPoint(canvas.lastCenter,live.racers[0]);
    const personal=[warnings[course.id],'Fantôme du record'].filter(Boolean).join(' · ');
    assert.equal(canvas.description,personal);
    const paints=bg.paints, labels=canvas.labels;
    // On a frozen map keep the replay's face outside the badge masks,
    // with a stem pointing to its gate or to the shared player position.
    const trialMap={...live,ghostEnabled:true}, activeGate=(live.nextGate||4)-1;
    for (const friendChallenge of [false,true]) {
      for (const [i,ghost] of [...course.checkpoints,course.finish,live.racers[0]].entries()) {
        const {map:c,replay}=freeze({...trialMap,ghost,friendChallenge},true);
        assert.equal(replay,friendChallenge?'Fantôme reçu':'Fantôme du record');
        const [u,v]=c.ghost;
        assert.ok(Math.hypot(u-c.lastCenter[0],v-c.lastCenter[1])>=33);
        for (const [j,[a,b]] of c.badges.entries()) {
          assert.ok(Math.hypot(u-a,v-b)>=(j===activeGate?36.5:31.5),course.id+' replay clear of gate '+j);
        }
        assert.ok(c.signs.every(([a,b])=>Math.hypot(u-a,v-b)>=30.5));
        assert.ok(Math.hypot(Math.max(29-u,0,u-227),Math.max(29-v,0,v-147))<=12.5);
        assert.deepEqual(c.stem,[i<4?c.badges[i]:canvas.lastCenter,c.ghost]);
        assert.equal(c.stack.length,0);
      }
    }
    for (const change of [{ghost:null},{ghostEnabled:false},{referenceTime:null},{phase:'finished'}]) {
      const {map}=freeze({...trialMap,...change},true);
      assert.equal(map.ghost,null);
      assert.equal(map.stem,null);
    }
    for (const change of [{ghost:null},{ghost:live.racers[0]},{phase:'countdown'},{phase:'finished'},
        {racers:[{...live.racers[0],x:8000,y:-8000}],ghost:{x:7000,y:-7000}}]) {
      draw({...live,ghostEnabled:true,...change},true);
      assert.equal(canvas.ghost,null);
      assert.equal(canvas.description,personal);
    }
    draw({...live,friendChallenge:true,ghostEnabled:true},true);
    checkPoint(canvas.ghost,live.ghost);
    assert.equal(canvas.description,[warnings[course.id],'Fantôme reçu'].filter(Boolean).join(' · '));
    for (const change of [{ghostEnabled:false},{referenceTime:null},{mode:'championship'}]) {
      draw({...live,ghostEnabled:true,...change},true);
      assert.equal(canvas.ghost,null);
      assert.equal(canvas.description,warnings[course.id]);
    }
    assert.equal(bg.paints,paints,'no backdrop redraw for a moving ghost');
    assert.equal(canvas.labels,labels,'no new gate announcement for a ghost');
    assert.equal(canvas.stack.length,0);

    engine.start({track:course.id,mode:'freeLaps',seed:42});
    const free=engine.step(0);
    draw(free,false);
    assert.ok(canvas.hidden);
    draw(free,true);
    assert.equal(bg.chevron,null);
    assert.deepEqual(bg.route,[],'no prescribed line in free laps');
    checkSigns(signs);
    assert.deepEqual(canvas.latest.discs.slice(3),bg.signs.map(([x,y])=>[x,y,14]),course.id+' free lap sign mask');
    assert.deepEqual(bg.leg,[]);
    assert.deepEqual(bg.numbers,['1','2','3']);
    assert.equal(bg.halos.length,1);
    assert.equal(bg.checks,6);
    for (const returningToGate of [true,false]) {
      draw({...free,racers:[{...free.racers[0],missedCheckpoint:true,returningToGate}]},true);
      assert.equal(!!bg.haloDash,returningToGate);
      assert.deepEqual(bg.route,[]);
      assert.equal(bg.chevron,null);
    }
  }
}
const noSpace=[...engine.catalog.tracks,...engine.catalog.season.stages].flatMap(course=>
  [0,1,2,3].map(i=>course.id+':'+i).filter(key=>!visible.has(key)));
assert.deepEqual(noSpace,[]);
// Steer off the rulers for a tenth of a second. The 3D mark disappears before the
// fall ends, then returns on the supported surface with unchanged progress.
for (const reduced of [false,true]) {
  engine.start({track:'breakfast',driver:'malia',mode:'timeTrial',seed:42});
  const phases=[];
  for (let tick=0;tick<170;tick++) {
    const state=engine.step(.05,{steering: tick===100 || tick===101 ? -1 : 0},1.6,reduced), car=state.racers[0];
    draw(state,true);
    const phase=car.falling ? (car.rescueMark?'drop':'wait') : car.rescueMark?'land':'drive';
    if (phase!==phases.at(-1)) phases.push(phase);
    const expected=car.falling?'Chute !':car.rescueMark?'Retour en piste':'Porte 1';
    assert.equal(canvas.label,'Mini-carte · '+expected);
    if (phase==='drive') assert.ok(bg.chevron);
    else assert.equal(bg.chevron,null);
    if (car.falling) assert.equal(canvas.lastRotation,null);
    else near(canvas.lastRotation,-car.heading);
  }
  assert.deepEqual(phases,['drive','drop','wait','land','drive']);
}
// Reproduce a real shortcut beyond the old forest minimap crop.
engine.start({track:'forest-picnic',mode:'championship',driver:'lola',seed:42});
let shortcut;
for(let i=0;i<=40;i++) shortcut=engine.step(.25,{steering:0},1.6,false,false);
assert(!shortcut.racers[0].falling);
assert(shortcut.racers[0].x>2900);
draw(shortcut,true);
near(canvas.lastCenter[0],238);
assert(!canvas.hidden);
// An older WebAssembly bundle still provides an accurate plain map.
const offline=makeMinimap(canvas,{tracks:engine.catalog.tracks.map(({mapSurfaces,...t})=>t)});
offline(shortcut,true);
assert.deepEqual(bg.ground,[]);
assert.equal(canvas.description,'En tête · '+shortcut.racers.find(r=>r.rank===1).name);
offline({...shortcut,racers:[{...shortcut.racers[0],rank:1}]},true);
assert.equal(canvas.description,undefined);
assert.deepEqual(bg.leg,[]);
assert.equal(bg.chevron,null);
assert(bg.route.length>0 && bg.halos.length===1);
// Two identical cars can owe different gates. Position in the array, paint
// and the top-level nextGate must never pick the other driver's target.
let buffers=0;
document.createElement=tag=>{assert.equal(tag,'canvas');buffers++;return surface();};
const paused=makePauseMap(engine.catalog);
const setup={track:'breakfast',driver:'lola',secondDriver:'lola',seed:42};
engine.start({...setup,mode:'championship'});
const duel=engine.step(0);
const [one,two,baron]=duel.racers;
assert.equal(baron.color,'#ffe43b');
const grid=paused(duel);
for (const [i,c] of grid.seats.entries()) {
  assert.deepEqual(c.pips,i===0?[-3,3]:[0]);
  assert.equal(c.discs.filter(d=>d[2]===5).length,2,'only the two computer drivers use dots');
  assert.deepEqual(c.stem[1],c.peer);
  assert.ok(Math.abs(c.peer[1]-c.leg[0][1])>=20,'callout clear of the kitchen starting straight');
  assert.ok(Math.hypot(c.lastCenter[0]-c.peer[0],c.lastCenter[1]-c.peer[1])>=30.5);
}
// Two drivers sharing a gate still have separate, oriented markers.
const tied=paused({...duel,racers:[one,two].map(r=>({...r,...kitchen.checkpoints[0]}))});
for (const [i,c] of tied.seats.entries()) {
  assert.deepEqual(c.driverStem,[c.badges[0],c.lastCenter]);
  assert.deepEqual(c.stem,[c.badges[0],c.peer]);
  near(c.lastRotation,-duel.racers[i].heading);
  assert.ok(Math.hypot(c.lastCenter[0]-c.peer[0],c.lastCenter[1]-c.peer[1])>=30.5);
}
// At a clear position the diamond itself is the pin. The map in free
// laps uses the table edges, independent of the racing line.
const centre={x:kitchen.size.x/2,y:kitchen.size.y/2};
const open=paused({...duel,mode:'freeLaps',racers:[one,{...two,...centre}]}).seats[0];
assert.deepEqual(open.peer,[128,88]);
assert.equal(open.stem,null);
// Both cars may be pinned to one corner after cutting across the table.
for (const x of [-9000,9000]) for (const y of [-9000,9000]) {
  const pair=paused({...duel,racers:duel.racers.map(car=>({...car,x,y}))});
  for (const c of pair.seats) {
    const [u,v]=c.peer;
    assert.ok(Math.hypot(Math.max(29-u,0,u-227),Math.max(29-v,0,v-147))<=15);
    assert.ok(Math.hypot(u-c.lastCenter[0],v-c.lastCenter[1])>=30.5);
    assert.ok(c.signs.every(([a,b])=>Math.hypot(u-a,v-b)>=28));
  }
}
const missed={...two,nextGate:3,heading:1.1,missedCheckpoint:true,returningToGate:true};
const [left,right]=paused({...duel,racers:[missed,{...one,heading:.33}]}).seats;
assert.deepEqual([left.label,right.label],['Mini-carte · Joueur 1','Mini-carte · Joueur 2']);
assert.deepEqual([left.lastFill,right.lastFill],['#62f5f2','#ffe43b']);
assert.ok(left.fills.includes('#ffe43b') && right.fills.includes('#62f5f2'));
near(left.lastRotation,-.33);
near(right.lastRotation,-1.1);
assert.deepEqual(left.numbers,['1','2','3']);
assert.deepEqual(right.numbers,['3']);
assert.ok(left.chevron && !right.chevron && right.haloDash.length===2);
assert.deepEqual(left.halos[0].slice(1),left.badges[0]);
assert.deepEqual(right.halos[0].slice(1),right.badges[2]);
paused({...duel,racers:[{...one,eliminated:true},{...two,nextGate:0}]});
assert.deepEqual(left.halos,[]);
assert.deepEqual(right.halos[0],['finish',...right.badges[3]]);
assert.ok(!right.fills.includes('#62f5f2'));
assert.equal(right.peer,null);
assert.deepEqual(right.pips,[]);
paused({...duel,mode:'freeLaps'});
assert.ok([left,right].every(c=>!c.route.length && !c.leg.length && c.numbers.length===3));

engine.start({...setup,mode:'sprint'});
const heat=engine.step(0);
const pair=paused(heat);
assert.equal(pair.seats[0],left);
assert.equal(pair.seats[1],right);
for (const c of pair.seats) {
  assert.deepEqual(c.numbers,[]);
  assert.equal(c.checks,6);
  assert.equal(c.halos[0][0],'finish');
  assert.equal(c.leg.length,kitchenLegs[0].length);
  assert.deepEqual(c.route,[],'no closed loop in the sprint');
  assert.equal(c.signs.length,0,'no jam or coffee after the finish');
  assert.ok(c.chevron);
}
paused({...heat,racers:[{...heat.racers[0],finished:true},{...missed,nextGate:1}]});
assert.equal(right.peer,null,'finished opponent leaves no marker');
assert.deepEqual(left.leg,[],'no second leg for a sprint winner');
assert.deepEqual(left.halos,[]);
assert.ok(!left.fills.includes('#62f5f2'));
assert.ok(right.haloDash.length===2 && !right.chevron);
assert.equal(right.halos[0][0],'finish');
assert.equal(paused(shortcut).map,left);
assert.equal(left.label,'Mini-carte');
assert.equal(left.peer,null,'no duel marker in solo');
// The moving map keeps the crown under gate numbers. On a frozen map
// the paint must remain visible even when the leader is on a gate or player.
for (const course of [...engine.catalog.tracks,...engine.catalog.season.stages]) {
  const config=course.trackID ? {mode:'special',specialStageID:course.id} : {track:course.id};
  engine.start({...config,seed:42});
  const state=engine.step(0), layout=state.seasonTrack ?? course;
  const [player,first,...pack]=state.racers;
  // The frozen arrow must point back to the actual car, even on the
  // active flag. No opponent or replay is needed to protect the number.
  for (const [i,{x,y}] of [...layout.checkpoints,layout.finish].entries()) {
    const nextGate=i===layout.checkpoints.length ? 0 : i+1;
    const driver={...player,x,y,nextGate,heading:.63};
    const c=paused({...state,nextGate,racers:[driver]}).map;
    const [u,v]=c.lastCenter;
    near(c.lastRotation,-driver.heading);
    for (const [j,[a,b]] of c.badges.entries()) {
      assert.ok(Math.hypot(u-a,v-b)>=(j===i?36.5:31.5),course.id+' driver clear of gate '+j);
    }
    assert.deepEqual(c.driverStem,[c.badges[i],c.lastCenter]);
    assert.equal(c.stack.length,0);
  }
  for (const [i,spot] of [...layout.checkpoints,layout.finish,player].entries()) {
    const leader={...first,x:spot.x,y:spot.y,rank:1};
    const plan=paused({...state,phase:'racing',racers:[{...player,rank:2},leader,...pack]});
    const c=plan.map, [x,y]=c.crown;
    assert.equal(plan.leader,leader);
    assert.equal(c.fills.at(-2),leader.color);
    assert.ok(Math.hypot(x-c.lastCenter[0],y-c.lastCenter[1])>=33,course.id+' clear of player');
    for (const [u,v] of c.badges.slice(0,4)) {
      assert.ok(Math.hypot(x-u,y-v)>=31.5,course.id+' crown clear of gate '+i);
    }
    assert.ok(c.signs.every(([u,v])=>Math.hypot(x-u,y-v)>=30.5));
    assert.ok(Math.hypot(Math.max(29-x,0,x-227),Math.max(29-y,0,y-147))<=12.5);
    draw(state,true);
    assert.deepEqual(c.stem,[i<4 ? c.badges[i] : canvas.lastCenter,c.crown]);
  }
}
assert.equal(buffers,2);
assert.equal(makePauseMap({...engine.catalog,minimapLegs:undefined})(heat),undefined);
console.log('Minimap positions, direction, recovery, gate sequence, finish, duel, sprint and cache verified');
