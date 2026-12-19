import { chooseMode, readMode } from './choose-mode.mjs';
import {chromium} from 'playwright';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createEngine} from '../src/engine.js';
import {progressBook} from '../src/progress-book.js';
import {parseFriendGhost} from '../src/friend-ghost.js';

const url=new URL(process.argv[2]),output=process.argv[3];
url.searchParams.set('quality','low');
url.searchParams.delete('demo');
const engine=await createEngine(await fetch(new URL('./runtime/race.wasm',url)));
const key='turbo-miette.progress.v1';
const data={};
const book=progressBook(engine.catalog.grandPrix,{getItem:k=>data[k],setItem:(k,v)=>data[k]=v});
function finish(mode) {
  engine.start({mode,driver:'lola',seed:42});
  for(let i=0;i<1000;i++) {
    const s=engine.step(.25,{},1.65,true,true);
    if(['finished','roundOver'].includes(s.phase)) return s;
  }
  assert.fail('No podium');
}
book.podium({id:'local-only',owner:1,previous:null},finish('houseCup'));
book.podium({id:'local-gp',owner:0},finish('grandPrix'));
const run=finish('timeTrial'), ghost=engine.lastTrialJSON();
assert.equal(run.trial.splitsMs.at(-1),parseFriendGhost(ghost,engine.catalog).ms);
const browser=await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:process.env.BROWSER_QA_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]
});
const page=await browser.newPage({locale:'fr-FR',viewport:{width:1080,height:840}});
page.setDefaultTimeout(75000);
const errors=[],requests=[];
page.on('pageerror',err=>errors.push(err.message));
page.on('request',req=>{if(req.url().includes('/api/'))requests.push(req.url());});
const click=name=>page.getByRole('button',{name,exact:true}).click();
const profiles=page.locator('.gp-drawer .tm-profiles');
const file=profiles.locator('input[type=file]');
const code=profiles.locator('input[autocomplete=off]');
const stored=()=>page.evaluate(k=>localStorage.getItem(k),key);
async function capture(name) {
  if(!output)return;
  await mkdir(output,{recursive:true});
  await page.screenshot({path:join(output,name+'.png')});
}
try {
  await page.goto(url.href);
  await page.locator('#go:enabled').waitFor();
  await page.locator('#sound').uncheck();
  await chooseMode(page,'timeTrial');
  assert.ok(await page.locator('#ghost-option .ghost-icon').isVisible());
  await page.locator('#ghost').uncheck();
  await page.evaluate(({key,data})=>localStorage.setItem(key,data),{key,data:data[key]});
  await click('Profils et options');
  await profiles.locator('summary').click();
  const download=page.waitForEvent('download');
  await click('Exporter un fichier chiffré');
  const encrypted=await readFile(await (await download).path());
  const secret=await profiles.locator('[readonly]').inputValue();
  assert.ok(secret && !encrypted.includes(secret) && !encrypted.includes('local-only'));
  await click('Fermer');
  // Simulate a clean installation, keeping the encrypted file and code separate.
  await page.evaluate(k=>{localStorage.removeItem(k);localStorage.removeItem(k+'.backup');},key);
  await click('Profils et options');
  await profiles.locator('summary').click();
  await file.setInputFiles({name:'source.tmprofiles',mimeType:'application/octet-stream',buffer:encrypted});
  await code.fill('0'.repeat(32));
  await click('Lire le fichier hors ligne');
  await profiles.getByText('Code ou fichier invalide.',{exact:false}).waitFor();
  assert.equal(await stored(),null);
  await code.fill(secret);
  await click('Lire le fichier hors ligne');
  await profiles.getByText('Remplacer les deux profils et leurs coupes',{exact:false}).waitFor();
  assert.equal(await stored(),null);
  await capture('transfert');
  await click('Remplacer les deux profils');
  const resumed=JSON.parse(await stored());
  assert.equal(resumed.players[1].series.houseCup.raw,book.player(1).series.houseCup.raw);
  assert.deepEqual(resumed.players[0].medals,book.player(0).medals);
  await click('Revenir aux profils précédents');
  await click('Restaurer les deux profils');
  assert.deepEqual(JSON.parse(await stored()).players[1].series,{});
  await page.locator('.gp-week .tm-share summary').click();
  const picker=page.locator('.gp-week input[type=file]');
  await picker.setInputFiles({name:'broken.tmghost',mimeType:'application/json',buffer:Buffer.from('{}')});
  await page.getByText('Ce fantôme est illisible',{exact:false}).waitFor();
  await picker.setInputFiles({name:'ami.tmghost',mimeType:'application/json',buffer:Buffer.from(ghost)});
  await click('Préparer le défi');
  assert.equal(await readMode(page),'timeTrial');
  await page.getByText('Défi hors classement',{exact:false}).waitFor();
  assert.ok(await page.locator('#ghost-option').isHidden());
  const target=page.locator('.ghost-challenge');
  assert.ok(await target.locator('.ghost-icon').isVisible());
  const seconds=(run.trial.splitsMs.at(-1)/1000).toFixed(3)+' s';
  const clock=target.locator('b');
  assert.equal(await clock.textContent(),seconds.replace('.',','));
  await page.locator('#language').click();
  assert.equal(await clock.textContent(),seconds);
  await page.locator('#language').click();
  assert.equal(await clock.textContent(),seconds.replace('.',','));
  await page.setViewportSize({width:844,height:390});
  assert.ok(await target.evaluate(line=>{
    const clock=line.querySelector('b'), text=document.createRange();
    text.selectNodeContents(clock);
    return line.scrollWidth<=line.clientWidth && text.getClientRects().length===1;
  }),'keep the time and unit together');
  await capture('ami');
  await page.locator('#race-options summary').click();
  await page.locator('#view').selectOption('cockpit');
  await page.locator('#go').click();
  await page.waitForFunction(()=>!document.querySelector('#race').hidden && document.querySelector('#signal').textContent==='');
  // Deliberately take a different line. The imported replay stays on
  // the map even with the personal ghost preference switched off.
  await page.locator('#minimap').waitFor({state:'visible'});
  await page.keyboard.down('ArrowLeft');
  function visibleGhost(selector) {
    const map=document.querySelector(selector);
    const pixels=map.getContext('2d').getImageData(0,0,map.width,map.height).data;
    let ice=0;
    for (let i=0;i<pixels.length;i+=4) {
      if (pixels[i]===131 && pixels[i+1]===246 && pixels[i+2]===255 && pixels[i+3]===255) ice++;
    }
    return ice>90;
  }
  await page.waitForFunction(visibleGhost,'#minimap',{polling:120});
  await page.keyboard.up('ArrowLeft');
  assert.match(await page.locator('#minimap').getAttribute('aria-description'),/Café, ça glisse · Fantôme reçu$/);
  await capture('fantome');
  await page.locator('#pause').click();
  assert.equal(await page.locator('#pause-guidance .pause-key').innerText(),'Fantôme reçu');
  assert.ok(await page.locator('.pause-key .ghost-icon').isVisible());
  assert.ok(await page.evaluate(visibleGhost,'.pause-map'),'the replay is visible on the map itself');
  assert.equal(await page.locator('.pause-map').getAttribute('aria-description'),'La confiture te ralentit · Café, ça glisse');
  await click('Retour au garage');
  await click('Retirer le fantôme ami');
  assert.ok(await page.locator('#ghost-option').isVisible());
  assert.ok(!await page.locator('#ghost').isChecked());
  assert.deepEqual(requests,[],'no ticket or publication during friend challenge or offline transfer');
  assert.equal(await page.evaluate(async()=>(await indexedDB.databases()).some(db=>db.name==='TurboMietteRecords')),false);
  assert.deepEqual(errors,[]);
  console.log('Offline profile export, wrong code, preview, restore, rollback and opt-in ghost without ticket or record access passed.');
} catch (error) {
  await capture('partage-erreur');
  console.error(errors,(await page.locator('body').innerText()).slice(-1800));
  throw error;
} finally { await browser.close(); }
