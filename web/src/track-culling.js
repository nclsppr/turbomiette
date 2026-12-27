import { Box3, Frustum, Matrix4, Mesh, Object3D, StaticDrawUsage, Vector3 } from 'three/webgpu';

// Some room exports batch a whole wall of props (or the perimeter of the
// garden) by material. Their shared bounds also enclose the empty track.
// Group triangles by centre once, but always bound their three full vertices.
// Record the outermost triangle indices per span without changing their order.
function clusteredBounds(node, world, box) {
  const {index,attributes:{position},boundingBox}=node.geometry;
  // Only large fixed batches of at least 120 complete triangles need this.
  if (!index || !position || index.count<120*3 || index.count%3 || node.isBatchedMesh ||
      node.geometry.groups.some(group=>group.start%3) ||
      index.usage!==StaticDrawUsage || (position.data ?? position).usage!==StaticDrawUsage) return;
  const size=box.getSize(new Vector3());
  if (Math.max(size.x,size.y,size.z)<5) return;

  // At most six bins per axis, with at least two metres per bin. Work in
  // mesh space so even the quantised room meshes only need transforming
  // once per span. The expansion below covers rounding at the edge.
  boundingBox.getSize(size);
  const scale=new Vector3().setFromMatrixScale(world);
  const width=(extent,s)=>Math.max(extent/6,2/Math.abs(s));
  const bin=(sum,origin,step)=>Math.max(0,Math.min(5,Math.floor((sum/3-origin)/step)));
  const dx=width(size.x,scale.x), dy=width(size.y,scale.y), dz=width(size.z,scale.z);
  const min=boundingBox.min;
  // A packed mesh can visit the same cell at both ends of the index
  // buffer, e.g. a frame and a sill on the same wall. Keep their bounds
  // separate so an off-screen return doesn't pull in the entire wall.
  // A window or trim piece can return after just a few hundred triangles.
  // Bridge 128 triangles, widening the gap to cap each cell at 96 spans.
  const gap=Math.max(128*3,index.count/96);
  const bins=[], spans=[];
  // Extend each side once per triangle. Keep the same centroid arithmetic
  // for both the original GLB and converted (e.g. low quality) attributes.
  function include(i,ax,ay,az,bx,by,bz,cx,cy,cz) {
    const x=bin(ax+bx+cx,min.x,dx);
    const y=bin(ay+by+cy,min.y,dy);
    const z=bin(az+bz+cz,min.z,dz);
    const key=x+6*y+36*z;
    let span=bins[key];
    if (!span || i-span.end>gap) {
      span=bins[key]={box:new Box3(),start:i,end:0};
      spans.push(span);
    }
    span.end=i+3;
    const lo=span.box.min, hi=span.box.max;
    lo.x=Math.min(lo.x,ax,bx,cx);
    lo.y=Math.min(lo.y,ay,by,cy);
    lo.z=Math.min(lo.z,az,bz,cz);
    hi.x=Math.max(hi.x,ax,bx,cx);
    hi.y=Math.max(hi.y,ay,by,cy);
    hi.z=Math.max(hi.z,az,bz,cz);
  }

  // Studio exports use unnormalised interleaved unsigned shorts. Read a
  // whole vertex at its stride once, without unpacking the mesh to floats.
  // Other encodings still need Three's component conversion.
  if (position.isInterleavedBufferAttribute && position.array instanceof Uint16Array &&
      !position.normalized && index.isBufferAttribute && index.itemSize===1 &&
      index.array instanceof Uint16Array && !index.normalized && !index.isFloat16BufferAttribute) {
    const {array,offset,data:{stride}}=position;
    const indices=index.array;
    for (let i=0;i<index.count;i+=3) {
      const a=offset+indices[i]*stride, b=offset+indices[i+1]*stride, c=offset+indices[i+2]*stride;
      include(i,array[a],array[a+1],array[a+2],
                array[b],array[b+1],array[b+2],
                array[c],array[c+1],array[c+2]);
    }
  } else {
    for (let i=0;i<index.count;i+=3) {
      const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
      include(i,position.getX(a),position.getY(a),position.getZ(a),
                position.getX(b),position.getY(b),position.getZ(b),
                position.getX(c),position.getY(c),position.getZ(c));
    }
  }
  if (spans.length<2) return;
  for (const span of spans) span.box.applyMatrix4(world).expandByScalar(.001);
  // A changed buffer can put a new triangle across a previously empty gap.
  const data=position.data ?? position;
  const vertices=data.version, indices=index.version;
  const valid=()=>node.geometry.attributes.position===position && data.version===vertices &&
    node.geometry.index===index && index.version===indices && node.geometry.drawRange.start%3===0;
  return {valid,spans};
}

