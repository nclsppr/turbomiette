import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {attachDomain} from './attach-domain.mjs';

const config = JSON.parse(await readFile(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const account = '0'.repeat(32);
const base = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/turbomiette/domains`;
const alias = {hostname:'turbomiette.nicolaspieper.com', zone_name:'nicolaspieper.com'};
const plan = {added:[alias], updated:[], removed:[], conflicting:[]};
const calls = [];
function apply(result, settings=config) {
  calls.length=0;
  return attachDomain(settings,account,'test',async (url,options)=>{
    calls.push([url,options.method,JSON.parse(options.body)]);
    assert.equal(options.redirect,'error');
    return Response.json({success:true,result});
  });
}
await apply(plan);
assert.deepEqual(calls,[
  [base+'/changeset?replace_state=false','POST',[alias]],
  [base+'/records','PUT',{origins:[alias],override_scope:false,override_existing_origin:false,
    override_existing_dns_record:false}]
]);
await apply({...plan,added:[],updated:[{...alias,modified:false}]});
assert.equal(calls.length,1);
for (const conflict of [
  {conflicting:[alias]}, {removed:[{hostname:'turbomiette.com'}]},
  {updated:[{...alias,modified:true}]}, {added:[{hostname:'nicolaspieper.com'}]}
]) {
  await assert.rejects(apply({...plan,...conflict}),/Conflit/);
  assert.equal(calls.length,1);
}
await assert.rejects(apply(plan,{...config,routes:config.routes.slice(1)}),/Worker/);
assert.equal(calls.length,0);
await assert.rejects(attachDomain(config,account,'test',async()=>Response.json(
  {success:false,errors:[{code:10000}]},{status:403})),/403.*10000/);
console.log('Deux domaines · ajout ciblé, configuration existante, conflits et refus Cloudflare vérifiés.');
