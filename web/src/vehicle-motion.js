import { Group, MathUtils, Quaternion, Vector3 } from 'three/webgpu';

const zAxis = new Vector3(0, 0, 1), yAxis = new Vector3(0, 1, 0);
const turn = new Quaternion(), yaw = new Quaternion(), spin = new Quaternion();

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

// The shadow hugs the actual slope. The car smooths its pitch across
// crests. Older WASM modules only supply the smoothed longitudinal pitch.
export function alignVehicle(car, racer) {
  const bank = racer.bank ?? 0;
  car.contact.rotation.set(bank - Math.PI/2, racer.heading, racer.contactPitch ?? racer.pitch, 'YZX');
  car.pose.rotation.set(bank, racer.heading, racer.pitch + racer.rescueRoll, 'YZX');
}

// Secondary motion only. Keep tire travel and the speed sample for the brake
// lights, even when a zero-time redraw returns the passengers to their poses.
export function updateVehicleMotion(car, racer, dt, reduced) {
  const elapsed = Math.min(dt, .1);
  const airborne = racer.jumpHeight > .02;
  if (reduced) {
    car.steering = car.tilt = car.compression = car.roll = 0;
    // A turn or landing during reduced motion must not play on reactivation.
    car.previousHeading = undefined;
    car.airborne = false;
  } else {
    const delta = racer.heading - (car.previousHeading ?? racer.heading);
    const rate = elapsed > 0 ? Math.atan2(Math.sin(delta), Math.cos(delta)) / elapsed : 0;
    const steer = Math.atan2(.31 * rate, Math.max(.45, racer.speed / 100));
    car.steering += (MathUtils.clamp(steer, -.48, .48) - car.steering) * (1 - Math.exp(-elapsed * 18));
    if (racer.falling) {
      car.tilt = car.compression = 0;
    } else if (elapsed > 0) {
      if (car.airborne && !airborne) car.compression = -.022;
      car.compression *= Math.exp(-elapsed * 11);
      const acceleration = (racer.speed - (car.lastSpeed ?? racer.speed)) / elapsed;
      const tilt = MathUtils.clamp(acceleration * .00022, -.10, .08) + (racer.jumpHeight || 0) * .07;
      car.tilt += (tilt - car.tilt) * (1 - Math.exp(-elapsed * 12));
    }
    const roll = MathUtils.clamp(-rate * racer.speed * .00014, -.095, .095);
    car.roll = airborne || racer.falling ? 0 : MathUtils.lerp(car.roll, roll, 1 - Math.exp(-elapsed * 10));
    car.previousHeading = racer.heading;
    car.airborne = airborne;
  }
  // The hub scale is the tyre diameter in metres. Race speed uses cm/s.
  // Sample once, even if the first frame is hidden in the cockpit.
  car.radiusCm ??= car.wheels[0]?.node.scale.x * 50 || 7.4;
  car.wheelAngle = (car.wheelAngle + elapsed * racer.speed / car.radiusCm) % (2 * Math.PI);
  // Keep integrating travel in cockpit view. Compare against the last
  // visible pose so a zero-time camera switch still restores every wheel.
  if (car.pose?.visible === false) return;
  if (car.wheelAngle !== car.drawnAngle || car.steering !== car.drawnSteering) {
    turn.setFromAxisAngle(zAxis, -car.wheelAngle);
    yaw.setFromAxisAngle(yAxis, car.steering);
    for (const wheel of car.wheels) {
      // Write only the final rotation. Each write to an Object3D quaternion
      // also recomputes its Euler angles.
      const q = wheel.node.quaternion;
      if (wheel.front) q.multiplyQuaternions(yaw, spin.multiplyQuaternions(turn, wheel.rest));
      else q.multiplyQuaternions(turn, wheel.rest);
    }
    car.updateWheels?.();
    car.drawnAngle = car.wheelAngle;
    car.drawnSteering = car.steering;
  }
  car.suspension.position.y = car.compression;
  car.suspension.rotation.set(car.roll, car.suspension.rotation.y, car.tilt);
  turn.setFromAxisAngle(zAxis, -car.tilt * .7);
  if (!reduced) turn.premultiply(yaw.setFromAxisAngle(yAxis, car.steering * .45));
  for (const head of car.heads) head.node.quaternion.multiplyQuaternions(turn, head.rest);
}
