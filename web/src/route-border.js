import * as T from 'three/webgpu';
import { replaceClassicTape } from './stage-ribbon.js';
import { tightenTrackBounds } from './track-culling.js';

// Detail along the stroke, independent of the width and relief provided
// by Core. The tiny repeated print filters down to the profile's colours
// at race distance. The seated driver can see the fibres and loose grains.
function grain(style) {
  const width = 128, height = 32, pixels = new Uint8Array(width*height*4);
  let seed = 127;
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const u = (i+.5)/width, v = (j+.5)/height;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 4294967296;
    let light, alpha = 255;
    if (style === 'straw') {
      // Narrow corrugations just below one cut end.
      light = i >= 9 && i < 21 ? [170,235,255][i%3] : 255;
    } else if (style === 'yarn') {
      const ply = Math.cos(2*Math.PI*(5*u+3*v));
      light = 253 - 75*((1+ply)/2)**3 - 28*noise;
    } else if (style === 'chalk') {
      const pressure = .5 + .5*Math.sin(29*v + Math.sin(u*2*Math.PI));
      light = 255 - 100*noise*pressure;
      // Skips left as chalk catches on the textured floor. Use a second,
      // coarser scale so these flecks survive in the overhead view.
      const skip = Math.cos(2*Math.PI*(8*u+v))*Math.sin(2*Math.PI*(3*u-4*v));
      const edge = Math.abs(2*v-1) + .25*skip + .5*(noise-.5);
      alpha = 255*(1-T.MathUtils.smoothstep(edge, .36, 1))*(1-.8*pressure*noise);
    } else {
      // A fingertip smooths the trough but leaves the banks grainy.
      const bank = Math.abs(2*v-1);
      const grit = style === 'snow' ? 29 : style === 'sand' ? 67 : 92;
      light = 255 - grit*(.3+bank)*noise**2;
      if (style === 'snow') {
        const pressure = .5+.5*Math.sin(2*Math.PI*u + 3*v);
        light -= (30+46*pressure)*(1-T.MathUtils.smoothstep(bank, .15, .55));
      }
      // Feather each bank into the actual ground. Vary the edges
      // independently so loose grains gather in little pockets.
      const drift = .11*Math.sin(6*Math.PI*u + 10*v) + .21*(noise-.5);
      alpha = 255*(1 - T.MathUtils.smoothstep(bank + bank*drift, .48, 1));
    }
    const k = 4*(j*width+i);
    pixels[k] = pixels[k+1] = pixels[k+2] = light;
    pixels[k+3] = alpha;
  }
  const map = new T.DataTexture(pixels, width, height);
  map.wrapS = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// tm_route_border gives [piece, start, end, startLeft, endLeft]. Each
// triple is already Y-up. The left vectors include local pressure, deck
// slope and the width of the child's finger, chalk or length of yarn.
const stride = 13;

export function installRouteBorder(scene, model, border, low, special = false) {
  const {style, segments, profile} = border ?? {};
  const rows = profile?.rows;
  if (!segments?.length || segments.length % stride || !segments.every(Number.isFinite) ||
      !rows || rows.length < 2) return false;
  if (!special && !replaceClassicTape(scene, model, border, low)) return false;

  const positions = [], colors = [], uv = [], indices = [];
  const round = style === 'straw' || style === 'yarn';
  const furrow = !round && style !== 'chalk';
  const palettes = ['color','alternateColor'].map(key => rows.map(row => new T.Color(row[key])));
  function section(p, left, u, palette) {
    for (let j = 0; j < rows.length; j++) {
      const {x,y} = rows[j];
      const height = furrow && y>0 ? y*(1+.30*Math.sin(7*segments[p]+5.3*segments[p+2]+3*x)) : y;
      positions.push(segments[p] + segments[left]*x,
        segments[p+1] + segments[left+1]*x + height, segments[p+2] + segments[left+2]*x);
      const ink = palette[j];
      colors.push(ink.r, ink.g, ink.b);
      uv.push(u, round ? j/(rows.length-1) : .5+.5*x);
    }
  }
  let u = 0;
  for (let i = 0; i < segments.length; i += stride) {
    const palette = palettes[segments[i] & 1];
    // Consecutive segments in the same piece share an entire section.
    // Never connect across a lift of the finger, a prop or a cut straw.
    if (i === 0 || segments[i] !== segments[i-stride]) {
      u = 0;
      section(i+1, i+7, u, palette);
    }
    const next = positions.length/3;
    const length = Math.hypot(segments[i+4]-segments[i+1],
      segments[i+5]-segments[i+2], segments[i+6]-segments[i+3]);
    u += style === 'straw' ? 1 : length/(style === 'yarn' ? .42 : .64);
    section(i+4, i+10, u, palette);
    for (let j = 0; j < rows.length-1; j++) {
      const b = next+j, a = b-rows.length;
      indices.push(a,b,b+1, a,b+1,a+1);
    }
  }
  const geometry = new T.BufferGeometry().setIndex(indices)
    .setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    .setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    .setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  if (furrow) {
    // Soft powder scatters light. Direct illumination alone turns the
    // steepest part of a ridge into a dark, continuous outline.
    const normal = geometry.attributes.normal, n = new T.Vector3(), up = new T.Vector3(0,1,0);
    for (let i = 0; i < normal.count; i++) {
      n.fromBufferAttribute(normal, i).lerp(up, .6).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  const options = {vertexColors:true, map:grain(style), transparent:!round,
    depthWrite:round, side:round ? T.DoubleSide : T.FrontSide};
  const material = low
    ? new T.MeshPhongMaterial({...options, shininess:round ? 28 : 8})
    : new T.MeshStandardMaterial({...options, roughness:profile.roughness});
  // Keep the loose powder bright under the garden's blue night lighting.
  if (style === 'snow') material.color.setScalar(1.36);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Handmade route border';
  mesh.receiveShadow = true;
  scene.add(mesh);
  geometry.computeBoundingBox();
  tightenTrackBounds(mesh, true);
  return true;
}
