import { gameAssetURL } from './asset-url.js';
import { raceEffects } from './race-effects.js';
import { preferences } from './race-settings.js';
import { simplifyModel, bakePaint, bodyKit } from './studio-models.js';
import { courseArt } from './course-art.js';
import { installStudio } from './studio-art.js';
import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loadingManager = new T.LoadingManager().setURLModifier(url => gameAssetURL(url));
const loader = new GLTFLoader(loadingManager).setMeshoptDecoder(MeshoptDecoder);
const textures = new T.TextureLoader(loadingManager);
const files = path => new URL('./models/' + path, document.baseURI).href;
const key = node => node.name.toLowerCase().replace(/[^a-z0-9]/g, '');

const lighting = {
  breakfast: { bounce: [.12,.37,.46], sky: '#cbe0e6', sun: '#ffe7bd', direction: [-.95,1.28,-.66] },
  'unicorn-bedroom': { bounce: [.48,.14,.40], sky: '#d5c7e9', sun: '#ffe8da', direction: [.58,1.52,-.86] },
  'garage-workshop': { bounce: [.12,.26,.48], sky: '#73889e', sun: '#ffdcb2', direction: [-.58,1.13,.95] },
  'sandbox-square': { outdoor: true, bounce: [.44,.37,.19], sky: '#9cc9d9', sun: '#ffe7bd', direction: [-.80,1.53,-.55] },
  'forest-picnic': { outdoor: true, bounce: [.30,.38,.22], sky: '#c6d6c1', sun: '#ffe3ae', direction: [-1.12,1.27,.55] },
  'christmas-garden': { outdoor: true, night: true, bounce: [.27,.36,.53], sky: '#465977', sun: '#dee7ff', direction: [.69,1.45,-1.02] },
};

function studioEnvironment(profile) {
  const bounceColor = profile.bounce;
  const w = 256, h = 128;
  const pixels = new Uint16Array(w * h * 4);
  // Linear radiance from the same window, mullions and strip lights as StudioLighting.swift.
  const lobe = (u, v, cx, cy, rx, ry, exp) => Math.exp(-(((u - cx) / rx) ** exp) - (((v - cy) / ry) ** exp));
  for (let y = 0; y < h; y++) {
    const v = 1 - y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / w, i = 4 * (y * w + x);
      if (profile.outdoor) {
        const glow = lobe(u,v,.23,.33,.09,.09,2) * 4, horizon = Math.exp(-(((v-.48)/.17)**2)), day = profile.night ? .45 : 1;
        for (let k=0; k<3; k++) pixels[i+k] = T.DataUtils.toHalfFloat(bounceColor[k]*.65 + [.32,.43,.60][k]*(1-v)*day + [.72,.64,.48][k]*horizon*day + [1,.88,.72][k]*glow);
        pixels[i+3] = T.DataUtils.toHalfFloat(1);
        continue;
      }
      const window = lobe(u, v, .22, .34, .095, .15, 8) * Math.min(1, Math.abs(u - .22) / .007) * Math.min(1, Math.abs(v - .34) / .012) * 7.6;
      const softbox = 2.2 * lobe(u, v, .51, .31, .042, .16, 8);
      const strip = 1.3 * lobe(u, v, .84, .45, .022, .20, 4);
      const bounce = 1.25 * lobe(u, v, .70, .58, .23, .21, 2);
      const ceiling = Math.max(0, 1 - v * 1.6);
      pixels[i] = T.DataUtils.toHalfFloat(.09 + .29 * ceiling + window + .45 * softbox + strip + bounceColor[0] * bounce);
      pixels[i + 1] = T.DataUtils.toHalfFloat(.11 + .32 * ceiling + .93 * window + .78 * softbox + .37 * strip + bounceColor[1] * bounce);
      pixels[i + 2] = T.DataUtils.toHalfFloat(.15 + .38 * ceiling + .80 * window + softbox + .22 * strip + bounceColor[2] * bounce);
      pixels[i + 3] = T.DataUtils.toHalfFloat(1);
    }
  }
  const image = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType);
  image.mapping = T.EquirectangularReflectionMapping;
  image.needsUpdate = true;
  return image;
}

const sourceMaterials = new WeakMap();

