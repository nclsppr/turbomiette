import * as T from 'three/webgpu';
import { attribute } from 'three/tsl';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import kitProfiles from '../../Sources/TurboMiette/KitProfiles.json' with {type:'json'};

// GLTFLoader clones a texture for every KHR_texture_transform, even when
// several props have the exact same transform. Three's common renderer
// uploads each clone separately. Share only static images in this room,
// after Studio has finished fitting the UVs and before the first upload.
const sampling=['channel','mapping','rotation','colorSpace','wrapS','wrapT',
  'magFilter','minFilter','anisotropy','generateMipmaps','mipmapsAutoUpdate',
  'flipY','premultiplyAlpha','unpackAlignment','type','format','internalFormat','normalized'];
export function shareTrackTextures(root) {
  const variants=new Map(), seen=new Set();
  function visit(material) {
    if (seen.has(material)) return;
    seen.add(material);
    // Preserve the separate emissive binding of the winter lights, even
    // where the glow and the base colour sample the same palette entry.
    for (const slot of ['map','normalMap','roughnessMap','metalnessMap']) {
      const t=material[slot];
      if (t?.constructor!==T.Texture || !t.matrixAutoUpdate || t.mipmaps.length ||
          t.isRenderTargetTexture || t.onUpdate) continue;
      const group=variants.get(t.source);
      if (!group) { variants.set(t.source,[t]); continue; }
      const match=group.find(other=>other===t ||
        (other.offset.equals(t.offset) && other.repeat.equals(t.repeat) &&
         other.center.equals(t.center) && sampling.every(k=>other[k]===t[k])));
      if (match) material[slot]=match;
      else group.push(t);
    }
  }
  root.traverse(node=>{
    if (!node.isMesh) return;
    if (Array.isArray(node.material)) node.material.forEach(visit);
    else visit(node.material);
  });
}

// Some of the original prop and dashboard primitives have a texture but
// no TEXCOORD_0. Box-project each triangle along its strongest normal. Use
// local coordinates so that instances and moving parts keep their grain.
// Leave authored UVs, including the new crew palettes, completely intact.
export function projectFaces(source) {
  const g=source.index ? source.toNonIndexed() : source.clone();
  const p=g.attributes.position;
  g.computeBoundingBox();
  const span=g.boundingBox.getSize(new T.Vector3());
  const scale=1/Math.max(span.x,span.y,span.z,1e-8);
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3();
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
  for(let i=0;i<p.count;i+=3){
    a.fromBufferAttribute(p,i);
    b.fromBufferAttribute(p,i+1).sub(a);
    c.fromBufferAttribute(p,i+2).sub(a);
    const normal=b.cross(c);
    let dominant=Math.abs(normal.x)>Math.abs(normal.y)?0:1;
    if(Math.abs(normal.z)>Math.abs(normal.getComponent(dominant)))dominant=2;
    const u=(dominant+1)%3, v=(dominant+2)%3;
    const flip=normal.getComponent(dominant)<0;
    for(let j=i;j<i+3;j++){
      a.fromBufferAttribute(p,j).sub(g.boundingBox.min).multiplyScalar(scale);
      uv.setXY(j,flip?1-a.getComponent(u):a.getComponent(u),1-a.getComponent(v));
    }
  }
  g.setAttribute('uv',uv);
  return g;
}

function restoreMissingUVs(root) {
  const geometry=new Map(),finishes=new Map(),textures=new Map();
  function finish(source) {
    if(finishes.has(source))return finishes.get(source);
    // KHR_texture_transform can even carry zero scale when the UV set
    // collapsed. Its quantization belongs to the old UVs, not these faces.
    const m=source.clone();
    for(const [slot,map] of Object.entries(source)){
      if(!map?.isTexture)continue;
      if(!textures.has(map)){
        const plain=map.clone();
        plain.offset.set(0,0);
        plain.repeat.set(1,1);
        plain.rotation=0;
        plain.updateMatrix();
        textures.set(map,plain);
      }
      m[slot]=textures.get(map);
    }
    finishes.set(source,m);
    return m;
  }
  root.traverse(n=>{
    if(!n.isMesh || n.geometry.attributes.uv || !n.material?.map)return;
    const g=n.geometry;
    if(!geometry.has(g))geometry.set(g,projectFaces(g));
    n.geometry=geometry.get(g);
    n.material=finish(n.material);
  });
}

