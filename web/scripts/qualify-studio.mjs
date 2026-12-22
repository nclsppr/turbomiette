// Fixed poses on local assets only. GPU readback is deliberate. These are isolated
// draw costs, not presentation frame rates or an estimate for another device.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// node web/scripts/qualify-studio.mjs OUTPUT --race runs the WASM races independently.
const race=process.argv.includes('--race');
// In pose mode, OUTPUT [REFERENCE_DIR] compares the same animation frame.
// Each sample advances the scenery and wheel effects by one tick.
const [destination,reference]=process.argv.slice(2).filter(arg=>arg!=='--race');
const output=resolve(destination || '.build/studio');
assert.ok(!race || !reference,'Reference images are for fixed poses only');
const previous=reference && JSON.parse(await readFile(join(reference,'report.json'),'utf8'));
const samples=Number(process.env.STUDIO_SAMPLES ?? previous?.samples ?? 6);
assert.ok(Number.isSafeInteger(samples) && samples>0,'Invalid STUDIO_SAMPLES');
if(previous)assert.equal(samples,previous.samples,'Use the same STUDIO_SAMPLES as the reference');
await mkdir(output,{recursive:true});
if(previous)assert.notEqual(await realpath(output),await realpath(reference),'Keep reference images separate');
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
try {
  if (race) {
    await qualifyRaces();
    await checkWebKitImages();
  }
  else await measurePoses();
} finally { await browser.close(); await server.close(); }

