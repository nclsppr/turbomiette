import * as T from 'three/webgpu';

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

// A fixed seed keeps the snowfall independent of the racing RNG. The three
// fall speeds share one draw call. Fade at the ground and near the windshield.
function makeSnow(track) {
  let seed=127;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const flakes=Array.from({length:192},(_,i)=>{
    const x=random()*36-4, y=random()*10, z=4-random()*30;
    const radius=.013+.018*random(), phase=random()*Math.PI*2;
    return {x,y,z,radius,speed:.76+.31*(i%3),sine:sin(phase),cosine:cos(phase)};
  });
  const snow=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:0xe5f5ff}),flakes.length);
  snow.name='Garden snowfall';
  const buffer=snow.instanceMatrix.setUsage(T.StreamDrawUsage);
  snow.frustumCulled=false;
  snow.visible=false;
  track.add(snow);
  const matrices=buffer.array, range={start:0,count:0};
  const frustum=new T.Frustum(), viewA=new T.Matrix4(), viewB=new T.Matrix4();
  let lastView=null;
  const windshield=new T.Vector3();
  let sampled=-1, fading=false;
  const flake=new T.Sphere();
  return (time,eye,visible,camera)=>{
    if(!visible) { snow.visible=false; sampled=-1; return; }
    // Use only the race view. A shadow pass must not replace this list.
    // If the room just moved, defer to the full set until Three updates it.
    const cull=camera && !track.matrixWorldNeedsUpdate && !track.parent?.matrixWorldNeedsUpdate;
    if(cull) {
      camera.updateWorldMatrix(false,false);
      const clip=lastView===viewA ? viewB : viewA;
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(track.matrixWorld);
      if(time===sampled && lastView && clip.equals(lastView))return;
      lastView=clip;
      frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
    } else lastView=null;
    // A paused view change only changes the selection. Freeze the fade
    // sampled at the last simulation step, just like the flake positions.
    if(time!==sampled) {
      sampled=time;
      fading=!!eye;
      if(fading)windshield.fromArray(eye);
    }
    const breeze=.25*sin(time*1.1);
    // Each drift is a sum of a shared angle and a fixed random phase.
    // Angle addition computes the sway of all 192 flakes with just
    // four trig calls per frame in addition to the breeze above.
    const sx=sin(time*.8), cx=cos(time*.8), sz=sin(time*.73), cz=cos(time*.73);
    let count=0;
    for(let i=0;i<flakes.length;i++) {
      const f=flakes[i], fall=f.y+time*f.speed;
      // Distance to the next ten-metre wrap, including a full cycle at zero.
      const y=(Math.floor(fall/10)+1)*10-fall;
      const x=f.x+.37*(sx*f.cosine+cx*f.sine)+breeze;
      const z=f.z+.22*(cz*f.cosine-sz*f.sine);
      const near=fading ? T.MathUtils.smoothstep(
        (x-windshield.x)**2+(y-windshield.y)**2+(z-windshield.z)**2,1.5,8) : 1;
      const r=f.radius*near*Math.min(1,y*2,10-y);
      if(cull) {
        // The centre already includes the sway. Leave one millimetre
        // for rounding at the screen edge in the float32 matrices.
        flake.center.set(x,y,z);
        flake.radius=r+.001;
        if(!frustum.intersectsSphere(flake)) continue;
      }
      // InstancedMesh starts at identity. Only scale and translation
      // change, so leave the ten constant entries of each matrix alone.
      const offset=count++*16;
      matrices[offset]=matrices[offset+5]=matrices[offset+10]=r;
      matrices[offset+12]=x;
      matrices[offset+13]=y;
      matrices[offset+14]=z;
    }
    snow.visible=count>0;
    snow.count=count;
    if(!count) return;
    // A new prefix supersedes any pending one, even after a skipped render.
    range.count=count*buffer.itemSize;
    buffer.updateRanges[0]=range;
    buffer.needsUpdate=true;
  };
}

export function sceneryMotion(track,id,low) {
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
  const snow=id==='christmas-garden' && !low && track.getObjectByName('winter-edge') ? makeSnow(track) : null;
  let time=0,resting=true;
  return (dt,reduced,low,eye,camera)=>{
    if(reduced) {
      if(!resting) {
        for(const node of joints)node.quaternion.identity();
        for(const lamp of bulbs)lamp.material.emissiveIntensity=lamp.base;
        snow?.(0,null,false);
        time=0;
        resting=true;
      }
      return;
    }
    // Resize and camera switches can reveal new flakes while time is frozen.
    if(dt===0 && !resting && camera) snow?.(time,eye,!low,camera);
    if(!Number.isFinite(dt) || dt<=0)return;
    resting=false;
    time+=Math.min(.1,dt);
    const a=sin(1.7*time)+.32*sin(3.43*time);
    const b=sin(1.7*time+1.12)+.32*sin(3.43*time+.7);
    for(const node of joints)animate(node,time,a,b);
    const pulse=.14*cos(1.95*time);
    for(const lamp of bulbs)lamp.material.emissiveIntensity=lamp.base*(.86+lamp.sign*pulse);
    snow?.(time,eye,!low,camera);
  };
}
