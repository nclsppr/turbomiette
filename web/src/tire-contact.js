import { DataTexture, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three/webgpu';

// Same four tire patches and soft underbody as StudioLighting.contactMaterial.
// Sample at texel centres in model space. The wheel hubs are identical on all
// eight cars, including when the optional Studio body is unavailable.
export function makeTireContact(template) {
  if (template) return new Mesh(template.geometry,template.material.clone());
  const size=64, pixels=new Uint8Array(size*size*4);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u=Math.abs((x+.5)*2/size-1), v=Math.abs((y+.5)*2/size-1);
    const dx=(u*.36-.155)/.105, dz=(v*.26-.148)/.08;
    const wheel=Math.max(0,1-dx*dx-dz*dz), body=Math.max(0,1-u*u-v*v);
    const i=4*(y*size+x);
    pixels.fill(255,i,i+3);
    pixels[i+3]=Math.round(118*body*body+126*wheel*wheel);
  }
  const map=new DataTexture(pixels,size,size);
  map.minFilter=map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return new Mesh(new PlaneGeometry(.72,.52),
    new MeshBasicMaterial({color:'#231950',map,transparent:true,depthWrite:false}));
}

// Top of the two woven layers, including the same small clearance used
// by StudioLighting. Both the contact shadow and loose fibres follow it.
export function rugContactLift(x,north) {
  const rug=1-((x-14.1)/6)**2-((north-9)/4.8)**2;
  return rug>0 ? .025+.029*Math.sqrt(rug) : 0;
}

// The two 1.30 m rainbow ramps in UnicornBedroomLayout, in scene units.
// Each falls four units over 10.4. Only the 1.44-wide deck supports chips.
export function bedroomRampHeight(x,north,y) {
  let deck=0;
  if(x>=8.8 && x<=19.2 && Math.abs(north-15.2)<=.72)deck=(19.2-x)/2.6;
  else if(north>=2.8 && north<=13.2 && Math.abs(x-3.2)<=.72)deck=(north-2.8)/2.6;
  // Chips below the 0.20-high side fascia stay under the ramp.
  return deck-y>.20 ? 0 : deck;
}

export function placeTireContact(contact,racer,track) {
  const x=racer.x/100, north=racer.y/100;
  // RaceBridge includes the vertical jump in the model height. A jump at
  // the foot of the rainbow ramp must not select the quilt's clearance.
  const floor=racer.height-racer.jumpHeight*.65;
  let clearance=.009;
  if (track==='unicorn-bedroom') {
    clearance=floor>=4 && north<24.4 ? .028 : rugContactLift(x,north) || clearance;
  } else if (track==='forest-picnic' || track==='christmas-garden') clearance=.018;
  contact.position.set(x,floor+clearance,-north);
  contact.material.opacity=1-Math.min(1,Math.max(racer.jumpHeight,racer.rescueLift))*.83;
  contact.scale.setScalar(1+racer.jumpHeight*.38);
}
