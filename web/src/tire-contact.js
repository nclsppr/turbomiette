import {bridgeX,bridgeNorth,bridgeDeck,bridgeProfile} from './garage-bridge.js';
import { Box3, Matrix4, Vector3, DataTexture, DoubleSide, LinearFilter, Mesh, MeshBasicNodeMaterial, PlaneGeometry, RedFormat } from 'three/webgpu';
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

// BedroomArt.rugBinding is an 80-sided elliptical strip at .050.
// Use the short radius for a conservative distance to either edge.
// The .12 inset reaches .1512 along the simplified GLB chords.
// Quantised vertices can extend .0003 beyond the outer ellipse.
const bindingTop=.052;
function bindingDistance(x,north) {
  const d=4.64*(Math.sqrt(((x-14.1)/5.84)**2+((north-9)/4.64)**2)-1);
  return Math.max(d-.001,-d-.153);
}

export function rugTop(x,north) {
  return bindingDistance(x,north)<=0 ? bindingTop : rugContactLift(x,north);
}

// The two 1.30 m rainbow ramps in UnicornBedroomLayout, in scene units.
// Each falls four units over 10.4. Only the 1.44-wide deck supports chips.
// The decoded outer strip can extend .00025 beyond the design edge.
const rampFascia=.20, rampHalfWidth=.72+.0005;
export function bedroomRampHeight(x,north,y=Infinity) {
  let deck=0;
  if(x>=8.8 && x<=19.2 && Math.abs(north-15.2)<=rampHalfWidth)deck=(19.2-x)/2.6;
  else if(north>=2.8 && north<=13.2 && Math.abs(x-3.2)<=rampHalfWidth)deck=(north-2.8)/2.6;
  // Chips below the 0.20-high side fascia stay under the ramp.
  return deck-y>rampFascia ? 0 : deck;
}

// The outermost spark can reach .85 across either side. Beside the
// ramp the .20-high fascia blocks a burst from the parquet. Directly
// beneath the deck, only a car already on the slope uses its surface.
function nearBedroomJoint(racer) {
  const x=racer.x/100, north=racer.y/100;
  const descent=Math.abs(north-15.2)<=.72+.85;
  const depth=descent ? 19.2-x : north-2.8;
  if(Math.abs(depth)>.85)return false;
  const across=descent ? Math.abs(north-15.2) : Math.abs(x-3.2);
  return across<=.72+.85 && racer.height+(across>.72 ? rampFascia : .01)>=depth/2.6;
}

// The shrinking jet reaches at most .50 along the chassis, with a
// .08 offset and .09 lift. Allow for the tilt of the launch frame.
export function jetFloor(track,racer) {
  if(track==='unicorn-bedroom' && nearBedroomJoint(racer))return bedroomRampHeight;
  const x=racer.x/100, north=racer.y/100;
  if(track==='breakfast') {
    if(Math.abs(x-17.2)<1.5 && Math.abs(north-2.48)<1.5)return toastTop;
    if((Math.abs(x-5.6)<1.67 && Math.abs(north-6.8)<1.44) || rulerEdge(x,north)<.86)return crossingTop;
  }
  return deckEdge(track,x,north,.53);
}

export function sparkFloor(track,racer) {
  if(track==='breakfast')return jetFloor(track,racer);
  const x=racer.x/100, north=racer.y/100;
  if(track==='unicorn-bedroom') {
    if(nearBedroomJoint(racer))return bedroomRampHeight;
    if(Math.abs(x-14.1)<=6.85 && Math.abs(north-9)<=5.65)return rugTop;
  }
  return deckEdge(track,x,north,.85);
}

function deckEdge(track,x,north,reach) {
  const deck=woodFoot(track,x,north,reach,true);
  return deck===bridgeDeck ? bridgeHeight : deck;
}

// Jets and sparks leave the chassis and can cross any edge of the deck.
// Loose grains can ride straight back up the sloping ends. Separate
// those ends and corners from a flight across the vertical side.
function nearEdge(along,across,reach,sides) {
  return across<=reach && along<=reach && (along>=-reach || (sides && across>=-reach));
}

