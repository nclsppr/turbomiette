import { makeGaragePlinth } from './garage-plinth.js';
import { addBrakeStrip } from './car-lights.js';
import { makeTireContact } from './tire-contact.js';
import * as T from 'three/webgpu';
import { gameAssetURL } from './asset-url.js';
import { installCrew } from './crew-art.js';
import { simplifyModel, bakePaint, bodyKit, paintPanels } from './studio-models.js';
import backdropArt from '../../Sources/TurboMiette/GarageBackdrop.json' with {type:'json'};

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

function backdrop(driver) {
  const sky = document.createElement('canvas');
  sky.width = 384; sky.height = 288;
  const ctx = sky.getContext('2d');
  ctx.scale(.75,.75);
  const halo = ctx.createRadialGradient(245,180,10,245,180,312);
  const team = backdropArt.drivers[driver];
  const colors = team?.halo ?? ['699fea','354a9c','0c163e'];
  halo.addColorStop(0,'#'+colors[0]);
  halo.addColorStop(.54,'#'+colors[1]);
  halo.addColorStop(1,'#'+colors[2]);
  ctx.fillStyle = halo;
  ctx.fillRect(0,0,512,384);
  // Bake the team pennant, racing checks and floor into the existing sky.
  // No new textures, meshes or drawing work when the turntable moves.
  if (team) {
    for (const {ink,alpha,paths} of backdropArt.layers) {
      ctx.fillStyle='#'+(team[ink] ?? ink);
      ctx.globalAlpha=alpha;
      ctx.beginPath();
      for (const polygon of paths ?? team.mark) {
        ctx.moveTo(polygon[0],polygon[1]);
        for (let i=2;i<polygon.length;i+=2) ctx.lineTo(polygon[i],polygon[i+1]);
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
    ctx.globalAlpha=1;
  }
  // Ground the disc on a soft ellipse without adding a shadow pass.
  ctx.translate(256,283);
  ctx.scale(1,.42);
  const base = ctx.createRadialGradient(0,0,126,0,0,242);
  base.addColorStop(0,'#020525ef');
  base.addColorStop(.6,'#020525a8');
  base.addColorStop(1,'#02052500');
  ctx.fillStyle=base;
  ctx.fillRect(-244,-244,488,488);
  const texture = new T.CanvasTexture(sky);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// Local portrait centres in metres. Leave room for the dashboard below
// each face and centre Malia and Pampy together across the bench.
const portraits = {
  rita:[-.110,.275], lola:[-.078,.275], gigi:[-.041,.250], papi:[.148,.240],
  bob:[-.049,.250], prune:[-.067,.245], baron:[-.064,.250], malia:[-.025,.245]
};

// +X is the nose of the car. In portrait view the camera stays just
// off-axis. A positive turn of the plinth brings its +Z side into view.
const portraitSide = .268;
const portraitAzimuth = Math.atan(portraitSide);

export function portraitPose(car) {
  const driver = car.getObjectByName('Driver head');
  const pampy = car.getObjectByName('Pampy golden retriever passenger');
  const rest = driver.quaternion.clone(), dogRest = pampy?.quaternion.clone();
  const rotation = new T.Euler(0,0,0,'YZX');
  return (angle, active) => {
    if (!active) {
      driver.quaternion.copy(rest);
      if (pampy) pampy.quaternion.copy(dogRest);
      return;
    }
    // Ease back to the original pose as the camera moves behind the
    // seats. Derive each pose from the original, even after many turns.
    const bearing = angle + portraitAzimuth;
    const front = (1 + Math.cos(bearing)) / 2;
    const turn = -Math.sin(bearing) * front;
    rotation.set(0, .34 * turn, .055 * front);
    driver.quaternion.setFromEuler(rotation).multiply(rest);
    if (pampy) {
      // Tilt away from Malia, keeping the ear clear of her helmet.
      rotation.set(-.13 * front, .22 * turn, .075 * front);
      pampy.quaternion.setFromEuler(rotation).multiply(dogRest);
    }
  };
}

export function frameShowroom(camera, portrait, radians=0) {
  const focus = portraits[portrait];
  if (focus) {
    // Follow the seat, not the centre of the plinth. The van's driver
    // would otherwise leave the frame as the turntable rotates.
    const [forward,y]=focus, x=forward*Math.cos(radians), z=-forward*Math.sin(radians);
    camera.position.set(x+1,y+.235,z+portraitSide);
    camera.lookAt(x,y,z);
  } else {
    camera.position.set(.96,.79,1.08);
    camera.lookAt(0,.13,0);
  }
  const zoom=focus ? .8/.34 : 1;
  if (camera.zoom!==zoom) {
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
  }
  return camera;
}

export function showroomCamera() {
  return frameShowroom(new T.OrthographicCamera(-.4*4/3,.4*4/3,.4,-.4,.01,10));
}

// Mount the same high brake lens as in the race. Baking it with the
// stock lamps preserves their resting tint without a separate draw.
export function mountShowroomKit(car, kit, light) {
  if (kit !== 'raid' && kit !== 'sprint') return;
  car.add(bodyKit(kit,light));
  const lamps = car.getObjectByName('Car_brake_lamps') ?? car.getObjectByName('Carbrakelamps');
  addBrakeStrip(car,[lamps],kit);
}

// The race is stopped. Borrow its renderer, never a second GPU context.
// Only the selected car is resident and nothing animates at rest.
export async function prepareShowroom(driver, kit, signal,
    {renderer, loader, light, disposeTree, environment, paint, calm}) {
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
    const panels = paint && paintPanels(car,paint.factoryPaint,paint.color);
    mountShowroomKit(car,kit,light);
    // Only the paint workshop needs mutable panels. A swatch tap never
    // downloads or decodes another model or rebuilds the scene.
    bakePaint(car,light,paint?.editable ? panels : undefined);
    car.traverse(part => {
      if (!part.isMesh) return;
      part.castShadow = !part.material.transparent;
      part.receiveShadow = true;
    });
    const contact = makeTireContact();
    contact.rotation.x = -Math.PI/2;
    contact.position.y = .003;
    car.add(contact);
    scene.add(makeGaragePlinth(kit,backdropArt.drivers[driver]));
    scene.background = backdrop(driver);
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
    const pose = portraitPose(car);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let width, angle, enamel, portrait=false, posing=false;
    motion.addEventListener('change', () => {
      if (portrait) draw(angle, width/devicePixelRatio, enamel, true);
    }, {signal});
    function draw(degrees, cssWidth, selectedColor, closeUp=false) {
      if (signal.aborted) return;
      const next = Math.min(light ? 768 : 1280, Math.max(4,4*Math.round(cssWidth*devicePixelRatio/4)));
      // The initial ResizeObserver delivery often follows a synchronous
      // paint. Only a new pose or drawing-buffer size needs another frame.
      const active = closeUp && !calm && !motion.matches;
      if (next === width && degrees === angle && enamel === selectedColor &&
          portrait === closeUp && active === posing) return;
      if (paint?.editable && enamel !== selectedColor) {
        enamel = selectedColor;
        for (const part of panels) part.material.color.setHex(enamel || paint.factoryPaint);
      }
      if (next !== width) {
        width = next;
        renderer.setDrawingBufferSize(width,width*.75,1);
      }
      car.rotation.y = degrees*Math.PI/180;
      if (closeUp || portrait) frameShowroom(camera,closeUp ? driver : null,car.rotation.y);
      if (active || posing) pose(car.rotation.y, active);
      posing = active;
      portrait=closeUp;
      renderer.render(scene,camera);
      angle = degrees;
    }
    return draw;
  } catch (error) {
    release();
    throw error;
  }
}