// Many materials and cars refer to the very same tessellation. Keep only a
// small, bounded working set of CPU arrays. No GLB, scene or texture survives.
const templates=[];
const distantShapes=new WeakMap();
function same(a,b) {
  if(a===b) return true;
  if(!a || !b || a.length!==b.length) return false;
  for(let i=0;i<a.length;i++) if(a[i]!==b[i])return false;
  return true;
}
function simplifyIndices(source,coords,target,low,work) {
  const i=templates.findIndex(t=>t.target===target && t.source.constructor===source.constructor &&
    same(t.coords,coords) && same(t.source,source));
  if(i>=0) {
    const [hit]=templates.splice(i,1);
    templates.unshift(hit);
    return hit.indices;
  }

  // Meshopt expands every 16-bit input into a temporary 32-bit array.
  // Lend it one reusable buffer for this traversal. Keep the original
  // index type on the mesh and never recycle a result still used by a car.
  let input=source;
  if (source instanceof Uint16Array) {
    if (!work.wide || work.wide.length<source.length) work.wide=new Uint32Array(source.length);
    input=work.wide.subarray(0,source.length);
    input.set(source);
  }
  const [faces]=MeshoptSimplifier.simplify(input,coords,3,3*target,low?.007:.002);
  const indices=input===source ? faces : new Uint16Array(faces);
  const spare=templates.length===12 ? templates.pop() : null;
  let saved=spare?.source;
  if (saved?.length===source.length && saved.constructor===source.constructor) saved.set(source);
  else saved=source.slice();
  templates.unshift({source:saved,coords,target,indices});
  work.coords=spare && new Float32Array(spare.coords.buffer);
  return indices;
}

// The export repeats the same dense lathed balls and rounded plastic blocks
// hundreds of times. Reduce only those known primitives, leaving authored art,
// character silhouettes, letters, cloth, terrain and all collision data alone.
export async function simplifyModel(root,low) {
  restoreMissingUVs(root);
  const simplified=[];
  if (!MeshoptSimplifier.supported) return simplified;
  await MeshoptSimplifier.ready;
  const seen=new Set(), work={}, maxBlockVertices=4580;
  root.traverse(node=>{
    const g=node.geometry, p=g?.attributes.position;
    if (!p || !g.index || seen.has(g)) return;
    seen.add(g);
    const ball=g.index.count===5240*3 && (p.count===2622 || p.count===2793);
    const block=g.index.count===8494*3 && p.count>=4249 && p.count<=maxBlockVertices;
    if (!ball && !block) return;
    // Most blocks differ by only a few seam vertices. Reuse an evicted
    // entry's coordinates, but pass exactly this part's prefix to Meshopt.
    if (!work.coords || work.coords.length<p.count*3) {
      work.coords=new Float32Array((block ? maxBlockVertices : p.count)*3);
    }
    const coords=work.coords.subarray(0,p.count*3);
    for(let i=0;i<p.count;i++){
      coords[3*i]=p.getX(i);coords[3*i+1]=p.getY(i);coords[3*i+2]=p.getZ(i);
    }
    const target=ball ? (low?400:1152) : (low?240:512);
    // Keep original positions, normals and UV seams. Meshoptimizer can retain
    // extra triangles where the requested tolerance requires them.
    const indices=simplifyIndices(g.index.array,coords,target,low,work);
    g.setIndex(new T.BufferAttribute(indices,1));
    if (low) distantShapes.set(g,block ? 'block' : 'ball');
    simplified.push(g);
  });
  return simplified;
}

// Reuse the original attributes, including the texture coordinates. At
// room scale the spheres can tolerate a slightly larger relative error.
// Limit seam collapses to the rounded blocks identified during loading.
function distantShape(g) {
  const kind=distantShapes.get(g);
  if (!kind) return g;
  const p=g.attributes.position, xyz=new Float32Array(3*p.count);
  for (let i=0;i<p.count;i++) {
    xyz[3*i]=p.getX(i); xyz[3*i+1]=p.getY(i); xyz[3*i+2]=p.getZ(i);
  }
  const [faces]=kind==='block'
    ? MeshoptSimplifier.simplify(g.index.array,xyz,3,3*96,.002,['Permissive'])
    : MeshoptSimplifier.simplify(g.index.array,xyz,3,3*320,.01);
  if (!faces.length || faces.length>=g.index.count) return g;
  const far=new T.BufferGeometry();
  Object.assign(far.attributes,g.attributes);
  far.setIndex(new T.BufferAttribute(faces,1));
  return far;
}

