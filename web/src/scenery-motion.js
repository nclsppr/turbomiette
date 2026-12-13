import * as T from 'three/webgpu';

// Rigid pivots are authored in the Blender sets. Three and RealityKit both
// interpret them in Y-up local space. The bearings follow the two tilted pins.
const pinA=new T.Vector3(.767292,.264906,.584028).normalize();
const pinB=new T.Vector3(-.763936,.265683,-.588060).normalize();
const arm=new T.Vector3(.8473,0,.5312).normalize();
const {sin,cos,tanh}=Math;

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
    case 'LiveNeedle': node.rotation.x=.155*sin(3.2*t)+.047*sin(8.42*t);break;
    case 'LiveSkaters': {
      const arc=Math.PI*t/5;
      node.rotation.y=arc+.08*sin(2*arc);
      break;
    }
    case 'LiveRabbit': node.rotation.y=.22*sin(1.29*t);break;
    case 'LiveMitten': node.quaternion.setFromAxisAngle(arm,.16*sin(2.27*t));break;
  }
}

// A fixed seed keeps the snowfall independent of the racing RNG. The three
// fall speeds share one draw call. Fade at the ground and near the windshield.
function makeSnow(track) {
  let seed=127;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const flakes=Array.from({length:192},(_,i)=>({
    x:random()*36-4, y:random()*10, z:4-random()*30,
    speed:.76+.31*(i%3),radius:.013+.018*random(),phase:random()*Math.PI*2
  }));
  const snow=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:0xe5f5ff}),flakes.length);
  snow.name='Garden snowfall';
  snow.instanceMatrix.setUsage(T.DynamicDrawUsage);
  snow.frustumCulled=false;
  snow.visible=false;
  track.add(snow);
  const matrices=snow.instanceMatrix.array;
  return (time,eye,visible)=>{
    snow.visible=visible;
    if(!visible)return;
    const breeze=.25*sin(time*1.1);
    for(let i=0;i<flakes.length;i++) {
      const f=flakes[i],y=10-(f.y+time*f.speed)%10;
      const x=f.x+.37*sin(time*.8+f.phase)+breeze;
      const z=f.z+.22*cos(time*.73+f.phase);
      const near=eye ? T.MathUtils.smoothstep((x-eye[0])**2+(y-eye[1])**2+(z-eye[2])**2,1.5,8) : 1;
      const r=f.radius*near*Math.min(1,y*2,10-y);
      // InstancedMesh starts at identity. Only scale and translation
      // change, so leave the ten constant entries of each matrix alone.
      const offset=i*16;
      matrices[offset]=matrices[offset+5]=matrices[offset+10]=r;
      matrices[offset+12]=x;
      matrices[offset+13]=y;
      matrices[offset+14]=z;
    }
    snow.instanceMatrix.needsUpdate=true;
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
  return (dt,reduced,low,eye)=>{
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
    if(!Number.isFinite(dt) || dt<=0)return;
    resting=false;
    time+=Math.min(.1,dt);
    const a=sin(1.7*time)+.32*sin(3.43*time);
    const b=sin(1.7*time+1.12)+.32*sin(3.43*time+.7);
    for(const node of joints)animate(node,time,a,b);
    const pulse=.14*cos(1.95*time);
    for(const lamp of bulbs)lamp.material.emissiveIntensity=lamp.base*(.86+lamp.sign*pulse);
    snow?.(time,eye,!low);
  };
}