// A wood chip can cross a side or either end of a rainbow ramp.
// Elsewhere the straight grade is covered by its launch and landing.
export function nearBedroomEdge(x,north,reach) {
  return nearEdge(Math.abs(x-14)-5.2,Math.abs(north-15.2)-rampHalfWidth,reach,true) ||
    nearEdge(Math.abs(north-8)-5.2,Math.abs(x-3.2)-rampHalfWidth,reach,true);
}

export function woodFoot(track,x,north,reach,sides=false) {
  if(track==='garage-workshop' && nearBridgeFoot(x,north,reach,sides))return bridgeDeck;
  if(track==='sandbox-square' && nearEdge(Math.abs(x-12.4)-3.36,Math.abs(north-15.92)-1.44,reach,sides))return plankHeight;
  if(track==='forest-picnic' && nearEdge(Math.abs(x-16.4)-1.76,Math.abs(north-17.44)-1.52,reach,sides))return rootHeight;
  return null;
}

// The same opaque films support both droplets and drifting sparks.
// Use the decal bounds, without its extra spread onto dry ground.
export const coffeeHeight=.021, oilHeight=.014;
function coffeeEdge(x,north) {
  return Math.max(16.37-x,x-18.15,5.27-north,north-6.91);
}
export function oilEdge(x,north) {
  return Math.max(3.75-x,x-6.17,19.17-north,north-22.36);
}
const coffeeTop=(x,north)=>coffeeEdge(x,north)<=0 ? coffeeHeight : 0;
const oilTop=(x,north)=>oilEdge(x,north)<=0 ? oilHeight : 0;

export function onBed(x,north) {
  return x>=1.6 && x<=8.8 && north>=13.2 && north<=29.2;
}

function bedroomDeck(x,north) {
  return onBed(x,north) ? 4 : bedroomRampHeight(x,north);
}

// Ink is relative to the raised deck. Select the layer at launch so a
// car on the parquet under the ramp never throws sparks onto the bed.
export function sparkLaunchFloor(track,racer,flight) {
  if(track==='unicorn-bedroom' && racer.height>0) {
    const deck=bedroomDeck(racer.x/100,racer.y/100);
    if(deck>0 && racer.height+.01>=deck)return bedroomDeck;
  }
  if(flight)return flight;
  if(track==='breakfast')return coffeeTop;
  if(track==='garage-workshop') {
    return racer.height>0 && bridgeHeight(racer.x/100,racer.y/100)>0 ? bridgeHeight : oilTop;
  }
  return null;
}

const tip=new Vector3();
function verticalReach(a,j) {
  return Math.max(Math.abs(a[j+1]),Math.abs(a[j+4]),Math.abs(a[j+7]));
}
function longestAxisSq(a,j) {
  return Math.max(tip.fromArray(a,j).lengthSq(),tip.fromArray(a,j+3).lengthSq(),
    tip.fromArray(a,j+6).lengthSq());
}

