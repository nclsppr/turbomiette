import assert from 'node:assert/strict';
import * as T from 'three/webgpu';

// Probe the exported knob and the quarter-size confection in the same local
// millimetres. Limit the ray to the bee, excluding the wall and the toast.
export function checkSugarBee(body,id) {
  const sugar=id==='tartine.glb';
  const origin=sugar ? new T.Vector3(-68,0,31) : new T.Vector3(3494,671,-299);
  const front=sugar ? new T.Vector3(Math.cos(-1.04),0,-Math.sin(-1.04)) : new T.Vector3(-1,0,0);
  const up=new T.Vector3(0,1,0),right=up.clone().cross(front);
  const scale=sugar ? .25 : 1;
  const ray=new T.Raycaster(new T.Vector3(),front.clone().negate(),0,.08*scale);
  function probe(x,h,depth,label) {
    ray.ray.origin.copy(origin).addScaledVector(right,x*scale).addScaledVector(up,h*scale)
      .addScaledVector(front,42*scale).multiplyScalar(.001);
    const [hit]=ray.intersectObject(body,true);
    const actual=hit ? 42-hit.distance*1000/scale : -Infinity;
    assert(Math.abs(actual-depth)<.8,id+' bee '+label+' at '+x+','+h+' got '+actual);
    // Compare swatches after the GLB transform. Each 8 px cell includes a
    // shading ramp, so adjacent triangles need not have identical UVs.
    const map=hit.object.material.map,cells=sugar ? 32 : 8;
    map.updateMatrix();
    const uv=hit.uv.applyMatrix3(map.matrix);
    return Math.floor(uv.y*cells)*cells+Math.floor(uv.x*cells);
  }

  const gold=probe(0,1.5,sugar ? 11.7 : 12.7,'base on dish or lid');
  const cocoa=probe(0,13,20.5,'lower stripe');
  assert.notEqual(gold,cocoa,id+' alternating bee stripes');
  assert.equal(probe(0,22,21.9,'belly'),gold);
  assert.equal(probe(0,30,20.5,'upper stripe'),cocoa);
  assert.equal(probe(0,60,35,'head'),gold);
  assert.equal(probe(0,47,34.8,'smile'),cocoa);
  for(const side of [-1,1]) {
    assert.equal(probe(12*side,58,35.6,'eye'),cocoa);
    assert.notEqual(probe(12*side-1,60,36.2,'catchlight'),cocoa);
    assert.notEqual(probe(19*side,48,28.4,'cheek'),gold);
    assert.equal(probe(13*side,87,4.6,'antenna'),cocoa);
    assert.notEqual(probe(23*side,sugar && side<0 ? 94 : 98,8.8,'antenna tip'),cocoa);
    const wing=probe(50*side,sugar ? 40 : 51,-6,'forewing');
    assert.notEqual(probe(35*side,16,-8.1,'lower wing'),wing);
  }
}
