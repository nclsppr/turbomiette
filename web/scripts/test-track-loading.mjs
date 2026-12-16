// Exercise the real Studio installer with controlled GLB completion, without a GPU.
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture} from 'three/webgpu';
import {installStudio, optional} from '../src/studio-art.js';
import {shareTrackTextures} from '../src/studio-models.js';
import {decor, loadTrack} from '../src/track-decor.js';

// Identical glTF clones can share a GPU image, including the two channels
// of the packed roughness/metalness map. Different sampling must survive.
{
  const paint=new Texture(), packed=new Texture(), other=new Texture(), glow=paint.clone();
  const first=new MeshStandardMaterial({map:paint,emissiveMap:glow,roughnessMap:packed,metalnessMap:packed.clone()});
  const second=new MeshStandardMaterial({map:paint.clone(),normalMap:other});
  const variants=[
    t=>t.repeat.set(2,1), t=>t.offset.set(0,.25), t=>t.center.set(.5,.5),
    t=>t.rotation=.1, t=>t.channel=1, t=>t.wrapS=RepeatWrapping,
    t=>t.colorSpace=SRGBColorSpace, t=>t.flipY=false, t=>t.generateMipmaps=false,
    t=>t.matrixAutoUpdate=false, t=>t.mipmaps.push({})
  ].map(change=>{
    const map=paint.clone();
    change(map);
    return new MeshStandardMaterial({map});
  });
  const originals=variants.map(m=>m.map);
  const root=new Group().add(new Mesh(undefined,first),new Mesh(undefined,[second,...variants]));
  shareTrackTextures(root);
  assert.equal(second.map,paint);
  assert.equal(first.metalnessMap,first.roughnessMap);
  assert.equal(first.emissiveMap,glow,'keep the independent glow binding of the winter lights');
  assert.equal(second.normalMap,other);
  for(const [i,m] of variants.entries()) assert.equal(m.map,originals[i]);
  const independent=paint.clone(), next=new Mesh(undefined,new MeshStandardMaterial({map:independent}));
  shareTrackTextures(next);
  assert.equal(next.material.map,independent,'a second scene owns its textures');
}

const base='https://example.invalid/games/turbo/index.html?demo=1';
const href=name=>new URL(name,base).href;
function track(id, missing=false, release=Promise.resolve()) {
  const url=href('models/tracks/'+id+'.glb');
  const mandatory=Promise.withResolvers(), requests=[], released=[];
  const expected=[...decor[id].map(name=>href('studio/'+name)),href('lighting/'+id+'.png')].sort();
  const dispose=scene=>released.push(scene.name);
  let progress;
  const loader={loadAsync(path,onProgress) {
    if(path===url) {
      progress=onProgress;
      return mandatory.promise;
    }
    assert.ok(path.endsWith('.glb'));
    requests.push(path);
    if(missing) return Promise.reject(Error('404'));
    const scene=new Group();
    scene.name=path;
    for(const name of ['Body','Head']) {
      const node=new Group();
      node.name=name;
      scene.add(node);
    }
    return release.then(()=>({scene}));
  }};
  const textures={loadAsync(path) {
    assert.match(path,/\.(jpg|png)$/);
    requests.push(path);
    const image=new Texture();
    image.addEventListener('dispose',()=>released.push(path));
    return missing?Promise.reject(Error('404')):release.then(()=>image);
  }};
  const task=loadTrack(id,url,loader,textures,dispose,base);
  assert.deepEqual(requests,[],'no decoration before the track responds');
  return {mandatory,task,requests,released,expected,chunk:()=>progress()};
}

for(const id of Object.keys(decor)) {
  for(const streaming of [true,false]) {
    const {mandatory,task,requests,expected,chunk}=track(id);
    if(streaming) {
      chunk();chunk();
      assert.deepEqual(requests.toSorted(),expected,'all details started before the GLB finishes');
    }
    mandatory.resolve({scene:new Group()});
    const {scene,models,images,baked}=await task;
    assert.ok((await baked).isTexture);
    // A model in the transfer budget must actually be used by this track.
    const used=[];
    const record=source=>({loadAsync(path){used.push(path);return source.loadAsync(path);}});
    assert.equal(await installStudio(scene,'tracks/'+id,{},record(models),record(images),base),true);
    assert.deepEqual(used.sort(),expected.filter(path=>path.includes('/studio/')),id);
    assert.deepEqual(requests.sort(),expected,'one request per asset, even without progress');
  }
}

// Decorations can fail before there is a scene to attach to. No unhandled
// rejection, second request or partial mutation of the original room.
{
  const {mandatory,task,chunk,expected,requests}=track('breakfast',true);
  chunk();await nextTurn();
  mandatory.resolve({scene:new Group()});
  const {scene,models,images,baked}=await task;
  assert.equal(await optional(baked),null);
  assert.equal(await installStudio(scene,'tracks/breakfast',{},models,images,base),false);
  assert.equal(scene.children.length,0);
  assert.deepEqual(requests.sort(),expected);
}
for(const started of [true,false]) {
  const late=Promise.withResolvers();
  const {mandatory,task,chunk,expected,released,requests}=track('christmas-garden',false,late.promise);
  if(started)chunk();
  mandatory.reject(Error('bad track'));
  await assert.rejects(task,/bad track/);
  assert.deepEqual(released,[]);
  late.resolve();
  await nextTurn();
  assert.deepEqual(requests.sort(),started?expected:[]);
  assert.deepEqual(released.sort(),requests,'release all unclaimed models and textures');
}
console.log('Six track loads, streaming and cached, 404 fallback and GLB failures passed.');
