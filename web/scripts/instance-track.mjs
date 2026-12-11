// Named track zones stay independently cullable; repeated opaque meshes become
// instanced draws within each zone after meshopt has deduplicated their geometry.
import { readFile, writeFile } from 'node:fs/promises';
import { Matrix4, Quaternion, Vector3 } from 'three';

const path = process.argv[2];
const original = await readFile(path);
const jsonSize = original.readUInt32LE(12);
const doc = JSON.parse(original.subarray(20, 20 + jsonSize));
const chunks = [original.subarray(28 + jsonSize)];
let bytes = chunks[0].length;
const nodes = doc.nodes;
const removed = new Set();

function transform(node) {
  if (node.matrix) return new Matrix4().fromArray(node.matrix);
  return new Matrix4().compose(
    new Vector3(...(node.translation ?? [0, 0, 0])),
    new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
    new Vector3(...(node.scale ?? [1, 1, 1]))
  );
}
function transformsOf(matrix) {
  if (matrix.determinant() <= 0) return null;
  const p = new Vector3(), q = new Quaternion(), s = new Vector3();
  matrix.decompose(p, q, s);
  const recomposed = new Matrix4().compose(p, q, s);
  // A glTF instance only represents TRS; preserve a sheared mesh individually.
  if (!matrix.elements.every((v, i) => Math.abs(v - recomposed.elements[i]) <= 1e-8 * Math.max(1, Math.abs(v)))) return null;
  const row = { TRANSLATION: p.toArray().map(Math.fround), ROTATION: q.toArray().map(Math.fround), SCALE: s.toArray().map(Math.fround) };
  const rendered = new Matrix4().compose(new Vector3(...row.TRANSLATION), new Quaternion(...row.ROTATION), new Vector3(...row.SCALE));
  // Float32 instance attributes must preserve translation and basis, just as
  // separate mesh nodes do. Keep the original node when rounding is material.
  if (!matrix.elements.every((v, i) => Math.abs(v-rendered.elements[i]) <= 2e-6 * Math.max(1, Math.abs(v)))) return null;
  return row;
}
function addAttribute(rows, type) {
  const values = rows.flat();
  const data = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => data.writeFloatLE(v, 4*i));
  const view = doc.bufferViews.push({buffer: 0, byteOffset: bytes, byteLength: data.length, target: 34962}) - 1;
  chunks.push(data);
  bytes += data.length;
  return doc.accessors.push({bufferView: view, componentType: 5126, count: rows.length, type}) - 1;
}
// Only this two-triangle backdrop was contracted before quantisation, so
// the small props retained the precision of the original course bounds.
let expandedGround = false;
for (const node of nodes) {
  const match = /^Zone Surroundings scale (\d+)$/.exec(node.name ?? '');
  if (!match) continue;
  const scale = Number(match[1]);
  node.matrix = transform(node).multiply(new Matrix4().makeScale(scale, 1, scale)).toArray();
  delete node.translation;
  delete node.rotation;
  delete node.scale;
  node.name = 'Zone Surroundings';
  expandedGround = true;
}

let saved = 0;
for (const zone of nodes.filter(n => n.name?.startsWith('Zone '))) {
  const groups = new Map();
  function visit(index, parentMatrix) {
    const node = nodes[index];
    if (node.name || node.extensions) return;
    const matrix = new Matrix4().multiplyMatrices(parentMatrix, transform(node));
    if (node.mesh != null && !node.children?.length &&
        doc.meshes[node.mesh].primitives.every(p => doc.materials[p.material]?.alphaMode !== 'BLEND')) {
      const row = transformsOf(matrix);
      if (row) {
        if (!groups.has(node.mesh)) groups.set(node.mesh, []);
        groups.get(node.mesh).push({index, row});
      }
    }
    for (const child of node.children ?? []) visit(child, matrix);
  }
  for (const child of zone.children ?? []) visit(child, new Matrix4());
  for (const [mesh, group] of groups) {
    if (group.length < 2) continue;
    const attributes = {};
    for (const [name, type] of [['TRANSLATION','VEC3'],['ROTATION','VEC4'],['SCALE','VEC3']])
      attributes[name] = addAttribute(group.map(instance=>instance.row[name]), type);
    const instanced = { mesh, extensions: { EXT_mesh_gpu_instancing: {attributes} } };
    zone.children.push(nodes.push(instanced) - 1);
    group.forEach(({index})=>removed.add(index));
    saved += group.length - 1;
  }
}
if (saved || expandedGround) {
  // Renumber only reachable nodes after pruning emptied transform wrappers.
  // Tracks contain no skins or animation channels referring to node indices.
  if (doc.skins?.length || doc.animations?.length) throw new Error('Expected static circuit geometry');
  const compact = [], remap = new Map();
  function copy(index) {
    if (removed.has(index)) return null;
    if (remap.has(index)) return remap.get(index);
    const node = {...nodes[index]};
    const children = (node.children ?? []).map(copy).filter(i=>i != null);
    if (children.length) node.children = children;
    else delete node.children;
    if (!node.name && node.mesh == null && !node.children && !node.extensions) return null;
    const newIndex = compact.push(node) - 1;
    remap.set(index, newIndex);
    return newIndex;
  }
  for (const scene of doc.scenes) scene.nodes=scene.nodes.map(copy).filter(i=>i != null);
  doc.nodes=compact;
  for (const list of ['extensionsUsed','extensionsRequired'])
    doc[list] = [...new Set([...(doc[list] ?? []), 'EXT_mesh_gpu_instancing'])];
  doc.buffers[0].byteLength = bytes;
  const json = Buffer.from(JSON.stringify(doc));
  const padded = Math.ceil(json.length/4)*4;
  const header = Buffer.alloc(20), binHeader = Buffer.alloc(8);
  header.write('glTF'); header.writeUInt32LE(2, 4); header.writeUInt32LE(28+padded+bytes, 8);
  header.writeUInt32LE(padded,12); header.write('JSON',16);
  binHeader.writeUInt32LE(bytes); binHeader.write('BIN\0',4);
  await writeFile(path,Buffer.concat([header,json,Buffer.alloc(padded-json.length,32),binHeader,...chunks]));
}
console.log(path.split('/').pop() + ': ' + saved + ' repeated mesh submissions grouped.');
