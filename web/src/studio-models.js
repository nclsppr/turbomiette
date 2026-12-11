import * as T from 'three/webgpu';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Many materials and cars refer to the very same tessellation. Keep only a
// small, bounded working set of CPU arrays. No GLB, scene or texture survives.
const templates=[];
function same(a,b) {
  if(a.length!==b.length) return false;
  for(let i=0;i<a.length;i++) if(a[i]!==b[i])return false;
  return true;
}
function simplifyIndices(source,coords,target,low) {
  const i=templates.findIndex(t=>t.target===target && same(t.coords,coords) && same(t.source,source));
  if(i>=0) {
    const [hit]=templates.splice(i,1);
    templates.unshift(hit);
    return hit.indices;
  }
  const [indices]=MeshoptSimplifier.simplify(source,coords,3,3*target,low?.007:.002);
  templates.unshift({source:source.slice(),coords,target,indices});
  if(templates.length>12)templates.pop();
  return indices;
}

// The export repeats the same dense lathed balls and rounded plastic blocks
// hundreds of times. Reduce only those known primitives, leaving authored art,
// character silhouettes, letters, cloth, terrain and all collision data alone.
export async function simplifyModel(root,low) {
  if (!MeshoptSimplifier.supported) return;
  await MeshoptSimplifier.ready;
  const seen=new Set();
  root.traverse(node=>{
    const g=node.geometry, p=g?.attributes.position;
    if (!p || !g.index || seen.has(g)) return;
    seen.add(g);
    const ball=g.index.count===5240*3 && (p.count===2622 || p.count===2793);
    const block=g.index.count===8494*3 && p.count>=4249 && p.count<=4580;
    if (!ball && !block) return;
    const coords=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      coords[3*i]=p.getX(i);coords[3*i+1]=p.getY(i);coords[3*i+2]=p.getZ(i);
    }
    const target=ball ? (low?400:1152) : (low?240:512);
    // Keep original positions, normals and UV seams. Meshoptimizer can retain
    // extra triangles where the requested tolerance requires them.
    const indices=simplifyIndices(g.index.array,coords,target,low);
    g.setIndex(new T.BufferAttribute(indices,1));
  });
}

