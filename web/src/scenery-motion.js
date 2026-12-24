import * as T from 'three/webgpu';
import { attribute, positionLocal } from 'three/tsl';
import { flakeGeometry, particleBatch } from './particle-geometry.js';

// Rigid pivots are authored in the Blender sets. Three and RealityKit both
// interpret them in Y-up local space. The bearings follow the two tilted pins.
const pinA=new T.Vector3(.767292,.264906,.584028).normalize();
const pinB=new T.Vector3(-.763936,.265683,-.588060).normalize();
const arm=new T.Vector3(.8473,0,.5312).normalize();
const {sin,cos,tanh}=Math;
const drumAxis=new T.Vector3(cos(.14),0,-sin(.14));

function animate(node, t, a, b) {
  switch(node.name) {
    case 'LivePinwheelA': node.quaternion.setFromAxisAngle(pinA,2.15*t+.7*sin(.86*t));break;
    case 'LivePinwheelB': node.quaternion.setFromAxisAngle(pinB,1.72*t+.56*sin(1.16*t));break;
    case 'LiveOwl': node.rotation.set(.075*sin(3.1*t),.50*tanh(2.3*sin(1.07*t)),0,'YXZ');break;
    case 'LiveBird': node.rotation.set(.075*sin(5.2*t),.39*tanh(3*sin(2.51*t)),0,'YXZ');break;
    case 'LiveBreezeA': node.rotation.set(.012*sin(1.4*t),0,.028*a);break;
    case 'LiveBreezeB': node.rotation.set(.012*sin(1.4*t+1.12),0,.028*b);break;
    case 'LiveCurtainA': node.rotation.x=T.MathUtils.clamp(-.023*(1+a),-.06,0);break;
    case 'LiveCurtainB': node.rotation.x=T.MathUtils.clamp(-.023*(1+b),-.06,0);break;
    case 'LiveMobile': node.rotation.z=.12*sin(2.42*t);break;
    case 'LiveTowel': node.rotation.z=.066*a;break;
    case 'LivePendulum': node.rotation.x=.22*sin(2*Math.PI*t/1.1);break;
    case 'LiveNeedle': node.rotation.x=.155*sin(3.2*t)+.047*sin(8.42*t);break;
    case 'LiveSkaters': {
      const arc=Math.PI*t/5;
      node.rotation.y=arc+.08*sin(2*arc);
      break;
    }
    case 'LiveRabbit': node.rotation.y=.22*sin(1.29*t);break;
    case 'LiveDrummer': node.quaternion.setFromAxisAngle(drumAxis,.21*sin(2*Math.PI*t));break;
    case 'LiveMitten': node.quaternion.setFromAxisAngle(arm,.16*sin(2.27*t));break;
  }
}

// A folded blade with a raised midrib and a short stem. Both sides catch
// the light as the wind rolls the leaf over, even on the mobile renderer.
function leafGeometry() {
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute([
    -.37,0,0, -.2,-.04,.2, .14,-.02,.16, .50,.04,0,
    .08,-.03,-.21, -.18,-.05,-.18, -.03,.05,0,
    -.50,-.04,-.016, -.50,-.04,.016, -.31,0,0
  ],3));
  shape.setIndex([0,1,6, 1,2,6, 2,3,6, 3,4,6, 4,5,6, 5,0,6, 7,8,9]);
  const colours=[0xc56419,0xffb73d,0xffb73d,0xffdb77,0xb94a17,0xb94a17,0xffcf5a,
    0x824119,0x824119,0xa95718];
  shape.setAttribute('color',new T.Float32BufferAttribute(colours.flatMap(c=>new T.Color(c).toArray()),3));
  return shape;
}

// The leaves always roll in YZX order at a uniform scale. Write the
// three scaled basis vectors directly into the draw, skipping a temporary
// Euler, 4x4 matrix and scale vector for each visible leaf.
function writeLeafPose(poses,index,point,size,x,y,z) {
  const cx=cos(x), sx=sin(x), cy=cos(y), sy=sin(y), cz=cos(z), sz=sin(z);
  const i=12*index;
  poses[i]=cy*cz*size;
  poses[i+1]=sz*size;
  poses[i+2]=-sy*cz*size;
  poses[i+3]=(sx*sy-cx*cy*sz)*size;
  poses[i+4]=cx*cz*size;
  poses[i+5]=(cx*sy*sz+sx*cy)*size;
  poses[i+6]=(sx*cy*sz+cx*sy)*size;
  poses[i+7]=-sx*cz*size;
  poses[i+8]=(cx*cy-sx*sy*sz)*size;
  poses[i+9]=point.x; poses[i+10]=point.y; poses[i+11]=point.z;
}

