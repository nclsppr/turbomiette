// One-off migration from the ungrouped bases at 485273b. New macOS
// exports already emit these groups via CrewArt and export-web-models.swift.
// Keep the original payload, wheels, lamp pivots and geometry byte-for-byte.
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const parts = [
  ['baron','LegacyCabin','c9c6577c79de896527014ddfa4fb166bf44f70a3b5245a847bcdc9dc47028c80',[104],125],
  ['bob','LegacyCabin','d57bd044ba3315920a1e88035ccc6bbb7734d9dd860b95fde7ed51f5a8796544',[99]],
  ['prune','LegacyCabin','08a05a4639ccf379a057fb2c6e504278b453336bdca45dd2248f20b7b1e4f479',[92,93],112],
  ['rita','LegacyDriver','da1210299a4d4fe35c9fd5024f7391fc6300b661996922932e1371d8fc183e2b',[120,121,122]],
  ['gigi','LegacyDriver','e76a08c8ee619c1501514d2c3e891a9ddede2dc413cadcddb89c87dcc4f94c2e',[128]],
  ['malia','LegacyDriver','371551e2ab69264bb4bc6040de07e36c4562741a70f984e412dde23fd4a155b7',[242,274]],
  // Helmet pivot, left and right hands/arms, and wheel.
  ['lola','LegacyDriver','4703427c36a67ccd3a613b76a981388ebe3bdbe7695704fcd321b54ece396c33',
    [162,175,176,177,178,179]],
  // Solid hull, roof, front glass and divider, both sets of windows, trim
  // and handles, and two chrome tabs. The arches stay with the chassis.
  ['papi','LegacyCabin','7dba8dbff15865dfb604ea3c1046d8be135acad246d60af934a9db05349210cc',
    [101,106,107,108,109,110,111,112,114,115,116,117,118,120,123,124]]
];
for (const [id,name,sha,children,roof] of parts) {
  const file = new URL('../../web/public/models/cars/'+id+'.glb',import.meta.url);
  const bytes = await readFile(file);
  const end = 20 + bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20,end));
  if (gltf.nodes.some(n=>n.name===name)) continue;
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha,
    'Unknown base car. Re-export it from Swift to obtain the named subassembly.');
  const car = gltf.nodes.find(n=>n.children && children.every(i=>n.children.includes(i)));
  if (roof) gltf.nodes[roof].name = 'RoofNumber';
  assert.ok(car);
  car.children = car.children.filter(i=>!children.includes(i));
  // Keep the side numbers clear of Gigi's front tyres and Prune's intakes.
  if (id === 'gigi') {
    gltf.nodes[148].translation = [-.064,0,0];
    gltf.nodes[148].scale = [1,1,.098/.093];
    for (const i of [149,150]) {
      const t = gltf.nodes[i].translation;
      t[0] -= .064;
      t[2] = Math.sign(t[2])*.102;
    }
  }
  if (id === 'prune') {
    for (const i of [97,101]) gltf.nodes[i].translation[0] = .033;
  }
  if (id === 'baron') {
    // The old optimizer concatenated the bonnet and roof stripes. Restore the
    // two draw ranges on the shared buffers, keeping only the latter removable.
    const stripe = gltf.meshes[12].primitives[0];
    const range = gltf.accessors[stripe.indices];
    assert.equal(range.count,183);
    assert.equal(range.componentType,5123);
    const indices = gltf.accessors.push({...range,byteOffset:range.byteOffset+123*2,count:60})-1;
    range.count = 123;
    const mesh = gltf.meshes.push({primitives:[{...stripe,indices}]})-1;
    children.push(gltf.nodes.push({...gltf.nodes[34],mesh})-1);
  }
  car.children.push(gltf.nodes.length);
  gltf.nodes.push({name,children});
  const json = Buffer.from(JSON.stringify(gltf));
  const pad = Buffer.alloc((4-json.length%4)%4,0x20);
  const result = Buffer.concat([bytes.subarray(0,20),json,pad,bytes.subarray(end)]);
  result.writeUInt32LE(result.length,8);
  result.writeUInt32LE(json.length+pad.length,12);
  await writeFile(file,result);
}
