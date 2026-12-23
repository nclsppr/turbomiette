import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assetHeaders} from './asset-headers.mjs';

const base = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
const assets = ['index-BNZji-G6.js', 'index-54gCFKZr.css', 'game-BBnAzAJy.js', 'barlow-latin-Cnej2eWp.woff2'];
const rules = assetHeaders(base, assets).trim().split('\n\n');
const documents = ['/', '/index.html', '/revision.txt'];
assert.equal(rules.length, assets.length + documents.length);
for (const path of documents) assert.ok(rules.includes(path + '\n  Cache-Control: no-store'));
for (const name of assets) {
  assert.ok(rules.includes('/assets/' + name + '\n  Cache-Control: public, max-age=31536000, immutable'));
}
const next = assetHeaders(base, ['index-w0G54ha3.js']);
assert.doesNotMatch(next, /index-BNZji-G6|\*/);
assert.throws(() => assetHeaders(base, ['index.js']), /hashed/);
const limit = Array.from({length:100 - documents.length}, (_, i) => i+'-abcdefgh.js');
assert.equal(assetHeaders(base, limit).trim().split('\n\n').length, 100);
assert.throws(() => assetHeaders(base, [...limit, assets[0]]), /100/);
console.log('Cache rules OK for the garage, revision, current assets and missing modules.');