// The six vertices are the ends of the three packed axes. Test the
// finite surface under each one, including tips that leave the side edge.
export function clearParticleTips(a,j,floor,frame,inkAt) {
  // On a level launch the Y row is translation only. Reject the entire
  // octahedron before transforming six tips high above the table or rug.
  // Away from raised details a spark lands directly on the ink grid.
  const ceiling=floor===crossingTop ? .111 : floor===rugTop ? .056 :
    floor===toastTop ? (inkAt ? inkAt.toastCeiling : bareToastCeiling) :
    !inkAt && floor.maxRelief!=null ? floor.maxRelief+.001 : 0;
  if(ceiling) {
    const m=frame?.elements;
    if(!m || (m[1]===0 && m[5]===1 && m[9]===0)) {
      const bottom=a[j+10]-verticalReach(a,j);
      if(bottom+(m ? m[13] : 0)>=ceiling)return;
    }
  }
  if(floor===toastTop) {
    // The arrow overhangs the crust but only supports tips above bread.
    // Expand the rotated footprint by the longest axis, with a small
    // rounding margin. Even off the toast a low tip can hit the table.
    const radius=Math.sqrt(longestAxisSq(a,j))+.000001;
    tip.fromArray(a,j+9);
    if(frame)tip.applyMatrix4(frame);
    if(tip.y-radius>.001 && !onToast(tip.x,-tip.z,radius))return;
  }
  const ramp=floor===bedroomRampHeight;
  if(ramp || floor===plankHeight || floor===rootHeight || floor===bridgeHeight || floor===bridgeDeck) {
    // Extend the wood across its sides, so an off-deck centre still
    // covers a low tip over the edge. Outdoor paint reaches .035 and
    // the garage chalk can add at most .038 above the bridge.
    tip.fromArray(a,j+9);
    if(frame)tip.applyMatrix4(frame);
    // Each rainbow ramp lies wholly below the other ramp's extended
    // slope. Their minimum bounds both decks, even at a side exit.
    const deck=ramp ? Math.max(0,Math.min(19.2-tip.x,-tip.z-2.8))/2.6 :
      floor===plankHeight ? plankHeight(tip.x,15.92) :
      floor===rootHeight ? rootHeight(tip.x,17.44) : bridgeProfile(tip.x-6.36,-tip.z-14.12);
    // A spark can close at most radius * hypot(1, grade) on a bank.
    // For a jet or chip the axes are already in world space. Subtract
    // the actual vertical reach, leaving only radius * grade to cover.
    // .148 and .026 round up (1/2.6)² and (.28/1.76)² respectively.
    let relief=ramp ? .052 : .038;
    if(!frame) {
      // A custom sampler without a bound still checks each tip.
      relief=inkAt ? (inkAt.maxRelief ?? Infinity) : 0;
      if(floor===bridgeHeight)relief=Math.max(bridgeChalk,relief);
    }
    const gap=tip.y-deck-relief-.001-(frame ? 0 : verticalReach(a,j));
    const factor=(frame ? 1 : 0)+(ramp ? .148 : .026);
    if(gap>0 && gap*gap>factor*longestAxisSq(a,j))return;
  }
  const maxInk=inkAt?.maxRelief;
  let lift=0;
  for(let k=j;k<j+9;k+=3) for(let sign=-1;sign<=1;sign+=2) {
    tip.set(a[j+9]+sign*a[k],a[j+10]+sign*a[k+1],a[j+11]+sign*a[k+2]);
    if(frame)tip.applyMatrix4(frame);
    // Table ink is capped at .110 below the toast. Skip the grid for
    // the high part of the arc, even when the launch was on a ruler.
    if(ceiling && tip.y>=ceiling)continue;
    const x=tip.x, north=-tip.z;
    // A loose chip can travel below a ramp. Its own height selects
    // the correct layer, while jets and sparks use the launch surface.
    let y=ramp ? floor(x,north) : floor(x,north,tip.y);
    // The printed arrow overhangs the crust. A tip over bare table
    // must stay below it. On the bread the print is an absolute height.
    if(inkAt && (floor!==toastTop || y>0)) {
      // Ramp ink is relative to the slope. The bridge already includes
      // its usual chalk allowance. Outdoor markings use absolute heights.
      // The full relief on top of the support also bounds absolute ink.
      // A lower tip may already have lifted this one clear of the print.
      if(maxInk!=null && y+maxInk+.001-tip.y<=lift)continue;
      const ink=inkAt(x,north,y);
      if(ramp || floor===bedroomDeck)y+=ink;
      else if(floor===bridgeHeight)y=Math.max(y,Math.max(0,y-bridgeChalk)+ink);
      else y=Math.max(y,ink);
    }
    lift=Math.max(lift,y+.001-tip.y);
  }
  if(lift===0)return;
  if(!frame) {
    a[j+10]+=lift;
    return;
  }
  // Sparks are local to the launch frame. Its rotation is orthonormal,
  // so its Y row maps a vertical correction back to local coordinates.
  const m=frame.elements;
  a[j+9]+=m[1]*lift;
  a[j+10]+=m[5]*lift;
  a[j+11]+=m[9]*lift;
}

// OutdoorTracks.hump in scene units. Only a tire on the wooden patch
// can launch a chip. Beyond a side edge, it can continue over open air.
export function plankHeight(x,north) {
  return Math.abs(north-15.92)<=1.44 ? .36*Math.max(0,1-Math.abs(x-12.4)/3.36) : 0;
}

export function rootHeight(x,north) {
  return Math.abs(north-17.44)<=1.52 ? .28*Math.max(0,1-Math.abs(x-16.4)/1.76) : 0;
}

