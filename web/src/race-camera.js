import { InstancedMesh, MathUtils, Matrix4, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Sphere, Vector3 } from 'three/webgpu';
import { cacheRigidTransforms } from './vehicle-motion.js';

export const overviewSlope=.26795;
const overviewHeight=9, overviewFar=100;
const deckDistance=overviewHeight*Math.hypot(1,overviewSlope);
const ground = Math.cos(Math.PI/12), lift = Math.sin(Math.PI/12);
const target = new Vector3(), viewRotation = new Matrix4();

export function projectedNorth(p,c,deck) {
  return (p.y/100 + c.z)*ground + (p.height + .025 - deck)*lift;
}

// The dashboard and gate sign follow this camera. In the overhead view
// the entire cockpit can sleep, even after loading its GLB mid-race.
export class CockpitCamera extends PerspectiveCamera {
  follow({eye, forward, fov}) {
    // Both vectors are in the fixed scene root's frame. Object3D.lookAt
    // would build and invert the view with the previous orientation
    // before culling and rendering build the actual view.
    this.position.fromArray(eye);
    target.fromArray(forward).add(this.position);
    this.quaternion.setFromRotationMatrix(viewRotation.lookAt(this.position, target, this.up));
    if (Math.abs(this.fov - fov) > .02) {
      this.fov = fov;
      this.updateProjectionMatrix();
    }
  }

  updateMatrixWorld(force) {
    if (this.visible || force) super.updateMatrixWorld(force);
  }
}

export class OverviewCamera extends OrthographicCamera {
  constructor() {
    super(-6, 6, 4.2, -4.2, .015, overviewFar);
  }

  resetHeight() {
    this.deck = undefined;
    this.duelSpan = this.freeHalf = 0;
    this.duelShift = this.hudFraction = this.touchFraction = 0;
  }

  // Core keeps both drivers in the central 66% of a duel. On short
  // screens this can put a car under Pause. Move that band only as far
  // as needed, and expand the view only when the free area is narrower.
  setDuelInsets(height, top, bottom) {
    // A wide phone can leave less than a third of the height for the two
    // cars once both 25 px pointer margins and the safe area are reserved.
    const available = height - top - bottom - 50;
    const free = Math.max(height / 5, available);
    this.freeHalf = free < .66 * height ? free / (2 * height) : 0;
    const margin = (height - Math.min(.66 * height,free)) / 2;
    // At the zoom limit, split any remaining clearance evenly.
    const shift = free > available ? (top - bottom) / 2 :
      MathUtils.clamp(0, top + 25 - margin, margin - bottom - 25);
    this.duelShift = shift / height;
    this.hudFraction = top / height;
    this.touchFraction = bottom / height;
  }

  follow(c, aspect, dt, reduced, driverView, drivers) {
    // Keep following the deck in cockpit view, without moving a second
    // camera or updating its projection until the player switches back.
    this.deck = this.deck === undefined || reduced ? c.y :
      MathUtils.lerp(this.deck, c.y, 1 - Math.exp(-dt * 6));
    if (driverView) return;
    this.position.set(c.x, this.deck + overviewHeight, c.z + overviewHeight * overviewSlope);
    // As in the cockpit, both points are already in world space. Preserve
    // the actual deck subtraction, including its floating-point rounding.
    target.set(c.x, this.deck, c.z);
    this.quaternion.setFromRotationMatrix(viewRotation.lookAt(this.position, target, this.up));
    let span = c.height;
    if (this.freeHalf && drivers) {
      // Don't shrink a close duel or a horizontal split to make room for
      // controls. Only the projected vertical positions of the two humans count.
      for (let i=0; i<2; i++) {
        const p = drivers[i];
        if (!p.finished && !p.eliminated && !p.falling) {
          span = Math.max(span, Math.abs(projectedNorth(p,c,this.deck)) / this.freeHalf);
        }
      }
      if (!reduced && span < this.duelSpan) {
        span = Math.max(span, this.duelSpan * Math.exp(-1.8*dt));
      }
    }
    this.duelSpan = span;
    const top = span * (.5 + (this.duelShift ?? 0));
    const right = span * aspect / 2, bottom = top - span;
    // In a wide duel the bottom ray can start below the deck. Its distance
    // to the deck is the centre distance plus bottom * tan(tilt). Back up
    // along the optical axis only by the deficit. Orthographic XY stays
    // fixed, and extending the depth range keeps the far plane in place.
    const retreat = Math.max(0, this.near - (deckDistance + bottom * overviewSlope));
    if (retreat) this.translateZ(retreat);
    if (this.top !== top || this.right !== right || this.bottom !== bottom) {
      this.far = overviewFar + retreat;
      this.top = top; this.bottom = bottom;
      this.right = right; this.left = -right;
      this.updateProjectionMatrix();
    }
  }
}

const key = node => node.name.toLowerCase().replace(/[^a-z0-9]/g, '');

