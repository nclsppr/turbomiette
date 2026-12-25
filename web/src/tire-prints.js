import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  InstancedBufferAttribute, InstancedInterleavedBuffer, InterleavedBufferAttribute,
  Mesh, MeshBasicNodeMaterial, SRGBColorSpace, StreamDrawUsage, Vector3 } from 'three/webgpu';
import { attribute, positionLocal, select, texture, uv, varying, vec2, vec3 } from 'three/tsl';
import { overviewSlope } from './race-camera.js';
import { uploadRange } from './particle-geometry.js';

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
  // Freeze the four corners at submission precision, but keep full time
  // precision across frames to avoid an early fade or premature expiry.
  const age=new Float64Array(limit), fade=new Float64Array(limit);
  const samples=new Float32Array(8*limit);
  return {samples,age,fade,next:0,count:0,remaining:0,x:0,z:0,heading:0,offset:0};
}

function place(a,k,x,z,c,s) {
  // A stamp never rotates again, even when repacked behind a new one.
  const f=.085*c, g=.085*s, r=.045*s, q=.045*c;
  a[k]=x-f-r; a[k+1]=z+g-q; a[k+2]=x+f-r; a[k+3]=z-g-q;
  a[k+4]=x-f+r; a[k+5]=z+g+q; a[k+6]=x+f+r; a[k+7]=z-g+q;
  return true;
}

// At the foot of the plank and root the bevel starts below the tread
// plane. The ice blends without writing depth. Trim the same two triangles
// against the exposed edge without changing the sampling distance.
function stamp(a,index,x,z,c,s,patch) {
  const k=index*8;
  if(!patch)return place(a,k,x,z,c,s);
  const {center,size,kind}=patch;
  const dx=x-center.x/100, dz=z+center.y/100;
  const ice=kind==='ice', radius=ice ? .46 : .5;
  const rx=size.x*radius/100, rz=size.y*radius/100;
  const gx=Math.abs(dx)-rx, gz=Math.abs(dz)-rz;
  if(gx>.1 || gz>.1)return place(a,k,x,z,c,s);
  let nx,nz,margin;
  if(ice) {
    const u=dx/rx, v=dz/rz, d=u**6+v**6;
    if(d<1)return false; // A long step can cut through a rounded corner.
    // Gradient of the sixth power, scaled to omit the common factor 6.
    // The tangent touches the radial point (u,v)/d^(1/6).
    nx=u**5/rx; nz=v**5/rz; margin=d-d**(5/6);
  } else {
    // Use a separating face of the rectangular wooden deck.
    margin=Math.max(gx,gz);
    if(margin<0)return false;
    nx=gx>=gz ? Math.sign(dx) : 0;
    nz=gx>=gz ? 0 : Math.sign(dz);
  }
  place(a,k,x,z,c,s);
  margin-=.000005; // Allow for final Float32 coordinates.
  const along=nx*(a[k+2]-a[k])+nz*(a[k+3]-a[k+1]);
  const across=nx*(a[k+4]-a[k])+nz*(a[k+5]-a[k+1]);
  // Slide along the more perpendicular pair of edges to keep the winding.
  const edge=Math.abs(along)>Math.abs(across) ? 2 : 4;
  const span=Math.max(Math.abs(along),Math.abs(across));
  for(let j=0;j<8;j+=2) {
    const i=k+j, gap=margin+nx*(a[i]-x)+nz*(a[i+1]-z);
    if(gap>=0)continue;
    const other=k+(j^edge), t=Math.min(1,-gap/span);
    a[i]+=(a[other]-a[i])*t;
    a[i+1]+=(a[other+1]-a[i+1])*t;
  }
  return true;
}

function roll(wheel,x,z,heading,c,s,dt,patch) {
  let added=0;
  const dx=x-wheel.x, dz=z-wheel.z;
  const length=wheel.remaining && (dx || dz) ? Math.hypot(dx,dz) : 0;
  if(!wheel.remaining || length>.9) {
    wheel.remaining=spacing;
  } else if(length>0) {
    let at=wheel.remaining;
    if(at<=length) {
      const turn=heading-wheel.heading;
      const angle=turn===0 ? 0 : Math.atan2(Math.sin(turn),Math.cos(turn));
      for(;at<=length;at+=spacing) {
        const t=at/length, i=wheel.next;
        if(turn!==0) {
          const a=wheel.heading+angle*t;
          c=Math.cos(a); s=Math.sin(a);
        }
        if(!stamp(wheel.samples,i,wheel.x+dx*t,wheel.z+dz*t,c,s,patch))continue;
        wheel.age[i]=(1-t)*dt;
        wheel.fade[i]=1;
        added++;
        wheel.next=(i+1)%wheel.age.length;
      }
    }
    wheel.remaining=at-length;
  }
  wheel.x=x; wheel.z=z; wheel.heading=heading;
  return added;
}