// Wide light-profile duels see most zones at once. Combine matching
// static props across those zones, leaving the close-up batches intact
// for normal frustum culling. Called after the room matrices are frozen.
export function distantRoom(scene,track) {
  const batches=new Map(), shapes=new Map(), originals=[];
  track.traverseVisible(m=>{
    // Some GLB primitives sit in an unnamed wrapper inside the zone.
    if (!m.isMesh || m.matrixAutoUpdate || m.isSkinnedMesh || m.morphTargetInfluences ||
        (m.isInstancedMesh && m.instanceMatrix.usage!==T.StaticDrawUsage) ||
        !/^Zone_(RouteGuide_)?-?\d+_-?\d+$/.test(m.parent.name || m.parent.parent?.name) ||
        m.children.length || m.instanceColor || m.material.transparent || Array.isArray(m.material) ||
        m.matrixWorld.determinant()<=0 || m.renderOrder) return;
    const key=m.geometry.id+'/'+m.material.id;
    if (!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(m);
  });
  const far=new T.Group(), matrix=new T.Matrix4();
  far.name='Distant room';
  far.visible=false;
  for (const parts of batches.values()) {
    const {geometry:g,material,receiveShadow}=parts[0];
    if (!shapes.has(g)) shapes.set(g,distantShape(g));
    const shape=shapes.get(g);
    if (parts.length===1 && shape===g) continue;
    const batch=new T.InstancedMesh(shape,material,parts.reduce((n,m)=>n+m.count,0));
    batch.receiveShadow=receiveShadow;
    let slot=0;
    for (const m of parts) {
      originals.push(m);
      if (!m.isInstancedMesh) batch.setMatrixAt(slot++,m.matrixWorld);
      else for (let i=0;i<m.count;i++) {
        m.getMatrixAt(i,matrix);
        batch.setMatrixAt(slot++,matrix.premultiply(m.matrixWorld));
      }
    }
    far.add(batch);
  }
  scene.add(far);
  return view=>{
    // Hysteresis keeps a pair of cars near the threshold from switching
    // back and forth every frame. No new buffers on a camera change.
    // A portrait duel can show the full length of the table with only
    // 20 units across. Keep the close meshes for narrow strips and
    // shallow landscape views where most zones are still culled.
    const wide=view.right-view.left>=(far.visible ? 10 : 12) &&
      view.top-view.bottom>=(far.visible ? 14 : 16);
    if (wide===far.visible) return;
    far.visible=wide;
    for (const m of originals) m.visible=!wide;
  };
}

// Only the fixed, word-aligned GLB streams. Leave custom attributes, skin
// weights and dynamically updated geometry in the original vertex order.
function packedRow(name,a,size) {
  const bytes=(a.data?.stride ?? a.itemSize)*a.array.BYTES_PER_ELEMENT;
  return (name==='position' || name==='normal' || name==='uv') &&
    a.count===size && !a.isInstancedBufferAttribute && !a.data?.isInstancedInterleavedBuffer &&
    (a.data ?? a).usage===T.StaticDrawUsage && a.array.byteOffset%4===0 && (bytes===4 || bytes===8);
}

// After Studio has measured the original UV extents and fitted each floor,
// upload just the vertices still used by the simplified triangles. Remap
// a copy: the simplifier cache and other meshes can share the source arrays.
export function compactPrimitives(simplified) {
  let remap,order;
  for (const geometry of simplified) {
    const {index,attributes,morphAttributes}=geometry;
    const size=attributes.position.count, streams=Object.entries(attributes);
    if (!index.count || size>65535 || Object.keys(morphAttributes).length ||
        !streams.every(([name,a])=>packedRow(name,a,size))) continue;
    const indices=index.array.slice();
    // Only the first count elements of order are ever read. Clear the
    // lookup for this mesh, including slots a smaller neighbour skipped.
    if (!remap || remap.length<size) {
      remap=new Uint16Array(size);
      order=new Uint16Array(size);
    } else remap.fill(0,0,size);
    let count=0;
    for (let i=0;i<indices.length;i++) {
      const old=indices[i];
      // One-based slots reserve zero for vertices not yet encountered.
      if (!remap[old]) {
        order[count]=old;
        remap[old]=++count;
      }
      indices[i]=remap[old]-1;
    }
    if (count>=size) continue;
    for (const [name,source] of streams) {
      // Copy the full packed row, including padding. Expanding normalized
      // bytes or dropping the fourth component changes the WebGPU layout.
      const {array,itemSize,normalized,data,offset}=source;
      const stride=data?.stride ?? itemSize;
      const packed=new array.constructor(count*stride);
      const words=stride*array.BYTES_PER_ELEMENT/4;
      const input=new Uint32Array(array.buffer,array.byteOffset,size*words);
      const output=new Uint32Array(packed.buffer);
      for (let i=0;i<count;i++) {
        for (let k=0;k<words;k++) output[i*words+k]=input[order[i]*words+k];
      }
      const attribute=data
        ? new T.InterleavedBufferAttribute(new T.InterleavedBuffer(packed,stride),itemSize,offset,normalized)
        : new T.BufferAttribute(packed,itemSize,normalized);
      attribute.name=source.name;
      if (!data) attribute.gpuType=source.gpuType;
      geometry.setAttribute(name,attribute);
    }
    geometry.setIndex(new T.BufferAttribute(indices,1));
  }
}

// Only rigid, opaque parts with exactly the same geometry, finish and
// shadow flags can share a draw. Unknown animated branches stay intact.
function collectParts(roots, exclude, rotating) {
  const batches=new Map(), x=new T.Vector3(), y=new T.Vector3(), z=new T.Vector3();
  const matrix=new T.Matrix4();
  for (const pivot of roots) {
    pivot.updateWorldMatrix(true,true);
    const inverse=pivot.matrixWorld.clone().invert();
    function visit(node) {
      if (!node.visible || exclude?.has(node) || node.renderOrder || node.layers.mask!==1 || node.animations.length) return;
      const m=node.material;
      if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh && !node.children.length &&
          !node.morphTargetInfluences && node.frustumCulled && m?.isMeshStandardMaterial &&
          !m.map && !m.transparent && m.opacity===1 && !m.alphaMap && !m.alphaTest &&
          !m.alphaHash && !m.transmission) {
        const local=new T.Matrix4().multiplyMatrices(inverse,node.matrixWorld);
        if (rotating) matrix.multiplyMatrices(pivot.matrix,local);
        else matrix.copy(local);
        // Instanced normals support nonuniform scale, but not shear or reflection.
        x.setFromMatrixColumn(matrix,0).normalize();
        y.setFromMatrixColumn(matrix,1).normalize();
        z.setFromMatrixColumn(matrix,2).normalize();
        if (matrix.determinant()<=0 || Math.max(Math.abs(x.dot(y)),Math.abs(y.dot(z)),Math.abs(z.dot(x)))>1e-5) return;
        const key=[node.geometry.id,m.id,node.castShadow,node.receiveShadow].join('/');
        if (!batches.has(key)) batches.set(key,[]);
        batches.get(key).push({node,pivot,local});
      }
      for (const child of node.children) visit(child);
    }
    visit(pivot);
  }
  return batches;
}

