// Fixed poses on local assets only. GPU readback is deliberate. These are isolated
// draw costs, not presentation frame rates or an estimate for another device.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const output=resolve(process.argv[2] || '.build/studio');
const samples=Number(process.env.STUDIO_SAMPLES || 6);
await mkdir(output,{recursive:true});
const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),
  plugins:[{name:'studio',configureServer(vite) {
    vite.middlewares.use('/studio.html',(_req,res)=>{
      res.setHeader('content-type','text/html');
      res.end('<link rel="icon" href="data:,"><style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>');
    });
  }}],
  server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await server.listen();
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:['--mute-audio','--enable-unsafe-swiftshader']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:960,height:620}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
  await page.goto(server.resolvedUrls.local[0]+'studio.html?renderer=webgl2&quality=low');
  const metrics=await page.evaluate(async baseline => {
    const [{createEngine},{makeRaceRenderer},bytes]=await Promise.all([
      import('/src/engine.js'),import('/src/scene.js'),fetch('/runtime/race.wasm')]);
    const canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
    const [engine,view]=await Promise.all([createEngine(bytes),makeRaceRenderer(canvas)]);
    const {raceEffects}=await import('/src/race-effects.js');
    // Both axles can emit continuously. Validate each surface and verify that
    // switching to reduced motion clears live particles on the very next draw.
    if(!baseline)for (const track of engine.catalog.tracks) {
      engine.start({track:track.id,driver:'lola',secondDriver:'malia',seed:42});
      const state=engine.step(0);
      state.phase='racing';
      for (const p of state.racers.slice(0,2)) Object.assign(p,{speed:185,boosting:true});
      const scene={children:[],add(node){this.children.push(node);}};
      const update=raceEffects(scene,null,state,track,true);
      for(let i=0;i<80;i++)update(state,{},1/60,620,false,false,true);
      const mesh=scene.children.find(item=>item.name==='Tire debris');
      if(!mesh.visible || mesh.count>20 || mesh.count<2 || !mesh.instanceMatrix.array.every(Number.isFinite))
        throw Error('Invalid tire effects on '+track.id);
      update(state,{},1/60,620,false,true,true);
      if(mesh.visible)throw Error('Reduced motion failed on '+track.id);
    }
    let draws=0,triangles=0;
    for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
      const original=gl[key].bind(gl);
      gl[key]=(...args)=>{
        draws++;
        if(args[0]===gl.TRIANGLES)triangles+=(key.startsWith('drawArrays')?args[2]:args[1])*(key.endsWith('Instanced')?args.at(-1):1)/3;
        return original(...args);
      };
    }
    const pixel=new Uint8Array(4), aspect=innerWidth/innerHeight;
    const frame=()=>new Promise(requestAnimationFrame);
    window.measure=async({id,kit,stage,solo,samples,detail=false,map=false})=>{
      view.clear();
      engine.start({track:id,driver:'lola',secondDriver:solo||stage||detail?undefined:'malia',bodyKit:kit, mode:stage?'special':'championship',specialStageID:stage?.id,seed:42});
      view.setCamera(solo?'cockpit':'overhead');
      let state;
      for(let n=0;n<16;n++)state=engine.step(.25,{},aspect,false,true);
      if(kit&&state.racers[0].bodyKit!==kit)throw Error('Missing kit');
      if(stage){
        if(state.seasonStatus?.stageID!==stage.id)throw Error('Missing stage');
        const gate=stage.gateGeometry[0];
        const x=gate.x/100,z=-gate.y/100,y=gate.z/100;
        Object.assign(state.camera,{x,z,y,height:7});
        if(map) {
          const size=state.seasonTrack.size;
          Object.assign(state.camera,{x:size.x/200,z:-size.y/200,height:Math.max(size.y,size.x/aspect)/100+2});
        } else if(solo) {
          Object.assign(state.racers[0],{x:gate.x-gate.dx*300,y:gate.y-gate.dy*300,
            heading:Math.atan2(gate.dy,gate.dx),gates:0,missedCheckpoint:false});
          Object.assign(state.camera,{eye:[x-gate.dx*3,y+.44,z+gate.dy*3],forward:[gate.dx,.032,-gate.dy]});
        }
      }
      if(detail) {
        const car=state.racers[0];
        car.heading=-.56;
        Object.assign(state.camera,{x:car.x/100,z:-car.y/100,y:car.height,height:1.1});
        state.racers.slice(1).forEach(r=>{r.x+=1000; r.y+=1000;});
      }
      const start=performance.now();
      await view.load(state,engine.catalog);
      const loadMs=Math.round(performance.now()-start);
      const render=()=>{
        draws=triangles=0;
        const begin=performance.now();
        view.draw(state,1/60,false,{});
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return +(performance.now()-begin).toFixed(2);
      };
      const firstMs=render();
      const elapsed=[];
      for(let i=0;i<samples;i++){await frame();elapsed.push(render());}
      await frame(); await frame();
      const times=elapsed.slice().sort((a,b)=>a-b);
      return {id,mode:view.cameraMode,kit,map,stage:stage?.id,loadMs,firstMs,draws,triangles,
        medianMs:(times[Math.floor((samples-1)/2)]+times[Math.floor(samples/2)])/2,elapsed,
        pose:[state.racers[0].x,state.racers[0].y,state.racers[0].heading]};
    };
    window.disposeView=()=>view.dispose();
    return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      size:[canvas.width,canvas.height],tracks:engine.catalog.tracks.map(t=>t.id),
      stages:engine.catalog.season?.stages || []};
  },!!process.env.STUDIO_BASELINE);
  const result={browser:browser.version(),gpu:metrics.gpu,samples,entries:[]};
  const measure=async (label,options)=>{
    const row=await page.evaluate(args=>window.measure(args),{samples,...options});
    if(!process.env.STUDIO_BASELINE&&!options.stage)assert.ok(row.triangles<500000 && row.draws<300,label);
    assert.ok(row.draws && row.triangles && row.mode===(options.solo?'cockpit':'overhead'));
    await page.screenshot({path:join(output,label+'.png')});
    result.entries.push(row);
    await writeFile(join(output,'report.json'),JSON.stringify(result,null,2));
    console.log(label,row.draws,row.triangles,row.loadMs,row.firstMs,row.medianMs);
  };
  if(!process.env.STUDIO_EXTRAS_ONLY)for(const id of metrics.tracks) {
    await measure(id+'-overhead',{id});
    await measure(id+'-cockpit',{id,solo:true});
  }
  if(!process.env.STUDIO_BASELINE) {
    for(const kit of ['raid','sprint'])await measure(kit,{id:'breakfast',kit,detail:true,samples:1});
    assert.equal(metrics.stages.length,3);
    for(const stage of metrics.stages) {
      assert.equal(stage.gateGeometry.length,4);
      const opts={id:stage.trackID,stage,samples:1};
      await measure(stage.id,opts);
      await measure(stage.id+'-map',{...opts,map:true});
      await measure(stage.id+'-cockpit',{...opts,solo:true});
    }
  }
  await page.evaluate(()=>window.disposeView());
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server.close(); }
