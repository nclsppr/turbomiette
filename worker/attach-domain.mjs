import {readFile} from 'node:fs/promises';

const host = 'turbomiette.nicolaspieper.com';

// A versions deployment only moves traffic. Register the additional hostname
// on the same Worker, without replacing the other domains or any DNS record.
export async function attachDomain(config, account, token, request = fetch) {
  const route = config.routes.find(r => r.pattern === host);
  if (config.name !== 'turbomiette' || !route?.custom_domain || route.zone_name !== 'nicolaspieper.com' ||
      !config.routes.some(r => r.pattern === 'turbomiette.com' && r.custom_domain)) {
    throw new Error('Vérifier le Worker et les deux domaines dans wrangler.jsonc.');
  }
  if (!/^[\da-f]{32}$/i.test(account ?? '') || !token) throw new Error('Configuration Cloudflare manquante.');
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/turbomiette/domains`;
  const origins = [{hostname:host, zone_name:route.zone_name}];
  async function send(path, method, data) {
    const response = await request(url + path, {
      method, redirect:'error', signal:AbortSignal.timeout(30000),
      headers:{Authorization:`Bearer ${token}`, 'Content-Type':'application/json'},
      body:JSON.stringify(data)
    });
    const body = await response.json();
    if (!response.ok || !body.success) {
      const codes = body.errors?.map(e=>e.code).join(', ');
      throw new Error(`Cloudflare ${method} ${path} · HTTP ${response.status} · ${codes || 'vérifier les droits sur la zone'}`);
    }
    return body.result;
  }

  // Same changeset API as Wrangler 4.173.1, with replacement disabled.
  const plan = await send('/changeset?replace_state=false', 'POST', origins);
  if (plan.conflicting.length || plan.removed.length || plan.updated.some(r=>r.modified) ||
      plan.added.some(r=>r.hostname !== host)) {
    throw new Error('Conflit de domaine ou de DNS. Aucun changement appliqué.');
  }
  if (plan.added.length === 0) return;
  await send('/records', 'PUT', {
    origins, override_scope:false, override_existing_origin:false, override_existing_dns_record:false
  });
}

if (import.meta.main) {
  const config = JSON.parse(await readFile(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
  await attachDomain(config, process.env.CLOUDFLARE_ACCOUNT_ID, process.env.CLOUDFLARE_API_TOKEN);
}