function groupParts(root,parts) {
  const {node}=parts[0];
  const mesh=new T.InstancedMesh(node.geometry,node.material,parts.length);
  mesh.castShadow=node.castShadow;
  mesh.receiveShadow=node.receiveShadow;
  for (const part of parts) {
    const parent=part.node.parent;
    part.node.removeFromParent();
    if (parent!==part.pivot && !parent.name && parent.constructor===T.Object3D &&
        !parent.children.length && !Object.keys(parent.userData).length) parent.removeFromParent();
  }
  root.add(mesh);
  return mesh;
}

// In light mode each wheel is already reduced to matte and gloss. Its
// partner on the same side often has exactly the same local paint. Match
// the baked buffers, never just the shape or the name of the wheel.
function bakedWheelParts(wheels) {
  const groups=[], cache=[];
  for (const {node:pivot} of wheels) {
    for (const node of bakePaint(pivot,true,undefined,cache)) {
      const {attributes,index}=node.geometry;
      // bakePaint emits only two fixed Phong finishes, keyed by shininess.
      const batch=groups.find(([first])=>{
        const other=first.node.geometry;
        return first.node.material.shininess===node.material.shininess &&
          same(other.index.array,index.array) &&
          same(other.attributes.position.array,attributes.position.array) &&
          same(other.attributes.normal.array,attributes.normal.array) &&
          same(other.attributes.color.array,attributes.color.array) &&
          same(other.attributes.lensGlow?.array,attributes.lensGlow?.array);
      });
      const part={node,pivot};
      if (batch) batch.push(part);
      else groups.push([part]);
    }
  }
  return groups;
}

