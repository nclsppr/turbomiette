// Local, optional: CHROME_BIN=/usr/bin/chromium node web/scripts/qualify-lighting.mjs OUTPUT [REFERENCE_DIR] [--surroundings]
// Exercise the WebGL 2 physical materials, IBL and shadow pass on a software
// rasterizer. The resulting images and geometry counts are not GPU timings.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const surroundings=process.argv.includes('--surroundings');
const [destination,reference]=process.argv.slice(2).filter(arg=>arg!=='--surroundings');
const output=resolve(destination || '.build/lighting');
const baseline=reference && JSON.parse(await readFile(join(reference,'report.json'),'utf8'));

// Reproducible inspection points at driver height. Do not feed these diagnostic
// poses back into the engine or the normal race camera qualification.
const viewpoints={
  breakfast:[[10,4.4],[13,4.2],[11,4],[7,4.4]],
  'unicorn-bedroom':[[22,14],[14.5,24.7],[14,11],[15,4.25]],
  'garage-workshop':[[16.5,25.9],[19,16],[18,10.5],[10.5,14]],
  'sandbox-square':[[14,12.4],[17,9],[12,7],[7,9]],
  'forest-picnic':[[15,13],[22,9],[14.5,7],[7,7]],
  'christmas-garden':[[11,13],[21,8.5],[16,7],[4.3,9]]
};
const directions=['north','east','south','west'];
await mkdir(output,{recursive:true});
const server=await createServer({
  root:fileURLToPath(new URL('../',import.meta.url)),
  plugins:[{name:'lighting', configureServer(vite) {
    vite.middlewares.use('/lighting.html',(_req,res)=>{
      res.setHeader('content-type','text/html');
      res.end('<link rel="icon" href="data:,"><style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>');
    });
  }}],
  server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'
});

async function setup() {
  const canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  const gpu=debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  // Hide only the debug renderer string during initialization. Leave the game
  // source, shader capabilities, WebGL implementation and race state untouched.
  const scenes=new Set();
  window.__THREE_DEVTOOLS__=new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe',({detail})=>{
    if(detail.isScene) scenes.add(detail);
  });
  const [{createEngine},{makeRaceRenderer},bytes]=await Promise.all([
    import('/src/engine.js'),import('/src/scene.js'),fetch('/runtime/race.wasm')]);
  const engine=await createEngine(bytes);
  const original=gl.getExtension;
  gl.getExtension=name=>name==='WEBGL_debug_renderer_info'?null:original.call(gl,name);
  let view;
  try {view=await makeRaceRenderer(canvas);}
  finally {delete gl.getExtension;}
  const poses={
    breakfast:['rita',360],
    'unicorn-bedroom':['bob',1110],
    'garage-workshop':['papi',780],
    'sandbox-square':['gigi',650],
    'forest-picnic':['prune',925],
    'christmas-garden':['baron',240]
  };
  // Measure the final sRGB frame, including the cockpit. This synchronous
  // readback belongs only in the probe, never in the render loop.
  const rgba=new Uint8Array(innerWidth*innerHeight*4);
  function exposure() {
    gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    let sum=0,squares=0,highlights=0,darks=0;
    for(let i=0;i<rgba.length;i+=4) {
      const y=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];
      sum+=y;
      squares+=y*y;
      if(y>=245)highlights++;
      if(y<=10)darks++;
    }
    const n=rgba.length/4, mean=sum/n;
    const contrast=Math.sqrt(Math.max(0,squares/n-mean*mean));
    if(contrast<1 || gl.getError()!==gl.NO_ERROR)throw Error('Missing frame data');
    const round=n=>Math.round(n*100)/100;
    return {mean:round(mean),contrast:round(contrast),above245Pct:round(100*highlights/n),below10Pct:round(100*darks/n)};
  }
  let state;
  window.start=async id=>{
    view.clear();
    scenes.clear();
    view.setCamera('overhead');
    const [driver,ticks]=poses[id];
    engine.start({track:id,driver,mode:'championship',seed:42});
    for(let i=0;i<ticks;i++)state=engine.step(1/60,{},innerWidth/innerHeight,false,true);
    if(state.phase!=='racing' || state.track!==id) throw Error('Expected an active race on '+id);
    await view.load(state,engine.catalog);
    return {racers:state.racers.map(r=>[r.driverID,r.x,r.y,r.heading]),camera:state.camera};
  };
  window.draw=async ({mode,point})=>{
    if (point) {
      const [x,y,index,tilt]=point;
      state.camera={...state.camera,eye:[x,state.camera.eye[1],-y],
        forward:[Math.sin(Math.PI*index/2),tilt,-Math.cos(Math.PI*index/2)]};
    }
    await view.setCamera(mode);
    view.draw(state,1/60,false);
    const scene=[...scenes].find(s=>s.environment && s.children.some(n=>n.isDirectionalLight && n.castShadow));
    const key=scene?.children.find(n=>n.isDirectionalLight && n.castShadow);
    const shadow=key?.shadow.map;
    if(!shadow?.depthTexture || !scene.environment.isTexture || !scene.environmentIntensity)
      throw Error('Missing directional shadow map or environment');
    const outside=scene.getObjectByName('StudioHorizon');
    const visible=new Set();
    scene.traverseVisible(node=>visible.add(node));
    const walls=scene.getObjectByName('CockpitEnclosure');
    if(!walls || visible.has(walls)!==(mode==='cockpit'))throw Error('Incorrect enclosure state');
    let trim, border;
    scene.traverse(n=>{
      if(n.name.startsWith('CockpitEnclosure-'))trim=n;
      if(n.name.endsWith('-edge'))border=n;
    });
    if(outside ? !visible.has(border) || visible.has(outside)!==(mode==='cockpit')
               : !trim || visible.has(trim)!==(mode==='cockpit'))
      throw Error('Incorrect scenery visibility for '+state.track);
    const floor=scene.getObjectByName('Floor light');
    if(!floor?.material.map || floor.castShadow || floor.material.depthWrite)
      throw Error('Missing or invalid static light layer for '+state.track);
    let casters=0, receivers=0, physical=0;
    scene.traverseVisible(n=>{
      if(!n.isMesh)return;
      if(n.material?.map && !n.geometry.attributes.uv)
        throw Error('Missing UVs on '+n.name+' for '+state.track);
      if(n.castShadow)casters++;
      if(n.receiveShadow)receivers++;
      if(n.material.isMeshStandardMaterial)physical++;
    });
    if(!casters || !receivers || !physical || view.cameraMode!==mode || gl.isContextLost() || gl.getError()!==gl.NO_ERROR)
      throw Error('Invalid full-quality frame for '+state.track+' '+mode);
    return {mode,camera:state.camera,casters,receivers,physical,shadow:[shadow.width,shadow.height],environment:scene.environmentIntensity,exposure:exposure()};
  };
  window.disposeView=()=>view.dispose();
  return {gpu,backend:view.backend,tracks:engine.catalog.tracks.map(t=>t.id)};
}

