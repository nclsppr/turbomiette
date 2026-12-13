// The transfer budget and the runtime use the same per-course list.
const terrain = name => ['color','normal','roughness'].map(layer=>name+'-'+layer+'.jpg');
export const decor = {
  breakfast:['croissant.glb','tartine.glb','breakfast-details.glb','kitchen-walls.glb','kitchen-furniture.glb'],
  'garage-workshop':['garage.glb','garage-details.glb','workshop-walls.glb','bicycle.glb', ...terrain('resin')],
  'unicorn-bedroom':['plush.glb','nursery.glb','bedroom-details.glb','rails.glb','bedroom-walls.glb', ...terrain('parquet')],
  'sandbox-square':['sandbox.glb','park-edge.glb','park-grove.glb', ...terrain('sand')],
  'forest-picnic':['picnic.glb','pinecone.glb','forest-edge.glb','forest-grove.glb', ...terrain('forest')],
  'christmas-garden':['fir.glb','ribbon.glb','square.glb','skates.glb','pond.glb','winter-edge.glb','winter-cottage.glb',
    ...terrain('snow'),'ice-color.png','ice-normal.jpg','pond-color.png','pond-normal.jpg']
};

// A track GLB can depend on dozens of external images. Start this room's
// independent details once its first bytes arrive, before the parser waits
// for those images. Keep all requests local to this one scene.
export async function loadTrack(id, url, loader, textures, disposeTree, base = document.baseURI) {
  const pending = new Map();
  const light = new URL('./lighting/'+id+'.png',base).href;
  function queue(path, source) {
    const task = source.loadAsync(path);
    // A 404 may arrive before the base scene. Observe it now but retain the
    // original promise so installStudio still controls fallbacks and timing.
    task.catch(()=>{});
    pending.set(path,task);
  }
  function start() {
    if (pending.size) return;
    for (const name of decor[id] ?? []) {
      queue(new URL('./studio/'+name,base).href, name.endsWith('.glb') ? loader : textures);
    }
    queue(light,textures);
  }
  let scene;
  try {
    ({scene}=await loader.loadAsync(url,start));
  } catch (error) {
    // A failed transfer or decode after the first chunk owns no scene.
    // Dispose even late successes without waiting for optional downloads.
    for (const task of pending.values()) {
      task.then(asset=>asset.scene ? disposeTree(asset.scene) : asset.dispose(),()=>{});
    }
    throw error;
  }
  start(); // Cached and non-streaming responses may report no progress.
  const reuse = source => ({loadAsync: path=>pending.get(path) ?? source.loadAsync(path)});
  return {scene, models:reuse(loader), images:reuse(textures), baked:pending.get(light)};
}
