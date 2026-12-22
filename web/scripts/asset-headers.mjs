import {readFile, readdir, writeFile} from 'node:fs/promises';

// Cloudflare applies /assets/* even to a 404. During a rollout the browser
// must be able to ask for the missing module again on the garage's reload.
export function assetHeaders(base, names) {
  const rules = base.trim().split('\n').filter(line => line.startsWith('/'));
  if (rules.some(path => path.includes('*')) || names.length + rules.length > 100) {
    throw new Error('Expected at most 100 exact Cloudflare header rules');
  }
  const headers = [base.trim()];
  for (const name of names.toSorted()) {
    if (!/^[\w.-]+-[\w-]{8}\.[\w]+$/.test(name)) throw new Error('Expected a hashed Vite asset: ' + name);
    headers.push('/assets/' + name + '\n  Cache-Control: public, max-age=31536000, immutable');
  }
  return headers.join('\n\n') + '\n';
}

if (import.meta.main) {
  const dist = new URL('../dist/', import.meta.url);
  const base = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
  const names = await readdir(new URL('assets/', dist));
  await writeFile(new URL('_headers', dist), assetHeaders(base, names));
}
