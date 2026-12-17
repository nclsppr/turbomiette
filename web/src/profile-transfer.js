// Port only the two players' progress. Publication IDs, tickets, cup session
// IDs, receipts, settings, ghosts and cached leaderboards never leave the device.
import {cupNames, decodeGrid} from './progress-book.js';

const encoder = new TextEncoder();
const context = encoder.encode('turbo-miette/profiles/v1');
const maxBytes = 65536;
export const maxFileSize = 88000;
const random = length => crypto.getRandomValues(new Uint8Array(length));
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
function requireValid(value) {
  if (!value) throw new Error('Données de transfert incompatibles.');
}
function exact(obj, keys) {
  requireValid(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every(k=>Object.hasOwn(obj,k)));
}

function checkedProfiles(data,catalog,validResume) {
  exact(data,['version','players']);
  requireValid(data.version === 1 && Array.isArray(data.players) && data.players.length === 2);
  const medals = catalog.grandPrix.flatMap(c => c.objectives.map(o => o.id));
  const rivals = catalog.grandPrix.map(c=>c.rivalID);
  const stages = (catalog.season?.stages ?? []).map(s=>s.id);
  const seasons = catalog.season ? [catalog.season.id] : [];
  function checkList(list,allowed) {
    requireValid(Array.isArray(list) && list.length <= allowed.length && new Set(list).size === list.length &&
      list.every(id=>typeof id === 'string' && allowed.includes(id)));
  }
  for (const p of data.players) {
    if (p && p.rivals===undefined) p.rivals=[]; // Transfers from before rival stickers.
    exact(p,['medals','rivals','podiums','cups','series','stages','seasons','champions']);
    checkList(p.medals,medals);
    checkList(p.rivals,rivals);
    checkList(p.stages,stages);
    checkList(p.seasons,seasons);
    checkList(p.champions,p.seasons);
    requireValid([p.podiums,p.cups].every(n=>Number.isSafeInteger(n) && n >= 0 && n <= 1e9));
    requireValid(p.series && typeof p.series === 'object' && !Array.isArray(p.series));
    for (const [mode,raw] of Object.entries(p.series)) {
      const grid = decodeGrid(raw);
      requireValid(Object.hasOwn(cupNames,mode) && grid?.mode === mode);
      exact(grid,['mode','rules','difficulty','trackID','nextTrackID','driverIDs','humanCount',
        'roundNumber','scores','seed','itinerary','podiums']);
      // Strip whitespace and duplicate fields before handing the input to Swift.
      // Swift checks the seed, roster, itinerary, every podium and derived scores.
      requireValid(typeof grid.seed === 'string' && /^\d{1,20}$/.test(grid.seed));
      const canonical = JSON.stringify(grid);
      requireValid(validResume?.(canonical));
      p.series[mode] = canonical;
    }
  }
  return data;
}

export function exportProfiles(book,catalog,validResume) {
  const snapshot = JSON.parse(book.snapshot());
  const players = snapshot.players.map(({medals,rivals,podiums,cups,series,stages,seasons,champions})=>({
    medals,rivals,podiums,cups,stages,seasons,champions,
    series:Object.fromEntries(Object.entries(series).map(([name,value])=>[name,value.raw]))
  }));
  return JSON.stringify(checkedProfiles({version:1,players},catalog,validResume));
}

export function importProfiles(raw,catalog,validResume) {
  requireValid(typeof raw === 'string' && raw.length <= maxBytes);
  const data = checkedProfiles(JSON.parse(raw),catalog,validResume);
  for (const p of data.players) {
    p.receipts=[];
    for (const [mode,grid] of Object.entries(p.series)) p.series[mode]={id:hex(random(16)),raw:grid};
  }
  return JSON.stringify(data);
}

async function keys(code) {
  const compact = code.replace(/[\s-]/g,'').toLowerCase();
  requireValid(/^[0-9a-f]{32}$/.test(compact));
  const secret = Uint8Array.from(compact.match(/../g),b=>parseInt(b,16));
  // Domain-separated keys derived from a new 128-bit random code for every export.
  const key = await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveBits','deriveKey']);
  const params = purpose => ({name:'HKDF',hash:'SHA-256',salt:context,info:encoder.encode(purpose)});
  const address = hex(new Uint8Array(await crypto.subtle.deriveBits(params('address'),key,256)));
  const cipher = await crypto.subtle.deriveKey(params('content'),key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  return {address,cipher};
}

export async function sealProfiles(raw) {
  const code = hex(random(16)).match(/.{8}/g).join('-');
  const {address,cipher} = await keys(code);
  const iv = random(12), bytes = encoder.encode(raw);
  requireValid(bytes.length <= maxBytes);
  const sealed = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context},cipher,bytes);
  const packet = new Uint8Array(12 + sealed.byteLength);
  packet.set(iv);
  packet.set(new Uint8Array(sealed),12);
  return {code,address,payload:btoa(Array.from(packet,b=>String.fromCharCode(b)).join(''))};
}

async function exchange(path,body) {
  const response = await fetch('/api/transfers'+path,{method:'POST',credentials:'omit',
    cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000),
    headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if (!response.ok) throw new Error('Transfert indisponible.');
  return response.json();
}
export async function sendProfiles({address,payload}) {
  const result = await exchange('',{address,payload});
  requireValid(result?.validFor === 900);
}
export async function openProfiles(code, filePayload) {
  const {address,cipher} = await keys(code);
  const payload = filePayload ?? (await exchange('/claim',{address})).payload;
  requireValid(typeof payload === 'string' && payload.length <= maxFileSize);
  const packet = Uint8Array.from(atob(payload),b=>b.charCodeAt(0));
  requireValid(packet.length > 28 && packet.length <= maxBytes+28);
  const raw = await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12),additionalData:context},
    cipher,packet.subarray(12));
  return new TextDecoder('utf-8',{fatal:true}).decode(raw);
}
