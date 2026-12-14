import { Box3, Frustum, Matrix4, Object3D, StaticDrawUsage, Vector3 } from 'three/webgpu';

// Some room exports batch a whole wall of props (or the perimeter of the
// garden) by material. Their shared bounds also enclose the empty track.
// Group triangles by centre once, but always bound their three full vertices.
// Keep the original draw and index order when even one group is visible.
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
  // once per occupied bin. The expansion below covers rounding at the edge.
  boundingBox.getSize(size);
  const scale=new Vector3().setFromMatrixScale(world);
  const width=(extent,s)=>Math.max(extent/6,2/Math.abs(s));
  const bin=(sum,origin,step)=>Math.max(0,Math.min(5,Math.floor((sum/3-origin)/step)));
  const dx=width(size.x,scale.x), dy=width(size.y,scale.y), dz=width(size.z,scale.z);
  const min=boundingBox.min;
  const a=new Vector3(), b=new Vector3(), c=new Vector3();
  const bins=[];
  for (let i=0;i<index.count;i+=3) {
    a.fromBufferAttribute(position,index.getX(i));
    b.fromBufferAttribute(position,index.getX(i+1));
    c.fromBufferAttribute(position,index.getX(i+2));
    const x=bin(a.x+b.x+c.x,min.x,dx);
    const y=bin(a.y+b.y+c.y,min.y,dy);
    const z=bin(a.z+b.z+c.z,min.z,dz);
    const key=x+6*y+36*z;
    const bounds=bins[key]??=new Box3();
    bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
  }
  const cells=bins.filter(Boolean);
  if (cells.length<2) return;
  for (const cell of cells) cell.applyMatrix4(world).expandByScalar(.001);
  // A changed buffer can put a new triangle across a previously empty gap.
  const data=position.data ?? position;
  const vertices=data.version, indices=index.version;
  const valid=()=>node.geometry.attributes.position===position && data.version===vertices &&
    node.geometry.index===index && index.version===indices && node.geometry.drawRange.start%3===0;
  return {cells,valid};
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

// A row of chairs or a line of crumbs can share one very wide bounding sphere.
// Retain the fast sphere test and reject the batch only if ALL of its copies
// are outside the view. Three invokes this hook independently for each camera,
// including shadow maps. Never hide a mesh globally or reorder its instances.
export function tightenTrackBounds(track, fixed=false) {
  const transform = new Matrix4(), moving = [], viewFor = drawFrustum();
  track.updateWorldMatrix(true, true);
  function visit(node) {
    // Each moving root updates all its descendants, including nested pivots.
    if (node.name.startsWith('Live') || (fixed && (node.isSkinnedMesh || node.isBone || node.animations.length))) {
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
      const bounds=clusters ? clusters.cells : boxes;
      // Skip only the invisible tail. No instance changes its index or
      // buffer. A nested shadow draw must start with the full batch, then
      // restore the outer draw's count before it submits its vertices.
      const trim=fixed && node.isInstancedMesh && boxes.length>1 &&
        node.onBeforeRender===Object3D.prototype.onBeforeRender && node.onAfterRender===Object3D.prototype.onAfterRender;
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
      }
      node.intersectsFrustum = frustum => {
        // If a prop ever moves, retain Three's usual visibility decision.
        if (!current() || (clusters && !clusters.valid())) {
          return frustum.intersectsObject(node);
        }
        if (!(sphere ? frustum.intersectsSphere(sphere) : frustum.intersectsObject(node))) return false;
        if (clusters && !frustum.intersectsBox(boxes[0])) return false;
        for (const box of bounds) if (frustum.intersectsBox(box)) return true;
        return false;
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
