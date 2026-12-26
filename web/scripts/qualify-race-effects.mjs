// Local, muted WebGL test. Pass an output directory to keep matched camera captures.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const output = process.argv[2];
if (output) await mkdir(output,{recursive:true});
const server = await createServer({root:fileURLToPath(new URL('../',import.meta.url)),
  plugins:[{name:'race-fixture',configureServer(vite) {
    vite.middlewares.use('/fixture.html',(_request,response)=>{
      response.setHeader('content-type','text/html');
      response.end('<link rel="icon" href="data:,"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/src/studio.css">');
    });
  }}],
  server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await server.listen();
const browser = await chromium.launch({...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}),
  args:['--mute-audio','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
try {
  const page = await browser.newPage({viewport:{width:960,height:620}});
  const failures = [];
  page.on('pageerror', e=>failures.push(e.message));
  page.on('console', m=>{ if (m.type()==='error') failures.push(m.text()); });
  await page.goto(server.resolvedUrls.local[0]+'fixture.html?renderer=webgl2&quality=low');
  const metrics = await page.evaluate(async () => {
    const [{createEngine},{makeRaceRenderer},{raceAudio},{preferences,raceSettings},bytes] = await Promise.all([
      import('/src/engine.js'),import('/src/scene.js'),import('/src/audio.js'),import('/src/race-settings.js'),fetch('/runtime/race.wasm')]);
    // Keep the real sign and its CSS above the low-resolution canvas. No
    // other HUD colours should count towards the two player markers.
    const {makeCockpitGuide}=await import('/src/gate-cue.js');
    const template=document.createElement('template');
    template.innerHTML=await (await fetch('/index.html')).text();
    const race=template.content.querySelector('#race'), screen=race.querySelector('#screen');
    const hud=race.querySelector('.hud'), guide=hud.querySelector('#cockpit-guide');
    const plate=hud.querySelector('#hud-rank'), timing=plate.closest('.timing');
    hud.replaceChildren(guide);
    race.replaceChildren(screen,hud);
    document.body.append(race);
    race.hidden=false;
    const [engine, view] = await Promise.all([createEngine(bytes),makeRaceRenderer(screen)]);
    const drawGuide=makeCockpitGuide(guide,engine.catalog);

    // The hairpin above the workshop finish crosses the upper flag.
    // Compare the whole cloth against the cached plan, including blends.
    const {finishRecorder}=await import('/src/last-corner.js');
    const {drawFinish,finishView}=await import('/src/finish-art.js');
    const tape=finishRecorder();
    engine.start({track:'garage-workshop',driver:'lola',secondDriver:'rita',seed:2});
    let crossing;
    for (let i=0;i<1200;i++) {
      crossing=engine.step(.125,{},1.65,true,true);
      tape.record(crossing);
      if (crossing.phase==='roundOver') break;
    }
    if (crossing.phase!=='roundOver') throw Error('Missing workshop finish');
    const board=document.createElement('canvas');
    board.width=700;board.height=352;
    const replayContext=board.getContext('2d',{willReadFrequently:true});
    replayContext.scale(2,2);
    for (const seat of [0,1]) {
      const clip=tape.clip(seat), view=finishView(clip,crossing,engine.catalog,seat);
      drawFinish(replayContext,view,0);
      const {x,y}=view.flag;
      const cloth=c=>c.getImageData(Math.round(2*x)-11,Math.round(2*y)-7,22,14).data;
      const reference=cloth(view.map.getContext('2d'));
      const white=reference.filter((p,i)=>i%4===0 && p>220).length;
      if (white<80 || white>220) throw Error('Missing chequers in replay');
      for (let n=0;n<=2*(clip.length-1);n++) {
        drawFinish(replayContext,view,Math.floor(n/2),n%2/2);
        if (cloth(replayContext).some((p,i)=>p!==reference[i]))
          throw Error('Obscured workshop replay flag, seat '+seat+', sample '+n/2);
      }
    }

    // A rival at the centre of a gate used to erase its number, sometimes
    // for over a second. Compare actual canvas pixels, including the finish.
    const {makeMinimap,makePauseMap}=await import('/src/minimap.js');
    const {drawGround}=await import('/src/minimap-ground.js');
    const pauseMap=makePauseMap(engine.catalog);
    const differences=(a,b)=>a.reduce((n,p,i)=>n+(p!==b[i]),0);
    let frozenMap;
    const map=document.createElement('canvas');
    const ctx=map.getContext('2d',{willReadFrequently:true});
    const drawMap=makeMinimap(map,engine.catalog);
    const plain=document.createElement('canvas');
    const flat=plain.getContext('2d',{willReadFrequently:true});
    const withoutGround=makeMinimap(plain,{...engine.catalog,
      tracks:engine.catalog.tracks.map(({mapSurfaces,...track})=>track)});
    for (const course of [...engine.catalog.tracks,...engine.catalog.season.stages]) {
      engine.start(course.trackID ? {mode:'special',specialStageID:course.id,seed:42} : {track:course.id,seed:42});
      const start=engine.step(0), driver=start.racers[0];
      const player={...driver,x:10000,y:10000};
      const marks=[...course.route,...course.gateGeometry];
      const xs=marks.map(p=>p.x), ys=marks.map(p=>p.y);
      const scale=Math.min(212/(Math.max(...xs)-Math.min(...xs)),132/(Math.max(...ys)-Math.min(...ys)));
      const cx=(Math.min(...xs)+Math.max(...xs))/2, cy=(Math.min(...ys)+Math.max(...ys))/2;
      const snapshot=racers=>{
        drawMap({...start,racers},true);
        return new Uint32Array(ctx.getImageData(0,0,map.width,map.height).data.buffer);
      };
      const signs=[];
      const project=p=>[128+(p.x-cx)*scale,88-(p.y-cy)*scale];
      drawGround(flat,course,project,scale,{occupied:signs});
      const hazards=course.mapSurfaces.filter(p=>['jam','coffee','oil','ice'].includes(p.kind));
      if (signs.length!==hazards.length) throw Error('Missing ground signs on '+course.id);
      for (const nextGate of [1,2,3,0]) {
        // Isolate the chevron by switching to the recovery state with
        // the driver marker covered by the same corner mask in both
        // frames. A missed gate also needs a distinct return halo.
        const cue=(extra,rival,options)=>{
          const racers=[{...player,nextGate,...extra}];
          if (rival) racers.push(rival);
          drawMap({...start,nextGate,racers,...options},true);
          ctx.clearRect(map.width-40,0,40,40);
          return new Uint32Array(ctx.getImageData(0,0,map.width,map.height).data.buffer);
        };
        const normal=cue({}), fall=cue({falling:true});
        if (differences(normal,fall)<100) throw Error('Missing chevron on '+course.id+' to '+nextGate);
        // Locate the yellow stroke from the two rendered frames, independent
        // of the layout algorithm, then park a competitor across the notch.
        const notch=[], pixels=new Uint8Array(normal.buffer);
        for (let i=0;i<normal.length;i++) {
          if (normal[i]!==fall[i] && pixels[4*i]===255 && pixels[4*i+1]===228 && pixels[4*i+2]===59) notch.push(i);
        }
        if (notch.length<10) throw Error('Missing yellow notch on '+course.id+' to '+nextGate);
        const mean=fn=>notch.reduce((sum,i)=>sum+fn(i)+.5,0)/notch.length;
        const car={...driver,rank:2,color:'#ff2fa8',x:cx+(mean(i=>i%map.width)-128)/scale,
          y:cy-(mean(i=>Math.floor(i/map.width))-88)/scale};

        // Pixel parity only holds clear of every callout. The same stretch
        // may be clear on one leg and carry the chevron on the next.
        const clearPose=course.route.find(p=>{
          const [x,y]=project(p);
          return [...course.gateGeometry,car].every(g=>Math.hypot(g.x-p.x,g.y-p.y)*scale>37)
            && signs.every(([u,v])=>Math.hypot(x-u,y-v)>31);
        });
        if (!clearPose) throw Error('No clear stretch on '+course.id+' to '+nextGate);
        const state={...start,nextGate,racers:[{...driver,x:clearPose.x,y:clearPose.y,nextGate}]};
        drawMap(state,true);
        withoutGround({...state,seasonTrack:state.seasonTrack && {...state.seasonTrack,mapSurfaces:[]}},true);
        const a=flat.getImageData(0,0,map.width,map.height).data;
        const b=ctx.getImageData(0,0,map.width,map.height).data;
        // The pause panel owns a separate canvas and follows the actual
        // stage, including a different leg from the previous HUD update.
        const plan=pauseMap(state);
        frozenMap ??= plan.map;
        if (plan.map===map || plan.map!==frozenMap || plan.title!==(course.title ?? course.name))
          throw Error('Wrong pause map on '+course.id);
        const paused=plan.map.getContext('2d').getImageData(0,0,map.width,map.height).data;
        if (paused.some((value,i)=>Math.abs(value-b[i])>2))
          throw Error('Pause map differs from cockpit on '+course.id+' to '+nextGate);
        let ground=0;
        for (let i=0;i<a.length;i+=4) {
          if (!a[i+3] && b[i+3]===255) ground++;
          if (a[i+3]===255 && Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>2)
            throw Error('Obscured route on '+course.id+' to '+nextGate+' at pixel '+i/4);
        }
        if (ground<100) throw Error('Missing terrain on '+course.id+' to '+nextGate);

        const checkNotch=(frame,kind)=>{
          const lost=notch.filter(i=>frame[i]!==normal[i]).length;
          if (lost) throw Error(kind+' hid '+lost+'/'+notch.length+' yellow pixels on '+course.id+' to '+nextGate);
        };
        const park=(x,y)=>{
          const canvas=pauseMap({...state,racers:[{...driver,x,y,nextGate}]}).map;
          return new Uint32Array(canvas.getContext('2d').getImageData(0,0,map.width,map.height).data.buffer);
        };
        checkNotch(park(car.x,car.y),'Paused driver');
        for (const [u,v] of signs) {
          const frame=park(cx+(u-128)/scale,cy-(v-88)/scale);
          const reference=new Uint32Array(paused.buffer);
          // Put the crown's right tip (+11,-9) over the centre of the sign,
          // as on the ice of Étoile polaire. Keep the driver's arrow clear.
          const leader={...driver,playerIndex:null,rank:1,x:cx+(u-11-128)/scale,y:cy-(v+9-88)/scale};
          drawMap({...state,phase:'racing',racers:[{...state.racers[0],rank:2},leader]},true);
          const live=new Uint32Array(ctx.getImageData(0,0,map.width,map.height).data.buffer);
          const empty=new Uint32Array(b.buffer);
          let replay;
          if (!course.trackID) {
            drawMap({...state,phase:'racing',mode:'timeTrial',ghostEnabled:true,referenceTime:60,ghost:leader},true);
            replay=new Uint32Array(ctx.getImageData(0,0,map.width,map.height).data.buffer);
          }
          for (let y=Math.floor(v)-12;y<=v+12;y++) for (let x=Math.floor(u)-12;x<=u+12;x++) {
            if (Math.hypot(x+.5-u,y+.5-v)>12) continue;
            const k=y*map.width+x;
            if (frame[k]!==reference[k]) throw Error('Obscured ground sign on '+course.id+' to '+nextGate);
            if (live[k]!==empty[k]) throw Error('Crown obscures ground sign on '+course.id+' to '+nextGate);
            if (replay && replay[k]!==empty[k]) throw Error('Replay obscures ground sign on '+course.id+' to '+nextGate);
          }
        }
        checkNotch(cue({},car),'Rival');
        checkNotch(cue({rank:2},{...car,rank:1},{phase:'racing'}),'Leader');
        if (!course.trackID) checkNotch(cue({},null,{mode:'timeTrial',phase:'racing',
          ghostEnabled:true,referenceTime:60,ghost:car}),'Replay');
        const cueFallback=cue({falling:true},car);
        if (!notch.some(i=>cueFallback[i]!==fall[i])) throw Error('Stale notch mask on '+course.id);
        if (nextGate) {
          const crossing=cue({missedCheckpoint:true});
          const returning=cue({missedCheckpoint:true,returningToGate:true});
          if (differences(crossing,returning)<100 || differences(crossing,cue({missedCheckpoint:true})))
            throw Error('Missing or stale return halo on '+course.id+' to '+nextGate);
        }
      }
      const base=snapshot([player]);
      const changed=racers=>snapshot(racers).some((pixel,i)=>pixel!==base[i]);
      for (const {x,y} of course.gateGeometry) {
        const car={...driver,x,y};
        if (changed([player,car]) || !changed([car])) throw Error('Minimap priority on '+course.id);
      }
      if (!changed([player,{...driver,x:-10000,y:-10000}])) throw Error('Hidden rival on '+course.id);
      // A crowned car in a clear corner keeps its original paint.
      const lead={...driver,rank:1,x:-10000,y:-10000,color:'#ff2fa8'};
      const behind={...start,phase:'racing',racers:[{...player,rank:2},lead]};
      if (pauseMap(behind).leader!==lead || pauseMap(start).leader)
        throw Error('Wrong pause leader on '+course.id);
      const duelPixels=(peer,ai=[])=>{
        const c=pauseMap({...start,duel:true,racers:[player,{...peer,playerIndex:1},...ai]}).seats[0];
        return new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
      };
      if (!course.trackID) {
        // Advancing P2 alone must leave P1's pixels untouched, even if
        // both racers have the same driver, paint, position and heading.
        const paired=nextGate=>pauseMap({...start,duel:true,racers:[driver,{...driver,playerIndex:1,nextGate}]})
          .seats.map(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data);
        const [p1,p2]=paired(1), [same,advanced]=paired(2);
        if (p1.every((v,i)=>v===p2[i]) || p1.some((v,i)=>v!==same[i]) || p2.every((v,i)=>v===advanced[i]))
          throw Error('Mixed duel maps on '+course.id);
        // Baron Beurre has the same yellow as P2. Compare identical
        // positions with a yellow opponent, a human, and an empty map.
        const absent={...lead,eliminated:true};
        const baron=duelPixels(absent,[{...lead,playerIndex:null,color:'#ffe43b'}]);
        if (differences(duelPixels(lead),baron)<100)
          throw Error('P2 looks like Baron Beurre on '+course.id);
        if (differences(duelPixels(player),duelPixels(absent))<100)
          throw Error('P2 hidden by P1 in the corner on '+course.id);
      }
      drawMap(behind,true);
      const corner=ctx.getImageData(0,map.height-34,34,34).data;
      let gold=0,paint=0;
      for (let i=0;i<corner.length;i+=4) {
        if (corner[i]===255 && corner[i+1]===228 && corner[i+2]===59) gold++;
        if (corner[i]===255 && corner[i+1]===47 && corner[i+2]===168) paint++;
      }
      if (gold<80 || paint<15) throw Error('Missing crown or paint on '+course.id);
      // Both large silhouettes can overlap an arch, but the ink on
      // the gate or flag should remain identical to the empty course.
      for (const [index,ghost] of course.gateGeometry.entries()) {
        const x=128+(ghost.x-cx)*scale;
        const y=88-(ghost.y-cy)*scale;
        const checkPixels=pixels=>{
          for (let j=-7;j<=7;j++) for (let i=-9;i<=9;i++) {
            if (index<course.gateGeometry.length-1 && i*i+j*j>100) continue;
            const k=(Math.floor(y)+j)*map.width+Math.floor(x)+i;
            if (pixels[k]!==base[k]) throw Error('Obscured gate '+index+' on '+course.id);
          }
        };
        const checkBadge=options=>{
          drawMap({...start,phase:'racing',...options},true);
          checkPixels(new Uint32Array(ctx.getImageData(0,0,map.width,map.height).data.buffer));
        };
        // Park the driver on the badge itself. Only the frozen map
        // should move the arrow, preserving every pixel of the number.
        const parked={...driver,x:ghost.x,y:ghost.y};
        const plan=pauseMap({...start,racers:[parked]}).map;
        checkPixels(new Uint32Array(plan.getContext('2d').getImageData(0,0,map.width,map.height).data.buffer));
        checkBadge({racers:[{...player,rank:2},{...driver,x:ghost.x,y:ghost.y,rank:1}]});
        if (!course.trackID) {
          checkBadge({racers:[player],mode:'timeTrial',referenceTime:60,ghostEnabled:true,ghost});
          const atGate=duelPixels({...lead,x:ghost.x,y:ghost.y});
          checkPixels(atGate);
          if (differences(atGate,duelPixels({...lead,eliminated:true}))<100)
            throw Error('P2 hidden by gate '+index+' on '+course.id);
        }
      }
    }
    // Check that only first place in a running solo race wears the crown.
    // It should never push the lap or the clock to the next line.
    hud.prepend(timing);
    const {makeRacePlace}=await import('/src/race-place.js');
    const place=makeRacePlace(plate,timing.querySelector('#hud-place-description'));
    let width;
    for (const [rank,phase,duel] of [[1,'countdown',false],[1,'racing',true],[1,'racing',false],[2,'racing',false]]) {
      race.dataset.phase=phase;
      race.dataset.duel=String(duel);
      place({rank,name:'Lola Pop',playerIndex:0},4,false,'fr');
      const crown=getComputedStyle(plate,'::before');
      const show=phase==='racing' && rank===1 && !duel;
      if ((crown.content!=='none')!==show) throw Error('Incorrect crown on rank plate');
      if (!duel) {
        width ??= plate.offsetWidth;
        if (!width || plate.offsetWidth!==width) throw Error('Moving rank plate');
      }
    }
    timing.remove();
    delete race.dataset.phase;
    delete race.dataset.duel;
    const settings = raceSettings();
    function toggle(name) {
      const field = settings.querySelector('[data-setting="'+name+'"]');
      field.checked = !field.checked; field.dispatchEvent(new Event('input'));
    }
    const pulses = [], pans = [];
    Object.defineProperty(navigator,'getGamepads',{value:()=>[0,1].map(i=>({vibrationActuator:{
      playEffect:async()=>pulses.push(i)
    }}))});
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      createStereoPanner() { const n=super.createStereoPanner(); pans.push(n); return n; }
    };
    const audio = raceAudio();
    const aspect = innerWidth/innerHeight;
    engine.start({track:'breakfast',driver:'lola',secondDriver:'malia',mode:'houseCup',seed:42});
    const state=engine.step(0,{},aspect);
    await view.load(state,engine.catalog);
    state.racers[1].events=2;
    const input={padIndex:0,second:{padIndex:1}};
    view.draw(state,.016,false,input);
    const muted=pulses.length;
    // With both cars stationary, only the explicitly held brakes light up.
    for (let bits=0;bits<4;bits++) {
      const controls={brake:!!(bits&1),second:{brake:!!(bits&2)}};
      const lamps=view.draw({...state,phase:'racing'},0,true,controls);
      if (lamps!==bits) throw Error('Replay brake lights for the two seats: '+lamps+' vs '+bits);
    }
    toggle('haptics'); toggle('night'); preferences.music=0;
    audio.open(); audio.play(); audio.update(state);
    view.draw(state,.016,false,input);
    await new Promise(resolve=>setTimeout(resolve,130));
    const positions = pans.map(n=>n.pan.value);
    audio.stop(); audio.dispose(); window.AudioContext=Native;
    toggle('haptics'); toggle('night'); preferences.music=100;
    view.draw({...state,phase:'roundOver'},.016,true,input);
    const prefetch=document.querySelector('link[rel=prefetch]')?.href;
    view.clear();
    const clean=!document.querySelector('link[rel=prefetch]');
    window.exercise = async (id,solo) => {
      view.clear();
      engine.start({track:id,driver:'lola',secondDriver:solo ? undefined : 'malia',seed:42});
      view.setCamera('cockpit');
      let state=engine.step(0,{},aspect);
      await view.load(state,engine.catalog);
      for (let n=0; n<16; n++) state=engine.step(.25,{},aspect,false,true);
      view.draw(state,.016,false,input);
      race.dataset.camera=view.cameraMode;
      drawGuide({...state,cameraMode:view.cameraMode},preferences.gates);
      await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
      return view.cameraMode;
    };
    window.roomEdge=()=>{
      // Switch out of the cockpit on the right side of the bedroom.
      // The near and far parts of the mat must not be the same flat sky.
      const state=engine.step(0,{},aspect,false,true);
      view.setCamera('overhead');
      const edge={...state.camera,x:27.36,z:-15,y:0,height:8};
      view.draw({...state,camera:edge},.016,true,input);
      const gl=screen.getContext('webgl2'), pixel=new Uint8Array(4);
      function blue(offset) {
        gl.readPixels(Math.round(screen.width/2+offset*screen.height/8),
          Math.floor(screen.height/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return pixel[2];
      }
      return [blue(.35),blue(3.5)];
    };
    window.disposeView=()=>view.dispose();
    return {tracks:engine.catalog.tracks.map(t=>t.id),muted,pulses,positions,prefetch,clean};
  });
  assert.equal(metrics.muted,0); assert.deepEqual(metrics.pulses,[1]);
  assert.ok(metrics.positions[0]<-.35 && metrics.positions[1]>.35, JSON.stringify(metrics.positions));
  assert.match(metrics.prefetch,/tracks\/unicorn-bedroom\.glb/);
  assert.ok(metrics.clean);
  for (const id of metrics.tracks) {
    for (const solo of [false,true]) {
      const mode=await page.evaluate(([track,one])=>window.exercise(track,one),[id,solo]);
      assert.equal(mode,solo ? 'cockpit' : 'overhead');
      const guide=page.locator('#cockpit-guide');
      assert.equal(await guide.isVisible(),solo);
      if (solo) {
        assert.equal(await guide.getAttribute('data-gate'),'1');
        assert.equal(await guide.locator('b').textContent(),'1');
      }
      const box=await guide.boundingBox();
      const bytes=await page.screenshot(output ? {path:join(output,id+'-'+mode+'.png')} : {});
      const samples=await page.evaluate(async ({data,box})=>{
        const blob=await (await fetch('data:image/png;base64,'+data)).blob();
        const bitmap=await createImageBitmap(blob);
        const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d');
        ctx.drawImage(bitmap,0,0);
        // A yellow chair or a toy in the room must not mask a missing
        // direction arrow. In a duel the markers can span the whole track.
        const area=box ?? {x:0,y:0,width:bitmap.width,height:bitmap.height};
        const p=ctx.getImageData(area.x,area.y,area.width,area.height).data;
        let cyan=0, yellow=0, orange=0;
        for (let i=0;i<p.length;i+=4) {
          // The renderer's final ACES pass shifts the palette on WebGL.
          if (p[i]<170 && p[i+1]>210 && p[i+2]>209 && Math.abs(p[i+1]-p[i+2])<12) cyan++;
          if (p[i]>218 && p[i+1]>204 && p[i+2]<112) yellow++;
          if (p[i]>214 && Math.abs(p[i+1]-180)<14 && Math.abs(p[i+2]-131)<28) orange++;
        }
        return {cyan,yellow,orange};
      },{data:bytes.toString('base64'),box});
      console.log(id,mode,samples);
      if (solo && id==='unicorn-bedroom') {
        const [near,far]=await page.evaluate(()=>window.roomEdge());
        assert.ok(near+20<far && far<150,'bedroom mat after cockpit '+[near,far]);
      }
      if (solo) assert.ok(samples.yellow+samples.orange>350);
      else assert.ok(samples.cyan>80 && samples.yellow>80);
    }
  }
  await page.evaluate(()=>window.disposeView());
  assert.deepEqual(failures,[]);
  console.log('Both players, steering cues, stereo, optional rumble and next-track prefetch passed.');
} finally { await browser.close(); await server.close(); }