// Object3D composes an affine hub matrix. Its final row (0,0,0,1)
// leaves the part's final row unchanged from assembly. Write the other
// three directly to the instance buffer, in Matrix4's column-major order.
function writeWheelPose(out,offset,hub,local) {
  const a=hub.elements, b=local.elements;
  for (let row=0;row<3;row++) {
    const x=a[row], y=a[4+row], z=a[8+row], w=a[12+row], i=offset+row;
    out[i]    = x*b[0]  + y*b[1]  + z*b[2]  + w*b[3];
    out[i+4]  = x*b[4]  + y*b[5]  + z*b[6]  + w*b[7];
    out[i+8]  = x*b[8]  + y*b[9]  + z*b[10] + w*b[11];
    out[i+12] = x*b[12] + y*b[13] + z*b[14] + w*b[15];
  }
}

// Stock wheel inserts only scale or flip the local X axis. Keep the
// complete YZ block, including any residuals from the inverse hub matrix.
// Check the fixed transform once at assembly, never the steering angle.
function preservesWheelX({elements:b}) {
  return b[1]===0 && b[2]===0 && b[3]===0 && b[4]===0 && b[7]===0 &&
    b[8]===0 && b[11]===0 && b[15]===1;
}

function writeWheelX(out,offset,hub,local) {
  const a=hub.elements, b=local.elements;
  for (let row=0;row<3;row++) {
    const x=a[row], y=a[4+row], z=a[8+row], i=offset+row;
    // Keep the stock buffers' positive zero when a spoke is axis-aligned.
    out[i]    = x*b[0] + 0;
    out[i+4]  = y*b[5] + z*b[6] + 0;
    out[i+8]  = y*b[9] + z*b[10] + 0;
    out[i+12] = x*b[12] + y*b[13] + z*b[14] + a[12+row];
  }
}

