import { Matrix4, StaticDrawUsage } from 'three/webgpu';

// A row of chairs or a line of crumbs can share one very wide bounding sphere.
// Retain the fast sphere test and reject the batch only if ALL of its copies
// are outside the view. Three invokes this hook independently for each camera,
// including shadow maps. Never hide a mesh globally or reorder its instances.
export function tightenTrackBounds(track, fixed=false) {
  const transform = new Matrix4(), moving = [];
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
      const world = node.matrixWorld.clone(), version = node.instanceMatrix?.version;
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
      node.intersectsFrustum = frustum => {
        // If a prop ever moves, retain Three's usual visibility decision.
        if (!world.equals(node.matrixWorld) || version !== node.instanceMatrix?.version || boxes.length !== node.count) {
          return frustum.intersectsObject(node);
        }
        if (!(sphere ? frustum.intersectsSphere(sphere) : frustum.intersectsObject(node))) return false;
        for (const box of boxes) if (frustum.intersectsBox(box)) return true;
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
