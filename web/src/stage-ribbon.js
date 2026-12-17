import * as T from 'three/webgpu';

// Match the three inks on the classic outdoor cards only within their
// flat-art layer. The same GLB also contains leaf litter, shadows and signs.
const classicInks = new Set([0x447251, 0xff2fad, 0xfff9e8]);
const outdoorInks = Array.from(classicInks, hex => new T.Color(hex));
const specialInks = [0x164ad5, 0xffe436, 0xfff9e8].map(hex => new T.Color(hex));
const stride = 13; // ink and four Y-up world vertices from tm_stage_ribbon

function forEachPaperInk(root, zone, visit) {
  root.traverse(layer => {
    if (!zone.test(layer.name)) return;
    layer.traverse(node => {
      const m = node.material;
      if (node.isMesh && m?.color && !m.map && m.side === T.DoubleSide &&
          Math.abs(m.roughness - .66) < .001) visit(node, m.color.getHex());
    });
  });
}

// Two strips per room, batched separately from the other wayfinding.
// In the workshop the yellow batch also includes the centre chevrons.
const legacyTape = {
  straw:[0xff2fad,0xffe436], yarn:[0xff2fad,0x0bddec], chalk:[0xffe436,0xfff9e8],
  sand:[0xcb673c,0x3b9292], earth:[0xc35f46,0xffe3aa], snow:[0xc94251,0x398771]
};

export function replaceClassicTape(scene, model, {style, arrows}, low) {
  const inks = legacyTape[style];
  if (!inks) return false;
  if (style === 'chalk' && !installArtwork(scene, model, arrows, low, specialInks, 'Garage arrows')) return false;
  forEachPaperInk(model, /^Zone[ _]RouteGuide[ _]/, (node, ink) => {
    if (inks.includes(ink)) node.visible = false;
  });
  return true;
}

// Existing GLBs share the cream material between route arrows and the
// paper cards. Keep the cards and other instances of the model untouched.
export function tintClassicArrows(root, trackID) {
  if (trackID !== 'christmas-garden' && trackID !== 'sandbox-square') return;
  forEachPaperInk(root, /^Zone[ _]RouteGuide[ _]/, (node, ink) => {
    if (ink !== 0xfff9e8) return;
    node.material = node.material.clone();
    node.material.color.copy(specialInks[0]);
  });
}

// Move the paper, both tabs and the room-specific drawing together.
// The existing GLBs batch them by ink, in quantized local coordinates.
// Require the four paper corners at the old center before editing any ink:
// future room exports already built from the corrected layout are a no-op.
export function alignClassicCards(root, moves) {
  if (!moves?.length) return;
  const batches = [], paper = [];
  forEachPaperInk(root, /^Zone[ _]FlatArt[ _]/, (node, ink) => {
    node.updateWorldMatrix(true, false);
    const pos = node.geometry.attributes.position;
    const points = Array.from({length:pos.count}, (_, i) =>
      new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld));
    batches.push({node, points});
    if (ink === 0xfff9e8) paper.push(...points);
  });
  // The half-diagonal of a 12.2 by 9.2 cm card is 61.12 Core units.
  const inside = (v, p) => (100*v.x-p.x)**2 + (100*v.z+p.y)**2 < 62**2;
  const pending = moves.filter(({from}) => {
    const corners = paper.filter(v => inside(v, from));
    return corners.length === 4 && Math.abs(corners.reduce((sum,v) => sum+25*v.x,0)-from.x) < .1 &&
      Math.abs(corners.reduce((sum,v) => sum-25*v.z,0)-from.y) < .1;
  });
  if (!pending.length) return;
  for (const {node, points} of batches) {
    const inverse = node.matrixWorld.clone().invert();
    // A shifted vertex can exceed the room export's Uint16 bounds.
    const source = node.geometry.attributes.position;
    const positions = new T.BufferAttribute(new Float32Array(points.length*3), 3);
    let changed = false;
    points.forEach((v,i) => {
      const move = pending.find(({from}) => inside(v, from));
      if (!move) return positions.setXYZ(i, source.getX(i), source.getY(i), source.getZ(i));
      changed = true;
      v.x += (move.to.x-move.from.x)/100;
      v.z -= (move.to.y-move.from.y)/100;
      v.applyMatrix4(inverse);
      positions.setXYZ(i, v.x, v.y, v.z);
    });
    if (!changed) continue;
    const geometry = node.geometry.clone();
    geometry.setAttribute('position', positions);
    // Three r187 keys shaders by attribute name, size and normalization,
    // omitting the scalar type. Decode the matching normals too so these
    // float cards never share the packed layer's uint position input on WebGPU.
    const normal = geometry.attributes.normal;
    if (normal?.normalized) {
      const decoded = new T.Float32BufferAttribute(normal.count * 3, 3);
      for (let i = 0; i < normal.count; i++) {
        decoded.setXYZ(i, normal.getX(i), normal.getY(i), normal.getZ(i));
      }
      geometry.setAttribute('normal', decoded);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    node.geometry = geometry;
  }
}

function hideClassicCards(root) {
  forEachPaperInk(root, /^Zone[ _]FlatArt[ _]/, (node, ink) => {
    if (classicInks.has(ink)) node.visible = false;
  });
}

// New modules supply the stage's arrows and cards here. Cached engines
// include the original side strips in the same indexed draw.
export function installStageRibbon(scene, model, ribbon, low) {
  return installArtwork(scene, model, ribbon, low, specialInks, 'Stage ribbon and cards');
}

// Each paper card has one sheet, two tabs and four pieces of the stencil.
// Fall back to the baked layer when an older engine has no complete print.
export function installClassicCards(scene, model, print, low) {
  if (!print?.length || print.length % (7 * stride)) return false;
  return installArtwork(scene, model, print, low, outdoorInks, 'Classic cards');
}

function installArtwork(scene, model, ribbon, low, palette, name) {
  if (!ribbon?.length || ribbon.length % stride) return false;
  const positions = [], colors = [], indices = [];
  let hasCards = false;
  for (let i = 0; i < ribbon.length; i += stride) {
    const ink = palette[ribbon[i]];
    if (!ink) return false;
    if (ribbon[i] === 2) hasCards = true;
    const start = positions.length / 3;
    for (let j = i + 1; j < i + stride; j += 3) {
      positions.push(ribbon[j], ribbon[j + 1], ribbon[j + 2]);
      colors.push(ink.r, ink.g, ink.b);
    }
    // One half of the paper chevrons is mirrored. Match the upward
    // winding of TrackArtPolish.Batch before deriving the lighting normals.
    const up = (ribbon[i+6] - ribbon[i+3]) * (ribbon[i+7] - ribbon[i+1]) -
               (ribbon[i+4] - ribbon[i+1]) * (ribbon[i+9] - ribbon[i+3]);
    if (up > 0) indices.push(start, start+1, start+2, start, start+2, start+3);
    else indices.push(start, start+2, start+1, start, start+3, start+2);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = low
    ? new T.MeshPhongMaterial({vertexColors:true, shininess:10})
    : new T.MeshStandardMaterial({vertexColors:true, roughness:.66});
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  if (hasCards) hideClassicCards(model);
  scene.add(mesh);
  return true;
}
