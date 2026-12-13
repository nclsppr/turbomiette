// One continuous material per room. All distances below are metres from
// the south-west corner in racing coordinates (after the garage rotation).
import {readFileSync} from 'node:fs';
import {hash, noise, smooth, mix} from './material-noise.mjs';

const tau=2*Math.PI;
const workshop=JSON.parse(readFileSync(new URL('placements.json',import.meta.url)))['garage-workshop'];

export function roomFloor(name) {
  const wood=name==='parquet';
  // The bedroom plinth extends two centimetres beyond each wall.
  const width=wood?1536:1440, height=wood?1714:1744;
  const dx=(wood?3.44:3.8)/width, dy=(wood?3.84:4.6)/height;
  const albedo=new Uint8ClampedArray(3*width*height);
  const relief=new Float32Array(width*height), rough=new Uint8ClampedArray(width*height);
  for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
    const x=(i+.5)*dx, y=(height-j-.5)*dy, k=j*width+i;
    if(wood) oak(k,x-.02,y-.02);
    else resin(k,x,y);
  }
  if(!wood) workshopWear();
  return {albedo,relief,rough,width,height,dx,dy};

  function oak(k,x,y) {
    // Follow the 14 cm strips and staggered end joints in BedroomArt.
    const index=Math.floor((x-.05)/.14), u=x-(index*.14+.05);
    const end=.1375+((index%3+3)%3)*.25, row=Math.floor(y-end);
    const v=y-end-row;
    const seed=hash(index,row)*107, tint=hash(row+8,index)*2-1;
    const seam=Math.min(u,.14-u,v,1-v);
    const bevel=smooth(.006,0,seam);
    const lip=smooth(.004,0,Math.min(.14-u,1-v));
    // Saw through tapered growth rings. Bend the fibres around an occasional
    // knot and stagger the cut, colour and pore spacing on every board.
    const knotX=.022+.096*hash(row,index+41), knotY=.14+.72*hash(index+48,row);
    const r=Math.hypot(u-knotX,(v-knotY)*.48);
    const hasKnot=hash(index-9,row+73)>.54;
    const bend=hasKnot?Math.exp(-r*r*590):0;
    const grain=u+.004*noise(seed+u*12,v*3)+.003*Math.sin(seed+v*5)-(u-knotX)*bend*.83;
    const axial=v+.14*noise(seed+3,v*1.8);
    const centre=.21*hash(index+14,row)-.035;
    const ring=Math.hypot(grain-centre,.045+axial*.033);
    const phase=tau*(ring*(91+seed*.29)+noise(seed+grain*37,v*4)*.19);
    const late=Math.max(0,Math.sin(phase))**4;
    const fibre=noise(seed+grain*278,v*11);
    const pores=noise(seed+grain*456,v*36);
    const knot=hasKnot?smooth(.016,.003,r+.002*fibre):0;
    const patina=9*noise(seed+grain*9,axial*2)+4*noise(seed+grain*57,v*4);
    const shade=patina-11*late+6*fibre+4*pores-37*knot-55*bevel+23*lip;
    albedo[3*k]=216+8*tint+shade*.78;
    albedo[3*k+1]=165+14*tint+shade;
    albedo[3*k+2]=110+17*tint+shade;
    relief[k]=-.00075*bevel-.000095*late+.00008*fibre-.00010*knot;
    rough[k]=147+14*late+10*fibre+37*bevel+13*tint;
  }

  function resin(k,x,y) {
    // The authored garage faces south. Keep the two expansion joints
    // in each direction aligned with the narrow blue inlays in GarageArt.
    const ix=Math.floor((3.8-x)/1.27), iy=Math.floor((4.6-y)/1.53);
    const seam=Math.min(Math.abs(x-1.26),Math.abs(x-2.53),Math.abs(y-1.54),Math.abs(y-3.07));
    const soft=smooth(.024,.002,seam), edge=smooth(.006,.001,seam);
    const stain=noise(2*x,2*y)*.62+noise(5*x,5*y)*.38;
    const grit=noise(110*x,110*y), pores=noise(33*x,33*y);
    const tooth=hash(k,90)-.5;
    const pigment=(hash(ix+4,iy)*2-1)*4;
    const mottling=14*stain+7*noise(14*x,14*y)+4*pores+6*grit+10*tooth;
    const value=mottling+pigment-14*soft-22*edge+13*smooth(.005,0,Math.abs(seam-.007));
    albedo[3*k]=78+value+4*stain;
    albedo[3*k+1]=113+value;
    albedo[3*k+2]=137+value*.93;
    relief[k]=.00018*grit+.00011*pores+.00012*tooth-.00083*edge;
    rough[k]=181+20*grit+13*stain+24*soft+8*pigment*.25;
  }

  function workshopWear() {
    let ticket=0;
    const random=()=>hash(++ticket,2447);
    // A rotated oval in physical space. Paint and wear affect the satin
    // finish as well as the colour, without adding any meshes or decals.
    function dab(x,y,w,h,angle,colour,opacity,rise,matte) {
      const c=Math.cos(angle),s=Math.sin(angle);
      const rx=Math.abs(c*w)+Math.abs(s*h),ry=Math.abs(s*w)+Math.abs(c*h);
      const x0=Math.max(0,Math.floor((x-rx)/dx)),x1=Math.min(width,Math.ceil((x+rx)/dx));
      const y0=Math.max(0,Math.floor((y-ry)/dy)),y1=Math.min(height,Math.ceil((y+ry)/dy));
      for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
        const a=(i+.5)*dx-x,b=(j+.5)*dy-y;
        const d=((a*c+b*s)/w)**2+((b*c-a*s)/h)**2;
        if(d>1)continue;
        const k=(height-1-j)*width+i,t=smooth(1,.38,d)*opacity;
        for(let q=0;q<3;q++)albedo[3*k+q]=mix(albedo[3*k+q],colour[q],t);
        relief[k]+=rise*t;
        rough[k]=mix(rough[k],matte,t);
      }
    }

    const chips=[[199,224,225],[20,48,79],[152,195,212],[239,201,128],[53,106,144]];
    for(let n=0;n<30500;n++){
      const size=.002+random()**3*.006;
      dab(3.8*random(),4.6*random(),size,size*(.34+.44*random()),random()*tau,
        chips[Math.floor(random()*chips.length)],.17+.49*random(),.00024,156);
    }
    for(let n=0;n<530;n++){
      const x=3.8*random(),y=4.6*random(),angle=random()*tau;
      const bright=random()<.69;
      dab(x,y,.008+random()**3*.10,.001+random()*.0023,angle,
        bright?chips[0]:chips[1],.09+random()*.21,-.00047,212);
    }
    for(const item of workshop) {
      const x=item.x/800,y=item.y/800,r=item.width/1600;
      if(item.kind==='paintCan') {
        // Match the amber and blue drips modelled on the tins.
        const colour=item.id==='paint-tin'?[255,177,54]:[65,172,240];
        for(let i=0;i<26;i++){
          const a=random()*tau,d=r+.011+random()**2*.21,size=.003+random()**3*.014;
          dab(x+d*Math.cos(a),y+d*Math.sin(a),size*1.24,size,a,colour,.92,.00075,108);
        }
      }
      if(item.id==='spare-tire') {
        // Faint partial tread prints near the spare, away from the hints.
        for(const [offset,angle] of [[0,.18],[-.24,2.95]]){
          for(let i=0;i<32;i++) {
            const t=angle+i*.024;
            for(const d of [r-.021,r+.004]) {
              dab(x+offset+Math.cos(t)*d,y+.095+Math.sin(t)*d,.013,.004,t+.33,
                chips[1],.1+random()*.21,-.0001,215);
            }
          }
        }
      }
    }
  }
}