// Keep all four pivots independent. The bounding sphere covers the full
// steering arc and spin around each fixed hub, including in the shadow pass.
export function instanceWheels(root,wheels,light=false) {
  // Even a non-standard assembly keeps the original individual paint.
  const painted=light ? bakedWheelParts(wheels) : null;
  if (wheels.length!==4 || wheels.some(({node})=>node.parent!==root || node.isMesh)) return;
  const batches=painted ?? collectParts(wheels.map(w=>w.node),null,true);
  const moving=[], transform=new T.Matrix4(), bound=new T.Sphere();
  for (const parts of batches.values()) {
    if (parts.length<2) continue;
    const mesh=groupParts(root,parts);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    mesh.boundingSphere=new T.Sphere();
    const hubs=light ? [] : null;
    for (let i=0;i<parts.length;i++) {
      const {pivot,local}=parts[i];
      const matrix=light ? pivot.matrix : transform.multiplyMatrices(pivot.matrix,local);
      if (!light) mesh.setMatrixAt(i,matrix);
      bound.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix);
      bound.radius+=bound.center.distanceTo(pivot.position)+.001;
      bound.center.copy(pivot.position);
      mesh.boundingSphere.union(bound);
      hubs?.push(bound.clone());
    }
    // A narrow cockpit view can look between the two axles. Do not draw
    // both wheels merely because the empty space between them is visible.
    if (hubs) mesh.intersectsFrustum=frustum=>{
      for (const hub of hubs) {
        if (frustum.intersectsSphere(bound.copy(hub).applyMatrix4(mesh.matrixWorld))) return true;
      }
      return false;
    };
    // Share only identical ordered poses on the same hubs. Light paint
    // is already baked in hub space. Physical paint also has a local pose.
    const shared=moving.find(batch=>batch.matrices.length===parts.length &&
      parts.every(({pivot,local},i)=>pivot.matrix===batch.matrices[i] &&
        (light || local.equals(batch.locals[i]))));
    if (shared) mesh.instanceMatrix=shared.mesh.instanceMatrix;
    else {
      // DynamicDrawUsage forces uploads even at rest in Three's common renderer.
      mesh.instanceMatrix.setUsage(T.StreamDrawUsage);
      const matrices=parts.map(({pivot})=>pivot.matrix);
      const locals=light ? null : parts.map(({local})=>local);
      const axial=locals?.every(preservesWheelX);
      moving.push({mesh,matrices,locals,axial});
    }
  }
  if (!moving.length) return;
  function writeInstances() {
    for (const {mesh,matrices,locals,axial} of moving) {
      if (locals) {
        const out=mesh.instanceMatrix.array;
        if (axial) {
          for (let i=0;i<matrices.length;i++) writeWheelX(out,i*16,matrices[i],locals[i]);
        } else {
          for (let i=0;i<matrices.length;i++) writeWheelPose(out,i*16,matrices[i],locals[i]);
        }
      } else {
        for (let i=0;i<matrices.length;i++) mesh.setMatrixAt(i,matrices[i]);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function sync() {
    for (const {node} of wheels) node.updateMatrix();
    writeInstances();
  }
  // In a fully instanced set the race can supply local matrices directly.
  // Keep the regular node path if even one hub still carries a part.
  for (const {node} of wheels) if (!node.children.length) node.matrixAutoUpdate=false;
  if (wheels.every(({node})=>!node.children.length)) sync.fromMatrices=writeInstances;
  return sync;
}

export function instancePaint(root,exclude) {
  for (const parts of collectParts([root],exclude,false).values()) {
    if (parts.length<2) continue;
    const mesh=groupParts(root,parts);
    parts.forEach(({local},i)=>mesh.setMatrixAt(i,local));
  }
}

// A finish can cover only some triangles of a mesh, e.g. alternating
// stripes on the finish arch. Count each used vertex once per part so the
// final typed arrays need no extra capacity or intermediate JS arrays.
function paintBuffers(nodes) {
  let indexCount=0, capacity=0, vertices=0;
  for (const {geometry:g} of nodes) {
    indexCount+=g.index?.count ?? g.attributes.position.count;
    capacity=Math.max(capacity,g.attributes.position.count);
  }
  // Repeated parts share a source index, even when their winding or
  // paint differs. Count it once per batch. Negative marks distinguish
  // sources without clearing the table and precede every output vertex.
  const remap=new Int32Array(capacity), counts=new Map();
  for (const {geometry:g} of nodes) {
    const {index}=g;
    if (!index) {
      vertices+=g.attributes.position.count;
      continue;
    }
    let count=counts.get(index);
    if (count===undefined) {
      const mark=-(counts.size+1);
      count=0;
      for (let j=0;j<index.count;j++) {
        const i=index.getX(j);
        if (remap[i]!==mark) { remap[i]=mark; count++; }
      }
      counts.set(index,count);
    }
    vertices+=count;
  }
  // As in Three's setIndex, 0xffff is reserved for primitive restart.
  const Index=vertices<=65535 ? Uint16Array : Uint32Array;
  const geometry=new T.BufferGeometry();
  geometry.setIndex(new T.BufferAttribute(new Index(indexCount),1));
  for (const name of ['position','normal']) {
    geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(vertices*3),3));
  }
  // A lens must still glow when the shell is in shadow. Split the original
  // 12 colour bytes into two aligned WebGPU formats, only on lit batches.
  const lit=nodes.some(({material:m})=>m.emissiveIntensity>0 &&
    m.emissive && (m.emissive.r || m.emissive.g || m.emissive.b));
  if (lit) {
    geometry.setAttribute('color',new T.BufferAttribute(new Uint16Array(vertices*4),4,true));
    geometry.setAttribute('lensGlow',new T.BufferAttribute(new Uint8Array(vertices*4),4,true));
  } else geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(vertices*3),3));
  return {geometry,remap};
}

