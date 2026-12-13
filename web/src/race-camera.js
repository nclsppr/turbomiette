import { MathUtils, MeshBasicMaterial, OrthographicCamera } from 'three/webgpu';

const ground = Math.cos(Math.PI/12), lift = Math.sin(Math.PI/12);

export function projectedNorth(p,c,deck) {
  return (p.y/100 + c.z)*ground + (p.height + .025 - deck)*lift;
}

export class OverviewCamera extends OrthographicCamera {
  constructor() {
    super(-6, 6, 4.2, -4.2, .015, 100);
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
    const free = Math.max(height / 3, height - top - bottom - 50);
    this.freeHalf = free < .66 * height ? free / (2 * height) : 0;
    const margin = (height - Math.min(.66 * height,free)) / 2;
    this.duelShift = MathUtils.clamp(0, top + 25 - margin, margin - bottom - 25) / height;
    this.hudFraction = top / height;
    this.touchFraction = bottom / height;
  }

  follow(c, aspect, dt, reduced, driverView, drivers) {
    // Keep following the deck in cockpit view, without moving a second
    // camera or updating its projection until the player switches back.
    this.deck = this.deck === undefined || reduced ? c.y :
      MathUtils.lerp(this.deck, c.y, 1 - Math.exp(-dt * 6));
    if (driverView) return;
    this.position.set(c.x, this.deck + 9, c.z + 9 * .26795);
    this.lookAt(c.x, this.deck, c.z);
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
    const right = span * aspect / 2;
    if (this.top !== top || this.right !== right) {
      this.top = top; this.bottom = top - span;
      this.right = right; this.left = -right;
      this.updateProjectionMatrix();
    }
  }
}

const key = node => node.name.toLowerCase().replace(/[^a-z0-9]/g, '');

export function cockpitParts(model, livery) {
  let wheel, needle;
  const lamps = [];
  model.traverse(node => {
    if (livery && node.isMesh) {
      if (node.material.name === 'CockpitPaint') node.material.color.setHex(livery.paint);
      if (node.material.name === 'CockpitTrim') node.material.color.setHex(livery.trim);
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
  return { wheel, needle, lamps, materials };
}

export function updateCockpit(gauges, camera, player, reduced, steering) {
  const { wheel, needle, lamps } = gauges;
  // A cached older engine can still drive the dashboard during an update.
  if (wheel) wheel.rotation.z = reduced ? 0 : camera.steeringWheelAngle ?? .46 * (steering || 0);
  if (needle) needle.rotation.z = camera.speedNeedleAngle ??
    Math.PI * (.75 - 1.5 * Math.min(1, Math.max(0, player.speed / 600)));
  if (gauges.state !== player.turboState) {
    gauges.state = player.turboState;
    const color = player.turboState === 'active' ? '#54eaff' : player.turboState === 'ready' ? '#79f6cc' : '#ffe43b';
    for (const material of gauges.materials) material.color.set(color);
  }
  for (let i = 0; i < lamps.length; i++) lamps[i].visible = player.boost * lamps.length > i;
}
