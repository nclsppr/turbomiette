import { makeTireContact, contactInk, placeTireContact } from './tire-contact.js';
import { prepareShowroom } from './showroom.js';
import { gameAssetURL } from './asset-url.js';
import { CockpitCamera, OverviewCamera, cockpitParts, updateCockpit } from './race-camera.js';
import { renderQuality } from './render-quality.js';
import { sceneryMotion } from './scenery-motion.js';
import { VehicleGroup, alignVehicle, cacheRigidTransforms, crewPivot, updateVehicleMotion, vehicleRadius, vehicleStep } from './vehicle-motion.js';
import { addBrakeStrip, carLights } from './car-lights.js';
import { makeGhost, updateGhost } from './ghost-art.js';
import { rescuePrints, rescueTemplate, updateRescue } from './rescue-art.js';
import { raceEffects } from './race-effects.js';
import { preferences } from './race-settings.js';
import { simplifyModel, distantRoom, compactPrimitives, shareTrackTextures, bakePaint, instancePaint, instanceWheels, bodyKit, kitColors, paintPanels } from './studio-models.js';
import { courseArt, loadGateArt } from './course-art.js';
import { installStudio, optional } from './studio-art.js';
import { loadTrack } from './track-decor.js';
import { tightenTrackBounds } from './track-culling.js';
import { lighting } from './light-rig.js';
import { addFloorLight, dioramaSurround } from './floor-light.js';
import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loadingManager = new T.LoadingManager().setURLModifier(url => gameAssetURL(url));
const textures = new T.TextureLoader(loadingManager);
const files = path => new URL('./models/' + path, document.baseURI).href;
const key = node => node.name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Stabilise in the sun's coordinate system. Rounding world X/Z instead
// lets the shadow crawl diagonally across the painted lines as the car moves.
function shadowFrame(light,direction) {
  const sun=new T.Vector3(...direction).normalize();
  const right=new T.Vector3().crossVectors(light.shadow.camera.up,sun).normalize();
  const up=new T.Vector3().crossVectors(sun,right);
  const target=light.target.position, camera=light.shadow.camera;
  light.position.copy(sun).multiplyScalar(30);
  return (c,cockpit,aspect)=>{
    if (!light.castShadow) return;
    // A wide duel can show most of the course. Use discrete sizes to avoid
    // rescaling the map continuously while the drivers move apart.
    const half=c.height*Math.max(1,aspect)*.5;
    const radius=cockpit?10:half<=6?8:half<=11?13:half<=17?20:30;
    if(camera.right!==radius){
      Object.assign(camera,{left:-radius,right:radius,top:radius,bottom:-radius});
      camera.updateProjectionMatrix();
    }
    target.set(c.x,c.y,c.z);
    if(cockpit)target.set(c.eye[0]+c.forward[0]*5,c.y,c.eye[2]+c.forward[2]*5);
    const step=2*radius/light.shadow.mapSize.x;
    const x=target.dot(right),y=target.dot(up);
    target.addScaledVector(right,Math.round(x/step)*step-x).addScaledVector(up,Math.round(y/step)*step-y);
    light.position.copy(target).addScaledVector(sun,30);
  };
}