// Front and rear wheels often share all the source pieces on a given
// side. Match the actual GLB resources and their exact pivot-local poses
// before expanding any indexed geometry. Never retain a car between loads.
function paintGeometry(root,nodes,inverse,cache) {
  const parts=cache && nodes.map(node=>{
    const local=new T.Matrix4();
    for(let p=node;p!==root;p=p.parent) local.premultiply(p.matrix);
    return {geometry:node.geometry,material:node.material,local};
  });
  if (parts) {
    const hit=cache.find(item=>item.parts.length===parts.length && item.parts.every((p,i)=>
      p.geometry===parts[i].geometry && p.material===parts[i].material && p.local.equals(parts[i].local)));
    if (hit) return hit.geometry;
  }
  const {geometry,remap}=paintBuffers(nodes);
  const {position,normal,color,lensGlow}=geometry.attributes;
  let vertex=0, cursor=0;
  const v=new T.Vector3(), transform=new T.Matrix4(), normalMatrix=new T.Matrix3();
  for(const node of nodes) {
    const {geometry:g,material:m}=node;
    const power=lensGlow && m.emissive && m.emissiveIntensity;
    // Every referenced slot holds a negative mark or an output vertex.
    // Only this part can have written a value at or above its first vertex.
    const first=vertex;
    // Direct children are already in paint space. A round trip through
    // world space introduces axle-dependent rounding at zero, even for
    // identical inserts, breaking byte-for-byte reuse of the wheel paint.
    if (node.parent===root) transform.copy(node.matrix);
    else transform.multiplyMatrices(inverse,node.matrixWorld);
    normalMatrix.getNormalMatrix(transform);
    const reverse=transform.determinant()<0;
    const count=g.index?.count??g.attributes.position.count;
    for(let j=0;j<count;j++) {
      const k=reverse ? Math.floor(j/3)*3+2-(j%3) : j;
      const i=g.index?g.index.getX(k):k;
      if(!g.index || remap[i]<first) {
        remap[i]=vertex;
        v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(transform);
        position.setXYZ(vertex,v.x,v.y,v.z);
        v.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(normalMatrix);
        normal.setXYZ(vertex,v.x,v.y,v.z);
        color.setXYZ(vertex,m.color.r,m.color.g,m.color.b);
        if (lensGlow) {
          color.setW(vertex,1);
          if (power) lensGlow.setXYZ(vertex,m.emissive.r*power,m.emissive.g*power,m.emissive.b*power);
        }
        vertex++;
      }
      geometry.index.setX(cursor++,remap[i]);
    }
  }
  if (parts) cache.push({parts,geometry});
  return geometry;
}

// Keep HDR or out-of-gamut materials intact. Normalized integer attributes
// would wrap components outside the linear 0–1 range.
function fitsPaint({r,g,b},gain=1) {
  return gain>=0 && Math.min(r,g,b)>=0 && Math.max(r,g,b)*gain<=1;
}

// Local-space merged paint for small independent assemblies. One draw per
// finish instead of one per bolt. Wheels and pilots retain independent pivots.
export function bakePaint(root,low,exclude=new Set(),wheelCache) {
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  const batches=new Map();
  function visit(node) {
    if (exclude.has(node) || !node.visible) return;
    if (node.isMesh && !node.isInstancedMesh) {
      const m=node.material, g=node.geometry;
      if (!m?.map && m?.color && !m.transparent && !m.emissiveMap &&
          !m.vertexColors && g.attributes.normal && !g.groups.length &&
          fitsPaint(m.color) && (!m.emissive || fitsPaint(m.emissive,m.emissiveIntensity))) {
        const finish=(m.roughness??m.userData.studioRoughness)>.55?'matte':'gloss';
        if (!batches.has(finish)) batches.set(finish,[]);
        batches.get(finish).push(node);
      }
    }
    for (const child of node.children) visit(child);
  }
  visit(root);
  const painted=[];
  for(const [finish,nodes] of batches) {
    if (!nodes.length) continue;
    const geometry=paintGeometry(root,nodes,inverse,wheelCache);
    for (const node of nodes) {
      // A GLB primitive often has an anonymous transform of its own. Remove
      // only the chain emptied by this bake, stopping at the assembly pivot.
      let parent=node.parent;
      node.removeFromParent();
      while(parent && parent!==root && parent.constructor===T.Object3D &&
            !parent.children.length && !parent.name && !parent.animations.length &&
            !Object.keys(parent.userData).length) {
        const next=parent.parent;
        parent.removeFromParent();
        parent=next;
      }
    }
    const matte=finish==='matte';
    const lit=geometry.hasAttribute('lensGlow');
    const Phong=lit ? T.MeshPhongNodeMaterial : T.MeshPhongMaterial;
    const Standard=lit ? T.MeshStandardNodeMaterial : T.MeshStandardMaterial;
    const material=low
      ? new Phong({vertexColors:true,specular:matte?0x111222:0x787589,shininess:matte?10:42})
      : new Standard({vertexColors:true,metalness:matte?.04:.24,roughness:matte?.7:.24});
    if (lit) material.emissiveNode=attribute('lensGlow','vec4').rgb;
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    painted.push(mesh);
  }
  return painted;
}

