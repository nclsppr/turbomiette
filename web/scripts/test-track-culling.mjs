import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createEngine} from '../src/engine.js';
import {tightenTrackBounds} from '../src/track-culling.js';

function volume(camera) {
  camera.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

// Only empty space lies between the two props. A shadow camera looking at
// either one must still see its caster after the race camera skips the batch.
const track = new T.Group();
const part = new T.BoxGeometry(1,1,1);
part.computeBoundingBox();
const pair = new T.InstancedMesh(part, new T.MeshStandardMaterial(), 2);
pair.setMatrixAt(0,new T.Matrix4().makeTranslation(-4,0,0));
pair.setMatrixAt(1,new T.Matrix4().makeTranslation(4,0,0));
pair.position.z = -5;
const live = new T.Group();
live.name = 'LiveNeedle';
const hand = new T.Mesh(part);
live.add(hand);
track.add(pair,live);
tightenTrackBounds(track);
const driver = volume(new T.PerspectiveCamera(40,1,.01,20));
const light = new T.OrthographicCamera(-1,1,1,-1,.01,20);
assert(driver.intersectsObject(pair));
assert(!pair.intersectsFrustum(driver));
for (const x of [-4,4,2.5]) {
  light.position.x = x;
  assert(pair.intersectsFrustum(volume(light)), 'edge or shadow caster at '+x);
}
assert(pair.visible && pair.count === 2);
assert.equal(hand.intersectsFrustum,T.Mesh.prototype.intersectsFrustum);
track.position.x = 4;
track.updateMatrixWorld();
assert(pair.intersectsFrustum(driver), 'moved props must not use stale bounds');

// Freeze only a static set after installation. The animation pivot, its
// children and unrelated moving objects must still follow each new pose.
const room=new T.Scene(), car=new T.Group();
room.add(track,car);
room.matrixAutoUpdate=false;
tightenTrackBounds(track,true);
const fixedWorld=pair.matrixWorld.clone();
assert(!track.matrixAutoUpdate && !pair.matrixAutoUpdate);
assert(live.matrixAutoUpdate && hand.matrixAutoUpdate && car.matrixAutoUpdate);
live.position.y=2;
hand.position.y=.25;
car.position.z=3;
room.updateMatrixWorld();
assert(pair.matrixWorld.equals(fixedWorld));
assert.equal(hand.matrixWorld.elements[13],2.25);
assert.equal(car.matrixWorld.elements[14],3);

// The same static hull can be queried by both cameras. If the parent moves,
// or the instance buffer is rewritten, let Three re-evaluate the object.
const fallbacks={intersectsObject:node=>node===pair,intersectsSphere:()=>false};
assert(!pair.intersectsFrustum(fallbacks));
room.position.z=1;
room.updateMatrix();
room.updateMatrixWorld();
assert(pair.intersectsFrustum(fallbacks));
room.position.z=0;
room.updateMatrix();
room.updateMatrixWorld();
assert(!pair.intersectsFrustum(fallbacks));
pair.instanceMatrix.needsUpdate=true;
assert(pair.intersectsFrustum(fallbacks));

// Check the actual packed GLBs. Quantized coordinates and the non-uniform
// transforms of individual instances must remain inside the culling boxes.
const asset = name => readFile(new URL('../public/'+name, import.meta.url));
const engine = await createEngine(await asset('runtime/race.wasm'));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'skipImages',loadTexture:async()=>new T.Texture()}));
for (const {id} of engine.catalog.tracks) {
  const bytes = await asset('models/tracks/'+id+'.glb');
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  tightenTrackBounds(scene,true);
  let tested = 0;
  scene.traverse(node=>{
    if (!node.isMesh || !Object.hasOwn(node,'intersectsFrustum')) return;
    const geometry = node.geometry;
    const actual = new T.Box3().setFromBufferAttribute(geometry.attributes.position);
    const matrix = new T.Matrix4();
    let i = 0;
    // Visit every box in this draw call by rejecting each intersect test.
    const expected=(node.boundingSphere ?? geometry.boundingSphere).clone().applyMatrix4(node.matrixWorld);
    let first;
    const sphereCheck={intersectsSphere:sphere=>{
      assert(sphere.equals(expected));
      first ??= sphere;
      assert.equal(sphere,first,'reuse world bounds across camera and shadow passes');
      return false;
    }};
    assert(!node.intersectsFrustum(sphereCheck));
    assert(!node.intersectsFrustum(sphereCheck));
    node.intersectsFrustum({intersectsSphere:()=>true,intersectsBox:box=>{
      if (node.isInstancedMesh) node.getMatrixAt(i,matrix);
      else matrix.identity();
      matrix.premultiply(node.matrixWorld);
      assert(box.containsBox(actual.clone().applyMatrix4(matrix)),id+' '+node.name+' '+i);
      ++i;
      return false;
    }});
    assert.equal(i,node.count);
    tested += i;
  });
  assert(tested > 0, id+' was not culled');
}
console.log('Six packed tracks, instanced bounds, viewport edges, shadow cameras and moving props passed.');
