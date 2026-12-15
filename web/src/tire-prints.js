import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, SRGBColorSpace, StreamDrawUsage } from 'three/webgpu';

// A moulded tread leaves dark chevrons in the hollow and two pale ridges.
// The soft outline and the grooves share a single mipmapped 64 x 32 print.
const ground = {
  'christmas-garden': ['snow',1.65,0x415884,0xf2fbff],
  'sandbox-square': ['sand',1.25,0x85401c,0xffe2a1],
  'forest-picnic': ['earth',1.05,0x402318,0xe5bd81]
};
const spacing=.20, capacity=48;
function tread(deep,rim) {
  const pixels=new Uint8Array(64*32*4);
  const clamp=v=>Math.max(0,Math.min(1,v));
  for(let j=0;j<32;j++) for(let i=0;i<64;i++) {
    const x=(i+.5)/32-1, d=Math.abs((j+.5)/16-1);
    const edge=clamp((1-Math.abs(x)-.14*d*d)*9)*clamp((1-d)*8);
    const groove=Math.abs((x+2+.32*d)%1-.5);
    const shoulder=d>.74;
    const alpha=shoulder ? .54 : .49+.33*clamp((.23-groove)*9);
    const rgb=shoulder?rim:deep, k=4*(j*64+i);
    pixels[k]=rgb>>16; pixels[k+1]=rgb>>8; pixels[k+2]=rgb;
    pixels[k+3]=Math.round(255*edge*alpha);
  }
  const map=new DataTexture(pixels,64,32);
  map.colorSpace=SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}

// Each tire owns its portion of the ring. Sample by distance so low frame
// rates, a drift and the inside wheel of a bend never leave the same stamp
// over and over. A break in contact always starts a new series.
function wheelTrail(limit) {
  const samples=Array.from({length:limit},()=>({age:0,x:0,z:0,c:0,s:0}));
  return {samples,next:0,count:0,remaining:0,x:0,z:0,heading:0};
}
function roll(wheel,x,z,heading,dt) {
  const dx=x-wheel.x, dz=z-wheel.z, length=Math.hypot(dx,dz);
  if(!wheel.remaining || length>.9) {
    wheel.remaining=spacing;
  } else if(length>0) {
    let at=wheel.remaining;
    if(at<=length) {
      const turn=heading-wheel.heading;
      const angle=Math.atan2(Math.sin(turn),Math.cos(turn));
      for(;at<=length;at+=spacing) {
        const t=at/length, a=wheel.heading+angle*t;
        const mark=wheel.samples[wheel.next];
        mark.x=wheel.x+dx*t; mark.z=wheel.z+dz*t;
        mark.c=Math.cos(a); mark.s=Math.sin(a);
        mark.age=(1-t)*dt;
        wheel.next=(wheel.next+1)%wheel.samples.length;
        if(wheel.count<wheel.samples.length)wheel.count++;
      }
    }
    wheel.remaining=at-length;
  }
  wheel.x=x; wheel.z=z; wheel.heading=heading;
}

export function makeTirePrints(scene,state) {
  const terrain=ground[state.track];
  if(!terrain)return null;
  const [surface,life,deep,rim]=terrain;
  const wheels=Array.from({length:state.duel?4:2},()=>wheelTrail(state.duel?12:24));
  const geometry=new BufferGeometry(), indices=[], uv=[];
  const xyz=new BufferAttribute(new Float32Array(capacity*12),3).setUsage(StreamDrawUsage);
  const rgba=new BufferAttribute(new Uint8Array(capacity*16).fill(255),4,true).setUsage(StreamDrawUsage);
  for(let i=0;i<capacity*4;i+=4) {
    indices.push(i,i+3,i+1,i+1,i+3,i+2);
    uv.push(0,0,1,0,1,1,0,1);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',xyz);
  geometry.setAttribute('color',rgba);
  geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
  const mesh=new Mesh(geometry,new MeshBasicMaterial({
    map:tread(deep,rim),vertexColors:true,transparent:true,depthWrite:false,toneMapped:false
  }));
  mesh.name='Tire prints';
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  mesh.renderOrder=-1;
  mesh.visible=false;
  scene.add(mesh);

  function draw(mark,index,tail) {
    // The opaque ribbon, cards and gate stripes stay above the marks.
    const {x,z,c,s,age}=mark, f=.085*c, g=.085*s, r=.045*s, q=.045*c;
    xyz.setXYZ(index,x-f-r,.004,z+g-q);
    xyz.setXYZ(index+1,x+f-r,.004,z-g-q);
    xyz.setXYZ(index+2,x+f+r,.004,z-g+q);
    xyz.setXYZ(index+3,x-f+r,.004,z+g+q);
    const opacity=(1-(age/life)**2)*Math.min(1,tail/4);
    for(let j=0;j<4;j++)rgba.setW(index+j,opacity);
  }
  let round=state.round;
  return (state,dt,hide,low)=>{
    if(hide || round!==state.round || state.phase!=='racing') {
      round=state.round;
      for(const wheel of wheels)wheel.count=wheel.remaining=0;
      geometry.setDrawRange(0,0);
      mesh.visible=false;
      return;
    }
    if(state.paused || !(dt>0) || !Number.isFinite(dt))return;
    let marks=0;
    for(let i=0;i<wheels.length;i++) {
      const wheel=wheels[i], pool=wheel.samples, p=state.racers[i>>1];
      const limit=low?pool.length/2:pool.length;
      wheel.count=Math.min(wheel.count,limit);
      for(let j=1;j<=wheel.count;j++) {
        const mark=pool[(wheel.next+pool.length-j)%pool.length];
        mark.age+=dt;
        if(mark.age>=life){wheel.count=j-1;break;}
      }
      const right=i%2===1;
      if(dt>.15 || p.playerIndex==null || p.finished || p.falling || p.eliminated ||
          p.jumpHeight>=.02 || p.rescueLift>0 || (right?p.rearRightSurface:p.rearLeftSurface)!==surface) {
        wheel.remaining=0;
      } else {
        const c=Math.cos(p.heading),s=Math.sin(p.heading),side=right ? .148 : -.148;
        roll(wheel,p.x/100-.155*c+side*s,-p.y/100+.155*s+side*c,p.heading,dt);
      }
      // Ease out the oldest prints before wrapping, even in a fast duel.
      wheel.count=Math.min(wheel.count,limit);
      for(let j=1;j<=wheel.count;j++) {
        const tail=limit-j+wheel.remaining/spacing;
        draw(pool[(wheel.next+pool.length-j)%pool.length],4*marks++,tail);
      }
    }
    mesh.visible=marks>0;
    if(marks)xyz.needsUpdate=rgba.needsUpdate=true;
    geometry.setDrawRange(0,marks*6);
  };
}