// Stamps only appear in the orthographic view. Move them toward the
// eye to clear the ink at .032 without shifting their projected corners.
export const printOffset=new Vector3(0,.030,.030*overviewSlope);

// Keep the original depth where the edge of a stamp can touch the
// blanket, ice or wood. Opaque surfaces also clip the tread by depth.
// All outdoor patches are axis-aligned. Allow for the half-diagonal
// (.097), quantization of the mesh and the embroidered hem.
function printLift(samples,slot,patches) {
  const k=slot*8;
  const x=(samples[k]+samples[k+6])*50, y=-(samples[k+1]+samples[k+7])*50;
  for (const {center,size} of patches) {
    if (Math.abs(x-center.x)<=size.x/2+12 && Math.abs(y-center.y)<=size.y/2+12) return 0;
  }
  return 255;
}

export function makeTirePrints(scene,state,patches) {
  const terrain=ground[state.track];
  if(!terrain)return null;
  const [surface,life,deep,rim]=terrain;
  patches??=[];
  const patch=patches.find(p=>p.kind==='ice' || p.kind==='wood');
  const patterns=[pattern(state.racers[0])];
  if(state.duel && pattern(state.racers[1])!==patterns[0])patterns.push(pattern(state.racers[1]));
  const split=patterns.length===2;
  const wheels=Array.from({length:state.duel?4:2},()=>wheelTrail(state.duel?12:24));
  // The same two triangles serve all tires. Keep all four corners in
  // Float32 to preserve the exact contact patch even far from the origin.
  // The constant height, white tint and base UVs need no per-mark upload.
  const geometry=new BufferGeometry(), width=split?.5:1;
  geometry.setIndex([0,3,1,1,3,2]);
  geometry.setAttribute('position',new BufferAttribute(new Float32Array([
    0,.004,0, 1,.004,0, 1,.004,1, 0,.004,1
  ]),3));
  geometry.setAttribute('uv',new BufferAttribute(new Float32Array([0,0,width,0,width,1,0,1]),2));
  const corners=new InstancedInterleavedBuffer(new Float32Array(capacity*8),8).setUsage(StreamDrawUsage);
  const style=new InstancedBufferAttribute(new Uint8Array(capacity*4).fill(255),4,true).setUsage(StreamDrawUsage);
  const positions={start:0,count:0}, colors={start:0,count:0};
  const near=new InterleavedBufferAttribute(corners,4,0), far=new InterleavedBufferAttribute(corners,4,4);
  geometry.setAttribute('treadNear',near);
  geometry.setAttribute('treadFar',far);
  geometry.setAttribute('treadStyle',style);
  const material=new MeshBasicNodeMaterial({
    map:tread(deep,rim,patterns),transparent:true,depthWrite:false,toneMapped:false
  });
  const edge=select(positionLocal.z.greaterThan(0),attribute('treadFar','vec4'),attribute('treadNear','vec4'));
  const point=select(positionLocal.x.greaterThan(0),edge.zw,edge.xy);
  // The second byte was unused. Keep tile, lift and opacity in one upload.
  const tint=attribute('treadStyle','vec4');
  material.positionNode=vec3(point.x,positionLocal.y,point.y).add(vec3(printOffset).mul(tint.y));
  if(split) {
    // Shift before interpolation, as with two full sets of vertex UVs.
    const tileUV=varying(uv().add(vec2(tint.x.mul(.5),0)));
    material.colorNode=texture(material.map,tileUV);
  }
  material.opacityNode=tint.w;
  const mesh=new Mesh(geometry,material);
  mesh.count=0;
  mesh.name='Tire prints';
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  mesh.renderOrder=-1;
  mesh.visible=false;
  scene.add(mesh);

  let round=state.round, lastLow=false;
  return (state,frameDt,hide,low,dt=frameDt)=>{
    // Coasting cars leave no new marks. Let the existing ones fade
    // on the same clock as the wheels until the results take over.
    const coasting=state.phase==='finishing';
    if(hide || round!==state.round || (!coasting && state.phase!=='racing')) {
      round=state.round;
      for(const wheel of wheels)wheel.count=wheel.remaining=0;
      mesh.count=0;
      mesh.visible=false;
      return;
    }
    if(state.paused || !(frameDt>0) || !Number.isFinite(frameDt))return;
    // Even a repeated pose must respect a newly lowered draw budget.
    if(dt===0 && (!low || lastLow))return;
    lastLow=low;
    let marks=0, firstPos=capacity, endPos=0, firstColor=capacity, endColor=0;
    // Both tires use the axle's orientation, including on a straight with
    // several new stamps. Contact, spacing and cornering stay independent.
    let heading,c,s;
    for(let i=0;i<wheels.length;i++) {
      const wheel=wheels[i], {age,fade,samples}=wheel, p=state.racers[i>>1];
      const limit=low?age.length/2:age.length;
      const right=i%2===1;
      let added=0;
      // Detect a rendering stall before rounding to whole physics steps.
      if(coasting || frameDt>.15 || p.playerIndex==null || p.finished || p.falling || p.eliminated ||
          p.jumpHeight>=.02 || p.rescueLift>0 || (right?p.rearRightSurface:p.rearLeftSurface)!==surface) {
        wheel.remaining=0;
      } else {
        if(heading!==p.heading) {
          heading=p.heading;
          c=Math.cos(heading); s=Math.sin(heading);
        }
        const side=right ? .148 : -.148;
        added=roll(wheel,p.x/100-.155*c+side*s,-p.y/100+.155*s+side*c,heading,c,s,dt,patch);
      }
      // If earlier wheels retired as many prints as this wheel added,
      // the older marks are still in their exact slots in the upload buffer.
      wheel.count=Math.min(wheel.count+added,limit);
      const changed=wheel.offset===marks+added ? added : wheel.count;
      wheel.offset=marks;
      // A gap resets spacing, not the fade. Old prints must not darken
      // when the tire touches down again or the trail budget grows.
      const fraction=(wheel.remaining || spacing)/spacing;
      const tile=split && i<2 ? 0 : 255;
      // Walk newest to oldest once. New marks already include the
      // fraction of this step since contact. An expired mark ends the trail.
      let slot=wheel.next;
      for(let j=1;j<=wheel.count;j++) {
        if(!slot)slot=age.length;
        slot--;
        if(j>added) {
          age[slot]+=dt;
          if(age[slot]>=life){wheel.count=j-1;break;}
        }
        if(j<=changed) {
          const a=corners.array, k=marks*8, m=slot*8;
          a[k]=samples[m]; a[k+1]=samples[m+1]; a[k+2]=samples[m+2]; a[k+3]=samples[m+3];
          a[k+4]=samples[m+4]; a[k+5]=samples[m+5]; a[k+6]=samples[m+6]; a[k+7]=samples[m+7];
        }
        // The wraparound fade can only decrease in the last four slots.
        if(j>limit-4) fade[slot]=Math.min(fade[slot],(limit-j+fraction)/4);
        const opacity=(1-(age[slot]/life)**2)*fade[slot];
        // Quantize to half steps, then round the odd halves up. For
        // nonnegative opacity this matches Math.round(opacity*255),
        // even immediately below a half-step boundary.
        const alpha=(Math.floor(opacity*510)+1)>>1, k=marks*4;
        const lift=j<=changed ? printLift(samples,slot,patches) : style.array[k+1];
        if(style.array[k+3]!==alpha || style.array[k]!==tile || style.array[k+1]!==lift) {
          style.array[k]=tile;
          style.array[k+1]=lift;
          style.array[k+3]=alpha;
          if(!endColor)firstColor=marks;
          endColor=marks+1;
        }
        marks++;
      }
      if(changed && wheel.count) {
        if(!endPos)firstPos=wheel.offset;
        endPos=Math.min(marks,wheel.offset+changed);
      }
    }
    mesh.visible=marks>0;
    uploadRange(corners,positions,firstPos,endPos);
    uploadRange(style,colors,firstColor,endColor);
    mesh.count=marks;
  };
}
