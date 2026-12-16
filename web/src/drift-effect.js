import { Color, Euler, FrontSide, InstancedBufferAttribute, Matrix4, Sphere, Vector3 } from 'three/webgpu';
import { chipGeometry, particleBatch, writePose } from './particle-geometry.js';

// A short fan of warm metal sparks on either side of the rear axle.
// One opaque batch per player. Only the launch pose needs a world transform.
export function makeDriftSparks(scene) {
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
  const sparks=[];
  for(const side of [-1,1]) {
    for(let i=0;i<4;i++) {
      const axis=new Euler(0,side*(.35+i*.15),.26+i*.12);
      (i%2 ? gold : ivory).toArray(colors.array,sparks.length*3);
      sparks.push({rotation:new Matrix4().makeRotationFromEuler(axis),side,i});
    }
  }
  fan.count=sparks.length;
  fan.visible=false;scene.add(fan);
  const transform=new Matrix4(), scale=new Vector3();
  let age=1;
  return (player,dt,rewarded,reduced)=>{
    if(reduced) {fan.visible=false;age=1;return;}
    if(rewarded) {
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
    for(let n=0;n<sparks.length;n++) {
      const {rotation,side,i}=sparks[n];
      scale.set(size*(.048+i*.007),size*.012,size*.011);
      transform.copy(rotation).scale(scale);
      transform.setPosition(-.16-t*(.29+i*.072),.045+rise*(1+i*.12),side*(.14+t*(.12+i*.045)));
      writePose(poses,n,transform);
    }
    poses.needsUpdate=true;
  };
}