// Include chalk dashes above the physical surface for loose chips.
export {bridgeDeck};
const bridgeChalk=.020;
function nearBridgeFoot(x,north,reach,sides=false) {
  const dx=x-6.36, dy=north-14.12;
  return nearEdge(Math.abs(dx*bridgeX+dy*bridgeNorth)-2.56,Math.abs(dx*bridgeNorth-dy*bridgeX)-1.2,reach,sides);
}

export function bridgeHeight(x,north) {
  const y=bridgeDeck(x,north);
  return y>0 ? y+bridgeChalk : 0;
}

// KitchenLayout.toastContactHeight. The pat is a local detail only.
export const toastHeight=.01375*8;
const butterHeight=.025*.96;
const bareToastCeiling=toastHeight+butterHeight+.002;
const toastCos=Math.cos(1.07), toastSin=Math.sin(1.07);
export function onToast(x,north,pad=0) {
  const dx=x-17.2, dz=2.48-north;
  return Math.abs(dx*toastCos-dz*toastSin)<.48+pad && Math.abs(dx*toastSin+dz*toastCos)<.40+pad;
}

function butterEdge(x,north) {
  return Math.max(17.05-x,x-17.38,2.35-north,north-2.71);
}
// Only for particles already on the bread. A rotating crumb can brush
// the pat before its centre crosses the edge.
export function breadHeight(x,north,radius=0) {
  return toastHeight+(butterEdge(x,north)<=radius ? butterHeight : 0);
}

function toastTop(x,north) {
  return onToast(x,north) ? breadHeight(x,north) : 0;
}

// Signed edge clearance of the two 30 × 12 cm kitchen crossings.
// Shadows and crumbs use the same board, including its graduations.
export const rulerHeight=.0048*8;
export function rulerEdge(x,north) {
  return Math.max(Math.abs(x-11.36)-1.2,Math.abs(north-(north<4.4 ? 1.68 : 7.12))-.48);
}

// Upper bounds of the opaque GLB details, independent of wheel physics.
// The ellipse includes both the pulp and seeds. The two boards also
// carry raised graduations. Allow for quantization at the board edges.
export function tableHeight(x,north,radius=0) {
  // Use the short axis to cover a spinning tip on either side of the ellipse.
  if(x<8)return ((x-5.6)/.82)**2+((north-6.8)/.59)**2<=(1+radius/.59)**2 ? .075 : 0;
  // Crumbs can spin back onto the toast from the table. The rolled
  // crust fits within .46 × .38 of the centre in local coordinates,
  // .02 inside the wheel footprint. Exclude the overhanging arrow.
  if(x>15 && north<4)return onToast(x,north,radius-.02) ? breadHeight(x,north,radius) : 0;
  if(x>15)return coffeeEdge(x,north)<=radius ? coffeeHeight : 0;
  return rulerEdge(x,north)<=radius+.001 ? .043 : 0;
}

function crossingTop(x,north) {
  return tableHeight(x,north);
}

// Spills and rulers rise above the table or floor. Cover their baked
// bounds even when only one tire touches the rim. The nonzero part of
// the contact mask fits in a .36 radius. Ease back to the dry plane in
// the next .14, without sampling the mesh or changing the car pose.
function surfaceLift(distance,spread,top) {
  if (distance>=.5*spread) return .009;
  return .009+(top-.009)*Math.min(1,(.5*spread-distance)/.14);
}

