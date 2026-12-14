import {transfer,purgeTransfers} from './transfers.js';

const defaultRules = 3;
const garageRules = 4;
// The receipt and the public board must use identical tie-breaks.
const podium = 'FROM records WHERE track=? AND difficulty=? AND rules=? ORDER BY time_ms,achieved,player LIMIT 10';
const lifetime = 7 * 86400_000;
// Generous minima in milliseconds for one lap, allowing shortcuts and recoveries.
const minLap = new Map(Object.entries({
  breakfast: 4000, 'unicorn-bedroom': 5500, 'garage-workshop': 5500,
  'sandbox-square': 4000, 'forest-picnic': 4000, 'christmas-garden': 4000
}));
// The fourth sector in the kitchen is especially short. Leave ample room for
// passing near an edge of a gate, reentries and the fastest vehicle's boost.
const minSectors = {
  breakfast:[900,450,400,80], 'unicorn-bedroom':[850,360,950,700],
  'garage-workshop':[900,950,560,400], 'sandbox-square':[800,320,500,450],
  'forest-picnic':[850,300,650,290], 'christmas-garden':[850,300,500,290]
};
const drivers = new Set(['rita','bob','papi','gigi','prune','baron','lola','malia']);
const difficulties = new Set(['picnic','spicy']);
const nouns = ['Biscuit','Brioche','Caramel','Cookie','Flocon','Gaufre','Miette','Nougat','Praline','Sablé','Sapin','Tartine'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200) {
  return Response.json(data, {status, headers: {'cache-control':'no-store'}});
}
async function digest(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
}
function category(track, difficulty, rules) {
  // Keep old installations and queued tickets in their original categories.
  return minLap.has(track) && difficulties.has(difficulty) &&
    (rules === 2 || rules === defaultRules || (track === 'garage-workshop' && rules === garageRules));
}
function plausible(track, splits) {
  if (!Array.isArray(splits) || splits.length !== 12) return false;
  let previous = 0;
  for (const [i, split] of splits.entries()) {
    if (!Number.isSafeInteger(split) || split - previous < minSectors[track][i % 4] || split > 24 * 3600_000) return false;
    if (i % 4 === 3 && split - (splits[i-4] || 0) < minLap.get(track)) return false;
    previous = split;
  }
  return true;
}
async function smallBody(request,max=4096) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return;
  const reader = request.body?.getReader();
  if (!reader) return;
  const bytes = new Uint8Array(max);
  let length = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    if (length + value.length > bytes.length) { await reader.cancel(); return; }
    bytes.set(value, length);
    length += value.length;
  }
  try { return JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))); } catch { return; }
}
async function handle(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (request.method === 'GET' && path === '/api/health') {
    const [migrations] = await env.SCORES.batch([
      env.SCORES.prepare('SELECT name FROM d1_migrations ORDER BY name'),
      env.SCORES.prepare('SELECT id,track,difficulty,driver,rules,started,receipt FROM tickets INDEXED BY tickets_expiry LIMIT 0'),
      env.SCORES.prepare('SELECT player,alias,track,difficulty,rules,driver,time_ms,achieved FROM records INDEXED BY podium LIMIT 0')
    ]);
    const applied = new Set(migrations.results.map(row=>row.name));
    const expected = env.REQUIRED_SCORE_MIGRATIONS.split(',');
    const ready = expected.every(name=>applied.has(name));
    return json({ready,version:env.RELEASE.id,rules:defaultRules,garageRules}, ready ? 200 : 503);
  }
  if (request.method === 'GET' && path === '/api/leaderboard') {
    const track = url.searchParams.get('track'), difficulty = url.searchParams.get('difficulty');
    const rules = Number(url.searchParams.get('rules'));
    if (!category(track, difficulty, rules)) return json({error:'category'},400);
    const {results} = await env.SCORES.prepare(
      'SELECT alias,driver,time_ms AS timeMs ' + podium
    ).bind(track,difficulty,rules).all();
    return json({rules, track, difficulty, updatedAt:Date.now(), entries:results});
  }
  const sharing = path === '/api/transfers' || path === '/api/transfers/claim';
  if (request.method !== 'POST' || (!sharing && !['/api/runs','/api/results'].includes(path))) return json({error:'route'},404);
  const origin = request.headers.get('origin');
  if ((origin || sharing) && origin !== url.origin) return json({error:'origin'},403);
  const key = request.headers.get('cf-connecting-ip') || 'local';
  if (!(await env.WRITE_LIMIT.limit({key})).success) return json({error:'slow-down'},429);
  const body = await smallBody(request,path === '/api/transfers' ? 89000 : 4096);
  if (sharing) return transfer(body,path.endsWith('/claim'),env.SCORES,Date.now());
  if (!body || typeof body !== 'object') return json({error:'body'},400);
  const now = Date.now();
  if (path === '/api/runs') {
    const {track,difficulty,driver,rules} = body;
    if (!category(track,difficulty,rules) || !drivers.has(driver) || body.mode !== 'timeTrial') return json({error:'category'},400);
    const ticket = crypto.randomUUID();
    await env.SCORES.batch([
      env.SCORES.prepare('DELETE FROM tickets WHERE id IN (SELECT id FROM tickets WHERE started < ? ORDER BY started LIMIT 32)').bind(now-lifetime),
      env.SCORES.prepare('INSERT INTO tickets(id,track,difficulty,driver,rules,started) VALUES(?,?,?,?,?,?)').bind(ticket,track,difficulty,driver,rules,now)
    ]);
    return json({ticket},201);
  }
  const {ticket, splitsMs, identity} = body;
  if (!uuid.test(ticket) || !uuid.test(identity) || !Number.isInteger(body.rules)) return json({error:'result'},400);
  const db = env.SCORES;
  const run = await db.prepare('SELECT * FROM tickets WHERE id=?').bind(ticket).first();
  if (!run || run.started < now-lifetime) return json({error:'expired'},410);
  if (run.rules !== body.rules || !category(run.track,run.difficulty,run.rules)) return json({error:'category'},400);
  if (!plausible(run.track,splitsMs) || splitsMs[11] > now-run.started+1500) return json({error:'timing'},422);
  const player = await digest(identity.toLowerCase());
  const alias = nouns[parseInt(player.slice(0,4),16) % nouns.length] + ' ' + player.slice(4,9).toUpperCase();
  const receipt = await digest(JSON.stringify([player,splitsMs]));
  // Keep the V2 receipt digest intact. Read the retained time in the same
  // transaction so another finish cannot change the verdict between queries.
  const [record, consumed, snapshot, leaders] = await db.batch([
    db.prepare(`INSERT INTO records(player,alias,track,difficulty,rules,driver,time_ms,achieved)
        SELECT ?,?,track,difficulty,rules,driver,?,? FROM tickets WHERE id=? AND receipt IS NULL
        ON CONFLICT(track,difficulty,rules,player) DO UPDATE SET
          driver=excluded.driver,time_ms=excluded.time_ms,achieved=excluded.achieved
        WHERE excluded.time_ms<records.time_ms`).bind(player,alias,splitsMs[11],now,ticket),
    db.prepare('UPDATE tickets SET receipt=? WHERE id=? AND receipt IS NULL').bind(receipt,ticket),
    db.prepare(`SELECT t.receipt, r.time_ms AS bestTimeMs FROM tickets t
        LEFT JOIN records r ON r.track=t.track AND r.difficulty=t.difficulty
          AND r.rules=t.rules AND r.player=? WHERE t.id=?`).bind(player,ticket),
    db.prepare('SELECT player ' + podium).bind(run.track,run.difficulty,run.rules)
  ]);
  const saved = snapshot.results[0];
  if (saved?.receipt !== receipt) return json({error:'used'},409);
  // A replay of an already accepted result is not a new tie. Its time may
  // also have been beaten since the original response was lost.
  const outcome = record.meta.changes ? 'updated'
    : saved.bestTimeMs < splitsMs[11] ? 'slower'
    : consumed.meta.changes ? 'equal' : 'confirmed';
  const rank = leaders.results.findIndex(row => row.player === player) + 1;
  return json({alias, outcome, bestTimeMs:saved.bestTimeMs, rank:rank || null, inTop10:rank > 0});
}
export default {
  // Optional Cron Trigger for deployments that have enabled the relay.
  async scheduled(_event,env) { await purgeTransfers(env.SCORES,Date.now()).run(); },
  async fetch(request,env) {
    try { return await handle(request,env); }
    catch { return json({error:'temporarily-unavailable'},503); }
  }
};
