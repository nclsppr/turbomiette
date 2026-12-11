import assert from 'node:assert/strict';

// Called from test-scores with two browser contexts and an isolated SQLite D1.
export async function testTransfers({origin,source,target,sql,enable}) {
  const post = (body,path='',from=origin) => fetch(origin+'/api/transfers'+path,{
    method:'POST',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(body)
  });
  const packet = () => source.evaluate(async()=>{
    const api=await import('/profile-transfer.js');
    return api.sealProfiles('private local-only snapshot');
  });
  const first=await packet();
  const {address,payload}=first;
  assert.equal((await post({address,payload})).status,503,'optional table is absent');
  enable();
  assert.equal((await post({address,payload},'','https://invalid.example')).status,403);
  assert.equal((await post(first)).status,400,'reject accidental code disclosure');
  assert.equal((await post({address,payload:'x'.repeat(91000)})).status,400);
  assert.equal((await post({address,payload})).status,201);
  assert.equal((await post({address,payload})).status,409);
  const claims=await Promise.all([post({address},'/claim'),post({address},'/claim')]);
  assert.deepEqual(claims.map(r=>r.status).sort(),[200,410]);
  assert.deepEqual(await claims.find(r=>r.ok).json(),{payload});

  const sent=await packet();
  const request=source.waitForRequest(r=>r.url().endsWith('/api/transfers'));
  await source.evaluate(async packet=>(await import('/profile-transfer.js')).sendProfiles(packet),sent);
  const wire=await request;
  assert.deepEqual(wire.postDataJSON(),{address:sent.address,payload:sent.payload});
  assert.ok(!wire.headers().referer);
  assert.ok(!wire.postData().includes('private') && !wire.postData().includes(sent.code));
  assert.equal(await target.evaluate(async code=>(await import('/profile-transfer.js')).openProfiles(code),sent.code),
    'private local-only snapshot');
  assert.equal((await post({address:sent.address},'/claim')).status,410);
  assert.equal((await post({address,payload})).status,201);
  sql('UPDATE profile_transfers SET expires=0');
  assert.equal((await post({address},'/claim')).status,410);
  const rows=sql('SELECT COUNT(*) AS remaining FROM profile_transfers');
  assert.equal(JSON.parse(rows)[0].results[0].remaining,0);
  console.log('Optional profile relay · no schema dependency, two Chromium clients, ciphertext only, atomic claim, expiry and purge passed.');
}
