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

// The kitchen floor extends past both tables. Use the slabs under the
// actual rooms, not the playable rectangles or the cockpit enclosures.
// [left, right, south, north, underside], in Three.js world units.
const slabs = {
  breakfast: [-9.6,28.8,-9.2,25.6,-6.07],
  'unicorn-bedroom': [-.16,27.36,-.16,30.56,-.2],
  'garage-workshop': [0,30.4,0,36.8,-.41]
};

// A hollow surround for the moment the overhead camera sees outside the room.
// Colour stops soften the contact shadow. No texture, light or shadow pass.
export function dioramaSurround(scene,id) {
  if (!slabs[id]) return;
  const [left,right,south,north,y]=slabs[id];
  const stops = [[.01,0x030922],[.55,0x040c29],[1,0x071033],[2.1,0x0e204e],
    [4,0x122961],[9,0x0e204f],[20,0x081339],[36,0x050d2b]];
  const steps=3, count=4*(steps+1), points=[], colors=[], indices=[];
  for (const [radius,hex] of stops) {
    const color=new T.Color(hex);
    const base=points.length/3;
    for(let corner=0;corner<4;corner++){
      const x=corner===0 || corner===3 ? right-.45 : left+.45;
      const z=corner<2 ? -north+.45 : -south-.45;
      for(let n=0;n<=steps;n++){
        const angle=(corner+n/steps)*Math.PI/2;
        points.push(x+radius*Math.cos(angle),y,z-radius*Math.sin(angle));
        colors.push(color.r,color.g,color.b);
      }
    }
    if (base) for(let n=0;n<count;n++){
      const a=base+n,b=base+(n+1)%count;
      indices.push(a-count,a,b,a-count,b,b-count);
    }
  }
  // Print a few paper shapes on the same mesh as the bevel. Work in
  // local (along, outwards) coordinates around the four sides of the slab.
  // Each side has five prints, each print at most eight triangles.
  const ink=new T.Color(id==='unicorn-bedroom' ? 0x474581 :
    id==='breakfast' ? 0x325c82 : 0x285585);
  const sides=[[right,-north,0,1,north-south],[right,-south,-1,0,right-left],
    [left,-south,0,-1,north-south],[left,-north,1,0,right-left]];
  for (const [x,z,dx,dz,length] of sides) {
    for (let i=0;i<5;i++) {
      const along=length*(i+.5)/5, out=[2.2,4.6,2.9,5.8,3.6][i];
      function point(u,v) {
        points.push(x+dx*(along+u)+dz*(out+v),y+.006,z+dz*(along+u)-dx*(out+v));
        colors.push(ink.r,ink.g,ink.b);
      }
      function diamond(u,v,size) {
        const a=points.length/3;
        point(u-size,v); point(u,v-size); point(u+size,v); point(u,v+size);
        indices.push(a,a+1,a+2,a,a+2,a+3);
      }
      if (id==='unicorn-bedroom') {
        const a=points.length/3;
        point(-.10,-.10); point(.10,-.10); point(.10,.10); point(-.10,.10);
        point(0,-.44); point(.33,0); point(0,.44); point(-.33,0);
        indices.push(a,a+1,a+2,a,a+2,a+3);
        for(let k=0;k<4;k++) indices.push(a+k,a+4+k,a+(k+1)%4);
        diamond(.50,.34,.095);
      } else if (id==='garage-workshop') {
        for (const u of [-.36,0,.36]) {
          const a=points.length/3;
          point(u-.22,-.31); point(u-.04,-.31); point(u+.22,.31); point(u+.04,.31);
          indices.push(a,a+1,a+2,a,a+2,a+3);
        }
      } else {
        for (const u of [-.19,.19]) for (const v of [-.19,.19]) diamond(u,v,.18);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  const rim=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  rim.name='Diorama surround';
  const sky=scene.background, night=new T.Color(stops.at(-1)[1]);
  scene.add(rim);
  return (c,view,driverView)=>{
    scene.background=driverView ? sky : night;
    if (driverView) { rim.visible=false; return; }
    const center=-c.z+(view.deck-y)*Math.tan(Math.PI/12);
    const tilt=Math.cos(Math.PI/12);
    rim.visible=c.x+view.left<left+.5 || c.x+view.right>right-.5 ||
      center+view.top/tilt>north-.5 || center+view.bottom/tilt<south+.5;
  };
}
