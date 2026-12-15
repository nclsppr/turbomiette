// Verify promotion and rollback decisions with no network or production credentials.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,cp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'turbo-release-'));
try {
  await mkdir(join(dir,'bin'));await mkdir(join(dir,'worker'));
  for (const name of ['publish.sh','release-config.mjs','migrations']) await cp(new URL('./'+name,import.meta.url),join(dir,'worker',name),{recursive:true});
  await cp(new URL('../wrangler.jsonc',import.meta.url),join(dir,'wrangler.jsonc'));
  const mock=async(name,body)=>writeFile(join(dir,'bin',name),'#!/bin/bash\nset -eu\n'+body,{mode:0o755});
  await mock('npx',`
args="$*"
echo "$args" >> calls
case "$args" in
  *"deployments status"*)
    id=old
    if [[ -f promoted ]]; then id=00000000-0000-4000-8000-000000000002; fi
    if [[ "$SCENARIO" == "superseded" && -f promoted ]]; then id=unrelated; fi
    echo "{\\"versions\\":[{\\"version_id\\":\\"$id\\",\\"percentage\\":100}]}" ;;
  *"versions upload"*) echo '{"type":"version-upload","version":1,"worker_name":"turbomiette","version_id":"00000000-0000-4000-8000-000000000002"}' >> "$WRANGLER_OUTPUT_FILE_PATH" ;;
  *"versions deploy 00000000-0000-4000-8000-000000000002@100%"*) touch promoted ;;
esac
`);
  await mock('sleep','exit 0');
  await mock('curl',`
case "$*" in
  *revision.txt*) echo sha ;;
  *api/health*) if [[ "$SCENARIO" == healthy || "$SCENARIO" == mixed ]]; then echo '{"ready":true,"version":"00000000-0000-4000-8000-000000000002"}'; else echo '{"ready":false,"version":"old"}'; fi ;;
  *api/leaderboard*track=breakfast*rules=2) echo '{"entries":[],"track":"breakfast","rules":2}' ;;
  *api/leaderboard*track=breakfast*rules=3) echo '{"entries":[],"track":"breakfast","rules":3}' ;;
  *api/leaderboard*track=garage-workshop*rules=2) echo '{"entries":[],"track":"garage-workshop","rules":2}' ;;
  *api/leaderboard*track=garage-workshop*rules=3) echo '{"entries":[],"track":"garage-workshop","rules":3}' ;;
  *api/leaderboard*track=garage-workshop*rules=4)
    if [[ "$SCENARIO" == mixed ]]; then echo '{"entries":[],"track":"garage-workshop","rules":3}';
    else echo '{"entries":[],"track":"garage-workshop","rules":4}'; fi ;;
esac
`);
  for (const scenario of ['healthy','unhealthy','mixed','superseded']) {
    await rm(join(dir,'promoted'),{force:true});await rm(join(dir,'calls'),{force:true});
    const result=spawnSync('bash',['worker/publish.sh'],{cwd:dir,encoding:'utf8',env:{
      ...process.env,PATH:join(dir,'bin')+':'+process.env.PATH,SCENARIO:scenario,
      GITHUB_SHA:'sha',GITHUB_RUN_ID:'1',GITHUB_RUN_ATTEMPT:'1',
      CLOUDFLARE_SCORES_DATABASE_ID:'00000000-0000-4000-8000-000000000001'
    }});
    assert.equal(result.status,scenario==='healthy'?0:1,result.stderr);
    const calls=await readFile(join(dir,'calls'),'utf8');
    assert.match(calls,/versions deploy 00000000-0000-4000-8000-000000000002@100%/);
    assert.equal(calls.includes('versions deploy old@100%'),scenario==='unhealthy'||scenario==='mixed');
    assert.ok(!calls.includes('d1 migrations apply'));
  }
  console.log('Release · matching Worker and schema, rollback, concurrent replacement passed.');
} finally { await rm(dir,{recursive:true,force:true}); }
