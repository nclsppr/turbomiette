import { BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three/webgpu';
import enamel from '../../Sources/TurboMiette/GaragePlinth.json' with {type:'json'};

// Same even-odd stencil as the pennant, including holes like Pampy's paw.
// Each texel on the vertical rim spans about 1.74 mm across and 1.17 mm up.
function insideMark(paths,x,y) {
  let inside=false;
  for(const path of paths) {
    for(let i=0,j=path.length-2;i<path.length;j=i,i+=2) {
      const ay=path[j+1], by=path[i+1];
      if((ay>y)!==(by>y) && x<path[j]+(path[i]-path[j])*(y-ay)/(by-ay)) inside=!inside;
    }
  }
  return inside;
}

// One 30° panel, including its two rows of checks. Interpolate the paint
// stops in sRGB like the Apple garage. Row zero is the centre of the deck.
function finish(kit,team) {
  const accent=kit==='raid'?0xfff0cf:kit==='sprint'?0x48eedc:0xffd06b;
  const stripe=team?parseInt(team.accent,16):accent;
  const foil=team?parseInt(team.foil,16):accent;
  const bands=enamel.bands.map(([row,ink])=>[row,ink==='accent'?accent:parseInt(ink,16)]);
  const pixels=new Uint8Array(128*128*4);
  let stop=1;
  for(let y=0;y<128;y++) {
    if(y>bands[stop][0])stop++;
    const [start,a]=bands[stop-1],[end,b]=bands[stop];
    const t=(y-start)/(end-start);
    // A soft wash across the deck, fading before the kit's first pinstripe.
    const tint=team && y<=31 ? .2*Math.min(1,(31-y)/3) : 0;
    function channel(shift) {
      const from=(a>>shift)&255, to=(b>>shift)&255;
      const base=from+(to-from)*t;
      return Math.round(base+(((stripe>>shift)&255)-base)*tint);
    }
    const base=channel(16)<<16|channel(8)<<8|channel(0);
    for(let x=0;x<128;x++) {
      let color=base;
      if(y>=41 && y<63) {
        const check=(Math.floor(x*10/128)+(y<52?0:1))%2;
        color=check?0xc0cfeb:0x1a254d;
      }
      // Stamp the badge between the speed stripes, or keep the stock star.
      const dx=Math.abs(x-63.5),dy=Math.abs(y-104.5);
      if(team) {
        if(dx<9 && dy<12 && insideMark(team.mark,46+(x-63.5)*2.4,35.5+(y-104.5)*1.6))color=foil;
      } else if(Math.sqrt(dx/7)+Math.sqrt(dy/10)<1.12)color=accent;
      if(dx>=11 && dx<48 && (y===102 || y===103 || (y===107 && dx<33)))color=stripe;
      const i=4*((127-y)*128+x);
      pixels[i]=color>>16; pixels[i+1]=color>>8; pixels[i+2]=color; pixels[i+3]=255;
    }
  }
  const map=new DataTexture(pixels,128,128);
  map.colorSpace=SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

// Turn the profile (radius and height in mm, paint row) in one piece.
// Split the normal at each bevel and the UVs at the join of each panel.
// The centre of the first badge faces the orthographic camera.
export function makeGaragePlinth(kit,team) {
  const positions=[],normals=[],uv=[],indices=[];
  const {profile}=enamel;
  const start=Math.atan2(.96,1.08)-Math.PI/12;
  for(let band=1;band<profile.length;band++) {
    const inside=profile[band-1], outside=profile[band];
    const rise=outside[1]-inside[1], run=outside[0]-inside[0];
    const length=Math.hypot(rise,run);
    for(let panel=0;panel<12;panel++) {
      for(let i=0;i<=8;i++) {
        const a=start+2*Math.PI*((panel*8+i)%96)/96;
        const x=Math.sin(a), z=Math.cos(a);
        const p=positions.length/3;
        for(const [radius,y,row] of [inside,outside]) {
          positions.push(x*radius*.001,y*.001,z*radius*.001);
          normals.push(-x*rise/length,run/length,-z*rise/length);
          uv.push(i/8,1-(row+.5)/128);
        }
        if(i<8) {
          if(inside[0])indices.push(p,p+1,p+2);
          indices.push(p+2,p+1,p+3);
        }
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const mesh=new Mesh(geometry,new MeshStandardMaterial({map:finish(kit,team),roughness:.32,metalness:.36}));
  mesh.receiveShadow=true;
  return mesh;
}
