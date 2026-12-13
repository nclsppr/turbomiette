import * as T from 'three/webgpu';
import { installCrew } from './crew-art.js';

const units = 8; // HouseholdScale.world(meters: 1)

// Keep the original geometry in the base bundle for offline and partial upgrades.
// Install before upload and cloning. Siblings can share geometry and materials.
function replace(root, props, model, key, legacy, pose) {
  const prop = props?.find(p => p.id === key);
  const old = root.getObjectByName(legacy);
  if (!model || !prop || !old?.parent) return;
  model.name = key;
  model.position.set(prop.x/100, prop.z/100, -prop.y/100);
  model.rotation.y = prop.rotation;
  model.scale.setScalar(units);
  if (pose) {
    model.scale.setScalar(prop.width/30);
    model.getObjectByName('Head')?.rotation.set(...pose);
  }
  old.removeFromParent();
  root.add(model);
  return model;
}

// The Meshopt export quantizes UVs and embeds the old tiling in KHR_texture_transform.
// Recover the full normalized extent without depending on the quantization bits.
function drape(root, name, maps, repeats = 1) {
  const node = root.getObjectByName(name);
  const uv = node?.geometry?.attributes.uv;
  if (!uv || !maps.map) return;
  const bounds = new T.Box2(), point = new T.Vector2();
  for (let i=0; i<uv.count; ++i) bounds.expandByPoint(point.fromBufferAttribute(uv, i));
  const size = bounds.getSize(new T.Vector2());
  if (!size.x || !size.y) return;
  for (const texture of Object.values(maps)) {
    if (!texture) continue;
    texture.flipY = false;
    texture.repeat.set(repeats/size.x, repeats/size.y);
    texture.offset.copy(bounds.min).multiply(texture.repeat).negate();
    if (repeats > 1) texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
  }
  const ice = name === 'StudioIce';
  node.material = new T.MeshStandardMaterial({...maps, roughness: ice ? .17 : .96,
    normalScale: new T.Vector2(.84,-.84), transparent: ice, depthWrite: !ice});
}

function surfaceMaps(image, name) {
  return Promise.all(['color','normal','roughness'].map(channel=>image(name+'-'+channel+'.jpg')));
}

// The two indoor slabs predate named Studio meshes. Identify the single
// below-ground box by its full footprint, independent of batching and names.
async function roomFloor(root, image, name, width, depth) {
  const maps = await surfaceMaps(image, name);
  const slab = new T.Box3(), size = new T.Vector3(), floors = [];
  root.updateWorldMatrix(true,true);
  root.traverse(n=>{
    if (!n.isMesh || n.isInstancedMesh || !n.material?.map || !n.geometry.attributes.uv) return;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    slab.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld).getSize(size);
    if (slab.max.y <= .01 && slab.max.y >= -.02 && slab.min.y < -.1 &&
        Math.abs(size.x-width) < .04 && Math.abs(size.z-depth) < .04) floors.push(n);
  });
  if (floors.length!==1 || !maps.every(Boolean)) {
    for (const t of maps) t?.dispose();
    return;
  }
  // Meshopt may substitute bevel vertices for the corners of the playing
  // surface, moving the old UVs by up to 1 cm. Project from racing space
  // once, after the garage rotation. Keep the packed two-short format.
  const floor = floors[0], position = floor.geometry.attributes.position;
  const uv = new T.BufferAttribute(new Uint16Array(position.count*2),2,true);
  const point = new T.Vector3(), border = name==='parquet' ? .16 : 0;
  for (let i=0; i<position.count; ++i) {
    point.fromBufferAttribute(position,i).applyMatrix4(floor.matrixWorld);
    uv.setXY(i,T.MathUtils.clamp((point.x+border)/width,0,1),T.MathUtils.clamp(1+(point.z-border)/depth,0,1));
  }
  // The exported rounded box is also used by furniture and wall panels.
  // Share its vertex data and indices, but give the floor its own UV slot.
  const source = floor.geometry, geometry = new T.BufferGeometry();
  geometry.setIndex(source.index);
  for (const [key,attribute] of Object.entries(source.attributes)) geometry.setAttribute(key,attribute);
  geometry.boundingBox = source.boundingBox.clone();
  geometry.setAttribute('uv',uv);
  floor.geometry = geometry;
  const [map,normalMap,roughnessMap] = maps;
  for (const texture of maps) texture.flipY = false;
  floor.material = new T.MeshStandardMaterial({map,normalMap,roughnessMap,roughness:.96,
    normalScale:new T.Vector2(.84,-.84)});
}

async function ground(root, image, name) {
  const prefix = 'Studio'+name;
  const [map,normalMap,roughnessMap] = await surfaceMaps(image, name.toLowerCase());
  if (!map) return;
  const old = root.getObjectByName(prefix+'Ground')?.material.map?.source;
  const maps = {map,normalMap,roughnessMap};
  drape(root, prefix+'Ground', maps);
  // The box sides do not need another full-size normal and roughness pass.
  drape(root, prefix+'Base', {map:map.clone()});
  if (name==='Snow') {
    drape(root, prefix+'Apron', {map:map.clone()}, 14);
    // Snow banks share the former tiled atlas, including its concrete relief.
    const drift = new T.MeshStandardMaterial({color:0xe4eef9,roughness:.92});
    if (old) root.traverse(n=>{
      if (n.material?.map?.source === old) n.material = drift;
    });
  }
}

async function winter(root, image) {
  const [map,normalMap] = await Promise.all([image('ice-color.png'),image('ice-normal.jpg')]);
  drape(root, 'StudioIce', {map,normalMap});
}