// On a CPU rasterizer, light the model's original color textures with the scene lights.
// Keep the original material for releasing its entire texture set when the race ends.
function useDiffuseLighting(model) {
  const converted = new Map();
  function diffuse(material) {
    if (!material.isMeshStandardMaterial) return material;
    if (converted.has(material)) return converted.get(material);
    const simple = new T.MeshPhongMaterial();
    T.Material.prototype.copy.call(simple, material);
    simple.color.copy(material.color);
    simple.userData.studioRoughness=material.roughness;
    simple.emissive.copy(material.emissive);
    simple.emissiveIntensity = material.emissiveIntensity;
    simple.map = material.map;
    simple.normalMap = material.normalMap;
    simple.normalScale.copy(material.normalScale).multiplyScalar(.82);
    simple.shininess = 12 + Math.pow(1 - material.roughness, 2) * 114;
    simple.specular.setScalar(.012 + (1 - material.roughness) * .095 + material.metalness * .16);
    simple.emissiveMap = material.emissiveMap;
    simple.alphaMap = material.alphaMap;
    converted.set(material, simple);
    sourceMaterials.set(simple, material);
    return simple;
  }
  model.traverse(node => {
    if (node.isMesh) node.material = Array.isArray(node.material) ? node.material.map(diffuse) : diffuse(node.material);
  });
}

function disposeTree(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(node => {
    if (node.isInstancedMesh) node.dispose();
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) for (const material of [].concat(node.material)) {
      materials.add(material);
      const source = sourceMaterials.get(material);
      if (source) materials.add(source);
    }
  });
  geometries.forEach(item => item.dispose());
  for (const material of materials) {
    for (const texture of Object.values(material)) if (texture?.isTexture) textures.add(texture);
    material.dispose();
  }
  textures.forEach(texture => { texture.dispose(); texture.source?.data?.close?.(); });
}

function contactMaterial() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r2 = ((x + .5 - size / 2) / (size / 2)) ** 2 + ((y + .5 - size / 2) / (size / 2)) ** 2;
      const i = 4 * (y * size + x);
      pixels.fill(255, i, i + 3);
      const patch = Math.exp(-5.4 * r2);
      const tire = Math.exp(-.075 * ((Math.abs(x-31.5)-11)**2+(Math.abs(y-31.5)-14)**2));
      pixels[i + 3] = Math.min(208, 126 * Math.max(0,1-r2)**2 + 72*patch + 120*tire);
    }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({ color: '#231950', map, transparent: true, depthWrite: false });
}

function cockpitParts(model) {
  let wheel;
  const lamps = [];
  model.traverse(node => {
    const name = key(node);
    if (name.includes('movingcockpitsteeringwheel')) wheel = node;
    if (name.startsWith('boostchargelamp')) lamps.push(node);
  });
  lamps.sort((a,b) => key(a).localeCompare(key(b), 'en', {numeric:true}));
  const materials = new Set();
  for (const lamp of lamps) lamp.traverse(part => {
    if (part.isMesh && part.material?.color) materials.add(part.material);
  });
  return { wheel, lamps, materials };
}

async function raceAssets(state, cameraMode, light, track) {
  const entries = [['track', 'tracks/' + state.track], ...state.racers.map(r => [r.id, 'cars/' + (r.driverID ?? r.id)])];
  if (cameraMode === 'cockpit') entries.push(['cockpit', 'cockpits/' + (state.racers[0].driverID ?? state.racers[0].id)]);
  const assets = new Map();
  const loaded = await Promise.allSettled(entries.map(async ([name,path])=>{
    if (assets.has(path)) return [name,(await assets.get(path)).clone(true)];
    const asset=loader.loadAsync(files(path+'.glb')).then(async ({scene})=>{
      await Promise.all([simplifyModel(scene,light), installStudio(scene,path,track,loader,textures)]);
      return scene;
    });
    assets.set(path,asset);
    return [name,await asset];
  }));
  const successful = loaded.filter(item => item.status === 'fulfilled').map(item => item.value);
  // The driver can still race overhead if the optional dashboard is unavailable.
  const failed = loaded.find((item, index) => item.status === 'rejected' && entries[index][0] !== 'cockpit');
  if (failed) {
    for (const [, model] of successful) disposeTree(model);
    throw new Error('Un modèle du circuit n’a pas pu être chargé.', { cause: failed.reason });
  }
  return new Map(successful);
}