let browser;
try {
  await server.listen();
  browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
    args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[];
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('AttributeNode: Vertex attribute'))errors.push(m.text());});
  page.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url());});
  await page.goto(server.resolvedUrls.local[0]+'lighting.html?renderer=webgl2');
  const {gpu,backend,tracks}=await page.evaluate(setup);
  assert.equal(backend,'WebGL 2');
  assert.equal(tracks.length,6);
  const result={gpu,backend,browser:browser.version(),entries:[]};
  for(const id of tracks) {
    const {racers}=await page.evaluate(track=>window.start(track),id);
    const tilt=['breakfast','unicorn-bedroom','garage-workshop'].includes(id) ? .19 : .105;
    const shots=surroundings ? directions.map((angle,index)=>({angle,mode:'cockpit',point:[...viewpoints[id][index],index,tilt]}))
      : [{mode:'overhead'},{mode:'cockpit'}];
    for(const shot of shots) {
      const row=await page.evaluate(shot=>window.draw(shot),shot);
      const label=id+'-'+(shot.angle??shot.mode);
      if(baseline) {
        const ref=baseline.entries.find(r=>r.id===id && r.mode===shot.mode && r.angle===shot.angle);
        assert.deepEqual(racers,ref?.racers,label+' racer positions');
        if(ref.camera)assert.deepEqual(row.camera,ref.camera,label+' camera pose');
      }
      assert.ok(row.exposure.mean>50 && row.exposure.mean<238 && row.exposure.contrast>10,label+' invalid exposure');
      const png=await page.screenshot({path:join(output,label+'.png')});
      assert.ok(png.length>12000,label+' empty image');
      assert.deepEqual(errors,[]);
      result.entries.push({id,racers,angle:shot.angle,...row});
      console.log(label,row.shadow,row.environment,row.physical,row.exposure.mean,row.exposure.contrast);
    }
  }
  await page.evaluate(()=>window.disposeView());
  assert.deepEqual(errors,[]);
  await writeFile(join(output,'report.json'),JSON.stringify(result,null,2)+'\n');
} finally { await browser?.close(); await server.close(); }
