import { MathUtils, MeshBasicMaterial, OrthographicCamera } from 'three/webgpu';

export class OverviewCamera extends OrthographicCamera {
  constructor() {
    super(-6, 6, 4.2, -4.2, .015, 100);
  }

  resetHeight() { this.deck = undefined; }

  follow(c, aspect, dt, reduced, driverView) {
    // Keep following the deck in cockpit view, without moving a second
    // camera or updating its projection until the player switches back.
    this.deck = this.deck === undefined || reduced ? c.y :
      MathUtils.lerp(this.deck, c.y, 1 - Math.exp(-dt * 6));
    if (driverView) return;
    this.position.set(c.x, this.deck + 9, c.z + 9 * .26795);
    this.lookAt(c.x, this.deck, c.z);
    const top = c.height / 2;
    if (this.top !== top || this.right !== top * aspect) {
      this.top = top; this.bottom = -top;
      this.right = top * aspect; this.left = -this.right;
      this.updateProjectionMatrix();
    }
  }
}

const key = node => node.name.toLowerCase().replace(/[^a-z0-9]/g, '');

export function cockpitParts(model) {
  let wheel, needle;
  const lamps = [];
  model.traverse(node => {
    const name = key(node);
    if (name.includes('movingcockpitsteeringwheel')) wheel = node;
    if (name === 'speedneedle') needle = node;
    if (name.startsWith('boostchargelamp')) lamps.push(node);
  });
  // The shipped GLBs share trim with the bonnet. Give only the needle
  // the unlit enamel and absolute width of the native gauge.
  const pointer = needle?.children[0];
  if (pointer) {
    pointer.scale.x = .004;
    pointer.traverse(part => {
      if (part.isMesh) part.material = new MeshBasicMaterial({ color: 0xffeb71, toneMapped: false });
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