// Meshopt usually puts neighbours together. Try the plane that excluded
// the preceding box first. Swap its index with zero locally so every plane
// still gets checked and each camera and shadow pass starts fresh.
// Triangle spans carry an index range and a box. For instances use
// the world boxes directly, without allocating a second set of records.
function firstVisible(view,spans,hint) {
  if (view.intersectsBox!==Frustum.prototype.intersectsBox) {
    for (const span of spans) if (view.intersectsBox(span.box ?? span)) return span;
    return;
  }
  // For a visibility query any span will do. Start with the one seen
  // last time, then reuse the rejecting plane if the camera moved away.
  // Ordered draw trimming passes no hint and always starts at zero.
  let i=0, previous=0;
  let span=hint ?? spans[i++];
  for (let j=0;j<6;j++) {
    const index=j===0 ? previous : j===previous ? 0 : j;
    const {normal,constant}=view.planes[index];
    const {x,y,z}=normal;
    // A single plane often excludes a whole run of adjacent spans.
    // Reuse its coefficients until a box touches or crosses that plane.
    for (;;) {
      const {min,max}=span.box ?? span;
      // Same farthest corner and strict comparison as Frustum.intersectsBox.
      const distance=x*(x>0 ? max.x : min.x)+y*(y>0 ? max.y : min.y)+z*(z>0 ? max.z : min.z)+constant;
      if (!(distance<0)) break;
      // We only get here after rejecting the hint in this same view.
      do {
        if (i===spans.length) return;
        span=spans[i++];
      } while (span===hint);
      // This becomes the first plane tested for the next span.
      previous=index;
      j=0;
    }
  }
  return span;
}

// Clip the two ends of one continuous index range. Meshopt groups nearby
// triangles, so a visible slice often omits whole props on either side.
// Keep any gaps inside the slice. Never split a draw or change the index.
function clipTriangles(node,clusters,current,viewFor) {
  const {geometry}=node;
  const first=clusters.spans; // Already in order of first triangle.
  const last=first.slice().sort((a,b)=>b.end-a.end);
  const saved=[];
  node.onBeforeRender=(_renderer,_scene,camera)=>{
    const {start,count}=geometry.drawRange;
    saved.push(start,count);
    // Shadow rendering may be nested. Restart at the original range so
    // a caster outside the driver's view can still cast a visible shadow.
    if (saved.length>2) geometry.setDrawRange(saved[0],saved[1]);
    if (saved[0]!==0 || saved[1]!==Infinity || geometry!==node.geometry ||
        !node.frustumCulled || camera.isArrayCamera || !current() || !clusters.valid()) return;
    const view=viewFor(camera);
    const head=firstVisible(view,first);
    if (!head) return;
    const tail=firstVisible(view,last);
    geometry.setDrawRange(head.start,tail.end-head.start);
  };
  node.onAfterRender=()=>{
    const count=saved.pop();
    geometry.setDrawRange(saved.pop(),count);
  };
}

// The renderer can start a shadow pass after testing visibility for the
// race camera. Share the six clip planes of the actual draw across its
// batches, including paused resizes and WebGPU's different near plane.
function drawFrustum() {
  const projection=new Matrix4(), inverse=new Matrix4(), clip=new Matrix4(), view=new Frustum();
  let system, reversed;
  return camera=>{
    if (system!==camera.coordinateSystem || reversed!==camera.reversedDepth ||
        !projection.equals(camera.projectionMatrix) || !inverse.equals(camera.matrixWorldInverse)) {
      system=camera.coordinateSystem;
      reversed=camera.reversedDepth;
      projection.copy(camera.projectionMatrix);
      inverse.copy(camera.matrixWorldInverse);
      view.setFromProjectionMatrix(clip.multiplyMatrices(projection,inverse),system,reversed);
    }
    return view;
  };
}

// For each world axis the signs of one matrix row identify the two
// extreme corners. Keep Three's addition order even for mirrored props.
function extreme(e,i,lo,hi) {
  const x=e[i], y=e[i+4], z=e[i+8];
  return x*(x<0?hi.x:lo.x)+y*(y<0?hi.y:lo.y)+z*(z<0?hi.z:lo.z)+e[i+12];
}

function movingBox(box,local,world) {
  const e=world.elements, {min,max}=local;
  if (e[3]!==0 || e[7]!==0 || e[11]!==0 || e[15]!==1 || local.isEmpty()) {
    return box.copy(local).applyMatrix4(world);
  }
  box.min.set(extreme(e,0,min,max),extreme(e,1,min,max),extreme(e,2,min,max));
  box.max.set(extreme(e,0,max,min),extreme(e,1,max,min),extreme(e,2,max,min));
  return box;
}

// A curtain, a swaying branch or a string of lights can be much wider
// than it is tall. After Three's sphere test, check the rigid mesh at
// its current pose, independently for the race camera and the shadow map.
function tightenMovingBounds(node) {
  if (!node.isMesh || node.isInstancedMesh || node.isSkinnedMesh || node.morphTargetInfluences ||
      node.intersectsFrustum!==Mesh.prototype.intersectsFrustum) return;
  const {geometry}=node, local=geometry.boundingBox, position=geometry.attributes.position;
  if (!local || !position) return;
  const data=position.data ?? position, version=data.version;
  if (data.usage!==StaticDrawUsage) return;
  const box=new Box3();
  node.intersectsFrustum=view=>{
    if (!view.intersectsObject(node)) return false;
    if (node.geometry!==geometry || geometry.attributes.position!==position ||
        geometry.boundingBox!==local || data.version!==version) return true;
    return view.intersectsBox(movingBox(box,local,node.matrixWorld).expandByScalar(.001));
  };
}

