import * as T from 'three/webgpu';
import { gameAssetURL } from './asset-url.js';
import { installCrew } from './crew-art.js';
import { simplifyModel, bakePaint, bodyKit } from './studio-models.js';

// Load just the two self-contained GLBs. A cancelled request mustn't hold up
// the race loader's next request for the same URL or attach to a newer car.
async function loadCrew(driver, loader, signal, disposeTree) {
  const parts = await Promise.allSettled(['models/cars', 'studio'].map(async folder => {
    const url = gameAssetURL('./'+folder+'/'+driver+'.glb');
    const response = await fetch(url, {signal});
    if (!response.ok) throw new Error('Missing car model');
    const data = await response.arrayBuffer();
    signal.throwIfAborted();
    return (await loader.parseAsync(data, new URL('.',url).href)).scene;
  }));
  const [car, crew] = parts.map(part => part.value);
  if (!signal.aborted && car && crew && installCrew(car, driver, crew)) return car;
  if (car) disposeTree(car);
  if (crew) disposeTree(crew);
  throw new Error('Incomplete crew');
}

function backdrop() {
  const sky = document.createElement('canvas');
  sky.width = 512; sky.height = 384;
  const ctx = sky.getContext('2d');
  const halo = ctx.createRadialGradient(245,180,10,245,180,312);
  halo.addColorStop(0,'#699fea');
  halo.addColorStop(.54,'#354a9c');
  halo.addColorStop(1,'#0c163e');
  ctx.fillStyle = halo;
  ctx.fillRect(0,0,512,384);
  const texture = new T.CanvasTexture(sky);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// Same stepped plinth and camera as CarShowcase in RaceWorld.swift.
function plinth(scene, kit) {
  const accent = kit === 'raid' ? 0xfff0cf : kit === 'sprint' ? 0x48eedc : 0xffd06b;
  const cylinder = new T.CylinderGeometry(.5,.5,1,96);
  function layer(diameter, height, y, color, roughness) {
    const tier = new T.Mesh(cylinder, new T.MeshStandardMaterial({color, roughness, metalness:.46}));
    tier.scale.set(diameter,height,diameter);
    tier.position.y = y;
    tier.receiveShadow = true;
    scene.add(tier);
  }
  layer(.85, .037, -.052, 0x1c244f, .27);
  layer(.847, .012, -.028, accent, .19);
  layer(.823, .024, -.012, 0x464f83, .28);
  layer(.742, .003, .001, 0x9fabd5, .38);
}

export function showroomCamera() {
  const camera = new T.OrthographicCamera(-.4*4/3,.4*4/3,.4,-.4,.01,10);
  camera.position.set(.96,.79,1.08);
  camera.lookAt(0,.13,0);
  return camera;
}

// The race is stopped. Borrow its renderer, never a second GPU context.
// Only the selected car is resident and nothing animates at rest.
export async function prepareShowroom(driver, kit, signal,
    {renderer, loader, light, disposeTree, environment, contactMaterial}) {
  const car = await loadCrew(driver, loader, signal, disposeTree);
  const scene = new T.Scene();
  scene.add(car);
  const sun = new T.DirectionalLight(0xffecd2, 2.5);
  let restore, reflections;
  function release() {
    restore?.();
    sun.shadow.dispose();
    reflections?.dispose();
    scene.background?.dispose();
    disposeTree(scene);
  }
  try {
    await simplifyModel(car, light);
    signal.throwIfAborted();
    if (kit === 'raid' || kit === 'sprint') car.add(bodyKit(kit,light));
    bakePaint(car,light);
    car.traverse(part => {
      if (!part.isMesh) return;
      part.castShadow = !part.material.transparent;
      part.receiveShadow = true;
    });
    // contactMaterial's four patches are centred 11 and 14 texels from
    // the middle of a 64 px texture. Project them under the actual wheels.
    const contact = new T.Mesh(new T.PlaneGeometry(.155*64/11,.148*64/14),contactMaterial());
    contact.rotation.x = -Math.PI/2;
    contact.position.y = .003;
    car.add(contact);
    plinth(scene,kit);
    scene.background = backdrop();
    reflections = environment();
    scene.environment = reflections.texture;
    scene.environmentIntensity = .55;
    sun.position.set(1.6,2,-.55);
    sun.castShadow = !light;
    sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{near:.1,far:5,left:-.58,right:.58,top:.58,bottom:-.58});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = .0013;
    sun.shadow.bias = -.00016;
    sun.shadow.radius = 4;
    const rim = new T.DirectionalLight(0xb9edff,1.8);
    rim.position.set(-1,1,1);
    scene.add(sun, sun.target, rim, new T.HemisphereLight(0xfff6ec,0xffbfac,.4));
    const camera = showroomCamera();
    const size = renderer.getSize(new T.Vector2()), ratio = renderer.getPixelRatio();
    const {toneMappingExposure} = renderer, shadows = renderer.shadowMap.enabled;
    restore = () => {
      renderer.toneMappingExposure = toneMappingExposure;
      renderer.shadowMap.enabled = shadows;
      renderer.setDrawingBufferSize(size.x,size.y,ratio);
    };
    renderer.toneMappingExposure = .89;
    renderer.shadowMap.enabled = !light;
    signal.addEventListener('abort',release,{once:true});
    let width;
    return (degrees, cssWidth) => {
      if (signal.aborted) return;
      const next = Math.min(light ? 768 : 1280, Math.max(4,4*Math.round(cssWidth*devicePixelRatio/4)));
      if (next !== width) {
        width = next;
        renderer.setDrawingBufferSize(width,width*.75,1);
      }
      car.rotation.y = degrees*Math.PI/180;
      renderer.render(scene,camera);
    };
  } catch (error) {
    release();
    throw error;
  }
}
