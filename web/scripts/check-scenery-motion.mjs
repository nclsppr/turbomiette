import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {sceneryMotion} from '../src/scenery-motion.js';

const pivots={
  'bedroom-walls':['CurtainA','CurtainB','Mobile'],
  'workshop-walls':['Needle'],
  'kitchen-walls':['Towel'],
  'park-grove':['Bird','BreezeA'],
  'park-edge':['BreezeB','PinwheelA','PinwheelB'],
  'forest-grove':['BreezeA','Owl'],
  'forest-edge':['BreezeB'],
  'winter-cottage':['LightsA','LightsB'],
  'winter-edge':['LightsA','LightsB','Rabbit','Mitten']
};

// Test the same compressed GLBs that ship. A model can be structurally valid
// and still have a hinge stripped by an optimiser or shared bulb materials.
export function checkMotion(root,id,checkClearance) {
  if(!pivots[id])return;
  const joints=[],lamps=[];
  const update=sceneryMotion(root,id,true);
  for(const name of pivots[id]) {
    const node=root.getObjectByName('Live'+name);
    assert.ok(node,id+' missing '+name);
    let mesh;
    node.traverse(n=>{if(n.isMesh)mesh=n;});
    assert.ok(mesh,id+' detached '+name);
    if(name.startsWith('Lights'))lamps.push(mesh.material);
    else joints.push(node);
  }
  const sample=()=>[...joints.map(n=>n.quaternion.toArray()),...lamps.map(m=>m.emissiveIntensity)];
  const rest=sample();
  for(let i=1;i<=38;i++){
    update(.1,false,false,null);
    if([3,8,15,23,29,38].includes(i))checkClearance(root,id);
    if(i===3) {
      const moving=sample();
      moving.forEach((v,k)=>assert.notDeepEqual(v,rest[k],id+' immobile part '+k));
      if(lamps.length)assert.notEqual(moving.at(-1),moving.at(-2));
      update(0,false,false,null);
      assert.deepEqual(sample(),moving,id+' moved while paused');
    }
  }
  update(.1,true,false,null);
  assert.deepEqual(sample(),rest,id+' reduced motion');
}

// Emission is independent of the physics engine. Once the quality governor
// drops to the light profile there should be no further buffer writes.
const root=new T.Group();
root.name='winter-edge';
const motion=sceneryMotion(root,'christmas-garden',false);
const snow=root.getObjectByName('Garden snowfall');
motion(.1,false,false,[8,.34,-4]);
assert.ok(snow.visible && snow.count===192 && snow.instanceMatrix.array.every(Number.isFinite));
// Flakes only scale and translate. Check every column, including the
// homogeneous row carried over from the identity at construction.
const initial=snow.instanceMatrix.array.slice(), matrix=new T.Matrix4();
for(let i=0;i<snow.count;i++) {
  snow.getMatrixAt(i,matrix);
  const r=matrix.elements[0], {x,y,z}=new T.Vector3().setFromMatrixPosition(matrix);
  assert(r>=0 && r<=.031 && x>=-5 && x<=33 && y>=0 && y<=10 && z>=-27 && z<=5);
  assert.deepEqual(matrix,new T.Matrix4().makeScale(r,r,r).setPosition(x,y,z));
}
const version=snow.instanceMatrix.version;
motion(.1,false,true,null);
assert.ok(!snow.visible && version===snow.instanceMatrix.version);
motion(.1,false,false,null);
motion(.1,true,false,null);
assert.ok(!snow.visible);
motion(.1,false,false,initial.subarray(12,15));
snow.getMatrixAt(0,matrix);
assert.equal(matrix.elements[0],0,'a flake at the windshield fades away');
motion(.1,true,false,null);
motion(.1,false,false,[8,.34,-4]);
assert.deepEqual(snow.instanceMatrix.array,initial,'all scales recover when motion resumes');
const empty=new T.Group();
sceneryMotion(empty,'christmas-garden',false)(.1,false,false,null);
assert.equal(empty.children.length,0);