function place(root, model, name, x, height, north, yaw = 0) {
  if (!model) return;
  model.name = name;
  model.position.set(x,height,-north).multiplyScalar(units);
  model.scale.setScalar(units);
  model.rotation.y = yaw;
  root.add(model);
}

async function skatingPond(root, model, image) {
  const [map,normalMap,bank,skates] = await Promise.all([
    image('pond-color.png'), image('pond-normal.jpg'), model('pond'), model('skates')
  ]);
  if (!map) return;
  const ice = new T.Mesh(new T.PlaneGeometry(1.56,1.08),
    new T.MeshStandardMaterial({map,normalMap,roughness:.24,transparent:true,depthWrite:false}));
  ice.rotation.set(-Math.PI/2,0,0,'YXZ');
  place(root,ice,'Skating pond',4.12,-.0576,1.28,Math.PI/2);
  place(root,bank,'Snow bank',4.12,-.059,1.28,Math.PI/2);
  place(root,skates,'Skates',3.99,-.059,2.40,-Math.PI/2);
}

// A slow decorative request must not lock racers out of the original course.
// Late data never mutates the scene or enters a second race.
export async function optional(request) {
  let timer;
  try {
    return await Promise.race([request,new Promise(resolve=>{
      timer = setTimeout(()=>resolve(null),6000);
    })]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function installStudio(root, path, track, loader, textures, base = document.baseURI) {
  const file = name => new URL('./studio/' + name, base).href;
  const [kind,id] = path.split('/');
  let complete = true;
  function checked(asset) {
    if (!asset) complete = false;
    return asset;
  }
  const model = name => optional(loader.loadAsync(file(name+'.glb')).then(({scene})=>{
    if (!scene.getObjectByName('Body') || (name==='plush' && !scene.getObjectByName('Head'))) return null;
    return scene;
  })).then(checked);
  const image = name => optional(textures.loadAsync(file(name)).then(texture=>{
    if (name.includes('-color.')) texture.colorSpace = T.SRGBColorSpace;
    return texture;
  })).then(checked);
  if (kind === 'cars') {
    installCrew(root,id,await model(id));
    return;
  }
  if (kind !== 'tracks') return;
  const props = track?.props;
  const details = async name=>place(root,await model(name),name,0,0,0);
  // Like the room shell, tall wall furnishings disappear for the cutaway view.
  const walls = async name=>place(root,await model(name),'CockpitEnclosure-'+name,0,0,0);
  const grove = async name=>{
    const trees = await model(name);
    const old = root.getObjectByName('LegacyGrove');
    if (!old || !trees) return;
    old.removeFromParent();
    place(root,trees,name,0,0,0);
  };
  switch (id) {
    case 'breakfast': {
      const pastries = await Promise.all([model('croissant'),model('tartine'),
        details('breakfast-details'),walls('kitchen-walls'),details('kitchen-furniture')]);
      for (const [i,key] of ['big-plate','second-plate'].entries()) {
        const p = props?.find(prop=>prop.id===key);
        if (p) place(root,pastries[i],key+'-pastry',p.x/800,(.005+p.width*.00014)/units,p.y/800);
      }
      break;
    }
    case 'garage-workshop': {
      const [tools] = await Promise.all([model('garage'),details('garage-details'),walls('workshop-walls'),
        details('bicycle'),roomFloor(root,image,'resin',3.8*units,4.6*units)]);
      place(root,tools,'Workshop tools',2.30,.90,3.97);
      break;
    }
    case 'christmas-garden': {
      const [tree,ribbon,square] = await Promise.all([model('fir'),model('ribbon'),model('square'),
        ground(root,image,'Snow'),winter(root,image),skatingPond(root,model,image),details('winter-edge'),details('winter-cottage')]);
      replace(root,props,tree,'christmas-fir','LegacyFir');
      replace(root,props,ribbon,'ribbon-parcel','LegacyRibbonParcel');
      replace(root,props,square,'square-parcel','LegacySquareParcel');
      break;
    }
    case 'unicorn-bedroom': {
      const [toy,train] = await Promise.all([model('plush'), model('nursery'),
        details('bedroom-details'),details('rails'),walls('bedroom-walls'),roomFloor(root,image,'parquet',3.44*units,3.84*units)]);
      const lid = props?.find(p=>p.id==='rainbow-toy-chest');
      if (lid) place(root,train,'Toy train',lid.x/800,(lid.z+.641*lid.width)/800,lid.y/800,lid.rotation);
      replace(root,props,toy?.clone(true),'bed-unicorn','LegacyBedUnicorn',[.12,.21,-.14]);
      replace(root,props,toy,'floor-unicorn','LegacyFloorUnicorn',[-.05,-.12,.08]);
      break;
    }
    case 'forest-picnic': {
      const [basket,cone] = await Promise.all([model('picnic'),model('pinecone'),ground(root,image,'Forest'),details('forest-edge'),grove('forest-grove')]);
      replace(root,props,basket,'picnic-basket','LegacyPicnic');
      const east = replace(root,props,cone?.clone(true),'pinecone-east','LegacyConeEast');
      const west = replace(root,props,cone,'pinecone-west','LegacyConeWest');
      if (east) east.rotation.y -= .8;
      if (west) west.rotation.y -= 1.8;
      break;
    }
    case 'sandbox-square': {
      const [toys] = await Promise.all([model('sandbox'),ground(root,image,'Sand'),details('park-edge'),grove('park-grove')]);
      replace(root,props,toys,'sand-bucket','LegacySandbox');
      break;
    }
  }
  return complete;
}