// Local-space merged paint for small independent assemblies. One draw per
// finish instead of one per bolt. Wheels and pilots retain independent pivots.
export function bakePaint(root,low,exclude=new Set()) {
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  const batches=new Map();
  function visit(node) {
    if (exclude.has(node) || !node.visible) return;
    if (node.isMesh && !node.isInstancedMesh) {
      const m=node.material, g=node.geometry;
      if (!m?.map && m?.color && !m.transparent && !m.emissiveMap &&
          !m.vertexColors && g.attributes.normal && !g.groups.length) {
        const finish=(m.roughness??m.userData.studioRoughness)>.55?'matte':'gloss';
        if (!batches.has(finish)) batches.set(finish,[]);
        batches.get(finish).push(node);
      }
    }
    for (const child of node.children) visit(child);
  }
  visit(root);
  for(const [finish,nodes] of batches) {
    if (!nodes.length) continue;
    const positions=[], normals=[], colors=[], indices=[];
    const v=new T.Vector3(), transform=new T.Matrix4(), normal=new T.Matrix3();
    for(const node of nodes) {
      const {geometry:g,material:m}=node;
      const remap=new Int32Array(g.attributes.position.count).fill(-1);
      transform.multiplyMatrices(inverse,node.matrixWorld);
      normal.getNormalMatrix(transform);
      const reverse=transform.determinant()<0;
      const count=g.index?.count??g.attributes.position.count;
      for(let j=0;j<count;j++) {
        const k=reverse ? Math.floor(j/3)*3+2-(j%3) : j;
        const i=g.index?g.index.getX(k):k;
        if(remap[i]===-1) {
          remap[i]=positions.length/3;
          v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(transform);
          positions.push(v.x,v.y,v.z);
          v.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(normal);
          normals.push(v.x,v.y,v.z);
          colors.push(m.color.r,m.color.g,m.color.b);
        }
        indices.push(remap[i]);
      }
      node.removeFromParent();
    }
    const geometry=new T.BufferGeometry();
    for(const [key,values] of [['position',positions],['normal',normals],['color',colors]]) {
      geometry.setAttribute(key,new T.Float32BufferAttribute(values,3));
    }
    geometry.setIndex(indices);
    const matte=finish==='matte';
    const material=low
      ? new T.MeshPhongMaterial({vertexColors:true,specular:matte?0x111222:0x787589,shininess:matte?10:42})
      : new T.MeshStandardMaterial({vertexColors:true,metalness:matte?.04:.24,roughness:matte?.7:.24});
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
}

export function bodyKit(kit,low) {
  const carrier=new T.Group();
  carrier.name=kit;
  const carbon=0x1e2040, steel=0x9ca8bf, cream=0xfff0cf, raid=0xff6533, sprint=0x235aca, aqua=0x48eedc;
  function piece(geometry,tint,x,y,z,angle=0) {
    geometry.clearGroups();
    const material=new T.MeshStandardMaterial({color:tint,roughness:tint===carbon?.68:.21});
    const part=new T.Mesh(geometry,material);
    part.position.set(x,y,z);part.rotation.z=angle;
    carrier.add(part);
  }
  function block(x,y,z,w,h,d,tint,angle=0) {
    piece(new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.23),tint,x,y,z,angle);
  }
  function pipe(x,y,z,r,length,tint) {
    piece(new T.CylinderGeometry(r,r,length,14),tint,x,y,z,Math.PI/2);
  }
  if(kit==='raid') {
    // Orange protective bull bar with four recessed ivory driving lamps.
    block(.291,.094,0,.068,.071,.38,raid);
    block(.325,.083,0,.009,.025,.27,carbon);
    for(const side of [-1,1]) {
      block(.298,.143,side*.155,.018,.106,.017,steel);
      block(-.247,.064,side*.153,.018,.11,.094,raid,-.13);
      block(-.247,.028,side*.153,.019,.018,.095,cream,-.13);
      block(0,.098,side*.152,.162,.066,.029,raid);
      block(0,.115,side*.168,.149,.015,.006,cream);
      block(-.245,.19,side*.126,.025,.19,.026,steel,.14);
    }
    block(.297,.191,0,.018,.018,.33,steel);
    block(-.253,.272,0,.103,.025,.34,raid);
    for(const z of [-.119,-.04,.04,.119]) {
      pipe(.305,.17,z,.038,.05,carbon);
      pipe(.331,.17,z,.032,.006,cream);
      block(.302,.213,z,.061,.013,.067,raid);
    }
    for(const z of [-.12,-.06,0,.06,.12]) block(-.253,.287,z,.10,.009,.012,cream);
  } else {
    // Splitter and a double-element wing lie outside the helmet and wheels.
    block(.262,.056,0,.128,.021,.43,carbon);
    block(.323,.055,0,.015,.024,.432,aqua);
    block(-.285,.084,0,.055,.072,.326,sprint);
    block(-.29,.257,0,.118,.026,.441,sprint,-.12);
    block(-.331,.285,0,.038,.019,.441,aqua,-.21);
    for(const side of [-1,1]) {
      block(-.268,.185,side*.109,.029,.161,.018,steel,-.14);
      block(-.29,.259,side*.218,.132,.093,.017,aqua,-.12);
      block(0,.078,side*.158,.169,.069,.044,sprint);
      block(0,.047,side*.176,.185,.012,.033,aqua);
      block(.253,.088,side*.175,.096,.06,.037,sprint,-.17);
      pipe(-.312,.091,side*.09,.03,.075,steel);
      pipe(-.35,.091,side*.09,.022,.005,carbon);
    }
  }
  bakePaint(carrier,low);
  return carrier;
}