// The same HDR sources as StudioLighting.swift. Three.js measures azimuth
// from +X towards +Z. Vertical texture coordinates start at the south pole.
function studioEnvironment(renderer, profile) {
  const {bounce, outdoor, night, direction:[dx,dy,dz]}=profile;
  const w=256, h=128, pixels=new Uint16Array(w*h*4);
  const u0=.5+Math.atan2(dz,dx)/(2*Math.PI);
  const v0=.5-Math.atan2(dy,Math.hypot(dx,dz))/Math.PI;
  const beam=(d,width,power=2)=>Math.exp(-((d/width)**power));
  const across=Array.from({length:w},(_,x)=>{
    const u=x/(w-1)-u0;
    const gap=offset=>Math.abs(u-offset-Math.round(u-offset));
    if(outdoor){
      const flashes=Math.max(0,Math.cos(u*Math.PI*(night?24:12)))**(night?6:3);
      const leaves=profile===lighting['forest-picnic'] ? .68+.32*flashes : 1;
      return [beam(gap(0),.09)*leaves,beam(gap(.49),.065,4),flashes,0];
    }
    return [beam(gap(0),.095,8)*Math.min(1,gap(0)/.007),beam(gap(.29),.042,8),
      beam(gap(-.38),.022,4),beam(gap(.48),.23)];
  });
  const rgb=(channels,f)=>channels.map(x=>x*f);
  const daylight=night ? .45 : 1;
  for(let y=0;y<h;y++){
    const v=1-y/(h-1),fade=Math.min(1,10*v,10*(1-v));
    let base,key,rim,edge,wall;
    if(outdoor){
      const horizon=beam(v-.48,.17);
      base=bounce.map((b,k)=>b*.65+daylight*([.32,.40,.62][k]*(1-v)+[.72,.64,.48][k]*horizon));
      key=rgb(night?[.62,.78,1]:[1,.86,.68],4*beam(v-v0,.09));
      rim=rgb([.42,.62,1],beam(v-.40,.042,4));
      edge=rgb([1,.63,.28],beam(v-.445,.015)*(night?3.2:1.15));
      wall=[0,0,0];
    }else{
      const window=beam(v-.34,.15,8)*Math.min(1,Math.abs(v-.34)/.012);
      base=[.09,.10,.16].map((b,k)=>b+[.29,.32,.38][k]*Math.max(0,1-v*1.6));
      key=rgb([1,.92,.76],profile.window*window);
      rim=rgb([.46,.70,1],2.2*beam(v-.31,.16,8));
      edge=rgb([1,.47,.25],1.3*beam(v-.45,.2,8));
      wall=rgb(bounce,1.25*beam(v-.58,.21));
    }
    for(let x=0;x<w;x++){
      const [a,b,c,d]=across[x],i=(y*w+x)*4;
      for(let k=0;k<3;k++){
        const light=key[k]*a+rim[k]*b+edge[k]*c+wall[k]*d;
        pixels[i+k]=T.DataUtils.toHalfFloat(base[k]+fade*light);
      }
      pixels[i+3]=T.DataUtils.toHalfFloat(1);
    }
  }
  const image=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
  image.mapping=T.EquirectangularReflectionMapping;
  image.needsUpdate=true;

  // Generate the reflections explicitly. Disposing the input panorama alone
  // leaves Three's temporary cube, geometry and uniforms alive per selection.
  // Only the filtered cube belongs to the scene.
  const generator = new T.PMREMGenerator(renderer);
  try {
    return generator.fromEquirectangular(image);
  } finally {
    generator.dispose();
    image.dispose();
  }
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

async function raceAssets(state, entries, light, track, loader, tick) {
  const assets = new Map();
  const tasks = entries.map(async ([name,path])=>{
    if (assets.has(path)) return [name,(await assets.get(path)).clone(true)];
    const url=files(path+'.glb');
    const model=name==='track' ? loadTrack(state.track,url,loader,textures,disposeTree) : loader.loadAsync(url);
    const asset=model.then(async ({scene,models=loader,images=textures,baked})=>{
      const [simplified, complete, map]=await Promise.all([
        simplifyModel(scene,light), installStudio(scene,path,track,models,images),
        baked ? optional(baked) : null
      ]);
      compactPrimitives(simplified);
      if (name==='track') shareTrackTextures(scene);
      if(complete) addFloorLight(scene,state.track,map,light);
      else map?.dispose();
      return scene;
    });
    assets.set(path,asset);
    return [name,await asset];
  });
  const loaded = await Promise.allSettled(tasks.map(task=>task.finally(tick)));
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
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: false, forceWebGL,
    powerPreference: 'high-performance' });
  await renderer.init();
  const gl = renderer.backend.gl;
  const loader = new GLTFLoader(loadingManager).setMeshoptDecoder(MeshoptDecoder);
  // Safari WebGL can upload an empty ImageBitmap without reporting an error.
  // Use the same HTML image path as the working floor decals, including for
  // embedded GLB images (blob URLs). Keep material maps, shadows and IBL.
  if (gl && navigator.vendor?.startsWith('Apple')) {
    loader.register(parser => {
      parser.textureLoader = textures;
      return { name: 'TurboMietteWebGLImages' };
    });
  }
  const gpuInfo = gl?.getExtension('WEBGL_debug_renderer_info');
  const adapter = renderer.backend.device?.adapterInfo;
  const gpuName = gpuInfo ? gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL) : adapter?.description;
  const software = adapter?.isFallbackAdapter === true ||
    /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render driver/i.test(gpuName || '');
  const quality = renderQuality({deviceRatio: devicePixelRatio, mobile: matchMedia('(pointer:coarse)').matches,
    low: query.get('quality') === 'low', software});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .98;
  renderer.shadowMap.type = T.PCFShadowMap;
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  const perspective = new CockpitCamera(72, 1, .015, 90);
  const overview = new OverviewCamera();
  let current, version = 0, mode = 'overhead', withGhost = true, width = 0, height = 0;
  renderer.setPixelRatio(quality.ratio);
  // Measure the actual phone safe area, translated text and touch layout
  // on resize, without forcing layout on every rendered frame.
  const duelObserver = new ResizeObserver(measureDuel);
  function measureDuel() {
    if (!current?.duel) return;
    const h = canvas.clientHeight;
    if (!h) return;
    const {hud,touch} = current;
    const top = hud ? hud.offsetTop + hud.offsetHeight : 0;
    const bottom = touch?.offsetHeight ? h - touch.offsetTop : 0;
    overview.setDuelInsets(h,top,bottom);
  }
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
      duelObserver.disconnect();
      current.prefetch?.remove();
      current.reflections?.dispose();
      current.keyLight.shadow.dispose();
      if (current.cockpit) { perspective.remove(current.cockpit); disposeTree(current.cockpit); }
      disposeTree(current.scene);
      perspective.clear();
      perspective.removeFromParent();
      current = null;
    }
  }
  async function load(state,catalog,onProgress) {
    clear();
    quality.startRace();
    const lightProfile = quality.light;
    renderer.shadowMap.enabled = !lightProfile;
    const generation = version;
    if (state.duel) mode = 'overhead';
    const original = catalog?.tracks.find(t=>t.id===state.track);
    const circuit=state.seasonTrack ?? original;
    const loadPrint = name => optional(textures.loadAsync(new URL('./studio/'+name,document.baseURI).href));
    const entries = [['track','tracks/'+state.track], ...state.racers.map(r=>[r.id,'cars/'+(r.driverID ?? r.id)])];
    if (mode==='cockpit') entries.push(['cockpit','cockpits/'+(state.racers[0].driverID ?? state.racers[0].id)]);
    // Count prepared models, the two sets of decals, then scene assembly.
    // A cached car still needs its own clone. Optional art can use a fallback.
    const total=entries.length+3;
    let done=0;
    function tick() {
      if (generation===version) onProgress?.(++done,total);
    }
    onProgress?.(done,total);
    const [models,approaches,rescueMaps] = await Promise.all([
      raceAssets(state, entries, lightProfile, original, loader, tick),
      Promise.resolve(loadGateArt(circuit,loadPrint)).finally(tick),
      Promise.all(rescuePrints.map(loadPrint)).finally(tick)
    ]);
    if (generation !== version) {
      for (const model of models.values()) disposeTree(model);
      for (const texture of [...approaches,...rescueMaps]) texture?.dispose();
      return;
    }
    const scene = new T.Scene();
    const profile = lighting[state.track];
    renderer.toneMappingExposure = profile.night ? .89 : .96;
    const course=courseArt(scene,models.get('track'),original,circuit,profile,lightProfile,
      approaches,state.mode==='sprint',state.mode==='freeLaps');
    scene.background = new T.Color(profile.sky);
    if (software) {
      for (const model of models.values()) useDiffuseLighting(model);
    }
    scene.environmentIntensity = profile.ambient;
    const keyLight = new T.DirectionalLight(profile.sun, profile.power);
    keyLight.castShadow = !lightProfile;
    keyLight.shadow.mapSize.set(1024, 1024);
    Object.assign(keyLight.shadow.camera, { near: .1, far: 68, left: -9, right: 9, top: 9, bottom: -9 });
    keyLight.shadow.bias = -.00022;
    keyLight.shadow.normalBias = .011;
    keyLight.shadow.radius = 2.4;
    scene.add(keyLight, keyLight.target, new T.HemisphereLight(profile.night?'#c3d6ff':'#fff6ec', profile.ground, software ? (profile.night ? .78 : .97) : .35));
    const fill = new T.DirectionalLight(profile.fill, profile.night ? .48 : .59);
    fill.position.set(-profile.direction[0]*6, 3, -profile.direction[2]*6); scene.add(fill);
    const track = models.get('track'), enclosures = [];
    const floorLight=track.getObjectByName('Floor light');
    track.traverse(node => {
      if (node.isMesh && node!==floorLight) {
        node.receiveShadow = true;
        node.castShadow = !node.material?.transparent && !/^Studio.*(Ground|Base|Apron)$/.test(node.name);
      }
      if (key(node).includes('cockpitenclosure') || key(node).includes('firstpersonroomenclosure')) enclosures.push(node);
      if (key(node).includes('indicator')) node.visible = false;
      if ((state.mode === 'freeLaps' || state.seasonTrack) && key(node).startsWith('zonerouteguide')) node.visible = false;
    });
    track.traverse(node => {
      if (/^zone(flatart|routeguide|surroundings)/.test(key(node))) node.traverse(child => { if (child.isMesh) child.castShadow = false; });
    });
    scene.add(track);
    // A changing scene matrix would force every fixed descendant to
    // recompute its world transform on every render, even off screen.
    scene.matrixAutoUpdate = false;
    const cars = new Map();
    // Cars outside the picture can still cast shadows into it. Only
    // prepare bounds for races loaded without dynamic shadows.
    const cullCars = !keyLight.castShadow && state.racers.length > 1;
    let firstContact;
    const markers = rescueTemplate(rescueMaps);
    let ghost;
    for (const racer of state.racers) {
      const object = models.get(racer.id);
      if (racer.paint) paintPanels(object,catalog.drivers.find(d=>d.id===racer.driverID).factoryPaint,racer.paint);
      const rescue = markers.clone();
      scene.add(rescue);
      const wheels = [], brakes = [], jets = [], heads = [];
      object.traverse(node => {
        if (node.isMesh) { node.castShadow = !node.material?.transparent; node.receiveShadow = true; }
        const name = key(node);
        if (node.name.toLowerCase().startsWith('wheel-')) wheels.push({ node, rest: node.quaternion.clone(),front:node.position.x>0 });
        const head = crewPivot(node, name);
        if (head) heads.push(head);
        if (name.includes('carbrakelamps')) brakes.push(node);
        if (name.includes('carturboglow')) jets.push(node);
      });
      const root = object.children[0] ?? object, suspension = new T.Group();
      for (const part of [...root.children]) {
        if (!wheels.some(w => w.node === part)) suspension.add(part);
      }
      root.add(suspension);
      if (['raid','sprint'].includes(racer.bodyKit)) suspension.add(bodyKit(racer.bodyKit,lightProfile));
      // Low quality batches the fallback cabins into the chassis. Capture
      // their separate silhouettes first, with all custom parts in place.
      if (state.mode === 'timeTrial' && racer === state.racers[0] && (state.referenceTime != null || state.ghost)) {
        ghost = makeGhost(object);
        scene.add(ghost);
      }
      addBrakeStrip(suspension,brakes,racer.bodyKit);
      const pivots = [...heads,...wheels].map(part=>part.node);
      const independent = new Set([...pivots,...brakes,...jets]);
      if (lightProfile) {
        bakePaint(suspension,true,independent);
        for(const {node} of heads) bakePaint(node,true);
      } else instancePaint(suspension,independent);
      const updateWheels = instanceWheels(root,wheels,lightProfile);
      cacheRigidTransforms(object, new Set([suspension, ...pivots]));
      const pose = new VehicleGroup(); pose.rotation.order = 'YZX'; pose.add(object); scene.add(pose);
      const contact = makeTireContact(firstContact);
      firstContact ??= contact;
      contact.rotation.order = 'YZX';
      scene.add(contact);
      const radius = cullCars ? vehicleRadius(object,suspension) : Infinity;
      cars.set(racer.id, { pose, radius, contact, rescue, wheels, updateWheels, heads, suspension, lights:carLights(brakes,jets), lastSpeed: undefined, wheelAngle: 0, tilt: 0, compression: 0, airborne: false, steering:0, roll:0 });
    }
    const cockpit = models.get('cockpit');
    const cockpitUnavailable = mode === 'cockpit' && !cockpit;
    if (cockpitUnavailable) mode = 'overhead';
    if (cockpit) perspective.add(cockpit);
    scene.add(perspective);
    const primary = state.racers[0], kit = kitColors(primary.bodyKit);
    const livery = primary.paint ? {...kit,paint:primary.paint} : kit;
    current = { scene, cars, cullCars, enclosures, ghost, cockpit, cockpitUnavailable, livery, gauges: cockpit && cockpitParts(cockpit, livery, lightProfile),
      duel:state.duel, nextTrack:catalog?.cups?.[state.mode]?.[state.round],
      scenery:sceneryMotion(track,state.track,lightProfile,ghost),
      course,
      surround:dioramaSurround(scene,state.track),
      shadows:shadowFrame(keyLight,profile.direction), keyLight, floorLight, trackID: state.track,
      player:state.racers[0].driverID ?? state.racers[0].id, cockpitPending: false };
    // Freeze only after sceneryMotion has installed the weather mesh.
    // During the race its instance buffer changes, its transform stays fixed.
    tightenTrackBounds(track,true);
    if (profile.outdoor || state.mode!=='freeLaps') {
      const arrows=state.track==='garage-workshop' ? scene.getObjectByName('Garage arrows') : null;
      current.ink=contactInk(track,state.track,arrows);
    }
    current.effects=raceEffects(scene,state,lightProfile,cars,circuit?.mapSurfaces,current.ink);
    if (lightProfile && state.duel && (state.track==='breakfast' || state.track==='garage-workshop' || state.track==='unicorn-bedroom')) {
      for (const node of enclosures) node.visible=false;
      current.distant=distantRoom(scene,track);
    }
    if (!software) {
      current.reflections = studioEnvironment(renderer,profile);
      scene.environment = current.reflections.texture;
    }
    overview.resetHeight();
    if (state.duel && canvas.parentElement) {
      current.hud = canvas.parentElement.querySelector('.hud');
      current.touch = canvas.parentElement.querySelector('.touch');
      for (const el of [canvas,current.hud,current.touch]) if (el) duelObserver.observe(el);
      measureDuel();
    }
    resize();
    tick();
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
        await simplifyModel(gltf.scene,quality.light);
        if (current !== race) { disposeTree(gltf.scene); return; }
        if (software) useDiffuseLighting(gltf.scene);
        race.cockpit = gltf.scene; race.gauges = cockpitParts(gltf.scene, race.livery, quality.light); perspective.add(gltf.scene);
      }).catch(() => {
        if (current !== race || mode !== 'cockpit') return;
        mode = 'overhead';
        race.cockpitUnavailable = true;
      }).finally(() => { race.cockpitPending = false; });
    }
  }
  const carView = new T.Frustum(), clip = new T.Matrix4(), bound = new T.Sphere();
  function draw(state, dt, reduced, input = {}, demo = false) {
    if (!current) return;
    reduced ||= preferences.calm;
    const aspect = resize();
    const { scene, cars, ghost, keyLight, gauges } = current;
    const driverView = cameraMode() === 'cockpit', c = state.camera, player = state.racers[0];
    current.enclosures.forEach(node => { node.visible = driverView; });
    perspective.visible = driverView;
    overview.follow(c, aspect, dt, reduced, driverView, state.duel ? state.racers : null);
    if (driverView) {
      perspective.follow(c);
      updateCockpit(gauges, c, player, reduced, input.steering);
    }
    const camera = driverView ? perspective : overview;
    if (current.cullCars) {
      camera.updateWorldMatrix(false,false);
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      carView.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
    }
    const step = vehicleStep(current, state, dt);
    for (const racer of state.racers) {
      const car = cars.get(racer.id);
      car.pose.visible = (!racer.eliminated || racer.falling) && !(driverView && racer.id === player.id);
      car.pose.position.set(racer.x / 100, racer.height + (racer.chassisLift ?? 0) + racer.rescueLift, -racer.y / 100);
      car.pose.scale.setScalar(racer.rescueScale);
      updateRescue(car.rescue, racer);
      car.contact.visible = car.pose.visible && !racer.falling;
      if (car.contact.visible) placeTireContact(car.contact,racer,current.trackID,current.ink);
      // Keep the independent ground contact and advance the motion history.
      // Leave the first three units around the cockpit to Three's normal
      // per-part checks, including close passes behind the camera.
      if (car.pose.visible && Number.isFinite(car.radius) && car.pose.position.distanceToSquared(camera.position)>9) {
        bound.set(car.pose.position, car.radius * Math.abs(racer.rescueScale) + .001);
        car.pose.visible = carView.intersectsSphere(bound);
      }
      alignVehicle(car, racer);
      const controls = demo || racer.playerIndex == null ? null : racer.playerIndex === 1 ? input.second : input;
      car.lights(racer,controls,state.phase === 'racing',step,car.lastSpeed);
      updateVehicleMotion(car, racer, step, reduced);
    }
    if (ghost) updateGhost(ghost, state.ghost, player, driverView, withGhost);
    current.shadows(c,driverView,aspect);
    current.surround?.(c,overview,driverView);
    current.distant?.(overview);
    current.scenery(dt,reduced,quality.light,driverView?c.eye:null,camera,state.racers,current.cullCars ? clip : null);
    current.course(state,driverView);
    current.effects(state,input,dt,height,driverView,reduced,quality.light,overview,step);
    if (state.phase === 'roundOver' && current.nextTrack) {
      current.prefetch = prefetchTrack(current.nextTrack);
      current.nextTrack = null;
    }
    const ratio = quality.ratio;
    quality.sample(dt, performance.now(), !document.hidden && !state.paused);
    if (ratio !== quality.ratio) renderer.setPixelRatio(quality.ratio);
    if (quality.light && renderer.shadowMap.enabled) {
      keyLight.castShadow = false;
      if (current.floorLight) current.floorLight.material.opacity = 1;
      renderer.shadowMap.enabled = false;
    }
    // Resizing the drawing buffer clears it. Draw after applying any resolution change.
    renderer.render(scene, camera);
  }
  function showroom(driver,kit,signal,paint) {
    return prepareShowroom(driver,kit,signal,{
      renderer, loader, light:quality.light, disposeTree, paint, calm:preferences.calm,
      environment:()=>studioEnvironment(renderer,lighting.breakfast)
    });
  }
  return { backend, load, draw, clear, showroom, setCamera, setGhost(value) { withGhost = !!value; },
    // A second download can fail between two HUD frames. Toggle the actual
    // request so retry works immediately and a pending load can be cancelled.
    flipCamera() {
      setCamera(mode === 'cockpit' ? 'overhead' : 'cockpit');
      return mode;
    },
    get ghostEnabled() { return withGhost; },
    get cameraMode() { return cameraMode(); },
    get cockpitUnavailable() { return !!current?.cockpitUnavailable; },
    dispose() { clear(); renderer.dispose(); } };
}