// Warm just the next GLB in the browser's HTTP cache. Do not retain decoded
// geometry, textures, music or a second scene while the podium is open.
function prefetchTrack(id) {
  const link = document.createElement('link');
  if (!id || !link.relList.supports?.('prefetch') || navigator.connection?.saveData ||
      /2g/.test(navigator.connection?.effectiveType || '')) return;
  link.rel = 'prefetch'; link.as = 'fetch'; link.crossOrigin = 'anonymous';
  link.href = gameAssetURL(files('tracks/' + id + '.glb'));
  document.head.append(link);
  return link;
}

export async function makeRaceRenderer(canvas) {
  const query = new URLSearchParams(location.search);
  const forceWebGL = query.get('renderer') === 'webgl2';
  let lightProfile = query.get('quality') === 'low';
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: false, forceWebGL,
    powerPreference: 'high-performance' });
  await renderer.init();
  const gl = renderer.backend.gl;
  const gpuInfo = gl?.getExtension('WEBGL_debug_renderer_info');
  const adapter = renderer.backend.device?.adapterInfo;
  const gpuName = gpuInfo ? gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL) : adapter?.description;
  const software = adapter?.isFallbackAdapter === true ||
    /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render driver/i.test(gpuName || '');
  if (software) lightProfile = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .98;
  renderer.shadowMap.enabled = !lightProfile;
  renderer.shadowMap.type = T.PCFShadowMap;
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  const perspective = new T.PerspectiveCamera(72, 1, .015, 90);
  const overview = new T.OrthographicCamera(-6, 6, 4.2, -4.2, .015, 100);
  let current, version = 0, mode = 'overhead', withGhost = true, width = 0, height = 0;
  let previousEyeHeight, slowSeconds = 0, pixelRatio = 1;
  const mobile = matchMedia('(pointer:coarse)').matches;
  const maxRatio = Math.min(devicePixelRatio || 1, mobile ? 1.45 : 1.7);
  pixelRatio = software ? Math.min(.6, maxRatio) : lightProfile ? Math.min(1, maxRatio) : maxRatio;
  renderer.setPixelRatio(pixelRatio);
  const target = new T.Vector3(), look = new T.Vector3(), zAxis = new T.Vector3(0, 0, 1), turn = new T.Quaternion();
  const yaw = new T.Quaternion(), yAxis = new T.Vector3(0,1,0);
  function resize() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (w !== width || h !== height) {
      width = w; height = h;
      renderer.setSize(w, h, false); perspective.aspect = w / h; perspective.updateProjectionMatrix();
    }
    return w / h;
  }
  function clear() {
    version++;
    if (current) {
      current.prefetch?.remove();
      current.scene.environment?.dispose();
      current.keyLight.shadow.dispose();
      if (current.cockpit) { perspective.remove(current.cockpit); disposeTree(current.cockpit); }
      disposeTree(current.scene);
      perspective.clear();
      perspective.removeFromParent();
      current = null;
    }
  }
  async function load(state,catalog) {
    clear();
    const generation = version;
    if (state.duel) mode = 'overhead';
    const original = catalog?.tracks.find(t=>t.id===state.track);
    const models = await raceAssets(state, mode, lightProfile, original);
    if (generation !== version) { for (const model of models.values()) disposeTree(model); return; }
    const scene = new T.Scene();
    const profile = lighting[state.track];
    const circuit=state.seasonTrack ?? original;
    const course=courseArt(scene,models.get('track'),original,circuit,profile,lightProfile);
    scene.background = new T.Color(profile.sky);
    if (software) {
      for (const model of models.values()) useDiffuseLighting(model);
    } else {
      scene.environment = studioEnvironment(profile);
    }
    scene.environmentIntensity = .78;
    const keyLight = new T.DirectionalLight(profile.sun, 2.18);
    keyLight.castShadow = !lightProfile;
    keyLight.shadow.mapSize.set(1024, 1024);
    Object.assign(keyLight.shadow.camera, { near: .1, far: 68, left: -9, right: 9, top: 9, bottom: -9 });
    keyLight.shadow.bias = -.0004; keyLight.shadow.normalBias = .018;
    scene.add(keyLight, keyLight.target, new T.HemisphereLight('#fff6ec', '#7b70ac', software ? 1.03 : .39));
    const fill = new T.DirectionalLight('#bbc1ff', .62);
    fill.position.set(-profile.direction[0]*6, 3, -profile.direction[2]*6); scene.add(fill);
    const track = models.get('track'), enclosures = [];
    track.traverse(node => {
      if (node.isMesh) { node.receiveShadow = true; node.castShadow = !node.material?.transparent; }
      if (key(node).includes('cockpitenclosure') || key(node).includes('firstpersonroomenclosure')) enclosures.push(node);
      if (key(node).includes('indicator')) node.visible = false;
      if ((state.mode === 'freeLaps' || state.seasonTrack) && key(node).startsWith('zonerouteguide')) node.visible = false;
    });
    track.traverse(node => {
      if (/^zone(flatart|routeguide|surroundings)/.test(key(node))) node.traverse(child => { if (child.isMesh) child.castShadow = false; });
    });
    scene.add(track);
    const cars = new Map();
    const shade = contactMaterial(), patch = new T.PlaneGeometry(.9, .68);
    const rescueRim = new T.TorusGeometry(.37, .016, 8, 40);
    rescueRim.rotateX(-Math.PI / 2);
    const beaconGeometry = new T.BoxGeometry(.07, .11, .028);
    const rimMaterial = new T.MeshBasicMaterial({color: 0xffe24b});
    const beaconMaterial = new T.MeshBasicMaterial({color: 0xfff3b5});
    for (const racer of state.racers) {
      const object = models.get(racer.id);
      const rescue = new T.Group();
      const rim = new T.Mesh(rescueRim, rimMaterial);
      rim.position.y = .018;
      rescue.add(rim);
      for (const side of [-1, 1]) {
        const tab = new T.Mesh(beaconGeometry, beaconMaterial);
        tab.position.set(0, .065, side * .37);
        rescue.add(tab);
      }
      rescue.visible = false;
      scene.add(rescue);
      const wheels = [], brakes = [], jets = [], heads = [];
      const headNames = ['lolastarhelmet','driverhead','maliablondewithtranslucentglasses','pampygoldenretrieverpassenger'];
      object.traverse(node => {
        if (node.isMesh) { node.castShadow = !node.material?.transparent; node.receiveShadow = true; }
        const name = key(node);
        if (node.name.toLowerCase().startsWith('wheel-')) wheels.push({ node, rest: node.quaternion.clone(),front:node.position.x>0 });
        if (headNames.includes(name)) heads.push({ node, rest: node.quaternion.clone() });
        if (name.includes('carbrakelamps')) brakes.push(node);
        if (name.includes('carturboglow')) jets.push(node);
      });
      const root = object.children[0] ?? object, suspension = new T.Group();
      for (const part of [...root.children]) {
        if (!wheels.some(w => w.node === part)) suspension.add(part);
      }
      root.add(suspension);
      const pivots = [...heads,...wheels].map(part=>part.node);
      if (lightProfile) {
        bakePaint(suspension,true,new Set([...pivots,...brakes,...jets]));
        for(const pivot of pivots)bakePaint(pivot,true);
      }
      if (['raid','sprint'].includes(racer.bodyKit)) suspension.add(bodyKit(racer.bodyKit,lightProfile));
      const pose = new T.Group(); pose.rotation.order = 'YZX'; pose.add(object); scene.add(pose);
      const contact = new T.Mesh(patch, shade.clone());
      contact.rotation.order = 'YZX';
      scene.add(contact);
      cars.set(racer.id, { pose, contact, rescue, wheels, heads, suspension, brakes, jets, lastSpeed: undefined, wheelAngle: 0, tilt: 0, compression: 0, airborne: false, steering:0, roll:0 });
    }
    let ghost;
    if (state.mode === 'timeTrial') {
      ghost = models.get(state.racers[0].id).clone(true);
      const glass = new T.MeshBasicMaterial({ color: '#bdfbff', transparent: true, opacity: .25, depthWrite: false });
      ghost.traverse(node => { if (node.isMesh) { node.material = glass; node.castShadow = false; node.receiveShadow = false; } });
      ghost.visible = false; scene.add(ghost);
    }
    const cockpit = models.get('cockpit');
    const cockpitUnavailable = mode === 'cockpit' && !cockpit;
    if (cockpitUnavailable) mode = 'overhead';
    if (cockpit) perspective.add(cockpit);
    scene.add(perspective);
    current = { scene, cars, enclosures, ghost, cockpit, cockpitUnavailable, gauges: cockpit && cockpitParts(cockpit),
      duel:state.duel, nextTrack:catalog?.cups?.[state.mode]?.[state.round],
      effects:raceEffects(scene,perspective,state,circuit,lightProfile),course,
      keyDirection: new T.Vector3(...profile.direction).multiplyScalar(15), keyLight, trackID: state.track,
      player:state.racers[0].driverID ?? state.racers[0].id, cockpitPending: false };
    previousEyeHeight = undefined;
    resize();
  }
  function cameraMode() {
    return mode === 'cockpit' && current?.cockpit ? 'cockpit' : 'overhead';
  }
  function setCamera(value) {
    mode = value === 'cockpit' && !current?.duel ? 'cockpit' : 'overhead';
    const race = current;
    if (race) race.cockpitUnavailable = false;
    if (mode === 'cockpit' && race && !race.cockpit && !race.cockpitPending) {
      race.cockpitPending = true;
      return loader.loadAsync(files('cockpits/' + race.player + '.glb')).then(async gltf => {
        await simplifyModel(gltf.scene,lightProfile);
        if (current !== race) { disposeTree(gltf.scene); return; }
        if (software) useDiffuseLighting(gltf.scene);
        race.cockpit = gltf.scene; race.gauges = cockpitParts(gltf.scene); perspective.add(gltf.scene);
      }).catch(() => {
        if (current !== race || mode !== 'cockpit') return;
        mode = 'overhead';
        race.cockpitUnavailable = true;
      }).finally(() => { race.cockpitPending = false; });
    }
  }
  function draw(state, dt, reduced, input = {}) {
    if (!current) return;
    reduced ||= preferences.calm;
    const aspect = resize();
    const { scene, cars, ghost, keyLight, gauges } = current;
    const driverView = cameraMode() === 'cockpit', c = state.camera, player = state.racers[0];
    current.enclosures.forEach(node => { node.visible = driverView; });
    if (current.cockpit) current.cockpit.visible = driverView;
    for (const racer of state.racers) {
      const car = cars.get(racer.id);
      car.pose.visible = (!racer.eliminated || racer.falling) && !(driverView && racer.id === player.id);
      car.pose.position.set(racer.x / 100, racer.height + racer.rescueLift, -racer.y / 100);
      car.pose.scale.setScalar(racer.rescueScale);
      car.rescue.visible = !!racer.rescueMark;
      if (racer.rescueMark) {
        const mark = racer.rescueMark;
        car.rescue.position.set(mark.x, mark.y, mark.z);
        car.rescue.scale.setScalar(mark.scale);
      }
      car.contact.visible = car.pose.visible && !racer.falling;
      car.contact.position.set(car.pose.position.x, racer.height - racer.jumpHeight * .65 + .009, car.pose.position.z);
      car.contact.rotation.set(-Math.PI/2,racer.heading,racer.pitch,'YZX');
      car.contact.material.opacity = 1 - racer.jumpHeight * .74;
      car.contact.scale.setScalar(1+racer.jumpHeight*.38);
      car.pose.rotation.set(0, racer.heading,
        racer.pitch + racer.rescueRoll, 'YZX');
      const elapsed = Math.min(dt, .1), airborne = racer.jumpHeight > .02;
      const delta=racer.heading-(car.previousHeading??racer.heading);
      const rate=elapsed>0?Math.atan2(Math.sin(delta),Math.cos(delta))/elapsed:0;
      car.previousHeading=racer.heading;
      const steer=Math.atan2(.31*rate,Math.max(.45,racer.speed/100));
      car.steering += (T.MathUtils.clamp(steer,-.48,.48)-car.steering)*(1-Math.exp(-elapsed*18));
      car.wheelAngle = (car.wheelAngle + elapsed * racer.speed / 7.8) % (2 * Math.PI);
      turn.setFromAxisAngle(zAxis, -car.wheelAngle);
      yaw.setFromAxisAngle(yAxis,car.steering);
      for (const wheel of car.wheels) {
        wheel.node.quaternion.multiplyQuaternions(turn, wheel.rest);
        if (wheel.front) wheel.node.quaternion.premultiply(yaw);
      }
      if (reduced || racer.falling) { car.compression = 0; car.tilt = 0; }
      else if (elapsed > 0) {
        if (car.airborne && !airborne) car.compression = -.022;
        car.compression *= Math.exp(-elapsed * 11);
        const acceleration = (racer.speed - (car.lastSpeed ?? racer.speed)) / elapsed;
        const tilt = T.MathUtils.clamp(acceleration * .00022, -.10, .08) + (racer.jumpHeight || 0) * .07;
        car.tilt += (tilt - car.tilt) * (1 - Math.exp(-elapsed * 12));
      }
      car.airborne = airborne; car.suspension.position.y = car.compression; car.suspension.rotation.z = car.tilt;
      const targetRoll=T.MathUtils.clamp(-rate*racer.speed*.00014,-.095,.095);
      car.roll=reduced||airborne||racer.falling?0:T.MathUtils.lerp(car.roll,targetRoll,1-Math.exp(-elapsed*10));
      car.suspension.rotation.x=car.roll;
      turn.setFromAxisAngle(zAxis, -car.tilt * .7);
      if(!reduced)turn.premultiply(yaw.setFromAxisAngle(yAxis,car.steering*.45));
      car.heads.forEach(head => head.node.quaternion.multiplyQuaternions(turn, head.rest));
      car.brakes.forEach(node => { node.visible = racer.speed > 10 && car.lastSpeed - racer.speed > 90 * dt; });
      car.jets.forEach(node => { node.visible = racer.boosting; });
      car.lastSpeed = racer.speed;
    }
    if (ghost) {
      ghost.visible = withGhost && !!state.ghost;
      if (state.ghost) {
        ghost.position.set(state.ghost.x / 100, state.ghost.height, -state.ghost.y / 100);
        ghost.rotation.y = state.ghost.heading;
      }
    }
    const shadowX = Math.round(c.x * 32) / 32, shadowZ = Math.round(c.z * 32) / 32;
    keyLight.target.position.set(shadowX, c.y, shadowZ); keyLight.position.copy(keyLight.target.position).add(current.keyDirection);
    if (driverView) {
      perspective.position.fromArray(c.eye); look.fromArray(c.forward).add(perspective.position); perspective.lookAt(look);
      if (Math.abs(perspective.fov - c.fov) > .02) { perspective.fov = c.fov; perspective.updateProjectionMatrix(); }
      if (gauges?.wheel) gauges.wheel.rotation.z = reduced ? 0 : .46 * (input.steering || 0);
      if (gauges && gauges.state !== player.turboState) {
        gauges.state = player.turboState;
        const color = player.turboState === 'active' ? '#54eaff' : player.turboState === 'ready' ? '#79f6cc' : '#ffe43b';
        for (const material of gauges.materials) material.color.set(color);
      }
      gauges?.lamps.forEach((lamp, i) => { lamp.visible = player.boost * gauges.lamps.length > i; });
    } else {
      previousEyeHeight = previousEyeHeight === undefined || reduced ? c.y : T.MathUtils.lerp(previousEyeHeight, c.y, 1 - Math.exp(-dt * 6));
      target.set(c.x, previousEyeHeight, c.z);
      overview.position.copy(target).add(look.set(0, 9, 9 * .26795));
      overview.lookAt(target);
      overview.top = c.height / 2; overview.bottom = -overview.top;
      overview.left = -overview.top * aspect; overview.right = -overview.left; overview.updateProjectionMatrix();
    }
    current.course(state,driverView);
    current.effects(state,input,dt,height,driverView,reduced,lightProfile);
    if (state.phase === 'roundOver' && current.nextTrack) {
      current.prefetch = prefetchTrack(current.nextTrack);
      current.nextTrack = null;
    }
    const threshold = pixelRatio > .8 ? 1 / 41 : 1 / 27;
    if (dt > threshold) slowSeconds += Math.min(dt, .1);
    else slowSeconds = Math.max(0, slowSeconds - dt * .7);
    if (slowSeconds > 2) {
      slowSeconds = 0;
      if (pixelRatio > .8) {
        pixelRatio = Math.max(.8, pixelRatio * .85);
        renderer.setPixelRatio(pixelRatio);
      } else if (!lightProfile) {
        lightProfile = true;
        keyLight.castShadow = false;
        renderer.shadowMap.enabled = false;
      }
    }
    // Resizing the drawing buffer clears it. Draw after applying any resolution change.
    renderer.render(scene, driverView ? perspective : overview);
  }
  return { backend, load, draw, clear, setCamera, setGhost(value) { withGhost = !!value; },
    get cameraMode() { return cameraMode(); },
    get cockpitUnavailable() { return !!current?.cockpitUnavailable; },
    dispose() { clear(); renderer.dispose(); } };
}