function snowField(capacity,options) {
  const shape=flakeGeometry(), p=shape.attributes.position;
  // A cool edge reads against the snowbank, white against the trees.
  const colours=new T.Float32BufferAttribute(new Float32Array(p.count*3),3);
  const frost=new T.Color(0x418cce);
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)<.5)colours.setXYZ(i,frost.r,frost.g,frost.b);
    else colours.setXYZ(i,1,1,1);
  }
  shape.setAttribute('color',colours);
  // Flakes never rotate. Stream one centre and radius instead of the
  // four columns of a matrix. Mesh.count drives the same instanced draw
  // on both backends of WebGPURenderer, including its WebGL 2 fallback.
  shape.setAttribute('snowPose',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
  const pose=attribute('snowPose','vec4');
  const material=new T.MeshBasicNodeMaterial(options);
  material.positionNode=positionLocal.mul(pose.w).add(pose.xyz);
  return new T.Mesh(shape,material);
}

// Largest possible signed distance of a flake path from a plane,
// excluding its seeded X and Z. Allow the full fall, both oscillations
// and .08 for the radius (at most .074) plus the .001 clipping margin.
const swayX=.37, swayZ=.22;
function snowReach({normal:{x,y,z},constant},breeze) {
  return constant+x*breeze+swayX*Math.abs(x)+swayZ*Math.abs(z)+Math.max(0,10*y)+.08;
}

// A gust stays within .61 + .28 of its mean height and 1.12 + .52
// of its lane in Z. Project that entire envelope plus the largest leaf
// (.35 * .51 radius and .001 margin) before computing any oscillations.
const leafPad=.18;
function leafReach({normal:{y,z},constant}) {
  return constant+1.66*y+.89*Math.abs(y)+1.64*Math.abs(z)+leafPad;
}

// The complete paths, including sway, stay inside these local bounds.
// If even the nearest corner is inside a depth plane, that plane cannot
// reject any particle. The side planes still trim individual lanes below.
function clipsWeather({normal:{x,y,z},constant}) {
  return constant+x*(x>0?-3:33)+Math.min(0,10*y)+z*(z>0?-25:3)<0;
}

