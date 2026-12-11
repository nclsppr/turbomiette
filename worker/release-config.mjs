import {readFile,writeFile,readdir} from 'node:fs/promises';
const id = process.env.CLOUDFLARE_SCORES_DATABASE_ID;
if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id || '')) throw new Error('Configurer CLOUDFLARE_SCORES_DATABASE_ID pour la base turbomiette-scores.');
const config = JSON.parse(await readFile('wrangler.jsonc','utf8'));
config.d1_databases[0].database_id=id;
config.vars.REQUIRED_SCORE_MIGRATIONS=(await readdir('worker/migrations')).filter(f=>f.endsWith('.sql')).sort().join(',');
await writeFile('wrangler.release.json',JSON.stringify(config));
