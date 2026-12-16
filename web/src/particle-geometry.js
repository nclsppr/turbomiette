import { BufferGeometry, Float32BufferAttribute, InstancedInterleavedBuffer, InterleavedBufferAttribute,
  Mesh, MeshBasicNodeMaterial, StreamDrawUsage, IcosahedronGeometry, OctahedronGeometry } from 'three/webgpu';
import { attribute, mat4, positionLocal, vec4 } from 'three/tsl';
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

// These poses are affine. Send only the XYZ components of each column
// and restore the fixed bottom row in the vertex shader. Keeping the
// complete basis preserves nonuniform stretch and rounded drop silhouettes.
export function particleBatch(shape,capacity,side) {
  const poses=new InstancedInterleavedBuffer(new Float32Array(capacity*12),12).setUsage(StreamDrawUsage);
  function column(name,offset,w) {
    shape.setAttribute(name,new InterleavedBufferAttribute(poses,3,offset));
    return vec4(attribute(name,'vec3'),w);
  }
  const transform=mat4(column('poseX',0,0),column('poseY',3,0),column('poseZ',6,0),column('poseOrigin',9,1));
  const material=new MeshBasicNodeMaterial({vertexColors:true,side,toneMapped:false});
  material.positionNode=transform.mul(vec4(positionLocal,1)).xyz;
  const mesh=new Mesh(shape,material);
  mesh.count=0;
  return mesh;
}

export function writePose(buffer,index,matrix) {
  const a=buffer.array, m=matrix.elements, j=index*12;
  a[j]=m[0]; a[j+1]=m[1]; a[j+2]=m[2];
  a[j+3]=m[4]; a[j+4]=m[5]; a[j+5]=m[6];
  a[j+6]=m[8]; a[j+7]=m[9]; a[j+8]=m[10];
  a[j+9]=m[12]; a[j+10]=m[13]; a[j+11]=m[14];
}
