import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, SRGBColorSpace, StreamDrawUsage } from 'three/webgpu';

// The soft outline, tread blocks and pale ridges share a single mipmapped
// 64 x 32 texture. Only a duel with two different moulds needs two tiles.
const ground = {
  'christmas-garden': ['snow',1.65,0x415884,0xf2fbff],
  'sandbox-square': ['sand',1.25,0x85401c,0xffe2a1],
  'forest-picnic': ['earth',1.05,0x402318,0xe5bd81]
};
const spacing=.20, capacity=48;
function pattern(racer) {
  const id=racer.driverID??racer.id;
  return id==='malia' || id==='gigi' ? id : 'road';
}
function tread(deep,rim,patterns) {
  const pixels=new Uint8Array(64*32*4);
  const clamp=v=>Math.max(0,Math.min(1,v));
  const width=64/patterns.length;
  for(let j=0;j<32;j++) for(let i=0;i<64;i++) {
    const x=(i%width+.5)*2/width-1, y=(j+.5)/16-1, d=Math.abs(y);
    const edge=clamp((1-Math.abs(x)-.14*d*d)*9)*clamp((1-d)*8);
    const profile=patterns[Math.floor(i/width)];
    // At ground contact increasing wheel angle runs towards the rear.
    // Express the sweep in fractions of a pitch (10 buggy or 11 road
    // blocks per turn). Widen slightly for the compressed material.
    const across=clamp((d-.08)/.66);
    const offset=profile==='malia' ? (y>0?.25:-.25) : (1-across)*(profile==='gigi'?.286:.152);
    const half=profile==='malia' ? .19 : profile==='gigi' ? .21+.05*across : .11+.02*across;
    const groove=Math.abs((x+2+offset)%1-.5);
    const block=clamp((half-groove)*14+.5)*clamp((d-.06)*10);
    const shoulder=d>.74;
    const alpha=shoulder ? .54 : .44+.44*block;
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
  const samples=Array.from({length:limit},()=>({age:0,fade:1,x:0,z:0,c:0,s:0}));
  return {samples,next:0,count:0,remaining:0,x:0,z:0,heading:0,offset:0};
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
        mark.fade=1;
        wheel.next=(wheel.next+1)%wheel.samples.length;
        if(wheel.count<wheel.samples.length)wheel.count++;
      }
    }
    wheel.remaining=at-length;
  }
  wheel.x=x; wheel.z=z; wheel.heading=heading;
}

// One upload per changed attribute at most. Preserve edits if the renderer
// skipped a frame, reusing the range after the backend clears its list.
function upload(attribute,range,first,end) {
  if(first>=end)return;
  const stride=4*attribute.itemSize;
  let start=first*stride, stop=end*stride;
  if(attribute.updateRanges.length) {
    start=Math.min(start,range.start);
    stop=Math.max(stop,range.start+range.count);
  }
  range.start=start;
  range.count=stop-start;
  attribute.updateRanges[0]=range;
  attribute.needsUpdate=true;
}

