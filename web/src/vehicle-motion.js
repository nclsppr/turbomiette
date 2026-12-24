import { Frustum, Group, MathUtils, Matrix4, Quaternion, Sphere, Vector3 } from 'three/webgpu';

const zAxis = new Vector3(0, 0, 1), yAxis = new Vector3(0, 1, 0);
const turn = new Quaternion(), yaw = new Quaternion(), spin = new Quaternion(), steered = new Quaternion();
const suspensionTravel = .022;

// Bound the assembled car once, in the pose group's local coordinates.
// Each part can rotate around its pivot without leaving a sphere centred
// on that pivot. Only the suspension also translates. Batched wheels
// already include the full hub rotation in their instance bounds.
export function vehicleRadius(model, suspension) {
  const ball = new Sphere();
  let radius = 0;
  model.traverse(node => {
    if (node.isSkinnedMesh || node.morphTargetInfluences || node.animations.length || !node.frustumCulled) {
      radius = Infinity;
      return;
    }
    if (!node.isMesh) return;
    const source = node.isInstancedMesh ? node : node.geometry;
    if (!source.boundingSphere) source.computeBoundingSphere();
    ball.copy(source.boundingSphere);
    for (let part = node; part !== model.parent; part = part.parent) {
      if (!part.matrixAutoUpdate) ball.applyMatrix4(part.matrix);
      else {
        const {x,y,z} = part.scale;
        ball.radius = (ball.radius + ball.center.length()) * Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
        ball.center.copy(part.position);
        if (part === suspension) ball.radius += suspensionTravel;
      }
    }
    radius = Math.max(radius, ball.center.length() + ball.radius);
  });
  return radius;
}

// A rival beyond the camera can still cast a shadow into the picture.
// Use the live light, since a slow race can switch off shadows mid-lap.
export function vehicleView() {
  const frustum = new Frustum(), clip = new Matrix4(), bound = new Sphere();
  let eye;
  return {
    update(camera, light, count) {
      eye = null;
      if (light.castShadow || count < 2) return null;
      camera.updateWorldMatrix(false,false);
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
      eye = camera.position;
      return clip;
    },
    visible({pose, radius}) {
      // Leave close passes behind the cockpit to Three's per-part checks.
      if (!eye || !Number.isFinite(radius) || pose.position.distanceToSquared(eye) <= 9) return true;
      bound.set(pose.position,radius * Math.abs(pose.scale.x) + .001);
      return frustum.intersectsSphere(bound);
    }
  };
}

// Three normally propagates world matrices even below invisible roots.
// These race models have no consumers outside the render passes. Keep
// them attached for disposal and honour explicit forced updates. The root's
// automatic local update refreshes the entire branch as soon as it returns.
export class VehicleGroup extends Group {
  updateMatrixWorld(force) {
    if (this.visible || force) super.updateMatrixWorld(force);
  }
}

// A bolt on the steering wheel moves with it, but never relative to it.
// Cache just the local transforms after assembly. Keep world propagation
// on, including on fixed parts below the suspension and the passengers.
export function cacheRigidTransforms(model, pivots) {
  function visit(node) {
    if (node.animations.length || node.isSkinnedMesh || node.isBone) return;
    if (node !== model && node.matrixAutoUpdate && !pivots.has(node)) {
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    }
    for (const child of node.children) visit(child);
  }
  visit(model);
}

// The Studio driver head and the original fallback helmets share the same
// motion. Only the passenger looks out of the turn.
const headNames = new Set(['lolastarhelmet','driverhead','maliablondewithtranslucentglasses','pampygoldenretrieverpassenger']);
export function crewPivot(node, name) {
  if (headNames.has(name)) return { node, rest: node.quaternion.clone(), dog: name.startsWith('pampy') };
}

// Setting a Three Euler always rebuilds the quaternion. Compare against
// the actual drawn pose so a hidden object catches up as soon as it returns.
function orient(node, bank, heading, pitch) {
  const r = node.rotation;
  if (node.visible && (r.y !== heading || r.x !== bank || r.z !== pitch || r.order !== 'YZX')) {
    r.set(bank, heading, pitch, 'YZX');
  }
}

// The shadow hugs the actual slope. The car smooths its pitch across
// crests. Older WASM modules only supply the smoothed longitudinal pitch.
export function alignVehicle(car, racer) {
  const bank = racer.bank ?? 0;
  orient(car.contact, (car.contact.rampBank ?? bank) - Math.PI/2, racer.heading,
    car.contact.rampPitch ?? racer.contactPitch ?? racer.pitch);
  orient(car.pose, racer.chassisBank ?? bank, racer.heading, racer.pitch + racer.rescueRoll);
}

// Physics runs at 120 Hz (demo samples at 60 Hz). On faster displays
// several frames can share one pose. Once the race clock stops, the
// finishing clock starts at zero and tracks the same physics steps.
export function vehicleStep(scene, state, dt) {
  const previous = scene.motionTime;
  let now;
  if (state.phase === 'racing') now = state.roundTime;
  else if (state.phase === 'finishing' && Number.isFinite(state.phaseTime)) {
    now = state.roundTime + state.phaseTime;
  }
  scene.motionTime = now;
  return dt > 0 && now >= previous ? now - previous : dt;
}

// All cars in a frame share the same elapsed time. Cache only its response
// factors, never a car's motion. A pause or a frame-rate change replaces them.
let lastStep, steeringBlend, compressionDecay, tiltBlend, rollBlend;

