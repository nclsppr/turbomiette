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
  const page=await browser.newPage({viewport:{width:320,height:240}});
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
    const samples=[];
    try {
      for(let i=0;i<3;i++) {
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
        const zoomed=[true,true,false,false].map(near=>redraw(0,360,near));
        const reframed=snapshot();
        selection.abort();
        await new Promise(requestAnimationFrame);
        samples.push({open,closed:snapshot(),rendered,zoomed,reframed});
      }
      return samples;
    } finally { view.dispose(); }
  });
  assert.deepEqual(errors,[]);
  console.table(samples.map(sample=>sample.closed));
  for(const {open,closed,rendered,zoomed,reframed} of samples) {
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