function makeWeather(track,winter,ghost) {
  // A fixed seed keeps the snowfall independent of the racing RNG.
  let seed=127;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const flakes=winter && Array.from({length:192},(_,i)=>{
    const x=random()*32-2, y=random()*10, z=2-random()*26;
    const radius=.042+.032*random(), phase=random()*Math.PI*2;
    return {x,y,z,radius,speed:.76+.31*(i%3),sine:sin(phase),cosine:cos(phase)};
  });
  const capacity=winter ? flakes.length : 24;
  const options={vertexColors:true,side:T.DoubleSide,toneMapped:false};
  const field=winter ? snowField(capacity,options)
    : particleBatch(leafGeometry(),capacity,T.DoubleSide);
  field.name=winter?'Garden snowfall':'Forest leaves';
  const buffer=winter ? field.geometry.attributes.snowPose.setUsage(T.StreamDrawUsage) : field.geometry.attributes.poseOrigin.data;
  field.frustumCulled=false;
  field.visible=false;
  track.add(field);
  const phaseStep=2.4;
  const leafRadii=!winter && Array.from({length:capacity},(_,i)=>.30+.05*cos(phaseStep*i));
  const range={start:0,count:0};
  const frustum=new T.Frustum(), viewA=new T.Matrix4(), viewB=new T.Matrix4();
  const point=new T.Vector3(), windshield=new T.Vector3();
  // Try the last rejecting plane first, indexed by the seeded particle,
  // not its packed draw slot. A camera cut only changes the test order.
  const rejected=new Uint8Array(capacity);
  const planes=frustum.planes.slice();
  let planeCount=6;
  function outside(i,radius) {
    const first=rejected[i]<planeCount ? rejected[i] : 0;
    if(planes[first].distanceToPoint(point)<-radius)return true;
    for(let j=1;j<planeCount;j++) {
      const k=j===first ? 0 : j;
      if(planes[k].distanceToPoint(point)<-radius) {
        rejected[i]=k;
        return true;
      }
    }
    return false;
  }
  const depth=[4.5,9,13.5,17.4];
  const right=new T.Vector3(), up=new T.Vector3(), drivers=new Float64Array(4);
  let lastView=null, lastLimit=0, lastWeight=1, sampled=-1;
  let used=0, moved=false;
  function projectDriver(position) {
    const x=position.dot(right), y=position.dot(up);
    if(drivers[used]!==x || drivers[used+1]!==y)moved=true;
    drivers[used++]=x;
    drivers[used++]=y;
  }
  return (time,eye,low,camera,racers,carClip)=>{
    if(!time) { field.visible=false; sampled=-1; return; }
    // A shadow pass must not replace the camera's visible prefix.
    const cull=camera && !track.matrixWorldNeedsUpdate && !track.parent?.matrixWorldNeedsUpdate;
    const limit=low ? capacity/2 : capacity;
    const clearCars=!eye && camera?.isOrthographicCamera && racers;
    const opacity=clearCars && ghost?.visible ? ghost.paintMaterial.opacity : 0;
    // When the cars were culled this frame, both the camera transform and
    // its world-to-clip matrix are current. The field still uses local space.
    if(!carClip && (cull || clearCars))camera.updateWorldMatrix(false,false);
    // Project each human once onto the two axes of the overhead camera.
    // Use the visible body height, including a lift back onto the track.
    const previousUsed=used;
    used=0;
    moved=false;
    let secondWeight=1;
    if(clearCars) {
      right.setFromMatrixColumn(camera.matrixWorld,0);
      up.setFromMatrixColumn(camera.matrixWorld,1);
      for(const car of racers) {
        if(car.playerIndex==null || (car.eliminated && !car.falling))continue;
        point.set(car.x/100,car.height+(car.chassisLift??0)+(car.rescueLift??0),-car.y/100);
        projectDriver(point);
        if(used===drivers.length)break;
      }
      // In time trial the spare seat protects the visible replay. Scale
      // the cleared area with its opacity as the player catches up.
      if(opacity>0 && used===2) {
        projectDriver(ghost.position);
        secondWeight=1/opacity;
      }
    }
    if(cull) {
      const clip=lastView===viewA ? viewB : viewA;
      if(carClip)clip.multiplyMatrices(carClip,track.matrixWorld);
      else clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(track.matrixWorld);
      // At dt = 0 the field can be still while a car moves or disappears.
      if(time===sampled && limit===lastLimit && !moved && used===previousUsed &&
         secondWeight===lastWeight && lastView && clip.equals(lastView))return;
      lastView=clip;
      frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
      planeCount=4;
      for(let j=4;j<6;j++) {
        const plane=frustum.planes[j];
        if(clipsWeather(plane))planes[planeCount++]=plane;
      }
    } else lastView=null;
    lastLimit=limit;
    lastWeight=secondWeight;
    // On resume the clock can still be frozen while the camera has changed.
    // Keep the particle paths frozen but clear the current windshield.
    sampled=time;
    if(eye)windshield.fromArray(eye);
    let breeze,sx,cx,sz,cz,t,flow;
    if(winter) {
      breeze=.25*sin(time*1.1);
      sx=sin(time*.8); cx=cos(time*.8); sz=sin(time*.73); cz=cos(time*.73);
    } else {
      t=2*Math.PI*time/7.5;
      flow=time/7.5+.18+.065*sin(t)-.012*sin(2*t);
    }
    // Reject whole columns before computing the fall or spin. The cockpit
    // can point away from much of the field, even on a wide display.
    let midX=0,halfX=Infinity,midZ=0,halfZ=Infinity;
    let rightPlane,leftPlane,rightReach,leftReach;
    if(cull && camera.isPerspectiveCamera) {
      // The side planes narrow towards the cockpit. Allow the entire
      // fall on both sides, including when the camera pitches or rolls.
      const [r,l]=frustum.planes;
      rightPlane=r.normal; leftPlane=l.normal;
      rightReach=winter ? snowReach(r,breeze) : leafReach(r);
      leftReach=winter ? snowReach(l,breeze) : leafReach(l);
    } else if(cull && camera.isOrthographicCamera) {
      // The overhead camera tilts without yaw or roll. Allow all lateral
      // sway plus the widest sphere and margin.
      const [r,l,bottom,top]=frustum.planes;
      if(r.normal.x===-1 && l.normal.x===1 && r.normal.y===0 && r.normal.z===0 &&
         l.normal.y===0 && l.normal.z===0) {
        const pad=winter ? swayX+.08 : leafPad, shift=winter ? breeze : 0;
        midX=(r.constant-l.constant)/2-shift;
        halfX=(r.constant+l.constant)/2+pad;
        // At this tilt the top and bottom planes also bound the Z interval.
        if(bottom.normal.x===0 && top.normal.x===0 &&
           bottom.normal.z<-.5 && top.normal.z>.5) {
          const north=-(winter ? snowReach(top,breeze) : leafReach(top))/top.normal.z;
          const south=-(winter ? snowReach(bottom,breeze) : leafReach(bottom))/bottom.normal.z;
          midZ=(south+north)/2;
          halfZ=(south-north)/2;
        }
      }
    }
    let count=0;
    for(let i=0;i<limit;i++) {
      let size,sway;
      if(winter) {
        const f=flakes[i];
        if(rightPlane ? f.x*rightPlane.x+f.z*rightPlane.z+rightReach<0 ||
                        f.x*leftPlane.x+f.z*leftPlane.z+leftReach<0 :
                        Math.abs(f.x-midX)>halfX || Math.abs(f.z-midZ)>halfZ)continue;
        const fall=f.y+time*f.speed, y=(Math.floor(fall/10)+1)*10-fall;
        point.set(f.x+swayX*(sx*f.cosine+cx*f.sine)+breeze,y,f.z+swayZ*(cz*f.cosine-sz*f.sine));
        size=f.radius*Math.min(1,y*2,10-y);
      } else {
        // Four staggered gusts cross the clearing. Leaves in the same gust
        // travel together but tumble at different phases.
        const band=i%4, z=-depth[band];
        if(Math.abs(z-midZ)>halfZ)continue;
        const cycle=flow+.25*band+.031*(i>>2);
        const u=cycle-Math.floor(cycle), x=-2+34*u;
        if(rightPlane ? x*rightPlane.x+z*rightPlane.z+rightReach<0 ||
                          x*leftPlane.x+z*leftPlane.z+leftReach<0 :
                          Math.abs(x-midX)>halfX)continue;
        const phase=phaseStep*i;
        sway=sin(2*t+phase);
        point.set(x,1.66+.61*sin(3*t+phase)+.28*cos(5*t-phase),
          z+1.12*sway+.52*cos(3*t-phase));
        size=leafRadii[i]*T.MathUtils.smoothstep(Math.min(u,1-u),0,.06);
      }
      if(eye)size*=winter ? T.MathUtils.smoothstep(point.distanceToSquared(windshield),1.5,8)
        : T.MathUtils.smoothstep(point.distanceTo(windshield),2,4);
      if(cull && outside(i,(winter?size:.51*size)+.001))continue;
      if(used) {
        const x=point.dot(right), y=point.dot(up);
        let nearest=1.2*1.2;
        for(let j=0;j<used;j+=2) {
          const dx=x-drivers[j], dy=y-drivers[j+1];
          const distance2=dx*dx+dy*dy;
          nearest=Math.min(nearest,j===0 ? distance2 : distance2*secondWeight);
        }
        // A close duel should leave one soft clearing, even side by side.
        if(nearest<1.2*1.2)size*=T.MathUtils.smoothstep(Math.sqrt(nearest),.65,1.2);
      }
      if(winter) {
        buffer.setXYZW(count,point.x,point.y,point.z,size);
      } else {
        const phase=phaseStep*i;
        writeLeafPose(buffer.array,count,point,size,4*t+phase,.45*sway,.34*cos(3*t+phase));
      }
      count++;
    }
    field.visible=count>0;
    field.count=count;
    if(!count) return;
    range.count=count*(buffer.stride ?? buffer.itemSize);
    buffer.updateRanges[0]=range;
    buffer.needsUpdate=true;
  };
}

