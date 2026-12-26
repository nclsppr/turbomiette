import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { garagePad } from './garage-pad.mjs';

const [site, directory] = process.argv.slice(2);
if (!site || !directory) throw new Error('Usage: qualify-outdoor-cup.mjs URL OUTPUT');
const url = new URL(site);
url.searchParams.set('demo', '1');
const tracks = ['sandbox-square', 'forest-picnic', 'christmas-garden'];
const names = ['Pelle Position', 'Miettes en sous-bois', 'Mon beau dérapage'];
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}),
  args:process.env.BROWSER_QA_SOFTWARE ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] : []
});
const page = await browser.newPage({ viewport: {width: 960, height: 620} });
const errors = [], audio = new Set(), stages = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => {
  const path = new URL(r.url()).pathname;
  if (r.status() >= 400) errors.push(r.status() + ' ' + path);
  if (path.includes('/audio/')) audio.add(path);
});
try {
  await page.addInitScript(()=>{
    localStorage.setItem('turbo-ui-paint-0',JSON.stringify({lola:0xfd2466}));
  });
  await page.goto(url.href);
  await page.getByRole('button', {name:'Prendre le départ'}).waitFor();
  await page.locator('#sound').check();
  await page.click('#drivers [data-id=lola]');
  await page.locator('#mode').click();
  await page.locator('[data-mode=cups]').click();
  const cup=page.locator('[data-mode=promenadeCup]');
  const routes=await cup.locator('.cup-itinerary svg path').evaluateAll(paths=>paths.map(p=>p.getAttribute('d')));
  assert.equal(new Set(routes).size,3);
  await cup.click();
  assert.equal(await page.locator('#track-name').textContent(), names[0]);
  await page.getByRole('button', {name:'Prendre le départ'}).click();
  const pad = await garagePad(page);
  const totals = new Map();
  for (const [index, track] of tracks.entries()) {
    await page.waitForFunction(() => /^Tour 1/.test(document.querySelector('#hud-lap').textContent)
      && !document.querySelector('#signal').textContent, null, {timeout: 90000});
    if (index===tracks.length-1) {
      // Assign the pad before reaching the podium.
      await pad(9);
      await page.locator('#panel[open][data-kind=pause]').waitFor();
      await pad(9);
    }
    await page.getByRole('button', {name:'Changer de caméra'}).click();
    await page.waitForFunction(() => document.getElementById('race').dataset.camera === 'cockpit');
    await page.screenshot({path:join(directory, track + '-cockpit.png')});
    await page.getByRole('button', {name:'Changer de caméra'}).click();
    await page.screenshot({path:join(directory, track + '-overhead.png')});
    await page.locator('.race-podium').waitFor({timeout:240000});
    await page.getByRole('heading', {name:names[index], exact:true}).waitFor();
    assert.equal(await page.locator('#hud-lap').textContent(), 'Tour 3/3');
    const order = await page.locator('.race-podium li').allTextContents();
    assert.equal(order.length,4);
    // The third and fourth drivers swap places in the last race, but
    // not in the final table. Recompute the points from each finish.
    const drivers=await page.locator('.podium-details strong').allTextContents();
    for (const [i,name] of drivers.entries()) totals.set(name,(totals.get(name)??0)+4-i);
    const board=page.getByRole('list',{name:'Classement général'});
    const expected=[...totals].sort((a,b)=>b[1]-a[1]);
    const scores=await board.locator('li').evaluateAll(rows=>rows.map(row=>[
      row.querySelector('b').textContent,row.querySelector('strong').textContent,
      row.querySelector('.cup-score').textContent,parseFloat(row.querySelector('.cup-meter').style.getPropertyValue('--fill'))
    ]));
    assert.deepEqual(scores,expected.map(([driver,n],i)=>[String(i+1),driver,n+' pt'+(n>1?'s':''),100*n/expected[0][1]]));
    assert.equal(await board.locator('canvas').count(),0);
    assert.equal(await board.locator('img[alt=""]:visible').count(),4);
    assert.ok(await board.locator('.cup-meter[aria-hidden=true]').evaluateAll(bars=>
      bars.length===4 && bars.every(bar=>bar.offsetWidth>0 && bar.offsetLeft===bars[0].offsetLeft)));
    for (const [width,height,size] of [[760,541,200],[960,620,200],[560,320,100],[760,541,100],[1280,720,100],[960,620,100]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(n=>{document.documentElement.style.fontSize=n===100?'':n+'%';},size);
      assert.ok(await page.locator('#panel-body').evaluate(body=>{
        const box=body.getBoundingClientRect();
        return [...body.querySelectorAll('.race-podium li')].every(row=>{
          const r=row.getBoundingClientRect();
          return r.top>=box.top-1 && r.bottom<=box.bottom+1 && r.width>0 && row.scrollWidth<=row.clientWidth+1;
        }) && [...document.querySelectorAll('#panel-actions button')].every(button=>
          button.offsetHeight>=44 && button.scrollWidth<=button.clientWidth+1 &&
          button.getBoundingClientRect().bottom<=innerHeight);
      }),track+' four finishers and actions at '+width+' × '+height+' at '+size+'%');
    }
    assert.equal(await page.locator('.race-podium li').first().getAttribute('data-medal'),track + '-gold');
    assert.equal(await page.locator('.cup-title use').getAttribute('href'),'#event-promenadeCup');
    if (index < tracks.length-1) {
      assert.equal(await page.locator('.next-course strong').textContent(),names[index+1]);
      assert.equal(await page.locator('.next-course svg path').getAttribute('d'),routes[index+1]);
      assert.ok((await page.locator('.next-course img').getAttribute('src')).includes('/'+tracks[index+1]+'.webp'));
    } else {
      assert.equal(await page.locator('.next-course').count(),0);
      const champion=await page.locator('#cup-heading + p').textContent();
      assert.ok((await page.locator('.cup-victory strong span').textContent()).startsWith(champion.split(' remporte')[0]));
    }
    // In this demo Lola wins the last race and the cup. Her portrait moves
    // to the gold banner, leaving the course itself in the blue one.
    const banner=index===tracks.length-1 ? '.cup-victory' : '.victory-lane';
    const crew=page.locator(banner+' .crew-badge');
    assert.equal(await crew.locator('img').getAttribute('src'),'./art/lola.webp');
    assert.equal(await crew.locator('.podium-seat').count(),0);
    assert.equal(await crew.locator('canvas:visible').count(),1);
    if (index===tracks.length-1) {
      assert.equal(await page.locator('.victory-lane .crew-badge').count(),0);
      assert.ok((await page.locator('.victory-lane img').getAttribute('src')).includes('/'+track+'.webp'));
    }
    const status=page.locator('#panel-body').getByText('Démonstration · aucun résultat enregistré.',{exact:true});
    assert.ok(await status.evaluate(p=>p.getBoundingClientRect().bottom<=p.parentElement.getBoundingClientRect().bottom+1),
      'the save notice fits underneath the scores at 960 × 620');
    await page.screenshot({path:join(directory,track + '-podium.png')});
    stages.push({track,order});
    console.log(track + ' · trois tours, caméra et podium');
    if (index < tracks.length - 1) await page.getByRole('button', {name:'Manche suivante'}).click();
  }
  assert.match(await page.locator('#panel-body').textContent(), /remporte la Coupe en promenade/);
  // At large text sizes the winner can sit entirely between two pad
  // stops. Read the complete sentence from either side of the scores.
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
  const board=page.locator('.cup-standings');
  for(const [width,height] of [[1024,768],[759,541]]) {
    await page.setViewportSize({width,height});
    const canRead=()=>board.evaluate(list=>{
      const area=list.parentElement.getBoundingClientRect();
      const name=list.previousElementSibling, title=name.previousElementSibling;
      return list.matches(':focus') && title.getBoundingClientRect().top>=area.top-1 &&
        name.getBoundingClientRect().bottom<=area.bottom+1 &&
        getComputedStyle(name).fontSize===getComputedStyle(title).fontSize &&
        getComputedStyle(list.nextElementSibling).fontSize===getComputedStyle(title).fontSize;
    });
    await page.locator('.race-podium').focus();
    await page.locator('.race-podium').evaluate(el=>el.scrollIntoView({block:'end'}));
    await pad(13);
    assert.ok(await canRead(),'champion on entering the standings at '+width);
    await page.locator('#panel-body .gp-replay summary').focus();
    await pad(12);
    assert.ok(await board.evaluate(list=>list.matches(':focus')));
    if (width===759) assert.ok(await board.evaluate(list=>
      list.previousElementSibling.previousElementSibling.getBoundingClientRect().top <
        list.parentElement.getBoundingClientRect().top-1),'the short screen requires scrolling');
    for(let i=0;i<8 && !await canRead();i++)await pad(12);
    assert.ok(await canRead(),'champion on the way back at '+width);
    await pad(12);
    assert.ok(await page.locator('.race-podium:focus').count());
  }
  assert.deepEqual(errors,[]);
  for (const track of tracks) {
    for (const suffix of ['', '-final']) assert.ok(audio.has('/audio/' + track + suffix + '.m4a'), 'Missing soundtrack ' + track + suffix);
  }
  await writeFile(join(directory,'race.json'),JSON.stringify({browser:browser.version(),url:url.href,stages,audio:[...audio]},null,2));
} finally { await browser.close(); }
