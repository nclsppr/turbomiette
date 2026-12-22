import { DataTexture, LinearFilter, Mesh, MeshBasicNodeMaterial, PlaneGeometry, RedFormat } from 'three/webgpu';
import { materialReference, texture } from 'three/tsl';

// Hidden cockpit and falling cars keep their shadow attached for disposal.
// Resume from the current pose as soon as it is visible again.
class TireContact extends Mesh {
  updateMatrixWorld(force) {
    if (this.visible || force) super.updateMatrixWorld(force);
  }
}

// Same four tire patches and soft underbody as StudioLighting.contactMaterial.
// Sample at texel centres in model space. The wheel hubs are identical on all
// eight cars, including when the optional Studio body is unavailable.
export function makeTireContact(template) {
  if (template) return new TireContact(template.geometry,template.material.clone());
  // Evaluate one quadrant. Mirror the bytes before upload so all backends
  // still interpolate the full 64 × 64 mask in the original direction.
  const half=32, size=half*2, pixels=new Uint8Array(size*size);
  for (let y=0;y<half;y++) {
    const v=1-(y+.5)/half, dz=(v*.26-.148)/.08;
    const row=y*size;
    for (let x=0;x<half;x++) {
      const u=1-(x+.5)/half, dx=(u*.36-.155)/.105;
      const wheel=Math.max(0,1-dx*dx-dz*dz), body=Math.max(0,1-u*u-v*v);
      pixels[row+x]=pixels[row+size-1-x]=Math.round(118*body*body+126*wheel*wheel);
    }
    pixels.copyWithin((size-1-y)*size,row,row+size);
  }
  const map=new DataTexture(pixels,size,size,RedFormat);
  map.minFilter=map.magFilter=LinearFilter;
  map.needsUpdate=true;
  // Share only the single-channel silhouette. Each car fades independently
  // while jumping. Keep the map on the material for scene disposal.
  const material=new MeshBasicNodeMaterial({color:'#231950',alphaMap:map,transparent:true,depthWrite:false});
  material.opacityNode=materialReference('opacity','float').mul(texture(map).r);
  return new TireContact(new PlaneGeometry(.72,.52),material);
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

// OutdoorTracks.hump in scene units. Only a tire on the wooden patch
// can launch a chip. Beyond a side edge, it can continue over open air.
export function plankHeight(x,north) {
  return Math.abs(north-15.92)<=1.44 ? .36*Math.max(0,1-Math.abs(x-12.4)/3.36) : 0;
}

export function rootHeight(x,north) {
  return Math.abs(north-17.44)<=1.52 ? .28*Math.max(0,1-Math.abs(x-16.4)/1.76) : 0;
}

// GarageLayout.bridgeHeading, in the rotated workshop. The 0.32-high
// central deck extends .48 either way. Both ramps drop over 2.08 units.
// Include the raised wooden strips on top of the physical surface.
const bridgeLength=Math.hypot(.37,.55);
const bridgeX=-.37/bridgeLength, bridgeNorth=.55/bridgeLength;
export function bridgeHeight(x,north) {
  const dx=x-6.36, dy=north-14.12;
  if (Math.abs(dx*bridgeNorth-dy*bridgeX)>1.2) return 0;
  const along=Math.abs(dx*bridgeX+dy*bridgeNorth);
  return along<2.56 ? Math.min(.32,(2.56-along)/6.5)+.020 : 0;
}

// The opaque spills rise above the physical floor. Cover their baked
// bounds even when only one tire touches the rim. The nonzero part of
// the contact mask fits in a .36 radius. Ease back to the dry plane in
// the next .14, without sampling the mesh or changing the car pose.
function spillLift(distance,spread,top) {
  if (distance>=.5*spread) return .009;
  return .009+(top-.009)*Math.min(1,(.5*spread-distance)/.14);
}

export function placeTireContact(contact,racer,track) {
  const x=racer.x/100, north=racer.y/100;
  // RaceBridge includes the vertical jump in the model height. A jump at
  // the foot of the rainbow ramp must not select the quilt's clearance.
  const floor=racer.height-racer.jumpHeight*.65;
  const spread=1+racer.jumpHeight*.38;
  let clearance=.009;
  if (track==='breakfast') {
    // Strawberry pulp at x=5.6 and the thinner coffee film at x=17.2.
    clearance=x<11
      ? spillLift(Math.max(4.87-x,x-6.41,6.30-north,north-7.38),spread,.078)
      : spillLift(Math.max(16.37-x,x-18.15,5.27-north,north-6.91),spread,.025);
  } else if (track==='garage-workshop') {
    clearance=spillLift(Math.max(3.75-x,x-6.17,19.17-north,north-22.36),spread,.018);
  } else if (track==='unicorn-bedroom') {
    clearance=floor>=4 && north<24.4 ? .028 : rugContactLift(x,north) || clearance;
  } else if (track==='forest-picnic' || track==='christmas-garden') clearance=.018;
  contact.position.set(x,floor+clearance,-north);
  const opacity=1-Math.min(1,Math.max(racer.jumpHeight,racer.rescueLift))*.83;
  if (contact.material.opacity!==opacity) contact.material.opacity=opacity;
  if (contact.scale.x!==spread) contact.scale.setScalar(spread);
}
