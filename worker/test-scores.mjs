// Real workerd and SQLite-backed D1, isolated from the local game and all remote resources.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp, mkdir, writeFile, readFile, copyFile, cp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {testTransfers} from './test-transfers.mjs';
import {chromium} from '../web/node_modules/playwright/index.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const dir=await mkdtemp(join(tmpdir(),'turbo-scores-')), assets=join(dir,'assets');
const configFile=join(dir,'wrangler.json'), state=join(dir,'.wrangler','state');
const cli=process.env.WRANGLER || 'npx';
const args=process.env.WRANGLER ? [] : ['--yes','wrangler@4.173.1'];
const env={...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'};
const call=(...command)=>local(state,...command);
const local=(directory,...command)=>execFileSync(cli,[...args,...command,'--config',configFile,...(directory===state?[]:['--persist-to',directory])],{env,cwd:dir,stdio:'pipe',encoding:'utf8',timeout:180000});
const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
const port=socket.address().port;await new Promise(r=>socket.close(r));
const origin='http://127.0.0.1:'+port, rules=3, garageRules=4;
const ownProcessGroup = process.platform !== 'win32';
let browser,server,logs='';
try {
  await mkdir(assets);
  if (process.env.SCORES_GAME_DIST) await cp(resolve(process.env.SCORES_GAME_DIST),join(assets,'game'),{recursive:true});
  await copyFile(join(root,'web/src/online-records.js'),join(assets,'client.js'));
  for (const name of ['profile-transfer.js','progress-book.js']) await copyFile(join(root,'web/src',name),join(assets,name));
  await writeFile(join(assets,'index.html'),'<!doctype html><title>Chronos</title><script type="module">import {retryPending} from "/client.js"; await retryPending(); window.ready=true;</script>');
  const config=JSON.parse(await readFile(join(root,'wrangler.jsonc'),'utf8'));
  delete config.routes;
  // Both browsers, the API checks and the Swift probe share the same loopback IP.
  config.ratelimits[0].simple.limit=90;
  config.main=join(root,'worker/scores.js');config.assets.directory=assets;
  config.d1_databases[0].migrations_dir=join(root,'worker/migrations');
  await writeFile(configFile,JSON.stringify(config));
  console.log('Applying the migration to the isolated D1 database.');
  call('d1','migrations','apply','turbomiette-scores','--local');
  server=spawn(cli,[...args,'dev','--local','--port',String(port),'--config',configFile,'--persist-to',state],{env,cwd:dir,detached:ownProcessGroup,stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',d=>logs+=d);server.stderr.on('data',d=>logs+=d);
  let ready=false;
  for(let i=0;i<120;i++){
    try {if ((await fetch(origin)).ok){ready=true;break;}} catch {}
    if (server.exitCode !== null) break;
    await delay(250);
  }
  assert.ok(ready,logs);
  console.log('Local Worker ready. Checking score writes and reads.');
  const post=async(path,data)=>fetch(origin+'/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const health=async()=>fetch(origin+'/api/health').then(async response=>[response.status,await response.json()]);
  let [code,info]=await health();
  assert.equal(code,200);assert.equal(info.ready,true);assert.ok(info.version);
  assert.equal(info.rules,rules);assert.equal(info.garageRules,garageRules);
  call('d1','execute','turbomiette-scores','--local','--command',"UPDATE d1_migrations SET name='unapplied.sql'");
  [code,info]=await health();assert.equal(code,503);assert.equal(info.ready,false);
  call('d1','execute','turbomiette-scores','--local','--command',"UPDATE d1_migrations SET name='0001_time_trials.sql'");
  const base={track:'breakfast',difficulty:'picnic',driver:'lola',mode:'timeTrial',rules};
  const getBoard=async(difficulty,track='breakfast',version=rules)=> (await fetch(origin+'/api/leaderboard?'+new URLSearchParams({track,difficulty,rules:version}))).json();
  assert.equal((await post('runs',{...base,mode:'houseCup'})).status,400);
  assert.equal((await post('runs',{...base,rules:1})).status,400);
  assert.equal((await post('runs',{...base,rules:garageRules})).status,400);
  const garage='garage-workshop';
  for (const track of ['breakfast','unicorn-bedroom',garage,'sandbox-square','forest-picnic','christmas-garden']) {
    const current=track===garage?garageRules:rules;
    for(let version=2;version<=current;version++) assert.equal((await getBoard('picnic',track,version)).rules,version);
    assert.equal((await fetch(origin+'/api/leaderboard?track='+track+'&difficulty=picnic&rules='+(current+1))).status,400);
  }
  browser=await chromium.launch({...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'}),headless:true,args:['--enable-unsafe-swiftshader']});
  const owner=await browser.newContext(), spectator=await browser.newContext();
  const a=await owner.newPage(), b=await spectator.newPage();
  for(const p of [a,b]) {await p.goto(origin);await p.waitForFunction(()=>window.ready);}
  await testTransfers({origin,source:a,target:b,
    sql:command=>call('d1','execute','turbomiette-scores','--local','--json','--command',command),
    enable:()=>call('d1','execute','turbomiette-scores','--local','--file',join(root,'worker/optional/transfers.sql'))
  });
  const start=(p,config)=>p.evaluate(async config=>(await import('/client.js')).beginTrial(config),config);
  const expired=await start(a,base);
  assert.ok(expired);
  call('d1','execute','turbomiette-scores','--local','--command','UPDATE tickets SET started=started-604801000');
  const stale=await post('results',{rules,ticket:expired,splitsMs:Array.from({length:12},(_,i)=>(i+1)*2000),identity:crypto.randomUUID()});
  assert.equal(stale.status,410);
  assert.deepEqual(await stale.json(),{error:'expired'});
  console.log('Expired ticket beyond seven days rejected.');
  const ticket=await start(a,base), second=await start(a,base), slower=await start(b,base), faster=await start(a,base);
  const tie=await start(a,{...base,driver:'papi'});
  const forest=await start(a,{...base,track:'forest-picnic'});
  const legacyRuns=[{track:'breakfast',rules:2},{track:garage,rules:3}];
  for (const run of legacyRuns) run.ticket=(await (await post('runs',{...base,...run})).json()).ticket;
  const currentGarage=await start(a,{...base,track:garage});
  assert.ok(legacyRuns.every(run=>run.ticket) && currentGarage);
  const splits=Array.from({length:12},(_,i)=>(i+1)*2000);
  assert.ok(ticket && second && slower && faster && tie && forest);
  const attempt={rules,ticket,splitsMs:splits,identity:crypto.randomUUID()};
  assert.equal((await post('results',attempt)).status,422); // Could not already have completed three laps.
  // Age the isolated tickets without waiting for several full real-time laps.
  call('d1','execute','turbomiette-scores','--local','--command','UPDATE tickets SET started=started-100000');
  assert.equal((await post('results',{...attempt,splitsMs:[1]})).status,422);
  assert.equal((await post('results',{...attempt,splitsMs:[...splits.slice(0,11),1]})).status,422);
  assert.equal((await post('results',{...attempt,splitsMs:[5,...splits.slice(1)]})).status,422);
  const publish=(p,ticket,splitsMs,track='breakfast')=>p.evaluate(async ({ticket,splitsMs,track})=>{
    const messages=[];
    const ok=await (await import('/client.js')).publishTrial(ticket,splitsMs,s=>messages.push(s),track);
    return {ok,messages};
  },{ticket,splitsMs,track});
  await owner.setOffline(true);
  assert.equal(await start(a,base),null);
  const pending=await publish(a,ticket,splits);assert.equal(pending.ok,true);assert.match(pending.messages.at(-1),/attente/);
  // Queued results must retain their rules and player ID across the upgrade.
  await a.evaluate(({legacyRuns,splitsMs})=>{
    const identity=JSON.parse(localStorage.getItem('turbo-online-v2/installation'));
    for (const {ticket,track,rules} of legacyRuns) {
      localStorage.setItem('turbo-online-v2/pending/'+ticket,JSON.stringify({ticket,identity,splitsMs,rules}));
      const key='turbo-online-v2/board/'+track+'/picnic'+(rules===2?'':'/v'+rules);
      localStorage.setItem(key,JSON.stringify({track,difficulty:'picnic',entries:[],rules}));
    }
  },{legacyRuns,splitsMs:splits});
  const garageBoard=p=>p.evaluate(async track=>(await import('/client.js')).readBoard(track,'picnic'),garage);
  assert.deepEqual(await garageBoard(a),{board:null,cached:true});
  for (const run of legacyRuns) assert.equal((await post('results',{...attempt,ticket:run.ticket,rules:run.rules+1})).status,400);
  assert.equal((await post('results',{...attempt,ticket:currentGarage,rules})).status,400);
  const newPending=await publish(a,currentGarage,splits.map(t=>t+1000),garage);
  assert.match(newPending.messages.at(-1),/attente/);
  assert.deepEqual((await getBoard('picnic')).entries,[]);
  await a.close();await owner.setOffline(false);
  const restarted=await owner.newPage();await restarted.goto(origin);await restarted.waitForFunction(()=>window.ready);
  let entries=(await getBoard('picnic')).entries;assert.equal(entries.length,1);assert.equal(entries[0].timeMs,24000);
  assert.equal((await post('results',attempt)).status,409);
  const alias=entries[0].alias;
  for (const run of legacyRuns) assert.deepEqual((await getBoard('picnic',run.track,run.rules)).entries,[{alias,driver:'lola',timeMs:24000}]);
  assert.deepEqual((await getBoard('picnic',garage,2)).entries,[]);
  const current=await garageBoard(restarted);
  assert.equal(current.cached,false); assert.equal(current.board.rules,garageRules);
  assert.deepEqual(current.board.entries,[{alias,driver:'lola',timeMs:25000}]);
  await owner.setOffline(true);
  assert.deepEqual(await garageBoard(restarted),{board:current.board,cached:true});
  await owner.setOffline(false);
  const replay=await publish(restarted,ticket,splits);
  assert.equal(replay.messages.at(-1),'Record en ligne confirmé pour '+alias+' · 0:24,000. Top 10 · place 1.');
  const slowerSplits=splits.map(t=>t+1000);
  const unchanged=await publish(restarted,second,slowerSplits);
  assert.equal(unchanged.messages.at(-1),'Chrono plus lent. '+alias+' conserve son record en ligne de 0:24,000. Top 10 · place 1.');
  const equal=await publish(restarted,tie,splits);
  assert.equal(equal.messages.at(-1),'Record en ligne égalé. '+alias+' conserve son chrono de 0:24,000. Top 10 · place 1.');
  assert.deepEqual((await getBoard('picnic')).entries,entries);
  for(const result of await Promise.all([publish(b,slower,slowerSplits),publish(b,slower,slowerSplits)])) assert.equal(result.ok,true);
  entries=(await getBoard('picnic')).entries;assert.deepEqual(entries.map(row=>row.timeMs),[24000,25000]);
  assert.notEqual(entries[0].alias,entries[1].alias);assert.deepEqual((await getBoard('spicy')).entries,[]);
  const board=(p)=>p.evaluate(async()=>(await import('/client.js')).readBoard('breakfast','picnic'));
  assert.equal((await board(b)).cached,false);await spectator.setOffline(true);
  const cached=await board(b);assert.equal(cached.cached,true);assert.equal(cached.board.entries.length,2);assert.ok(cached.board.updatedAt);
  const improved=await publish(restarted,faster,splits.map(t=>t*.75));
  assert.equal(improved.messages.at(-1),'Publié sous le nom '+alias+' · 0:18,000. Top 10 · place 1.');
  const lateRetry=await publish(restarted,ticket,splits);
  assert.equal(lateRetry.messages.at(-1),'Chrono plus lent. '+alias+' conserve son record en ligne de 0:18,000. Top 10 · place 1.');
  assert.deepEqual((await getBoard('picnic')).entries.map(row=>row.timeMs),[18000,25000]);
  // An older V2 Worker acknowledges the submission without a best-time verdict.
  await restarted.route('**/api/results',route=>route.fulfill({json:{alias}}),{times:1});
  const legacy=await publish(restarted,crypto.randomUUID(),splits);
  assert.equal(legacy.messages.at(-1),'Chrono reçu pour '+alias+'.');
  await restarted.route('**/api/results',route=>route.fulfill({json:{alias,outcome:'updated',bestTimeMs:24000}}),{times:1});
  const unranked=await publish(restarted,crypto.randomUUID(),splits);
  assert.equal(unranked.messages.at(-1),'Publié sous le nom '+alias+' · 0:24,000.');
  assert.equal(await restarted.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('turbo-online-v2/pending/'))),false);
  // Populate a separate local category for stable ties and the public ten-row boundary.
  call('d1','execute','turbomiette-scores','--local','--command',
    `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<14) INSERT INTO records(player,alias,track,difficulty,rules,driver,time_ms,achieved) SELECT printf('p%02d',i),printf('test%02d',i),'forest-picnic','picnic',${rules},'lola',40000,15-i FROM n`);
  const bounded=await getBoard('picnic','forest-picnic');
  assert.equal(bounded.entries.length,10);
  assert.deepEqual(bounded.entries.map(x=>x.alias),Array.from({length:10},(_,i)=>'test'+String(14-i).padStart(2,'0')));
  // A bounded burst exercises the isolated local worker only. This does not
  // estimate the capacity of an edge deployment or consume production tickets.
  const timings=[];
  for(let batch=0;batch<8;batch++) await Promise.all(Array.from({length:8},async()=>{
    const then=performance.now();
    const board=await getBoard('picnic','forest-picnic');
    timings.push(performance.now()-then);
    assert.deepEqual(board.entries,bounded.entries);
  }));
  timings.sort((a,b)=>a-b);
  console.log('Local D1 · 64 reads, 8 concurrent, p95',timings[Math.ceil(.95*timings.length)-1].toFixed(1),'ms');
  const forestSplits=splits.map(t=>t+16000);
  const outside=await publish(restarted,forest,forestSplits,'forest-picnic');
  assert.equal(outside.messages.at(-1),'Publié sous le nom '+alias+' · 0:40,000. Hors Top 10.');
  assert.deepEqual((await getBoard('picnic','forest-picnic')).entries,bounded.entries);
  // Nine earlier identical times still precede the player. Replaying a receipt
  // now gives the same tenth place as the public board without changing the best.
  call('d1','execute','turbomiette-scores','--local','--command',
    "UPDATE records SET time_ms=41000 WHERE track='forest-picnic' AND player BETWEEN 'p01' AND 'p05'");
  const tenth=await publish(restarted,forest,forestSplits,'forest-picnic');
  assert.equal(tenth.messages.at(-1),'Record en ligne confirmé pour '+alias+' · 0:40,000. Top 10 · place 10.');
  assert.equal((await getBoard('picnic','forest-picnic')).entries[9].alias,alias);
  if (process.env.SCORES_GAME_DIST) {
    console.log('Opening the leaderboard in the bundled game.');
    const garage=await browser.newPage();
    await garage.goto(origin+'/game/?renderer=webgl2&quality=low');
    await garage.waitForFunction(()=>!document.querySelector('#go').disabled);
    await garage.click('#race-options summary');
    await garage.locator('#online-board').click();
    await garage.getByRole('heading',{name:'Top 10 · Tartines en cavale'}).waitFor();
    await garage.locator('#panel-body ol li').first().waitFor();
    assert.equal(await garage.locator('#panel-body ol li').count(),2);
    await garage.keyboard.press('Escape');
    await garage.locator('#tracks [data-id="garage-workshop"]').click();
    await garage.locator('#online-board').click();
    const garageTime=await garage.locator('#panel-body ol li').first().textContent();
    assert.match(garageTime,/0:25[.,]00/); // V4 only, even though V3 is faster.
    await garage.keyboard.press('Escape');
    await garage.locator('#tracks [data-id="forest-picnic"]').click();
    await garage.locator('#online-board').click();
    await garage.locator('#panel-body ol li').first().waitFor();
    assert.equal(await garage.locator('#panel-body ol li').count(),10);
    await garage.close();
  }
  if (process.env.APPLE_SCORES_PROBE) {
    call('d1','execute','turbomiette-scores','--local','--command',
      "INSERT INTO records(player,alias,track,difficulty,rules,driver,time_ms,achieved) SELECT player,alias,'sandbox-square','spicy',rules,driver,16000,achieved FROM records WHERE track='forest-picnic' AND player LIKE 'p%'");
    const probe=spawn(process.env.APPLE_SCORES_PROBE,[origin],{stdio:'inherit'});
    const [exitCode]=await once(probe,'exit');
    assert.equal(exitCode,0);
    const shared=await getBoard('spicy');
    assert.equal(shared.entries[0].driver,'malia');
    assert.equal(shared.entries[0].timeMs,12000);
    assert.deepEqual((await getBoard('spicy',garage,2)).entries,[]);
    assert.deepEqual((await getBoard('spicy',garage,3)).entries,[]);
    assert.deepEqual((await getBoard('spicy',garage,garageRules)).entries,[{alias:shared.entries[0].alias,driver:'papi',timeMs:18000}]);
  }
  // Restore an actual SQL export into a fresh, isolated D1, then compare every row.
  const snapshot=join(dir,'snapshot.sql'), restored=join(dir,'restored');
  const database=(directory,command,...params)=>local(directory,'d1',command,'turbomiette-scores','--local',...params);
  database(state,'export','--output',snapshot);
  database(restored,'execute','--file',snapshot);
  function contents(directory) {
    const rows=JSON.parse(database(directory,'execute','--json','--command',
      'SELECT * FROM records ORDER BY track,difficulty,rules,player; SELECT * FROM tickets ORDER BY id;'));
    const [records,tickets]=rows.map(x=>x.results);
    assert.ok(records.length && tickets.length);
    return {records,tickets};
  }
  const source=contents(state);
  assert.deepEqual(contents(restored),source);
  console.log('D1 local restore verified',source.records.length,'records and',source.tickets.length,'tickets.');
  console.log('Cloudflare D1 · two browsers, garage V2/V3/V4, replay, best-only, Top 10 receipts, offline restart, cached leaderboard passed.');
} finally {
  if(browser) await browser.close();
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, 'exit');
    // npx, Wrangler and workerd inherit these pipes. Terminate our whole server group.
    const stop = signal => {
      try {
        if (ownProcessGroup) process.kill(-server.pid, signal);
        else server.kill(signal);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    };
    stop('SIGTERM');
    await Promise.race([stopped, delay(2500, undefined, {ref:false})]);
    if (server.exitCode === null && server.signalCode === null) stop('SIGKILL');
    server.stdout.destroy();
    server.stderr.destroy();
  }
  await rm(dir,{recursive:true,force:true});
}