export function makeTirePrints(scene,state) {
  const terrain=ground[state.track];
  if(!terrain)return null;
  const [surface,life,deep,rim]=terrain;
  const patterns=[pattern(state.racers[0])];
  if(state.duel && pattern(state.racers[1])!==patterns[0])patterns.push(pattern(state.racers[1]));
  const split=patterns.length===2;
  const wheels=Array.from({length:state.duel?4:2},()=>wheelTrail(state.duel?12:24));
  const geometry=new BufferGeometry(), indices=[], uv=[];
  const xyz=new BufferAttribute(new Float32Array(capacity*12),3).setUsage(StreamDrawUsage);
  const rgba=new BufferAttribute(new Uint8Array(capacity*16).fill(255),4,true).setUsage(StreamDrawUsage);
  const positions={start:0,count:0}, colors={start:0,count:0}, tiles={start:0,count:0};
  // Initially all slots point to the last player. The split follows the
  // first player's live marks, even when just one rear tyre hits ice.
  let boundary=0;
  const u=split?.5:0;
  for(let i=0;i<capacity*4;i+=4) {
    indices.push(i,i+3,i+1,i+1,i+3,i+2);
    uv.push(u,0,1,0,1,1,u,1);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',xyz);
  geometry.setAttribute('color',rgba);
  const coords=new BufferAttribute(new Float32Array(uv),2);
  if(split)coords.setUsage(StreamDrawUsage);
  geometry.setAttribute('uv',coords);
  const mesh=new Mesh(geometry,new MeshBasicMaterial({
    map:tread(deep,rim,patterns),vertexColors:true,transparent:true,depthWrite:false,toneMapped:false
  }));
  mesh.name='Tire prints';
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  mesh.renderOrder=-1;
  mesh.visible=false;
  scene.add(mesh);

  function place(mark,index) {
    // The opaque ribbon, cards and gate stripes stay above the marks.
    const {x,z,c,s}=mark, f=.085*c, g=.085*s, r=.045*s, q=.045*c;
    xyz.setXYZ(index,x-f-r,.004,z+g-q);
    xyz.setXYZ(index+1,x+f-r,.004,z-g-q);
    xyz.setXYZ(index+2,x+f+r,.004,z-g+q);
    xyz.setXYZ(index+3,x-f+r,.004,z+g+q);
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
    let marks=0, firstPos=capacity, endPos=0, firstColor=capacity, endColor=0;
    for(let i=0;i<wheels.length;i++) {
      const wheel=wheels[i], pool=wheel.samples, p=state.racers[i>>1];
      const limit=low?pool.length/2:pool.length;
      wheel.count=Math.min(wheel.count,limit);
      for(let j=1;j<=wheel.count;j++) {
        const mark=pool[(wheel.next+pool.length-j)%pool.length];
        mark.age+=dt;
        if(mark.age>=life){wheel.count=j-1;break;}
      }
      const right=i%2===1, previous=wheel.next;
      if(dt>.15 || p.playerIndex==null || p.finished || p.falling || p.eliminated ||
          p.jumpHeight>=.02 || p.rescueLift>0 || (right?p.rearRightSurface:p.rearLeftSurface)!==surface) {
        wheel.remaining=0;
      } else {
        const c=Math.cos(p.heading),s=Math.sin(p.heading),side=right ? .148 : -.148;
        roll(wheel,p.x/100-.155*c+side*s,-p.y/100+.155*s+side*c,p.heading,dt);
      }
      // Marks stay on the ground. Only repack positions if a new mark
      // arrived or a preceding wheel's trail changed length.
      wheel.count=Math.min(wheel.count,limit);
      const moved=previous!==wheel.next || wheel.offset!==marks;
      wheel.offset=marks;
      if(moved && wheel.count) {
        firstPos=Math.min(firstPos,marks);
        endPos=marks+wheel.count;
      }
      // A gap resets spacing, not the fade. Old prints must not darken
      // when the tire touches down again or the trail budget grows.
      const fraction=(wheel.remaining || spacing)/spacing;
      for(let j=1;j<=wheel.count;j++) {
        const mark=pool[(wheel.next+pool.length-j)%pool.length];
        if(moved)place(mark,4*marks);
        // Ease out the oldest prints before wrapping, even in a fast duel.
        mark.fade=Math.min(mark.fade,(limit-j+fraction)/4);
        const opacity=(1-(mark.age/life)**2)*mark.fade;
        const alpha=Math.round(opacity*255), k=marks*16+3;
        if(rgba.array[k]!==alpha) {
          for(let a=k;a<k+16;a+=4)rgba.array[a]=alpha;
          firstColor=Math.min(firstColor,marks);
          endColor=marks+1;
        }
        marks++;
      }
    }
    if(split) {
      const next=wheels[0].count+wheels[1].count;
      const start=Math.min(next,boundary), end=Math.max(next,boundary);
      const u=next>boundary?0:.5;
      for(let i=4*start;i<4*end;i+=4) {
        coords.setX(i,u);coords.setX(i+1,u+.5);coords.setX(i+2,u+.5);coords.setX(i+3,u);
      }
      upload(coords,tiles,start,end);
      boundary=next;
    }
    mesh.visible=marks>0;
    upload(xyz,positions,firstPos,endPos);
    upload(rgba,colors,firstColor,endColor);
    geometry.setDrawRange(0,marks*6);
  };
}
