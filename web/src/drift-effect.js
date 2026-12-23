import { Color, Euler, FrontSide, InstancedBufferAttribute, Matrix4, Sphere, Vector3 } from 'three/webgpu';
import { sparkFloor, clearParticleTips } from './tire-contact.js';
import { chipGeometry, particleBatch } from './particle-geometry.js';

// A short fan of warm metal sparks on either side of the rear axle.
// One opaque batch per player. Only the launch pose needs a world transform.
export function makeDriftSparks(scene,inkAt) {
  const fan=particleBatch(chipGeometry(),8,FrontSide);
  const poses=fan.geometry.attributes.poseOrigin.data;
  const colors=new InstancedBufferAttribute(new Float32Array(8*3),3);
  fan.geometry.setAttribute('color',colors);
  fan.name='Drift sparks';
  fan.matrixAutoUpdate=false;
  // The local centres stay within x=[-.666,-.16], y=[.045,.283],
  // z=[-.395,.395]. Include the longest tip (.069) even on the first frame.
  fan.boundingSphere=new Sphere(new Vector3(-.4,.15,0),.65);
  const gold=new Color(0xffcb43), ivory=new Color(0xfff0a1);
  const rotations=[];
  for(let i=0;i<4;i++) {
    const axis=new Euler(0,.35+i*.15,.26+i*.12);
    rotations.push(new Matrix4().makeRotationFromEuler(axis).elements);
    (i%2 ? gold : ivory).toArray(colors.array,i*3);
  }
  colors.array.copyWithin(12,0,12);
  fan.count=8;
  fan.visible=false;scene.add(fan);
  let age=1, floor=null;
  return (player,dt,rewarded,reduced,track)=>{
    if(reduced) {fan.visible=false;age=1;return;}
    if(rewarded) {
      floor=sparkFloor(track,player);
      fan.position.set(player.x/100,player.height+(player.chassisLift??0),-player.y/100);
      // Freeze the fan in the rear axle's frame, including the cross-slope.
      fan.rotation.set(player.chassisBank??player.bank??0,player.heading,player.pitch??0,'YZX');
      fan.updateMatrix();
      // The fan is born at the current pose, just like the tire debris.
      age=Math.min(dt,.1);
    } else {
      if(!fan.visible || !(dt>0))return;
      age+=dt;
    }
    fan.visible=age<.30;
    if(!fan.visible)return;
    const t=age/.30, size=1-t, rise=.15*Math.sin(t*Math.PI);
    // On flat outdoor ground even the longest tip clears the .035
    // markings after the first .021 s. Only sample the low launch,
    // including the blanket hem, at the original axle position.
    const flat=!floor && t<.07 && (track==='forest-picnic' ||
      track==='sandbox-square' || track==='christmas-garden');
    const support=flat ? inkAt : floor;
    // Reflect the right fan across the car's XY plane. Mirror both the
    // basis and its local Z axis to preserve winding. The Y component
    // of that axis is always zero (no X rotation). Left slots draw first.
    const a=poses.array, y=size*.012, z=size*.011;
    for(let i=0;i<4;i++) {
      const m=rotations[i], x=size*(.048+i*.007);
      const left=i*poses.stride, right=left+4*poses.stride;
      a[left]    = a[right]    = m[0]*x;
      a[left+1]  = a[right+1]  = m[1]*x;
      a[right+2] = m[2]*x; a[left+2] = -a[right+2];
      a[left+3]  = a[right+3]  = m[4]*y;
      a[left+4]  = a[right+4]  = m[5]*y;
      a[right+5] = m[6]*y; a[left+5] = -a[right+5];
      a[right+6] = m[8]*z; a[left+6] = -a[right+6];
      a[left+7]  = a[right+7]  = m[9]*z;
      a[left+8]  = a[right+8]  = m[10]*z;
      a[left+9]  = a[right+9]  = -.16-t*(.29+i*.072);
      a[left+10] = a[right+10] = .045+rise*(1+i*.12);
      a[right+11] = .14+t*(.12+i*.045);
      a[left+11] = -a[right+11];
      if(support) {
        clearParticleTips(a,left,support,fan.matrix,flat ? null : inkAt);
        clearParticleTips(a,right,support,fan.matrix,flat ? null : inkAt);
      }
    }
    poses.needsUpdate=true;
  };
}
