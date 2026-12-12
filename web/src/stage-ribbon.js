import * as T from 'three/webgpu';

// Match the three inks on the classic outdoor cards only within their
// flat-art layer. The same GLB also contains leaf litter, shadows and signs.
const classicInks = new Set([0x447251, 0xff2fad, 0xfff9e8]);
const specialInks = [0x164ad5, 0xffe436, 0xfff9e8].map(hex => new T.Color(hex));
const stride = 13; // ink and four Y-up world vertices from tm_stage_ribbon

function hideClassicCards(root) {
  root.traverse(layer => {
    if (!/^Zone[ _]FlatArt[ _]/.test(layer.name)) return;
    layer.traverse(node => {
      const m = node.material;
      if (node.isMesh && m?.color && !m.map && m.side === T.DoubleSide &&
          Math.abs(m.roughness - .66) < .001 && classicInks.has(m.color.getHex())) node.visible = false;
    });
  });
}

// The shared Swift layout already omitted strips crossing gaps, props,
// the planks and the ice. Keep a single indexed draw for the whole stage.
export function installStageRibbon(scene, model, ribbon, low) {
  if (!ribbon?.length || ribbon.length % stride) return false;
  const positions = [], colors = [], indices = [];
  let hasCards = false;
  for (let i = 0; i < ribbon.length; i += stride) {
    const ink = specialInks[ribbon[i]];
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
  mesh.name = 'Stage ribbon and cards';
  mesh.receiveShadow = true;
  if (hasCards) hideClassicCards(model);
  scene.add(mesh);
  return true;
}
