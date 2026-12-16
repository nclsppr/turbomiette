import * as T from 'three/webgpu';

// Root, waist and tip half-angles in radians. Match WheelArt.swift in the
// native renderer. A wheel turns about local Y, with the nose along +X.
//                 rays  root  waist   tip  sweep   ink
const styles = {
  rita:  [5, .43, .186, .089,  .38, 0xff674b],
  bob:   [6, .22, .254, .114, -.08, 0x53defa],
  papi:  [8, .29, .092, .127,    0, 0xffedbf],
  gigi:  [5, .34, .159, .243,    0, 0xb8ed27],
  prune: [6, .32, .160, .076, -.44, 0xff68e9],
  baron: [8, .19, .085, .053,  .17, 0xffefbe],
  lola:  [5, .61, .215, .046,    0, 0xff77bc],
  malia: [6, .41, .201, .162,    0, 0x3fe5a8]
};

function geometry(faces) {
  const vertices=[], indices=[];
  for (const face of faces) {
    const start=vertices.length/3;
    // In XZ, increasing radius then angle faces -Y.
    for (const point of face) vertices.push(...point);
    for (let i=1;i<face.length-1;i++) indices.push(start,start+i,start+i+1);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

// Two rows separated by a narrow drainage channel. The blocks sink into
// the original cylinder (radius .5). Keep both axles pointing forward.
function treadFaces(id) {
  const buggy=id==='gigi', brick=id==='malia';
  const count=buggy?10:11, radius=buggy?.5157:.5026;
  const faces=[];
  for (let i=0;i<count;i++) for (const side of [-1,1]) {
    const angle=2*Math.PI*(brick && side>0 ? i+.5 : i)/count;
    const sweep=buggy?.18:brick?0:.087;
    const inner=buggy?.097:brick?.079:.035, outer=buggy?.126:brick?.079:.047;
    const shoulder=buggy?.47:.425;
    const contour=[[sweep-inner,.046],[-outer,shoulder],[outer,shoulder],[sweep+inner,.046]];
    // At angle zero +Y cross +Z points out of the tread.
    if (side<0) contour.reverse();
    const row=r=>contour.map(([a,y])=>[r*Math.cos(angle+a),side*y,r*Math.sin(angle+a)]);
    const top=row(radius), foot=row(.49);
    faces.push(top);
    for (let j=0;j<4;j++) {
      const k=(j+1)%4;
      faces.push([foot[j],foot[k],top[k],top[j]]);
    }
  }
  return faces;
}

function wheelFaces(id) {
  const [count,root,waist,tip,sweep]=styles[id];
  const lip=[], spokes=[], ink=[];
  const point=(r,a,h)=>[r*Math.cos(a),-h,r*Math.sin(a)];
  function strip(faces,inner,outer) {
    for (let i=1;i<inner.length;i++) faces.push([inner[i-1],outer[i-1],outer[i],inner[i]]);
  }
  function ring(faces,steps,r,h,R,H) {
    for (let i=0;i<steps;i++) {
      const a=2*Math.PI*i/steps,b=2*Math.PI*(i+1)/steps;
      faces.push([point(r,a,h),point(R,a,H),point(R,b,H),point(r,b,h)]);
    }
  }
  // Turn only the visible bead. The recess around the cap catches light
  // independently of the hub, including Malia's larger brick button.
  ring(lip,44,.259,.545,.266,.567);
  ring(lip,44,.266,.567,.286,.581);
  ring(lip,44,.286,.581,.303,.569);
  ring(lip,44,.303,.569,.309,.533);
  if (id!=='malia') {
    ring(lip,24,.068,.568,.084,.584);
    ring(lip,24,.084,.584,.105,.561);
  }
  for (let i=0;i<count;i++) {
    const a=2*Math.PI*i/count-Math.PI/2;
    function row(r,turn,w,h) {
      const t=a+turn;
      return [point(r,t-w,.544),point(r,t-w,h),point(r,t,h+.013),point(r,t+w,h),point(r,t+w,.544)];
    }
    const middle=row(.17,sweep*.42,waist,.561);
    strip(spokes,row(id==='malia'?.116:.078,0,root,.559),middle);
    strip(spokes,middle,row(.274,sweep,tip,.553));
  }
  // Print on the crown of the rubber (peak .565), clear of the tread.
  for (let half=0;half<2;half++) {
    const start=(half-.5)*Math.PI;
    // The TM monogram reads clockwise when viewed from outside.
    function stroke(...points) {
      ink.push(points.map(([x,y])=>point(.393+y/1000,start-x/393,.569)));
    }
    stroke([-88,17],[-12,17],[-12,40],[-88,40]);
    stroke([-63,-40],[-37,-40],[-37,17],[-63,17]);
    for (const side of [-1,1]) {
      const x=43+side*34;
      stroke([x-11,-40],[x+11,-40],[x+11,40],[x-11,40]);
    }
    stroke([20,5],[43,-22],[43,11],[20,40]);
    stroke([43,-22],[66,5],[66,40],[43,11]);
    for (let i=0;i<10;i++) {
      const a=start+.76+i*.162, b=a+.162;
      ink.push([point(.381,a,.569),point(.407,a,.569),point(.407,b,.569),point(.381,b,.569)]);
    }
    for (const offset of [-.653,-.49,.306,.469]) {
      const a=start+offset;
      ink.push([point(.364,a,.566),point(.422,a+.07,.566),point(.422,a+.145,.566),point(.364,a+.075,.566)]);
    }
  }
  // Small enamel cap motifs. Points are in thousandths of a wheel diameter.
  const badge=(faces,...points)=>faces.push(points.map(([x,z])=>[x/1000,-.579,z/1000]));
  function disk(x,z,rx,rz,h,sides=12) {
    const shape=[];
    for (let i=0;i<sides;i++) {
      const a=i*2*Math.PI/sides;
      shape.push([x+rx*Math.cos(a),-h,z+rz*Math.sin(a)]);
    }
    ink.push(shape);
  }
  switch (id) {
    case 'rita':
      badge(ink,[1,-51],[31,-51],[4,-7],[-26,-7]);
      badge(ink,[-26,-7],[36,-7],[21,9],[-36,9]);
      badge(ink,[-6,9],[21,9],[-22,54]);
      break;
    case 'bob':
      disk(-.017,.012,.028,.028,.579);
      disk(.022,-.025,.017,.017,.579);
      disk(.031,.019,.011,.011,.579);
      break;
    case 'papi':
      badge(ink,[-36,-15],[36,-15],[36,35],[-36,35]);
      badge(ink,[-46,-15],[-44,-29],[-24,-41],[24,-41],[44,-29],[46,-15]);
      break;
    case 'gigi':
      ring(spokes,6,.022,.579,.047,.579);
      for (let i=0;i<10;i++) {
        const a=i*Math.PI/5;
        disk(.283*Math.cos(a),.283*Math.sin(a),.012,.012,.586,8);
      }
      break;
    case 'prune':
      for (const z of [-15,16]) {
        badge(ink,[-44,z+6],[0,z-22],[0,z],[-44,z+28]);
        badge(ink,[0,z-22],[44,z+6],[44,z+28],[0,z]);
      }
      break;
    case 'baron':
      badge(ink,[-36,11],[36,11],[34,32],[-34,32]);
      badge(ink,[-47,-30],[-23,11],[-36,11]);
      badge(ink,[-23,11],[0,-46],[23,11]);
      badge(ink,[23,11],[47,-30],[36,11]);
      break;
    case 'lola':
      for (let i=0;i<10;i++) {
        const a=i*Math.PI/5-Math.PI/2;
        lip.push([[0,-.579,0],point(i%2?.025:.056,a,.579),point(i%2?.056:.025,a+Math.PI/5,.579)]);
      }
      break;
    case 'malia':
      // Four toes around the mint button of the brick hub.
      for (const offset of [-.93,-.31,.31,.93]) {
        const [x,,z]=point(Math.abs(offset)>.5?.084:.095,offset-Math.PI/2,0);
        disk(x,z,.019,.022,.589);
      }
  }
  return [lip,spokes,ink,treadFaces(id)].map(geometry);
}

// The GLBs predating the turned wheels have no part names. Only replace the
// exact original set of four opaque inserts on all four wheels, before GPU
// upload. A future native export, or any partial set, is left intact.
export function installWheelArt(car,id) {
  if (!Object.hasOwn(styles,id)) return false;
  const wheels=[];
  car.traverse(node=>{if (node.name.startsWith('wheel-')) wheels.push(node);});
  if (wheels.length!==4) return false;
  const [count,,,,,color]=styles[id];
  const blocks=id==='gigi'?144:216;
  const mounts=[], transform=new T.Matrix4();
  for (const wheel of wheels) {
    const parts=[[],[],[],[]],side=Math.sign(wheel.position.z);
    wheel.traverse(node=>{
      if (!node.isMesh || node.isSkinnedMesh || node.isInstancedMesh || node.children.length ||
          node.animations.length || !node.material?.isMeshStandardMaterial || node.material.transparent) return;
      const triangles=node.geometry.index?.count/3;
      if (triangles===960 || triangles===count*12 || triangles===31 || triangles===blocks) {
        const bounds=new T.Box3().setFromBufferAttribute(node.geometry.attributes.position);
        // gltfpack can put a quantization transform on the mesh or its wrapper.
        for (let n=node;n!==wheel;n=n.parent) {
          // Inspect without touching a single transform until the entire
          // set is known, including when a parent owns a manual matrix.
          bounds.applyMatrix4(n.matrixAutoUpdate ? transform.compose(n.position,n.quaternion,n.scale) : n.matrix);
        }
        const y=side*(bounds.min.y+bounds.max.y)/2;
        if (triangles===960 && Math.abs(y-.55)<.001 && Math.abs(bounds.max.x-.308)<.001) parts[0].push(node);
        if (triangles===count*12 && Math.abs(y-.552)<.001) parts[1].push(node);
        if (triangles===31 && Math.abs(y-.505)<.001) parts[2].push(node);
        if (triangles===blocks && Math.abs(y)<.001 &&
            Math.abs(bounds.max.y-(id==='gigi'?.47:.425))<.001 &&
            node.material.color.getHex()===0x253247) parts[3].push(node);
      }
    });
    if (parts.some(group=>group.length!==1)) return false;
    mounts.push({wheel,side,parts:parts.flat()});
  }
  const inserts=wheelFaces(id);
  const ink=mounts[0].parts[2].material.clone();
  ink.color.setHex(color);
  for (const {wheel,side,parts} of mounts) {
    parts.forEach((part,i)=>{
      // The original quantization wrapper no longer moves anything once
      // this insert is mounted directly. Preserve authored pivots and siblings.
      const wrapper=part.parent;
      part.removeFromParent();
      if (wrapper!==wheel && wrapper.constructor===T.Object3D && !wrapper.children.length &&
          !wrapper.name && !wrapper.animations.length && !Object.keys(wrapper.userData).length) {
        wrapper.removeFromParent();
      }
      part.position.setScalar(0);
      part.scale.setScalar(1);
      // Turn the whole insert over, keeping the top up. All four wheels
      // can now instance the same geometry without reflected normals.
      if (i!==3 && side>0) part.quaternion.set(0,0,1,0);
      else part.quaternion.identity();
      part.updateMatrix();
      part.geometry=inserts[i];
      if (i===2) part.material=ink;
      part.name=['Turned bead','Forged spokes','Tyre ink','Moulded tyre tread'][i];
      wheel.add(part);
    });
  }
  return true;
}