// Secondary motion only. Keep tire travel and the speed sample for the brake
// lights, even when a zero-time redraw returns the passengers to their poses.
export function updateVehicleMotion(car, racer, dt, reduced) {
  const elapsed = Math.min(dt, .1);
  const airborne = racer.jumpHeight > .02;
  const neutral = reduced || racer.falling;
  if (neutral) {
    car.steering = car.tilt = car.compression = car.roll = 0;
    // A rescue resets the heading. Don't play that discontinuity as a turn.
    car.previousHeading = undefined;
    car.airborne = false;
  } else {
    if (elapsed !== lastStep) {
      lastStep = elapsed;
      steeringBlend = 1 - Math.exp(-elapsed * 18);
      compressionDecay = Math.exp(-elapsed * 11);
      tiltBlend = 1 - Math.exp(-elapsed * 12);
      rollBlend = 1 - Math.exp(-elapsed * 10);
    }
    const delta = racer.heading - (car.previousHeading ?? racer.heading);
    // Between adjacent samples the heading change is usually the short arc
    // already. Wrap only when crossing the seam or returning after a gap.
    const arc = Math.abs(delta) <= Math.PI ? delta : Math.atan2(Math.sin(delta), Math.cos(delta));
    const rate = elapsed > 0 ? arc / elapsed : 0;
    // Like VehicleMotion.swift, unwind the front axle while the car can
    // still change heading in flight. Keep sampling heading for touchdown.
    const steer = airborne ? 0 : Math.atan2(.31 * rate, Math.max(.45, racer.speed / 100));
    car.steering += (MathUtils.clamp(steer, -.48, .48) - car.steering) * steeringBlend;
    if (elapsed > 0) {
      if (car.airborne && !airborne) car.compression = -suspensionTravel;
      car.compression *= compressionDecay;
      const acceleration = (racer.speed - (car.lastSpeed ?? racer.speed)) / elapsed;
      const tilt = MathUtils.clamp(acceleration * .00022, -.10, .08) + (racer.jumpHeight || 0) * .07;
      car.tilt += (tilt - car.tilt) * tiltBlend;
    }
    const roll = MathUtils.clamp(-rate * racer.speed * .00014, -.095, .095);
    car.roll = airborne ? 0 : MathUtils.lerp(car.roll, roll, rollBlend);
    car.previousHeading = racer.heading;
    car.airborne = airborne;
  }
  // The hub scale is the tyre diameter in metres. Race speed uses cm/s.
  // Sample once, even if the first frame is hidden in the cockpit.
  car.radiusCm ??= car.wheels[0]?.node.scale.x * 50 || 7.4;
  car.wheelAngle = (car.wheelAngle + elapsed * racer.speed / car.radiusCm) % (2 * Math.PI);
  // Advance wheel travel and the one-second salute even in the cockpit.
  // A comfort change must not restart the gesture on the next visible frame.
  car.salute = racer.finished ? (reduced ? 1 : Math.min(1, (car.salute ?? 0) + elapsed)) : 0;
  // Suspension and AI brake lamps must not compare the re-entry speed
  // with the speed at which the car went over the edge.
  car.lastSpeed = racer.falling ? undefined : racer.speed;
  if (car.pose?.visible === false) return;
  if (car.wheelAngle !== car.drawnAngle || car.steering !== car.drawnSteering) {
    turn.setFromAxisAngle(zAxis, -car.wheelAngle);
    yaw.setFromAxisAngle(yAxis, car.steering);
    // Stock hubs share one rest orientation. Reuse the two axle rotations
    // only while the authored orientation matches, even on a mirrored model.
    const writeInstances = car.updateWheels?.fromMatrices;
    let rest;
    for (const wheel of car.wheels) {
      if (!rest || !rest.equals(wheel.rest)) {
        rest = wheel.rest;
        spin.multiplyQuaternions(turn, rest);
        steered.multiplyQuaternions(yaw, spin);
      }
      const node = wheel.node, pose = wheel.front ? steered : spin;
      if (writeInstances) {
        // Empty, manual hubs need just the matrix. Copying the quaternion
        // to Object3D would also derive unused Euler angles for each tyre.
        node.matrix.compose(node.position, pose, node.scale);
        node.matrixWorldNeedsUpdate = true;
      } else node.quaternion.copy(pose);
    }
    if (writeInstances) writeInstances();
    else car.updateWheels?.();
    car.drawnAngle = car.wheelAngle;
    car.drawnSteering = car.steering;
  }
  const { position, rotation } = car.suspension;
  if (position.y !== car.compression) position.y = car.compression;
  if (rotation.x !== car.roll || rotation.z !== car.tilt) {
    rotation.set(car.roll, rotation.y, car.tilt);
  }
  if (!car.heads.length) return;
  // VehicleMotion.swift: the driver looks towards the apex and Pampy
  // looks outwards. Bound the look to the native steering range.
  const look = MathUtils.clamp(car.steering, -.31, .31);
  const pitch = -car.tilt * .7 + car.compression * 4.1;
  const t = car.salute;
  const nod = !neutral && t > 0 && t < 1 ? .16 * Math.sin(4 * Math.PI * t) * (1 - t) : 0;
  for (const head of car.heads) {
    const reaction = pitch + nod * (head.dog ? 1.4 : 1);
    // Updating a Three quaternion also recomputes its Euler angles.
    if (head.look === look && head.reaction === reaction) continue;
    head.look = look;
    head.reaction = reaction;
    turn.setFromAxisAngle(zAxis, reaction);
    if (look) turn.premultiply(yaw.setFromAxisAngle(yAxis, look * (head.dog ? -.43 : .72)));
    head.node.quaternion.multiplyQuaternions(turn, head.rest);
  }
}