// A mirror match clones the car with shared materials. Give only the
// untextured factory-enamel parts their own tint, before batching the car.
// The textured crew, kit trim and lamps keep their original finish.
export function paintPanels(car,factoryPaint,color) {
  const finishes=new Map(), panels=new Set();
  car.traverse(part=>{
    const surface=part.material;
    if (!part.isMesh || surface?.map || surface?.color?.getHex()!==factoryPaint) return;
    // The original drivers' helmets and suits can share the shell's tint,
    // as can Gigi's hubs and tyre lettering. LegacyCabin includes bodywork.
    for (let node=part;node;node=node.parent) {
      if (node.name==='LegacyDriver' || node.name.startsWith('wheel-')) return;
    }
    if (!finishes.has(surface)) {
      const finish=surface.clone();
      finish.color.setHex(color || factoryPaint);
      finishes.set(surface,finish);
    }
    part.material=finishes.get(surface);
    panels.add(part);
  });
  return panels;
}

// Match RacingCarPolish.colors(for:) for both views of the same car.
export function kitColors(kit) {
  if (kit==='raid') return {paint:0xff6533,trim:0xfff0cf};
  if (kit==='sprint') return {paint:0x235aca,trim:0x48eedc};
}

// Match KitArt.swift. Sweep convex profiles in millimetres, in the original
// chassis frame. Each crease keeps its own vertices. Nothing moves relative
// to the suspension, so only two paint batches survive assembly.
export function kitGeometry(kit,finish) {
  const vertices=[], indices=[];
  function face(points) {
    const start=vertices.length/3;
    for (const p of points) vertices.push(...p);
    for (let i=1;i<points.length-1;i++) indices.push(start,start+i,start+i+1);
  }
  for (const part of kitProfiles[kit]) {
    if (part.finish!==finish) continue;
    const loop=part.outline ?? Array.from({length:part.sides},(_,i)=>{
      const angle=i*2*Math.PI/part.sides;
      return [Math.cos(angle),Math.sin(angle)];
    });
    for (const [x,y,z] of part.at) {
      const rings=part.sections.map(([depth,scale])=>loop.map(([u,v])=>{
        const a=u*scale, b=v*scale;
        const [dx,dy,dz]=part.axis==='x' ? [depth,a,b] : part.axis==='y' ? [b,depth,a] : [a,b,depth];
        return [(x+dx)*.001,(y+dy)*.001,(z+dz)*.001];
      }));
      if (!part.open) face([...rings[0]].reverse());
      for (let j=1;j<rings.length;j++) {
        const a=rings[j-1], b=rings[j];
        for (let i=0;i<loop.length;i++) {
          const next=(i+1)%loop.length;
          face([a[i],a[next],b[next],b[i]]);
        }
      }
      if (!part.open) face(rings.at(-1));
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function bodyKit(kit,low) {
  const carrier=new T.Group();
  carrier.name=kit;
  const colors={...kitColors(kit),alloy:0xc0d6ee,graphite:0x1e2040};
  for (const [finish,color] of Object.entries(colors)) {
    const material=new T.MeshStandardMaterial({color,roughness:finish==='graphite'?.62:.21});
    carrier.add(new T.Mesh(kitGeometry(kit,finish),material));
  }
  bakePaint(carrier,low);
  return carrier;
}
