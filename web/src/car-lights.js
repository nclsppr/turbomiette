import {BufferAttribute,BufferGeometry,InterleavedBuffer,InterleavedBufferAttribute,Matrix4,Vector3} from 'three/webgpu';

// The lid and wing can hide both rear lamps in the overhead view.
// Fit a chamfered repeater 1.5 mm above the flat section of each kit.
// Keep the GLB's packed attributes and reuse the same draw and switch.
export function addBrakeStrip(suspension,brakes,style) {
  if (style!=='raid' && style!=='sprint') return;
  const lens = brakes[0]?.getObjectByProperty('isMesh',true);
  if (!lens) return;
  const source = lens.geometry;
  if (!source.index || !source.attributes.position.isInterleavedBufferAttribute ||
      !source.attributes.normal?.isInterleavedBufferAttribute) return;
  const [x,y,slope] = style==='raid' ? [-.333,.279,0] : [-.348,.294,11/32];
  const outline = [[-11,-61],[-11,61],[-5,67],[5,67],[11,61],[11,-61],[5,-67],[-5,-67]];
  const geometry = new BufferGeometry();
  const start = source.attributes.position.count;
  for (const name of ['position','normal']) {
    const {array,data,itemSize,offset,normalized} = source.attributes[name];
    const copy = new array.constructor((start+outline.length)*data.stride);
    copy.set(array);
    geometry.setAttribute(name,new InterleavedBufferAttribute(
      new InterleavedBuffer(copy,data.stride),itemSize,offset,normalized));
  }
  // Both lenses share a uniformly scaled, quantized coordinate system.
  lens.updateWorldMatrix(true,false);
  const local = new Matrix4().copy(lens.matrixWorld).invert().multiply(suspension.matrixWorld);
  const point = new Vector3(), up = new Vector3(slope,1,0).transformDirection(local);
  const {position,normal} = geometry.attributes;
  outline.forEach(([dx,z],i) => {
    point.set(x+dx/1000,y-slope*dx/1000,z/1000).applyMatrix4(local).round();
    position.setXYZ(start+i,point.x,point.y,point.z);
    normal.setXYZ(start+i,up.x,up.y,up.z);
  });
  const indices = new Uint16Array(source.index.count+3*(outline.length-2));
  indices.set(source.index.array);
  for (let i=1;i<outline.length-1;i++) {
    indices.set([start,start+i,start+i+1],source.index.count+3*(i-1));
  }
  geometry.setIndex(new BufferAttribute(indices,1));
  lens.geometry = geometry;
}

// The glass and exhaust caps are part of the shell, even when unlit. Only
// isolate these materials. Two players can choose the same original car.
function lenses(roots) {
  const materials = new Map();
  for (const root of roots) {
    root.visible = true;
    root.traverse(node => {
      if (!node.isMesh || !node.material?.emissive) return;
      const source = node.material;
      if (!materials.has(source)) materials.set(source,source.clone());
      node.material = materials.get(source);
    });
  }
  return [...materials.values()];
}

function paint(materials, color, power) {
  for (const material of materials) {
    material.color.setHex(color);
    material.emissive.copy(material.color);
    material.emissiveIntensity = power;
  }
}

// Match RacingCarPolish. Control the two circuits separately, updating only
// when their state changes. Application of the brake does not depend on grip.
export function carLights(brakes,jets) {
  const red = lenses(brakes), blue = lenses(jets);
  let stop, turbo;
  return (racer,controls,racing,dt,lastSpeed) => {
    const braking = racing && !racer.finished && !racer.falling && (controls
      ? !!controls.brake
      : dt === 0 ? !!stop : racer.speed > 10 && lastSpeed - racer.speed > 90 * dt);
    const boosting = !!racer.boosting;
    if (braking !== stop) {
      paint(red,braking ? 0xff315c : 0xe92246,braking ? 2.4 : .28);
      stop = braking;
    }
    if (boosting !== turbo) {
      paint(blue,boosting ? 0x73f5ff : 0x203c59,boosting ? 3 : 0);
      turbo = boosting;
    }
    return braking;
  };
}
