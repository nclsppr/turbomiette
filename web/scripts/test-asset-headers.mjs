import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assetHeaders} from './asset-headers.mjs';

const base = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
const assets = ['index-BNZji-G6.js', 'index-54gCFKZr.css', 'game-BBnAzAJy.js', 'barlow-latin-Cnej2eWp.woff2'];
const rules = assetHeaders(base, assets).trim().split('\n\n');
assert.equal(rules.length, assets.length + 1);
assert.ok(rules.includes('/revision.txt\n  Cache-Control: no-store'));
for (const name of assets) {
  assert.ok(rules.includes('/assets/' + name + '\n  Cache-Control: public, max-age=31536000, immutable'));
}
const next = assetHeaders(base, ['index-w0G54ha3.js']);
assert.doesNotMatch(next, /index-BNZji-G6|\*/);
assert.throws(() => assetHeaders(base, ['index.js']), /hashed/);
assert.throws(() => assetHeaders(base, Array.from({length:100}, (_, i) => i+'-abcdefgh.js')), /100/);
console.log('Cache rules OK for the revision, current assets and missing modules.');