// A row of chairs or a line of crumbs can share one very wide bounding sphere.
// Retain the fast sphere test and reject the batch only if ALL of its copies
// are outside the view. Three invokes this hook independently for each camera,
// including shadow maps. Never hide a mesh globally or reorder its instances.
export function tightenTrackBounds(track, fixed=false) {
  const transform = new Matrix4(), moving = [], viewFor = drawFrustum();
  // drawRange belongs to geometry, so never trim shared buffers, even
  // when the other owner is hidden or part of a moving branch.
  const owners=new Map();
  if (fixed) track.traverse(({geometry})=>{
    if (geometry) owners.set(geometry,(owners.get(geometry)??0)+1);
  });
  track.updateWorldMatrix(true, true);
  function visit(node) {
    // Each moving root updates all its descendants, including nested pivots.
    const live=node.name.startsWith('Live');
    if (live || (fixed && (node.isSkinnedMesh || node.isBone || node.animations.length))) {
      if (fixed && live) node.traverse(tightenMovingBounds);
      moving.push(node);
      return;
    }
    // Matrices were just computed above. A fixed room only needs updates
    // on its live branches. Keep parent transforms and culling active.
    if (fixed) node.matrixAutoUpdate = false;
    const local = node.geometry?.boundingBox;
    if (node.isMesh && local && node.frustumCulled && !node.isSkinnedMesh &&
        !node.morphTargetInfluences && (!node.isInstancedMesh || node.instanceMatrix.usage === StaticDrawUsage)) {
      const boxes = [];
      const world = node.matrixWorld.clone(), instances = node.instanceMatrix, version = instances?.version;
      for (let i = 0; i < node.count; i++) {
        if (node.isInstancedMesh) {
          node.getMatrixAt(i, transform);
          transform.premultiply(world);
        } else transform.copy(world);
        // Include a margin for float roundoff at a viewport or shadow-map edge.
        boxes.push(local.clone().applyMatrix4(transform).expandByScalar(.001));
      }
      // Three normally transforms this sphere for each view and shadow pass.
      // Match Frustum.intersectsObject, including the whole instanced batch.
      const source = node.boundingSphere === undefined ? node.geometry : node;
      if (fixed && !source.boundingSphere) source.computeBoundingSphere();
      const sphere = fixed && source.boundingSphere.clone().applyMatrix4(world);
      const clusters=fixed && !node.isInstancedMesh && node.count===1 && clusteredBounds(node,world,boxes[0]);
      // Skip only the invisible tail. No instance changes its index or
      // buffer. A nested shadow draw must start with the full batch, then
      // restore the outer draw's count before it submits its vertices.
      const free=node.onBeforeRender===Object3D.prototype.onBeforeRender &&
        node.onAfterRender===Object3D.prototype.onAfterRender;
      const trim=fixed && node.isInstancedMesh && boxes.length>1 && free;
      const counts=trim ? [] : null;
      const current=()=>world.equals(node.matrixWorld) && instances===node.instanceMatrix &&
        version===instances?.version && boxes.length===(counts?.[0] ?? node.count);
      if (trim) {
        node.onBeforeRender=(_renderer,_scene,camera)=>{
          counts.push(node.count);
          node.count=counts[0];
          if (!node.frustumCulled || camera.isArrayCamera || !current()) return;
          const view=viewFor(camera);
          while (node.count>1 && !view.intersectsBox(boxes[node.count-1])) node.count--;
        };
        node.onAfterRender=()=>{ node.count=counts.pop(); };
      } else if (clusters && free && !node.geometry.groups.length && owners.get(node.geometry)===1) {
        clipTriangles(node,clusters,current,viewFor);
      }
      let hint;
      node.intersectsFrustum = frustum => {
        // If a prop ever moves, retain Three's usual visibility decision.
        if (!current() || (clusters && !clusters.valid())) {
          return frustum.intersectsObject(node);
        }
        if (!(sphere ? frustum.intersectsSphere(sphere) : frustum.intersectsObject(node))) return false;
        if (clusters) {
          if (!frustum.intersectsBox(boxes[0])) return false;
        } else if (boxes.length<2) return boxes.length===1 && frustum.intersectsBox(boxes[0]);
        hint=firstVisible(frustum,clusters?.spans ?? boxes,hint);
        return !!hint;
      };
    }
    for (const child of node.children) visit(child);
  }
  visit(track);
  if (!fixed || moving.includes(track)) return;

  // Even with matrixAutoUpdate off, Three walks the whole room each frame.
  // For this assembled set only, jump directly to the moving branches.
  // Forced passes and parent or root changes still use the complete walk.
  const update = track.updateMatrixWorld;
  track.updateMatrixWorld = function(force) {
    if (force || this.matrixAutoUpdate || this.matrixWorldNeedsUpdate) {
      return update.call(this, force);
    }
    for (const pivot of moving) pivot.updateMatrixWorld(false);
  };
}