// The six enamel segments share the same charge colour on every frame.
// Their fill grows from left to right, so the lit segments are always a
// prefix of one static buffer. Leave older or custom dashboards untouched.
function chargeRow(lamps) {
  if (lamps.length !== 6) return;
  const parent = lamps[0].parent, source = lamps[0].children[0];
  if (!parent || !source?.isMesh || !source.geometry.boundingSphere) return;
  for (const lamp of lamps) {
    const part = lamp.children[0], m = part?.material;
    if (lamp.parent !== parent || lamp.isMesh || lamp.children.length !== 1 || !part?.isMesh ||
        !part.visible || part.children.length || part.isInstancedMesh || part.isSkinnedMesh ||
        lamp.animations.length || part.animations.length || part.morphTargetInfluences ||
        part.geometry !== source.geometry || !m?.isMeshBasicMaterial || m.map || m.alphaMap ||
        m.transparent || m.opacity !== 1 || m.vertexColors || m.side !== source.material.side ||
        m.wireframe || m.envMap || m.lightMap || m.aoMap || m.fog !== source.material.fog ||
        m.toneMapped !== source.material.toneMapped) return;
  }
  const row = new InstancedMesh(source.geometry, source.material, lamps.length);
  const matrix = new Matrix4(), sphere = new Sphere(), bounds = [];
  for (const [i, lamp] of lamps.entries()) {
    const part = lamp.children[0];
    lamp.updateMatrix();
    part.updateMatrix();
    matrix.multiplyMatrices(lamp.matrix, part.matrix);
    if (matrix.determinant() <= 0) return;
    row.setMatrixAt(i, matrix);
    bounds.push(source.geometry.boundingSphere.clone().applyMatrix4(matrix));
  }
  // On portrait screens the right edge can cut through the gauge.
  // Exclude the hidden tail without stretching or moving its neighbours.
  row.intersectsFrustum = frustum => {
    for (let i = lamps.length-1; i >= 0; i--) {
      if (lamps[i].visible && frustum.intersectsSphere(sphere.copy(bounds[i]).applyMatrix4(row.matrixWorld))) {
        row.count = i+1;
        return true;
      }
    }
    row.count = 0;
    return false;
  };
  for (const lamp of lamps) lamp.removeFromParent();
  parent.add(row);
  return row;
}

export function cockpitParts(model, livery) {
  let wheel, needle;
  const lamps = [];
  model.traverse(node => {
    if (livery && node.isMesh) {
      if (node.material.name === 'CockpitPaint') node.material.color.setHex(livery.paint);
      if (livery.trim != null && node.material.name === 'CockpitTrim') node.material.color.setHex(livery.trim);
    }
    const name = key(node);
    if (name.includes('movingcockpitsteeringwheel')) wheel = node;
    if (name === 'speedneedle') needle = node;
    if (name.startsWith('boostchargelamp')) lamps.push(node);
  });
  // Legacy files share the bonnet's trim. The new export already gives
  // the needle its own unlit enamel, which stays owned by the scene.
  const pointer = needle?.children[0];
  if (pointer) {
    pointer.scale.x = .004;
    pointer.traverse(part => {
      if (!part.isMesh) return;
      if (part.material.isMeshBasicMaterial) part.material.toneMapped = false;
      else part.material = new MeshBasicMaterial({ color: 0xffeb71, toneMapped: false });
    });
  }
  lamps.sort((a,b) => key(a).localeCompare(key(b), 'en', {numeric:true}));
  const materials = new Set();
  for (const lamp of lamps) lamp.traverse(part => {
    if (part.isMesh && part.material?.color) materials.add(part.material);
  });
  // These lamps use unlit enamel even with reflections and shadows enabled.
  const row = chargeRow(lamps);
  cacheRigidTransforms(model, new Set([wheel, needle]));
  return { wheel, needle, lamps, materials, row };
}

export function updateCockpit(gauges, camera, player, reduced, steering) {
  const { wheel, needle, lamps } = gauges;
  // A cached older engine can still drive the dashboard during an update.
  // Each Euler write recomputes a quaternion, even on a steady dial.
  if (wheel) {
    const angle = reduced ? 0 : camera.steeringWheelAngle ?? .46 * (steering || 0);
    if (!Object.is(wheel.rotation.z, angle)) wheel.rotation.z = angle;
  }
  if (needle) {
    const angle = camera.speedNeedleAngle ??
      Math.PI * (.75 - 1.5 * Math.min(1, Math.max(0, player.speed / 600)));
    if (!Object.is(needle.rotation.z, angle)) needle.rotation.z = angle;
  }
  if (gauges.state !== player.turboState) {
    gauges.state = player.turboState;
    const color = player.turboState === 'active' ? '#54eaff' : player.turboState === 'ready' ? '#79f6cc' : '#ffe43b';
    for (const material of gauges.materials) material.color.set(color);
  }
  const lit = MathUtils.clamp(Math.ceil(player.boost * lamps.length),0,lamps.length);
  for (let i = 0; i < lamps.length; i++) lamps[i].visible = i < lit;
  if (gauges.row) {
    gauges.row.visible = lit > 0;
    gauges.row.count = lit;
  }
}
