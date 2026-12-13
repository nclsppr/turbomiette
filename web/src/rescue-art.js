import * as T from 'three/webgpu';
import { VehicleGroup } from './vehicle-motion.js';

export const rescuePrints = ['Rescue-Fall.png', 'Rescue-Return.png'];

// Instantiate once per room. Every car clones the nodes, not the GPU resources.
// Keep both phases in the tree so disposeTree also releases an unused print.
export function rescueTemplate(maps) {
  const root = new VehicleGroup();
  root.visible = false;
  const plane = new T.PlaneGeometry(1.28,1.28).rotateX(-Math.PI/2);
  for (const [i,name] of rescuePrints.entries()) {
    const map = maps[i];
    let marker;
    if (map) {
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      marker = new T.Mesh(plane, new T.MeshBasicMaterial({
        map, transparent:true, depthWrite:false, toneMapped:false
      }));
    } else {
      // Offline and partially updated rooms keep a procedural ring.
      const ring = new T.TorusGeometry(.37,.026,6,40).rotateX(-Math.PI/2);
      marker = new T.Mesh(ring, new T.MeshBasicMaterial({color:i ? 0x06e8ea : 0xffbb29, toneMapped:false}));
    }
    marker.name = name;
    root.add(marker);
  }
  return root;
}

export function updateRescue(root, racer) {
  const mark = racer.rescueMark;
  root.visible = !!mark;
  if (!mark) return;
  root.children[0].visible = racer.falling;
  root.children[1].visible = !racer.falling;
  // The bridge includes .012 above the deck. Keep the print above the rug
  // and quilt even as Core shrinks the marker, including with motion reduced.
  root.position.set(mark.x,mark.y+.05,mark.z);
  root.scale.setScalar(mark.scale);
}
