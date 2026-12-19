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
  };
}
