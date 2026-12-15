import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry } from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// These unlit particles use neither UV seams nor face normals. Index each
// silhouette once, in the original triangle order. Each batch owns its copy
// so colours, draw ranges and GPU disposal never leak into another scene.
function unlit(...solids) {
  let template;
  return () => {
    if (!template) {
      const positions=[];
      for (const Solid of solids) positions.push(...new Solid(1).attributes.position.array);
      const raw=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3));
      template=mergeVertices(raw);
    }
    return template.clone();
  };
}

export const chipGeometry=unlit(OctahedronGeometry);
export const flakeGeometry=unlit(IcosahedronGeometry);
export const mixedGeometry=unlit(OctahedronGeometry,IcosahedronGeometry);
