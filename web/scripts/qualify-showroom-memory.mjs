// One WebGL renderer, repeated selections. Three.js tracks active resources,
// not the physical memory consumed by the browser or device.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer} from 'vite';

const server=await createServer({
  root:fileURLToPath(new URL('../',import.meta.url)),
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  logLevel:'error'
});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({
    ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  const page=await browser.newPage({viewport:{width:320,height:240},reducedMotion:'no-preference'});
  await page.exposeFunction('reduceMotion',on=>page.emulateMedia({reducedMotion:on?'reduce':'no-preference'}));
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/showroom.html*',route=>route.fulfill({
    contentType:'text/html',body:'<link rel="icon" href="data:,"><canvas width="320" height="240"></canvas>'
  }));
  await page.goto(server.resolvedUrls.local[0]+'showroom.html?renderer=webgl2&quality=low');
  const samples=await page.evaluate(async()=>{
    // Observe the actual renderer through Three's developer tools event.
    let renderer;
    window.__THREE_DEVTOOLS__=new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener('observe',({detail})=>{
      if(detail.isWebGPURenderer) renderer=detail;
    });
    const {makeRaceRenderer}=await import('/src/scene.js');
    const view=await makeRaceRenderer(document.querySelector('canvas'));
    const snapshot=()=>{
      const {textures,geometries,renderTargets,uniformBuffers,programs,total}=renderer.info.memory;
      return {textures,geometries,renderTargets,uniformBuffers,programs,total};
    };
    // Read the two actual pivots at submission, including redraws from
    // a change of system preference with no turn or resize.
    const {preferences}=await import('/src/race-settings.js');
    const render=renderer.render.bind(renderer);
    let current,frames=0;
    renderer.render=(scene,camera)=>{
      const head=scene.getObjectByName('Driver head');
      const dog=scene.getObjectByName('Pampy golden retriever passenger');
      if(head && dog) {
        current=[head.quaternion.toArray(),dog.quaternion.toArray()];
        frames++;
      }
      return render(scene,camera);
    };
    async function motion(on) {
      const query=matchMedia('(prefers-reduced-motion: reduce)');
      if(query.matches===on) throw Error('Unexpected motion preference');
      const changed=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('No motion change event')),10000);
        query.addEventListener('change',()=>{clearTimeout(timeout);resolve();},{once:true});
      });
      await window.reduceMotion(on);
      await changed;
      await new Promise(requestAnimationFrame);
    }
    const samples=[];
    try {
      for(let i=0;i<3;i++) {
        preferences.calm=i===1;
        const selection=new AbortController();
        const draw=await view.showroom('malia','classic',selection.signal);
        function redraw(angle,width,near) {
          const before=renderer.info.render.calls;
          draw(angle,width,undefined,near);
          return renderer.info.render.calls>before;
        }
        // Initial observer delivery, turn, resize within rounding tolerance,
        // real resize, then two presses of the Home button.
        const rendered=[[0,320],[0,320],[45,320],[45,321],[45,360],[0,360],[0,360]].map(args=>redraw(...args));
        const open=snapshot();
        // Reframing the same crew needs one frame per change, no extra
        // geometry or render targets. Repeat the observer notification.
        const rest=current;
        const zoomed=[true,true,false,false].map(near=>redraw(0,360,near));
        const full=current;
        redraw(45,360,true);
        const turned=current, start=frames;
        await motion(true);
        const still=current, changes=frames-start;
        redraw(90,360,true);
        const reduced=current;
        redraw(45,360,true);
        await motion(false);
        const resumed=current, reframed=snapshot();
        // Change preferences again after closing the portrait.
        selection.abort();
        const end=frames;
        await motion(true);
        await motion(false);
        samples.push({open,closed:snapshot(),rendered,zoomed,reframed,
          rest,full,turned,still,changes,reduced,resumed,late:frames-end,calm:preferences.calm});
      }
      return samples;
    } finally { view.dispose(); }
  });
  assert.deepEqual(errors,[]);
  console.table(samples.map(sample=>sample.closed));
  for(const {open,closed,rendered,zoomed,reframed,rest,full,turned,still,changes,reduced,resumed,late,calm} of samples) {
    assert.equal(rest.length,2);
    for(const [i,head] of rest.entries()) {
      if(calm) assert.deepEqual(turned[i],head);
      else assert.notDeepEqual(turned[i],head);
    }
    assert.equal(changes,calm?0:1,'System motion change should only redraw an active portrait');
    assert.deepEqual(resumed,turned);
    for(const pose of [full,still,reduced]) assert.deepEqual(pose,rest);
    assert.equal(late,0,'Do not draw after closing the garage');
    assert.deepEqual(rendered,[true,false,true,false,true,true,false],'Only redraw a new pose or drawing-buffer size');
    assert.deepEqual(zoomed,[true,false,true,false],'Render zoom changes just once');
    assert.deepEqual(reframed,open,'Reframing should reuse the same graphics resources');
    assert.ok(Object.values(closed).every(n=>Number.isSafeInteger(n) && n>=0),'Invalid counters');
    assert.ok(open.textures>closed.textures && open.geometries>closed.geometries,'No model released');
  }
  // The first draw populates shared caches. Subsequent closes must return
  // to the same baseline even though the renderer stays alive for racing.
  for(const {closed} of samples.slice(1)) assert.deepEqual(closed,samples[0].closed);
} finally {
  await browser?.close();
  await server.close();
}
