// Run after web/scripts/instance-track.mjs. Only the JSON hierarchy changes.
// Keep the original geometry as a fallback if a new model fails to load.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,basename} from 'node:path';

const [, , source, target=source]=process.argv;
if (!source) throw new Error('Usage: node scripts/studio3d/prepare-tracks.mjs TRACKS_DIR [OUTPUT_DIR]');

function prepare(doc,id) {
  const {nodes}=doc;
  const cells=new Map();
  const names=[];
  function visit(index) {
    const node=nodes[index];
    if (node.name==='CockpitEnclosure') return;
    if (node.name?.startsWith('Zone ')) {
      assert(!cells.has(node.name),node.name);
      cells.set(node.name,node);
    } else for (const child of node.children??[]) visit(child);
  }
  for(const root of doc.scenes[doc.scene].nodes) visit(root);

  // The export keeps single meshes in transform wrappers. Repeated pieces
  // are instanced by mesh within each cell. Never split an instance batch.
  function part(index) {
    let node=nodes[index];
    while (node.mesh==null) {
      assert.equal(node.children?.length,1,'Expected a single mesh per transform');
      node=nodes[node.children[0]];
    }
    const primitives=doc.meshes[node.mesh].primitives;
    assert.equal(primitives.length,1);
    const primitive=primitives[0];
    const material=doc.materials[primitive.material];
    const texture=material.pbrMetallicRoughness?.baseColorTexture;
    const image=texture && basename(doc.images[doc.textures[texture.index].source].uri);
    const attributes=node.extensions?.EXT_mesh_gpu_instancing?.attributes;
    const count=attributes ? doc.accessors[attributes.TRANSLATION].count : 1;
    return {node,material,image,count,triangles:doc.accessors[primitive.indices].count/3};
  }

  // Twig lights and ears can fall in the adjacent metre cell. Bring them
  // under the same visibility switch, still inside the prop's main cell.
  function group(name,zones,accept,expected) {
    names.push(name);
    const previous=nodes.findIndex(n=>n.name===name);
    if (previous>=0) {
      assert(cells.get(zones[0]).children.includes(previous),name);
      assert.equal(nodes[previous].children.reduce((sum,i)=>sum+part(i).count,0),expected,name);
      return;
    }
    const children=[];
    let count=0;
    for (const zone of zones) {
      const cell=cells.get(zone);
      assert(cell && !cell.translation && !cell.rotation && !cell.scale && !cell.matrix,zone);
      cell.children=cell.children.filter(i=>{
        if (nodes[i].name?.startsWith('Legacy')) return true;
        const item=part(i);
        if (!accept(item,zone)) return true;
        count+=item.count;
        children.push(i);
        return false;
      });
      // A distant cell may contain only trees. Empty arrays are invalid glTF.
      if (name==='LegacyGrove' && !cell.children.length) delete cell.children;
      else assert(cell.children.length>0,zone+' unexpectedly emptied');
    }
    assert.equal(count,expected,name+' changed, check the exported materials and zones');
    const anchor=cells.get(zones[0]);
    anchor.children??=[];
    anchor.children.push(nodes.push({name,children})-1);
  }

  // Only the playfield, base and optional outer apron get the new UV mapping.
  // Ignore batches of snowbanks and the castle, which share the ground material.
  function terrain(prefix,texture,apron) {
    names.push(prefix+'Ground',prefix+'Base');
    if (apron) names.push(prefix+'Apron');
    const zones=['Zone 1 -2'];
    if (apron) zones.push('Zone Surroundings');
    if (id==='christmas-garden') zones.push('Zone 2 -2');
    for (const zone of zones) {
      for (const i of cells.get(zone).children) {
        if (nodes[i].name?.startsWith('Legacy')) continue;
        const {node,image,triangles,count}=part(i);
        if (image===texture && count===1) {
          node.name=prefix+(zone==='Zone Surroundings'?'Apron':triangles===2?'Ground':'Base');
        }
        if (image==='thawing-pool-of-ice.png' && triangles===2) node.name='StudioIce';
      }
    }
  }
  if (id==='christmas-garden') {
    const firMaterials=new Set(['oakbark.jpg','firneedles.jpg','household-metal-albedo.jpg','household-fabric-albedo.jpg']);
    // Trunk, 7 tiers, star, 90 links, 45 bulbs, 23 cap/ball pairs, 8 four-piece bows.
    group('LegacyFir',['Zone 2 -2','Zone 3 -2'],
      ({material,image})=>firMaterials.has(image)||material.emissiveFactor?.some(c=>c>0),222);
    const parcel=({image})=>image==='household-paper-albedo.jpg'||image==='household-fabric-albedo.jpg';
    group('LegacyRibbonParcel',['Zone 1 -2'],parcel,6);
    group('LegacySquareParcel',['Zone 0 -2'],parcel,6);
    names.push('StudioIce');
    terrain('StudioSnow','gardensnow.jpg',true);
  } else if (id==='unicorn-bedroom') {
    const velvet=({image})=>image==='craft-velvet.jpg';
    group('LegacyBedUnicorn',['Zone 0 -4','Zone 0 -3'],velvet,25);
    group('LegacyFloorUnicorn',['Zone 1 -1'],velvet,25);
  } else if (id==='forest-picnic') {
    // The basket shares its cell with the floor and 186-triangle pinecone rings.
    group('LegacyPicnic',['Zone 1 -2'],({image,triangles})=>
      image==='household-wood-albedo.jpg' ? [166,374].includes(triangles)
        : ['picnicwicker.jpg','craft-gingham.jpg','household-metal-albedo.jpg','household-plastic-albedo.jpg'].includes(image),31);
    const cone=({image,triangles})=>image==='household-wood-albedo.jpg' && triangles===186;
    group('LegacyConeEast',['Zone 2 -2'],cone,7);
    group('LegacyConeWest',['Zone 1 -2'],cone,7);
    terrain('StudioForest','forestsoil.jpg',true);
  } else if (id==='sandbox-square') {
    // Pail (18 parts), castle (21) and rake (8). Exclude the flat sign numbers in CockpitEnclosure.
    group('LegacySandbox',['Zone 1 -2','Zone 0 -2','Zone 2 -1'],({image,triangles},zone)=>{
      if (zone==='Zone 1 -2') return image==='household-plastic-albedo.jpg';
      if (zone==='Zone 0 -2') return image==='squaresand.jpg';
      return (image==='household-wood-albedo.jpg' && triangles===166)
        || (image==='household-plastic-albedo.jpg' && triangles===8494);
    },47);
    terrain('StudioSand','squaresand.jpg',false);
  }
  if (id==='forest-picnic'||id==='sandbox-square') {
    // All crowns use the leaf atlas. Only the trunks in row -4 use bark.
    // The horizontal logs of the woodland course must remain in place.
    const north=[...cells.keys()].filter(name=>/^Zone -?\d+ -[345]$/.test(name));
    group('LegacyGrove',north,({image,triangles},zone)=>image==='canopyleaves.jpg' ||
      (image==='oakbark.jpg' && triangles===166 && zone.endsWith(' -4')),id==='forest-picnic'?40:12);
  }
  // Match OutdoorArt.horizon on existing exports and fresh RealityKit exports.
  // Change only the shell transform, never the cockpit signs in the same cell.
  const azimuth={'forest-picnic':2.24,'sandbox-square':2.09,'christmas-garden':1.98}[id];
  if (azimuth) {
    const sky=nodes.findIndex((n,i)=>n.mesh!=null && part(i).image?.endsWith('horizon.jpg'));
    const dome=nodes.find(n=>n.children?.includes(sky));
    assert(sky>=0 && dome?.children.length===1 && dome.scale && dome.translation,'Missing panorama for '+id);
    dome.name='StudioHorizon';
    dome.scale=[54,45,54];
    dome.translation[1]=-7.5;
    dome.rotation=[0,Math.sin(azimuth/2),0,Math.cos(azimuth/2)];
    names.push(dome.name);
  }
  for (const name of names) assert.equal(nodes.filter(n=>n.name===name).length,1,name);
  assert(nodes.some(n=>n.name==='CockpitEnclosure') && nodes.some(n=>n.name?.startsWith('Zone RouteGuide ')));
}

await mkdir(target,{recursive:true});
for (const id of ['christmas-garden','unicorn-bedroom','forest-picnic','sandbox-square']) {
  const file=id+'.glb', data=await readFile(join(source,file));
  const size=data.readUInt32LE(12);
  assert.equal(data.toString('ascii',0,4),'glTF');
  assert.equal(data.readUInt32LE(8),data.length);
  assert.equal(data.toString('ascii',16,20),'JSON');
  const doc=JSON.parse(data.subarray(20,20+size));
  assert(doc.extensionsRequired.includes('EXT_meshopt_compression'));
  prepare(doc,id);
  const json=Buffer.from(JSON.stringify(doc));
  const padded=Math.ceil(json.length/4)*4;
  const output=Buffer.concat([data.subarray(0,20),json,Buffer.alloc(padded-json.length,32),data.subarray(20+size)]);
  output.writeUInt32LE(output.length,8);
  output.writeUInt32LE(padded,12);
  await writeFile(join(target,file),output);
  console.log(file,output.length,'bytes, studio props ready');
}
