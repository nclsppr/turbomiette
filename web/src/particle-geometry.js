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

// One upload per changed attribute at most. Preserve edits if the renderer
// skipped a frame, reusing the range after the backend clears its list.
export function uploadRange(attribute,range,first,end) {
  if(first>=end)return;
  const stride=attribute.stride ?? attribute.itemSize;
  let start=first*stride, stop=end*stride;
  if(attribute.updateRanges.length) {
    start=Math.min(start,range.start);
    stop=Math.max(stop,range.start+range.count);
  }
  range.start=start;
  range.count=stop-start;
  attribute.updateRanges[0]=range;
  attribute.needsUpdate=true;
}

// Scale an existing orientation directly into the packed columns. The
// sparks keep their original axes for the whole burst, even on a bend.
export function writePose(buffer,index,position,rotation,scale) {
  const a=buffer.array, m=rotation.elements, j=index*12;
  const {x,y,z}=scale;
  a[j]=m[0]*x; a[j+1]=m[1]*x; a[j+2]=m[2]*x;
  a[j+3]=m[4]*y; a[j+4]=m[5]*y; a[j+5]=m[6]*y;
  a[j+6]=m[8]*z; a[j+7]=m[9]*z; a[j+8]=m[10]*z;
  a[j+9]=position.x; a[j+10]=position.y; a[j+11]=position.z;
}

// Wheel spray rotates every frame. Match Matrix4.compose's column order
// and precision without writing a 4x4 scratch matrix for each grain.
export function composePose(buffer,index,position,rotation,scale) {
  const a=buffer.array, j=index*12;
  const {x,y,z,w}=rotation, x2=x+x, y2=y+y, z2=z+z;
  const xx=x*x2, xy=x*y2, xz=x*z2, yy=y*y2, yz=y*z2, zz=z*z2;
  const wx=w*x2, wy=w*y2, wz=w*z2;
  a[j]=(1-(yy+zz))*scale.x; a[j+1]=(xy+wz)*scale.x; a[j+2]=(xz-wy)*scale.x;
  a[j+3]=(xy-wz)*scale.y; a[j+4]=(1-(xx+zz))*scale.y; a[j+5]=(yz+wx)*scale.y;
  a[j+6]=(xz+wy)*scale.z; a[j+7]=(yz-wx)*scale.z; a[j+8]=(1-(xx+yy))*scale.z;
  a[j+9]=position.x; a[j+10]=position.y; a[j+11]=position.z;
}