async function measurePoses() {
  const errors=[];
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
      const update=raceEffects(scene,state,true);
      for(let i=0;i<80;i++)update(state,{},1/60,620,false,false,true);
      const mesh=scene.children.find(item=>item.name==='Tire debris');
      const poses=mesh.geometry.attributes.poseOrigin.data;
      if(!mesh.visible || mesh.count>20 || mesh.count<2 || poses.stride!==12 || !poses.array.every(Number.isFinite))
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
      const render=(reduced=false)=>{
        draws=triangles=0;
        const begin=performance.now();
        view.draw(state,1/60,reduced,{});
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return +(performance.now()-begin).toFixed(2);
      };
      // Sample the same duel from far enough away to draw the whole
      // room, after the reference screenshot and outside timing samples.
      window.measureWide=portraitStep=>{
        if (portraitStep!==undefined) {
          // Same grid, but now park Malia on the line and steer Lola
          // towards the next gate on the tall, narrow screen.
          const aspect=innerWidth/innerHeight;
          engine.start({track:id,driver:'lola',secondDriver:'malia',mode:'championship',seed:42});
          state=engine.step(0,{},aspect,true,false);
          for(let i=0;i<=portraitStep;i++) {
            const car=state.racers[0], delta=car.guideHeading-car.heading;
            const steering=Math.max(-1,Math.min(1,1.2*Math.atan2(Math.sin(delta),Math.cos(delta))));
            state=engine.step(.125,{steering,second:{brake:true}},aspect,true,false);
          }
          if (state.phase!=='racing') throw Error('Missing portrait duel on '+id);
        } else state.camera.height=80;
        render(portraitStep!==undefined);
        return {draws,triangles};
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
  if(previous){
    assert.equal(result.browser,previous.browser,'Different browsers');
    assert.equal(result.gpu,previous.gpu,'Different renderers');
  }
  const measure=async (label,options)=>{
    const row=await page.evaluate(args=>window.measure(args),{samples,...options});
    if(!process.env.STUDIO_BASELINE&&!options.stage)assert.ok(row.triangles<500000 && row.draws<300,label);
    assert.ok(row.draws && row.triangles && row.mode===(options.solo?'cockpit':'overhead'));
    const png=await page.screenshot({path:join(output,label+'.png')});
    if(previous){
      const ref=previous.entries.find(r=>r.id===row.id && r.mode===row.mode &&
        r.stage===row.stage && r.kit===row.kit && r.map===row.map);
      assert.ok(ref,'Missing reference for '+label);
      assert.deepEqual(row.pose,ref.pose,label+' changed racer position');
      assert.equal(row.elapsed.length,ref.elapsed.length,label+' changed animation frame');
      const identical=png.equals(await readFile(join(reference,label+'.png')));
      console.log(label,identical?'identical':'changed','draws Δ',row.draws-ref.draws,
        'triangles Δ',row.triangles-ref.triangles);
    }
    result.entries.push(row);
    await writeFile(join(output,'report.json'),JSON.stringify(result,null,2));
    console.log(label,row.draws,row.triangles,row.loadMs,row.firstMs,row.medianMs);
  };
  const portraitSteps={breakfast:177,'unicorn-bedroom':124,'garage-workshop':385};
  async function checkWide(id,step) {
    const label=id+(step===undefined ? '-wide' : '-portrait');
    const cost=await page.evaluate(n=>window.measureWide(n),step);
    console.log(label,cost);
    assert.ok(cost.draws>0 && cost.draws<300 && cost.triangles>0 && cost.triangles<500000,label);
  }
  if(!process.env.STUDIO_EXTRAS_ONLY)for(const id of metrics.tracks) {
    await measure(id+'-overhead',{id});
    if (!process.env.STUDIO_BASELINE) {
      await checkWide(id);
      if (portraitSteps[id]!==undefined) {
        const size=page.viewportSize();
        await page.setViewportSize({width:320,height:844});
        await checkWide(id,portraitSteps[id]);
        await page.setViewportSize(size);
      }
    }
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
}

// Observe the real installer before the renderer batches small parts. No edits to
// the game state, camera, materials, lights or canvas in the race qualification.
async function startRaces(fallback) {
  const [{createEngine},{makeRaceRenderer},wasm]=await Promise.all([
    import('/src/engine.js'),import('/src/scene.js'),fetch('/runtime/race.wasm')]);
  const canvas=document.querySelector('canvas'), aspect=innerWidth/innerHeight;
  const [engine,view]=await Promise.all([createEngine(wasm),makeRaceRenderer(canvas)]);
  // Sample the demonstration driver's first lap near the new landmarks.
  // Lola and Malia join as AI rivals. The six other drivers take the wheel.
  const shots={
    breakfast:{driver:'rita',ticks:360,props:['big-plate-pastry','second-plate-pastry','breakfast-details','kitchen-furniture','CockpitEnclosure-kitchen-walls','LivePendulum']},
    'unicorn-bedroom':{driver:'bob',ticks:1110,props:['bed-unicorn','floor-unicorn','Toy train','bedroom-details','rails','CockpitEnclosure-bedroom-walls']},
    'garage-workshop':{driver:'papi',ticks:780,props:['Workshop tools','garage-details','bicycle','CockpitEnclosure-workshop-walls']},
    'sandbox-square':{driver:'gigi',ticks:650,props:['sand-bucket','park-edge','park-grove','StudioSandGround']},
    'forest-picnic':{driver:'prune',ticks:925,props:['picnic-basket','forest-edge','forest-grove','pinecone-east','pinecone-west','StudioForestGround']},
    'christmas-garden':{driver:'baron',ticks:240,props:['christmas-fir','winter-edge','LiveDrummer','winter-cottage','ribbon-parcel','square-parcel',
      'Skating pond','Snow bank','LiveSkaters','Skates','StudioSnowGround','StudioIce']}
  };
  const checked=new Set();
  let skaters;
  window.observeStudio=(root,path)=>{
    const [kind,id]=path.split('/');
    const base=[];
    root.traverse(n=>base.push([n,n.parent,n.geometry,n.material,n.visible]));
    const legacy=base.filter(([n])=>n.name.startsWith('Legacy'));
    if (kind==='cars' && legacy.length!==1) throw Error('Missing original driver in '+path);
    return ()=>{
      if (fallback) {
        let i=0;
        root.traverse(n=>{
          const [original,parent,geometry,material,visible]=base[i++] ?? [];
          if (n!==original || n.parent!==parent || n.geometry!==geometry || n.material!==material || n.visible!==visible)
            throw Error(path+' changed on 404: '+n.name);
        });
        if (i!==base.length) throw Error(path+' lost original parts');
      } else {
        const required=kind==='cars'?['Crew-'+id,'Driver head']:shots[id].props;
        if (id==='malia') required.push('Pampy golden retriever passenger');
        for (const name of required) {
          const object=root.getObjectByName(name);
          let found=false;
          object?.traverseVisible(n=>{if(n.isMesh && n.geometry.attributes.position.count)found=true;});
          if (!found) throw Error(path+' missing '+name);
          if (name==='LiveSkaters') skaters=object;
          if (name.startsWith('Studio') && !object.material.normalMap) throw Error(name+' missing normal map');
        }
        if (legacy.some(([n])=>n.parent)) throw Error(path+' still has legacy geometry');
      }
      checked.add(path);
    };
  };
  let state;
  window.startTrack=async track=>{
    view.clear();
    view.setCamera('overhead');
    checked.clear();
    skaters=undefined;
    const {driver,ticks}=shots[track];
    engine.start({track,driver,mode:'championship',seed:42});
    for(let i=0;i<ticks;i++)state=engine.step(1/60,{},aspect,false,true);
    if (state.track!==track || state.phase!=='racing' || state.racers.length<2 || state.racers[0].speed<=0)
      throw Error('No active race on '+track);
    await view.load(state,engine.catalog);
    for(const path of ['tracks/'+track,...state.racers.map(r=>'cars/'+r.driverID)]) {
      if (!checked.has(path)) throw Error('Missing inspection for '+path);
    }
    return state.racers.map(r=>[r.driverID,r.x,r.y,r.heading]);
  };
  window.drawRace=async mode=>{
    await view.setCamera(mode);
    const previous=skaters?.matrixWorld.clone();
    view.draw(state,1/60,false);
    // A valid pivot can still be frozen when the renderer batches static scenery.
    if (skaters && skaters.matrixWorld.equals(previous)) throw Error('Frozen skaters in '+mode);
    const gl=canvas.getContext('webgl2');
    if (view.cameraMode!==mode || gl.isContextLost() || gl.getError()!==gl.NO_ERROR)
      throw Error(state.track+' failed to draw '+mode);
  };
  window.disposeRace=()=>view.dispose();
  return {tracks:engine.catalog.tracks.map(t=>t.id),drivers:engine.catalog.drivers.map(d=>d.id)};
}

async function qualifyRaces() {
  const reference=new Map();
  for (const fallback of [false,true]) {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const profile=fallback?'fallback':'studio', errors=[], assets=new Set(), drivers=new Set();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{
      if (m.type()!=='error' && !m.text().includes('AttributeNode: Vertex attribute')) return;
      if (fallback && /\/(studio|lighting)\//.test(m.location().url) && m.text().includes('404')) return;
      errors.push(m.text());
    });
    page.on('response',response=>{
      const path=new URL(response.url()).pathname;
      if (/^\/(studio|lighting)\//.test(path)) {
        assets.add(path);
        if (fallback && response.status()===404) return;
        if (fallback) errors.push('Expected 404 for '+path);
      }
      if (!response.ok()) errors.push(response.status()+' '+path);
    });
    if (fallback) await page.route('**/{studio,lighting}/**',route=>route.fulfill({status:404,body:''}));
    // A transparent import wrapper records the subtree before and after the
    // production loader, including GLBs whose absence is deliberately tolerated.
    await page.route('**/src/studio-art.js',route=>route.fulfill({contentType:'text/javascript',body:`
      import {installStudio as install} from '/src/studio-art.js?actual';
      export {optional} from '/src/studio-art.js?actual';
      export async function installStudio(...args) {
        const inspect=window.observeStudio(...args);
        const complete=await install(...args);
        inspect();
        return complete;
      }
    `}));
    await page.goto(server.resolvedUrls.local[0]+'studio.html?renderer=webgl2');
    const catalog=await page.evaluate(startRaces,fallback);
    assert.equal(catalog.tracks.length,6);
    for (const track of catalog.tracks) {
      const poses=await page.evaluate(id=>window.startTrack(id),track);
      if (fallback) assert.deepEqual(poses,reference.get(track),track+' changed racer positions');
      else reference.set(track,poses);
      for (const [id] of poses) drivers.add(id);
      for (const mode of ['overhead','cockpit']) {
        await page.evaluate(camera=>window.drawRace(camera),mode);
        const label=track+'-'+mode+'-'+profile;
        const png=await page.screenshot({path:join(output,label+'.png')});
        assert.ok(png.length>12000,label+' empty image');
      }
      assert.deepEqual(errors,[]);
      console.log(profile,track,poses.map(p=>p[0]).join(', '),'overhead + cockpit OK');
    }
    assert.deepEqual(drivers,new Set(catalog.drivers));
    assert.ok(assets.size>0,'No studio requests');
    for (const id of catalog.tracks) assert.ok(assets.has('/lighting/'+id+'.png'),id+' missing lighting request');
    if (fallback) assert.deepEqual(assets,reference.get('assets'));
    else reference.set('assets',assets);
    await page.evaluate(()=>window.disposeRace());
    await page.close();
    assert.deepEqual(errors,[]);
  }
}

// Exercise Apple's WebGL image path in Chromium. Real Safari checks the same
// material colours from the public build in scripts/qualify-safari-frames.py.
async function checkWebKitImages() {
  const page = await browser.newPage({viewport:{width:640,height:420}});
  try {
    await page.goto(server.resolvedUrls.local[0]+'studio.html?renderer=webgl2');
    const result = await page.evaluate(async () => {
      Object.defineProperty(navigator, 'vendor', {value:'Apple Computer, Inc.'});
      const canvas = document.querySelector('canvas');
      const gl = canvas.getContext('webgl2', {alpha:false, antialias:true});
      const uploads = {bitmap:0, model:0, embedded:0, dashboard:0};
      let late = false;
      // Reproduce a successful upload with no colour data, without throwing
      // a loader or GL error. Floor prints and signs alone must not suffice.
      const original = gl.texSubImage2D;
      gl.texSubImage2D = function (...args) {
        const src = args.at(-1);
        if (src instanceof ImageBitmap) { uploads.bitmap++; return; }
        if (src instanceof HTMLImageElement) {
          if (src.src.startsWith('blob:')) uploads.embedded++;
          if (src.src.includes('/models/textures/')) uploads[late?'dashboard':'model']++;
        }
        return original.apply(this,args);
      };
      const [{createEngine},{makeRaceRenderer},bytes] = await Promise.all([
        import('/src/engine.js'),import('/src/scene.js'),fetch('/runtime/race.wasm')]);
      const engine = await createEngine(bytes), view = await makeRaceRenderer(canvas);
      try {
        engine.start({track:'breakfast',mode:'championship',driver:'lola',seed:42});
        let state;
        for (let i=0; i<202; i++) state=engine.step(1/60,{},innerWidth/innerHeight,false,true);
        await view.load(state,engine.catalog);
        view.draw(state,1/60,false);
        late = true;
        await view.setCamera('cockpit');
        view.draw(state,1/60,false);
        const {drawingBufferWidth:w,drawingBufferHeight:h} = gl;
        const pixels = new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let wood = 0, pink = 0;
        for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
          const i = 4*(y*w+x), r=pixels[i], g=pixels[i+1], b=pixels[i+2];
          if (r>=100 && r-g>=10 && g-b>=7 && r-b>=40) wood++;
          if (y<h/3 && r>=130 && b>=60 && r-g>=50 && b-g>=15) pink++;
        }
        return {uploads,mode:view.cameraMode,wood:wood/(w*h),pink:pink/(w*h),error:gl.getError()};
      } finally { view.dispose(); }
    });
    assert.equal(result.mode,'cockpit');
    assert.equal(result.error,0);
    const {bitmap,model,embedded,dashboard} = result.uploads;
    assert(bitmap===0 && model && embedded && dashboard, JSON.stringify(result));
    assert(result.wood>.04 && result.pink>.006, JSON.stringify(result));
    console.log('WebGL kitchen, embedded textures and late dashboard',result);
  } finally { await page.close(); }
}
