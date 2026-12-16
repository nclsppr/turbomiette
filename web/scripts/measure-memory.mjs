// Check scene lifetimes in one tab. Counters do not measure GPU memory.
import { chooseMode } from './choose-mode.mjs';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('../dist',import.meta.url));
const server=await preview({root:fileURLToPath(new URL('../',import.meta.url)),
  configFile:false,preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--mute-audio']});
const page=await browser.newPage({viewport:{width:960,height:620}});
const data={started:new Date(),version:browser.version(),source:dir,wasmSHA256:createHash('sha256').update(await readFile(dir+'/runtime/race.wasm')).digest('hex'),notes:'One tab, one navigation, real WASM. WebGL2 SwiftShader, 960x620 low. Audio enabled, browser muted. CDP Runtime.getHeapUsage after 2 forced GCs at each garage return. JS heap, backing store and DOM counts do not measure actual GPU memory. gl = create minus delete calls, not allocation bytes. Canvas refs are weak.',errors:[],warnings:[],cycles:[]};
page.on('pageerror',e=>data.errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')data.errors.push(m.text()); if(m.type()==='warning'&&data.warnings.length<12)data.warnings.push(m.text());});
const save=()=>writeFile(process.argv[2]||'memory.json',JSON.stringify(data,null,2));
try {
  page.setDefaultTimeout(60000);
  const cdp=await page.context().newCDPSession(page);
  await page.addInitScript(()=>{
    const state=window.measure={gl:{},draws:0,loss:0,refs:[]};
    const create=Document.prototype.createElement;
    Document.prototype.createElement=function(...a){const n=create.apply(this,a);if(n.tagName==='CANVAS')state.refs.push(new WeakRef(n));return n;};
    document.addEventListener('webglcontextlost',()=>state.loss++,true);
    const p=WebGL2RenderingContext.prototype;
    for(const n of ['Texture','Buffer','VertexArray','Program','Shader','Framebuffer','Renderbuffer']){
      state.gl[n]=0;
      for(const action of ['create','delete']){
        const m=action+n, fn=p[m];
        p[m]=function(...a){const out=fn.apply(this,a);if(action==='create'&&out)state.gl[n]++;if(action==='delete'&&a[0])state.gl[n]--;return out;};
      }
    }
    for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const fn=p[name];p[name]=function(...a){state.draws++;return fn.apply(this,a);};
    }
  });
  const snap=async()=>{
    const before=(await cdp.send('Runtime.getHeapUsage')).usedSize;
    for(let i=0;i<2;i++){await cdp.send('HeapProfiler.collectGarbage');await page.waitForTimeout(70);}
    const usage=await cdp.send('Runtime.getHeapUsage');
    const dom=await cdp.send('Memory.getDOMCounters');
    const stats=await page.evaluate(()=>({canvas:document.querySelectorAll('canvas').length,created:measure.refs.length,alive:measure.refs.filter(r=>r.deref()).length,gl:measure.gl,loss:measure.loss,draws:measure.draws}));
    return {before,...usage,...dom,...stats};
  };
  await page.goto(server.resolvedUrls.local[0]+'?renderer=webgl2&quality=low&lang=fr');
  await page.locator('#go:enabled').waitFor();
  await chooseMode(page,'special');
  data.stages=await page.locator('#tracks button span').allTextContents();
  data.initial=await snap();
  await save();
  for(let n=0;n<15;n++){
    const start=Date.now();
    const stage=n%3;
    await page.locator('#tracks button').nth(stage).click();
    const selected=await page.textContent('#track-name');
    if(selected!==data.stages[stage])throw Error('Bad stage '+selected);
    const prior=await page.evaluate(()=>measure.draws);
    await page.locator('#go').click();
    await page.waitForFunction(base=>measure.draws>base+100,prior);
    await page.keyboard.press('KeyP');
    const action=page.getByRole('button',{name:'Retour au garage',exact:true});
    await action.waitFor();
    if(!(await page.locator('#panel').innerText()).toLowerCase().includes('en pause'))throw Error(await page.locator('#panel').innerText());
    const pause=await cdp.send('Runtime.getHeapUsage');
    await action.click();
    await page.locator('#garage:not([hidden])').waitFor();
    const result={id:n+1,stage:selected,pause:pause.usedSize,garage:await snap(),ms:Date.now()-start};
    data.cycles.push(result);await save();
    console.log(result.id,result.stage,result.ms,(result.garage.usedSize/1048576).toFixed(2),result.garage.alive,result.garage.gl.Texture);
  }
  await page.waitForTimeout(900);
  data.settled=await snap();
  assert.deepEqual(data.errors,[]);
  for(const {garage} of data.cycles){
    assert.equal(garage.loss,0,'Unexpected context loss');
    assert.equal(garage.canvas,data.initial.canvas,'Canvas accumulated in DOM');
  }
  data.completed=new Date();
}catch(e){data.errors.push(e.stack);console.error(e);process.exitCode=1;}
finally{await save();await browser.close();await server.close();}
