// Run after gltfpack. Project the final quantized faces so seams agree with
// older clients. Preserve every authored UV, index winding and material.
import {readFile, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {BufferGeometry, Uint16BufferAttribute} from 'three';
import {MeshoptDecoder, MeshoptEncoder} from 'meshoptimizer';
import {projectFaces} from '../src/studio-models.js';

const extension = 'EXT_meshopt_compression';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

// A vertex on a box-projection seam can have multiple UVs. Split only
// those vertices. Retain the packed 16-bit positions and octahedral normals.
function project(positions, normals, index) {
  const corners = new Uint16Array(index.buffer, index.byteOffset, index.length / 2);
  const points = new Uint16Array(corners.length * 3);
  corners.forEach((id,i) => {
    for (let k=0;k<3;k++) points[i*3+k] = positions.readUInt16LE(id*8+k*2);
  });
  const source = new BufferGeometry().setAttribute('position',new Uint16BufferAttribute(points,3));
  const uv = projectFaces(source).attributes.uv;
  const ids = Array(positions.length/8).fill(null), seen = new Map();
  const remapped = Buffer.from(index);
  corners.forEach((id,i) => {
    const x = uv.getX(i), y = uv.getY(i), key = [id,x,y].join('/');
    if (!seen.has(key)) {
      const slot = ids[id] ? ids.length : id;
      ids[slot] = {id,x,y};
      seen.set(key,slot);
    }
    remapped.writeUInt16LE(seen.get(key),i*2);
  });
  assert(ids.every(Boolean), 'Expected compacted vertex attributes');
  const split = (bytes,stride) => Buffer.concat(ids.map(({id})=>bytes.subarray(id*stride,(id+1)*stride)));
  return {
    texcoords:Buffer.from(new Float32Array(ids.flatMap(p=>[p.x,p.y])).buffer),
    positions:split(positions,8), normals:split(normals,4), index:remapped
  };
}

async function repair(path) {
  const glb = await readFile(path), size = glb.readUInt32LE(12);
  assert.equal(glb.toString('ascii',0,4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const doc = JSON.parse(glb.subarray(20,20+size)), bin = glb.subarray(28+size);
  const {accessors,bufferViews,materials} = doc;
  const parts = doc.meshes.flatMap(m=>m.primitives);
  const missing = parts.filter(p=>p.attributes.TEXCOORD_0==null &&
    materials[p.material]?.pbrMetallicRoughness?.baseColorTexture);
  if (!missing.length) return;
  assert(doc.extensionsRequired?.includes(extension) && doc.buffers.length===2,
    'Expected a gltfpack meshopt file with virtual fallback buffer');

  const decoded = new Map(), edits = new Map(), maps = new Map(), finishes = new Map();
  const keep = parts.filter(p=>!missing.includes(p));
  const protectedIds = new Set(keep.flatMap(p=>[p.indices,...Object.values(p.attributes)]));
  function raw(id,stride) {
    const a=accessors[id], view=bufferViews[a.bufferView], m=view.extensions[extension];
    assert.equal(m.byteStride,stride);
    assert(!protectedIds.has(id),'Unexpected geometry shared with an authored UV set');
    if (!decoded.has(view)) {
      const bytes = Buffer.alloc(view.byteLength), start=m.byteOffset??0;
      // No filter here. Copy the encoded octahedral normals directly.
      MeshoptDecoder.decodeGltfBuffer(bytes,m.count,stride,bin.subarray(start,start+m.byteLength),m.mode);
      decoded.set(view,bytes);
    }
    const start=a.byteOffset??0;
    return decoded.get(view).subarray(start,start+a.count*stride);
  }
  const uvView=bufferViews.length, coords=[];
  let length=0;
  for (const part of missing) {
    const {POSITION:p,NORMAL:n}=part.attributes, idx=part.indices;
    if (!maps.has(p)) {
      assert.deepEqual(Object.keys(part.attributes).sort(),['NORMAL','POSITION']);
      assert.equal(part.mode??4,4);
      assert.equal(accessors[p].componentType,5123);
      assert(!accessors[p].normalized);
      assert.equal(accessors[p].count,accessors[n].count);
      assert.equal(accessors[n].componentType,5120);
      assert.equal(bufferViews[accessors[n].bufferView].extensions[extension].filter,'OCTAHEDRAL');
      assert.equal(accessors[idx].componentType,5123);
      const data=project(raw(p,8),raw(n,4),raw(idx,2));
      if (data.positions.length!==accessors[p].count*8) {
        assert(!edits.has(n) && !edits.has(idx), 'Unexpected sharing of mismatched buffers');
        edits.set(p,data.positions); edits.set(n,data.normals); edits.set(idx,data.index);
      }
      const a={bufferView:uvView,byteOffset:length,componentType:5126,count:data.texcoords.length/8,type:'VEC2'};
      maps.set(p,{n,idx,uv:accessors.push(a)-1});
      coords.push(data.texcoords);
      length+=data.texcoords.length;
    }
    const mapping=maps.get(p);
    assert(mapping.n===n && mapping.idx===idx);
    part.attributes.TEXCOORD_0=mapping.uv;

    // gltfpack can leave zero-scale transforms. Remove them from the
    // projected faces only. Other faces may still share the material.
    const slot=part.material;
    if (!finishes.has(slot)) {
      const dest=keep.some(p=>p.material===slot)?materials.length:slot;
      const mat=materials[dest]=structuredClone(materials[slot]);
      for (const value of [...Object.values(mat),...Object.values(mat.pbrMetallicRoughness)]) {
        if (!value?.extensions?.KHR_texture_transform) continue;
        assert(dest!==slot || value.extensions.KHR_texture_transform.scale?.every(x=>x===0),
          'Refusing to drop a non-degenerate texture transform');
        delete value.extensions.KHR_texture_transform;
        if (!Object.keys(value.extensions).length) delete value.extensions;
      }
      finishes.set(slot,dest);
    }
    part.material=finishes.get(slot);
  }
  const attr={buffer:0,byteStride:8,mode:'ATTRIBUTES',count:length/8};
  bufferViews.push({buffer:1,byteLength:length,target:34962,byteStride:8,extensions:{[extension]:attr}});

  // Only re-encode the streams touched by a split. Recalculate offsets
  // for both physical bytes and the uncompressed meshopt fallback.
  let actual=0, fallback=0;
  const chunks=[];
  for (const [vi,view] of bufferViews.entries()) {
    const m=view.extensions?.[extension]??view, start=m.byteOffset??0;
    let data=bin.subarray(start,start+m.byteLength);
    if (vi===uvView) {
      data=Buffer.from(MeshoptEncoder.encodeGltfBuffer(Buffer.concat(coords),m.count,8,m.mode,0));
    } else if (decoded.has(view)) {
      const parts=accessors.map((a,id)=>[a,id]).filter(([a])=>a.bufferView===vi)
        .sort(([a],[b])=>(a.byteOffset??0)-(b.byteOffset??0));
      if (parts.some(([,id])=>edits.has(id))) {
        const pieces=[];
        let previous=0, next=0;
        for (const [a,id] of parts) {
          assert.equal(a.byteOffset??0,previous);
          const end=previous+a.count*m.byteStride;
          const bytes=edits.get(id)??decoded.get(view).subarray(previous,end);
          pieces.push(bytes);
          a.byteOffset=next; a.count=bytes.length/m.byteStride;
          next+=bytes.length; previous=end;
        }
        assert.equal(previous,view.byteLength);
        view.byteLength=next; m.count=next/m.byteStride;
        data=Buffer.from(MeshoptEncoder.encodeGltfBuffer(Buffer.concat(pieces),m.count,m.byteStride,m.mode,0));
      }
    }
    if (m!==view) {
      view.byteOffset=fallback;
      fallback+=(view.byteLength+3)&~3;
    }
    const pad=(-data.length)&3;
    m.byteOffset=actual; m.byteLength=data.length;
    chunks.push(data,Buffer.alloc(pad));
    actual+=data.length+pad;
  }
  doc.buffers[0].byteLength=actual; doc.buffers[1].byteLength=fallback;
  const json=Buffer.from(JSON.stringify(doc)), padded=(json.length+3)&~3;
  const header=Buffer.from(glb.subarray(0,20)), body=Buffer.from(glb.subarray(20+size,28+size));
  header.writeUInt32LE(28+padded+actual,8); header.writeUInt32LE(padded,12); body.writeUInt32LE(actual,0);
  await writeFile(path,Buffer.concat([header,json,Buffer.alloc(padded-json.length,32),body,...chunks]));
  console.log(path,maps.size,'projected geometries for',missing.length,'textured primitives');
}

for (const path of process.argv.slice(2)) await repair(path);
