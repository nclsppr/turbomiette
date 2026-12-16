// Bake the same driver, passenger and bodywork as the interactive showroom.
// From web/ after building race.wasm: node scripts/bake-kit-previews.mjs [output directory]
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {createEngine} from '../src/engine.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=process.argv[2] || join(root,'public/art/kits');
const {catalog}=await createEngine(await readFile(join(root,'public/runtime/race.wasm')));
const cacheDir=await mkdtemp(join(tmpdir(),'kit-previews-'));
const server=await createServer({
  root,cacheDir,logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  plugins:[{name:'kit-previews',configureServer(vite) {
    vite.middlewares.use('/studio.html',(_request,response)=>{
      response.setHeader('Content-Type','text/html');
      response.end('<!doctype html><link rel="icon" href="data:,"><canvas></canvas>');
    });
  }}]
});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({
    executablePath:process.env.CHROME_BIN,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  const page=await browser.newPage({deviceScaleFactor:1});
  await page.goto(server.resolvedUrls.local[0]+'studio.html?renderer=webgl2');
  await page.evaluate(async()=>{
    const {makeRaceRenderer}=await import('/src/scene.js');
    const model=document.querySelector('canvas');
    const view=await makeRaceRenderer(model);
    window.renderKits=async id=>{
      const strip=document.createElement('canvas');
      strip.width=720;
      strip.height=180;
      const ctx=strip.getContext('2d');
      ctx.imageSmoothingQuality='high';
      for(const [column,kit] of ['classic','raid','sprint'].entries()) {
        const request=new AbortController();
        try {
          const draw=await view.showroom(id,kit,request.signal);
          // A slight turn reveals the rear wing and keeps the headlights
          // in view. Supersample, then trim only the empty space around the disc.
          draw(5,768);
          if(model.width!==768 || model.height!==576) throw Error('Unexpected showroom size');
          ctx.drawImage(model,32,30,704,528,240*column,0,240,180);
        } finally {
          request.abort();
        }
      }
      // Ignore the coloured rim of the plinth. A lost GL context or a
      // missing body kit must not publish three identical cars.
      const shots=[0,240,480].map(x=>ctx.getImageData(x,0,240,100).data);
      for(const [i,a] of shots.entries()) {
        const b=shots[(i+1)%3];
        let changed=0;
        for(let p=0;p<a.length;p+=4) {
          if(Math.abs(a[p]-b[p])+Math.abs(a[p+1]-b[p+1])+Math.abs(a[p+2]-b[p+2])>90) changed++;
        }
        if(changed<500) throw Error(id+' indistinct kit previews');
      }
      return strip.toDataURL('image/webp',.60);
    };
  });
  await mkdir(output,{recursive:true});
  for(const {id} of catalog.drivers) {
    const url=await page.evaluate(name=>window.renderKits(name),id);
    assert.match(url,/^data:image\/webp;base64,/);
    const bytes=Buffer.from(url.split(',')[1],'base64');
    assert.ok(bytes.length>1500 && bytes.length<=32768,id+' preview budget');
    await writeFile(join(output,id+'.webp'),bytes);
    console.log(id,bytes.length);
  }
} finally {
  await browser?.close();
  await server.close();
  await rm(cacheDir,{recursive:true,force:true});
}
