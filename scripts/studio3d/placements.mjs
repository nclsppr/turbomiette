// Take positions and inclinations from the exact game catalog, in Core units.
import {readFile, writeFile} from 'node:fs/promises';
import {createEngine} from '../../web/src/engine.js';
const runtime = new URL('../../web/public/runtime/race.wasm',import.meta.url);
const {catalog} = await createEngine(await readFile(runtime));
const scenes = catalog.tracks.map(({id,props})=>{
  const rows = props.map(({id,kind,x,y,z,width,depth,rotation,ellipse})=>
    JSON.stringify({id,kind,x,y,z,width,depth,rotation,ellipse}));
  return '  '+JSON.stringify(id)+': [\n    '+rows.join(',\n    ')+'\n  ]';
});
await writeFile(new URL('placements.json',import.meta.url),'{\n'+scenes.join(',\n')+'\n}\n');
