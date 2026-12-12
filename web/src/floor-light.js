import * as T from 'three/webgpu';
import {lightAtlas} from './light-rig.js';

// A single filtered layer per track, even for the separate tabletops and
// elevated bed. Keep race markings and the wheels above the receiving plane.
export function addFloorLight(root,id,map,low) {
  if (!map) return;
  const {width,height,tiles}=lightAtlas(id);
  let legacy=false;
  root.traverse(n=>{if(n.name.startsWith('Legacy'))legacy=true;});
  // A partial install must not leave the silhouette of a missing model.
  if (legacy || map.image.width!==width || map.image.height!==height) {
    map.dispose();
    return;
  }
  map.colorSpace=T.SRGBColorSpace;
  const pos=[],uv=[],indices=[];
  for(const {x,y,w,h,z,tw,th,top} of tiles){
    const base=pos.length/3, level=z+.006;
    pos.push(x,level,-y, x+w,level,-y, x+w,level,-y-h, x,level,-y-h);
    const l=3/width,r=(tw+3)/width,t=1-top/height,b=1-(top+th)/height;
    uv.push(l,b,r,b,r,t,l,t);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const surface=new T.Mesh(geo,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,opacity:low?1:.46,map
  }));
  surface.name='Floor light';
  surface.renderOrder=-2;
  root.add(surface);
}