export function sceneryMotion(track,id,initialLow,ghost) {
  const joints=[],bulbs=[];
  track.traverse(node=>{
    if(!node.name.startsWith('Live'))return;
    if(node.name==='LiveLightsA'||node.name==='LiveLightsB') {
      // The cottage's stationary star and both garlands share the same atlas.
      // Only isolate the animated material, leaving the textures shared.
      node.traverse(mesh=>{
        if(!mesh.isMesh || !mesh.material.emissive)return;
        mesh.material=mesh.material.clone();
        bulbs.push({material:mesh.material,base:mesh.material.emissiveIntensity,
          sign:node.name==='LiveLightsA'?1:-1});
      });
    } else joints.push(node);
  });
  const winter=id==='christmas-garden';
  const weather=winter || id==='forest-picnic' ? makeWeather(track,winter,ghost) : null;
  let time=0,resting=true;
  return (dt,reduced,low=initialLow,eye,camera,racers,carClip)=>{
    if(reduced) {
      if(!resting) {
        for(const node of joints)node.quaternion.identity();
        for(const lamp of bulbs)lamp.material.emissiveIntensity=lamp.base;
        weather?.(0);
        time=0;
        resting=true;
      }
      return;
    }
    // Resize and camera switches can reveal new particles while time is frozen.
    if(dt===0 && !resting && camera) weather?.(time,eye,low,camera,racers,carClip);
    if(!Number.isFinite(dt) || dt<=0)return;
    resting=false;
    time+=Math.min(.1,dt);
    const a=sin(1.7*time)+.32*sin(3.43*time);
    const b=sin(1.7*time+1.12)+.32*sin(3.43*time+.7);
    for(const node of joints)animate(node,time,a,b);
    const pulse=.14*cos(1.95*time);
    for(const lamp of bulbs)lamp.material.emissiveIntensity=lamp.base*(.86+lamp.sign*pulse);
    weather?.(time,eye,low,camera,racers,carClip);
  };
}
