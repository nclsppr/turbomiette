import * as T from 'three/webgpu';
import { VehicleGroup } from './vehicle-motion.js';

const ghostOpacity = .64;

// Replay poses are rigid. Bake only positions, two inks and winding once, after
// the driver, suspension and optional kit have been assembled at rest.
export function makeGhost(car) {
  const body = new T.Color(0x33eeff), ink = new T.Color(0x071638);
  const parts = [];
  let vertices = 0, indices = 0;
  function collect(node, dark) {
    if (!node.visible) return;
    // The wheels, crew and lamps use navy. Reverse the two inks on
    // the crew's soft and metal batches to recover faces and trim.
    dark ||= node.name.startsWith('wheel-') || node.name.startsWith('Crew-') ||
      node.name === 'LegacyDriver' || node.name === 'LegacyCabin' ||
      node.name === 'Car_brake_lamps' || node.name === 'Car_turbo_glow';
    // A solid windshield in the depth pass would hide the helmet behind it.
    if (node.isMesh && !node.material.transparent) {
      const reverse = node.material.name === 'Metal' || node.material.name === 'Soft';
      parts.push({node, color:dark && !reverse ? ink : body});
      vertices += node.geometry.attributes.position.count;
      indices += node.geometry.index?.count ?? node.geometry.attributes.position.count;
    }
    for (const child of node.children) collect(child, dark);
  }
  collect(car, false);
  car.updateWorldMatrix(true, true);
  const local = car.matrixWorld.clone().invert();
  const positions = new T.BufferAttribute(new Float32Array(vertices * 3), 3);
  const colors = new T.BufferAttribute(new Uint8Array(vertices * 3), 3, true);
  const faces = new T.BufferAttribute(vertices < 65535 ? new Uint16Array(indices) : new Uint32Array(indices), 1);
  const transform = new T.Matrix4(), point = new T.Vector3();
  let base = 0, cursor = 0;
  for (const {node,color} of parts) {
    const {index, attributes:{position}} = node.geometry;
    transform.multiplyMatrices(local, node.matrixWorld);
    for (let i=0; i<position.count; i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(transform);
      positions.setXYZ(base+i, point.x, point.y, point.z);
      colors.setXYZ(base+i, color.r, color.g, color.b);
    }
    const reverse = transform.determinant() < 0;
    const count = index?.count ?? position.count;
    for (let i=0; i<count; i++) {
      const k = reverse ? i + 2 - 2*(i%3) : i;
      faces.setX(cursor++, base + (index ? index.getX(k) : k));
    }
    base += position.count;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  geometry.setIndex(faces);

  // Same pre-pass as RealityKit. Render the nearest surface once instead of
  // accumulating transparent wheels, passengers and body panels through it.
  const ghost = new VehicleGroup();
  const depth = new T.Mesh(geometry, new T.MeshBasicMaterial({
    transparent:true, colorWrite:false, depthWrite:true
  }));
  const paint = new T.Mesh(geometry, new T.MeshBasicMaterial({
    vertexColors:true, toneMapped:false, transparent:true, opacity:ghostOpacity,
    depthFunc:T.EqualDepth, depthWrite:false
  }));
  depth.renderOrder = 1;
  paint.renderOrder = 2;
  ghost.name = 'Time trial ghost';
  ghost.visible = false;
  ghost.paintMaterial = paint.material;
  ghost.add(depth, paint);
  return ghost;
}

export function updateGhost(ghost, pose, player, cockpit, enabled) {
  // Preserve RaceWorld's camera clearance. Ease in over the next 40
  // track units using distance alone, including on a paused camera swap.
  const clearance = cockpit ? 53 : 12;
  const distance = enabled && pose ? Math.hypot(pose.x-player.x, pose.y-player.y) : 0;
  ghost.visible = distance > clearance;
  if (!ghost.visible) return;
  ghost.paintMaterial.opacity = ghostOpacity * T.MathUtils.smoothstep(distance, clearance, clearance + 40);
  ghost.position.set(pose.x / 100, pose.height, -pose.y / 100);
  // A cached WASM without terrain angles still plays the original ghost.
  ghost.rotation.set(pose.bank ?? 0, pose.heading, pose.pitch ?? 0, 'YZX');
}