// Index opaque markings once, after the track matrices are frozen.
// Tumbling leaves, snow and sand can all reach below the .018 shadow.
// Indoors include paper cards and visible guides, not yarn or straw.
// One byte per cell, from 12 KiB outside to 18.5 KiB in the workshop.
export function contactInk(track,room,artwork) {
  const garage=room==='garage-workshop', bedroom=room==='unicorn-bedroom';
  const indoor=garage || bedroom || room==='breakfast';
  const minInk=indoor ? .008 : .010;
  // The kitchen table is only 8.8 units deep. Its 96 rows can hold
  // two planes, so the raised arrow never erases paper beneath its pad.
  const rows=garage ? 148 : bedroom ? 112 : room==='breakfast' ? 48 : 96;
  const paperOffset=room==='breakfast' ? rows*128 : 0;
  const heights=new Uint8Array(128*rows+paperOffset);
  // Allow an extra half cell for interpolation on indoor floors.
  const pad=indoor ? .50 : .38;
  const bounds=new Box3(), vertex=new Vector3(), matrix=new Matrix4();
  let tallest=0;
  const diagonal=new Box3(), rotated=new Vector3(), reach=pad*Math.SQRT2;
  function cover({min,max},card,gate) {
    // Expand by the shadow radius, including a little room for filtering.
    const x0=Math.max(0,Math.floor(4*(min.x-pad)));
    const x1=Math.min(127,Math.floor(4*(max.x+pad)));
    const y0=Math.max(0,Math.floor(4*(-max.z-pad)));
    const y1=Math.min(rows-1,Math.floor(4*(-min.z+pad)));
    // On the bridge and rainbow ramps store relief relative to the
    // inclined support. A horizontal .20 chalk dash overhangs the
    // slope by .10/6.5 at its lower end. Bedroom tape follows the deck.
    let height=Math.ceil(max.y*1000)+2;
    if (garage && !gate && max.y>.022) height=38;
    // Race cards sit on flat ground or on the bed at 4. Their stars
    // stand higher above the quilt than the flexible tape does.
    if (bedroom && max.y>.05) height=card && max.y>=4 ? height-4000 : 33;
    const start=card ? paperOffset : 0;
    tallest=Math.max(tallest,height);
    for (let y=y0;y<=y1;y++) {
      for (let x=x0;x<=x1;x++) {
        if (card) {
          // Check both diagonals at the cell centre. The square bounds
          // of a tilted card can otherwise reach the crust of the toast.
          const u=(x-y)/4, v=(x+y+1)/4;
          if (u<diagonal.min.x-reach || u>diagonal.max.x+reach ||
              v<diagonal.min.z-reach || v>diagonal.max.z+reach) continue;
        }
        const i=start+y*128+x;
        heights[i]=Math.max(heights[i],height);
      }
    }
  }
  function indexMesh(mesh,card=false,gate=false) {
    if (!mesh.isMesh) return;
    // The driving sheet is translucent but still supports shards and
    // flakes. Leave the decorative pond and all other overlays out.
    const ice=room==='christmas-garden' && mesh.name==='StudioIce';
    if (!ice && (mesh.material.transparent || !mesh.material.depthWrite)) return;
    const g=mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    for (let i=0;i<mesh.count;i++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(i,matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      bounds.copy(g.boundingBox).applyMatrix4(matrix);
      // Ground checks reach .012, chevrons .014 and sprint checks
      // .024. The high bed finish already sits below the quilt.
      if (gate && (bounds.min.y<.007 || bounds.max.y>.025)) continue;
      // Leave solid props such as the feet of the arches above the ink.
      if (!indoor && (bounds.max.y<minInk || bounds.max.y>.033 || bounds.min.y<-.01)) continue;
      // Individual cloth panels have a tight box. The ink is batched by
      // colour across the whole room, so bound each triangle separately.
      if (mesh.isInstancedMesh && !card) { cover(bounds,false,gate); continue; }
      const p=g.attributes.position, count=g.index?.count ?? p.count;
      for (let j=0;j<count;j+=3) {
        bounds.makeEmpty();
        if(card)diagonal.makeEmpty();
        for (let k=j;k<j+3;k++) {
          const index=g.index ? g.index.getX(k) : k;
          bounds.expandByPoint(vertex.fromBufferAttribute(p,index).applyMatrix4(matrix));
          if(card)diagonal.expandByPoint(rotated.set(vertex.x+vertex.z,0,vertex.x-vertex.z));
        }
        if (bounds.max.y>=minInk) cover(bounds,card,gate);
      }
    }
  }
  // Checkpoints can be added separately from the GLB. Only their floor
  // markings support chips. Resolve their matrices before the first draw.
  for (const crossing of artwork?.children ?? []) {
    if (!crossing.visible || !crossing.name.startsWith('Crossing ')) continue;
    for (const part of crossing.children) {
      if (!part.visible) continue;
      const checks=part.userData.stageChecks;
      if (part.name==='Sprint checks') {
        part.updateWorldMatrix(true,false);
        indexMesh(part,false,true);
      } else if (checks) {
        // The 12 rows are batched with the entire arch. Take one box
        // per pair of tiles so a diagonal gate stays narrow in the grid.
        part.updateWorldMatrix(true,false);
        const {span,height,halfWidth}=checks;
        for (let i=-6;i<6;i++) {
          bounds.min.set(-halfWidth,height,i*span/6);
          bounds.max.set(halfWidth,height,(i+1)*span/6);
          cover(bounds.applyMatrix4(part.matrixWorld));
        }
      }
    }
  }
  if (indoor) {
    track.traverseVisible(layer=>{
      // WorldArt packs the chevrons and the checks into matte boxes
      // with the gate. They stay visible on free laps without the tape.
      const material=layer.material;
      if (layer.isMesh && !material.map &&
          Math.abs((material.roughness??material.userData?.studioRoughness)-.85)<.001) {
        indexMesh(layer,false,true);
      }
      if (/^Zone[ _]RouteGuide[ _]/.test(layer.name)) layer.traverseVisible(indexMesh);
      // Match the double-sided paper in TrackArtPolish, including the
      // diffuse fallback. This layer also contains shadows and wall signs.
      if (/^Zone[ _]FlatArt[ _]/.test(layer.name)) layer.traverseVisible(node=>{
        const m=node.material;
        if (m?.side===DoubleSide && !m.map &&
            Math.abs((m.roughness??m.userData.studioRoughness)-.66)<.001) indexMesh(node,true);
      });
    });
    const arrows=garage && artwork?.getObjectByName('Garage arrows');
    if (arrows?.visible) indexMesh(arrows);
    // At the toast edge the arrow replaces the surrounding guide pad.
    // Only the independent paper below can still lift a shadow there.
    for (let i=0;i<paperOffset;i++) {
      if (heights[i]<=110) heights[i]=Math.max(heights[i],heights[i+paperOffset]);
    }
    // Blend between cell centres so a wheel entering a dash doesn't
    // make the shadow pop. Keep the high toast separate from the table.
    function sample(i,floor) {
      const h=heights[i];
      return h>110 && floor<.10 ? heights[i+paperOffset] : h;
    }
    const inkAt=(x,north,floor)=>{
      const u=x*4-.5, v=north*4-.5;
      if (u<0 || u>=127 || v<0 || v>=rows-1) return 0;
      const col=Math.floor(u), row=Math.floor(v), i=row*128+col;
      const a=u-col, b=v-row;
      return .001*((1-b)*((1-a)*sample(i,floor)+a*sample(i+1,floor))+
        b*((1-a)*sample(i+128,floor)+a*sample(i+129,floor)));
    };
    // Interpolation cannot exceed the highest sample. Leave .001 for
    // contact clearance and another .001 for rounding. Custom samplers
    // without this bound still get the full test above the crust.
    inkAt.maxRelief=(tallest+1)*.001;
    if(room==='breakfast')inkAt.toastCeiling=Math.max(bareToastCeiling,(tallest+2)*.001);
    return inkAt;
  }
  track.traverseVisible(indexMesh);
  if (artwork) {
    const print=artwork.getObjectByName('Stage ribbon and cards') ?? artwork.getObjectByName('Classic cards');
    if (print?.visible) indexMesh(print);
  }
  const inkAt=(x,north)=>x>=0 && x<32 && north>=0 && north<rows/4
    ? heights[Math.floor(north*4)*128+Math.floor(x*4)]*.001 : 0;
  inkAt.maxRelief=(tallest+1)*.001;
  return inkAt;
}

// At the foot of a slope one axle can still be on level ground.
// Span the outermost tire centres with one plane. Its grade varies
// continuously between the two supports as the car crosses the joint.
// depth is positive uphill, in the direction of (east, north).
function spanJoint(contact,heading,spread,depth,east,north,grade) {
  // Bound the half diagonal before taking any trigonometric functions.
  if (Math.abs(depth)>=.215*spread) return 0;
  const cos=Math.cos(heading), sin=Math.sin(heading);
  const forward=east*cos+north*sin, left=north*cos-east*sin;
  const span=(.155*Math.abs(forward)+.148*Math.abs(left))*spread;
  if (Math.abs(depth)>=span) return 0;
  const slope=grade*(span+depth)/(2*span);
  // Same YZX convention as BreakfastTrack.tirePlane.
  contact.rampPitch=Math.atan(slope*forward);
  contact.rampBank=Math.atan(slope*left*Math.cos(contact.rampPitch));
  return grade*(span-Math.abs(depth))/2;
}

function rampContact(contact,room,x,north,heading,spread) {
  if (room==='unicorn-bedroom') {
    if (Math.abs(north-15.2)<=.72) return spanJoint(contact,heading,spread,19.2-x,-1,0,1/2.6);
    if (Math.abs(x-3.2)<=.72) return spanJoint(contact,heading,spread,north-2.8,0,1,1/2.6);
  } else if (room==='garage-workshop') {
    const dx=x-6.36, dy=north-14.12;
    if (Math.abs(dx*bridgeNorth-dy*bridgeX)>1.2) return 0;
    const along=dx*bridgeX+dy*bridgeNorth, uphill=-Math.sign(along);
    return spanJoint(contact,heading,spread,2.56-Math.abs(along),uphill*bridgeX,uphill*bridgeNorth,1/6.5);
  } else if (room==='forest-picnic' && Math.abs(north-17.44)<=1.52) {
    const dx=x-16.4;
    return spanJoint(contact,heading,spread,1.76-Math.abs(dx),-Math.sign(dx),0,.28/1.76);
  } else if (room==='sandbox-square' && Math.abs(north-15.92)<=1.44) {
    const dx=x-12.4;
    return spanJoint(contact,heading,spread,3.36-Math.abs(dx),-Math.sign(dx),0,.36/3.36);
  }
  return 0;
}

export function placeTireContact(contact,racer,track,ink) {
  const x=racer.x/100, north=racer.y/100;
  // RaceBridge includes the vertical jump in the model height. A jump at
  // the foot of the rainbow ramp must not select the quilt's clearance.
  const floor=racer.height-racer.jumpHeight*.65;
  const spread=1+racer.jumpHeight*.38;
  // Cars reuse their decal even over jumps and across camera changes.
  contact.rampPitch=contact.rampBank=undefined;
  const lift=floor<.1*spread && Number.isFinite(racer.heading)
    ? rampContact(contact,track,x,north,racer.heading,spread) : 0;
  let clearance=.009;
  if (track==='breakfast') {
    // A tire reaches the graduations first. Once the centre steps
    // up, the engine already includes the board height in floor.
    const edge=rulerEdge(x,north);
    if (floor>=.10) {
      // Only raise a shadow already on the bread. The butter extends
      // .025 of the .96-wide slice above its surface, including in jumps.
      clearance=surfaceLift(butterEdge(x,north),spread,butterHeight+.009);
    } else if (edge<.5*spread) {
      clearance=Math.max(clearance,surfaceLift(edge,spread,rulerHeight+.009)-floor);
    } else {
      // Strawberry pulp at x=5.6 and the thinner coffee film at x=17.2.
      clearance=x<11
        ? surfaceLift(Math.max(4.87-x,x-6.41,6.30-north,north-7.38),spread,.078)
        : surfaceLift(coffeeEdge(x,north),spread,.025);
    }
  } else if (track==='garage-workshop') {
    clearance=surfaceLift(oilEdge(x,north),spread,.018);
  } else if (track==='unicorn-bedroom') {
    clearance=floor>=4 && north<24.4 ? .028 : Math.max(rugContactLift(x,north),
      surfaceLift(bindingDistance(x,north),spread,bindingTop));
  } else if (track==='sandbox-square' || track==='forest-picnic' || track==='christmas-garden') {
    clearance=.018;
  }
  if (ink) {
    const top=ink(x,north,floor);
    if (track==='garage-workshop' || track==='unicorn-bedroom') {
      clearance=Math.max(clearance,top);
    } else if (top || track!=='breakfast') {
      // At the foot of the root one edge of the decal is already tilted.
      const slope=Math.hypot(contact.rampBank??racer.bank??0,
        contact.rampPitch??racer.contactPitch??racer.pitch??0);
      clearance=Math.max(clearance,Math.max(top,clearance)+.25*slope-floor-lift);
    }
  }
  contact.position.set(x,floor+lift+clearance,-north);
  const opacity=1-Math.min(1,Math.max(racer.jumpHeight,racer.rescueLift))*.83;
  if (contact.material.opacity!==opacity) contact.material.opacity=opacity;
  if (contact.scale.x!==spread) contact.scale.setScalar(spread);
}
