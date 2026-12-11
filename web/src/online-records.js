export const rulesFor = track => track === 'garage-workshop' ? 3 : 2;
// This namespace holds the installation ID and the original versioned submissions.
const prefix = 'turbo-online-v2/';
const queue = prefix + 'pending/';
function notify(ticket, message) {
  window.dispatchEvent(new CustomEvent('turbo-publication',{detail:{ticket,message}}));
}
const sending = new Map();
const normalize = difficulty => difficulty === 'espresso' ? 'spicy' : difficulty;
function get(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function put(key,value) {
  localStorage.setItem(key,JSON.stringify(value));
}
async function request(path, data) {
  const response = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET', cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(4500),
    headers:data ? {'content-type':'application/json'} : {}, body:data && JSON.stringify(data)
  });
  if (!response.ok) throw Object.assign(new Error('Classement indisponible'),{status:response.status});
  return response.json();
}
export async function beginTrial({track,difficulty,driver}) {
  try {
    const {ticket} = await request('runs',{track,difficulty:normalize(difficulty),driver,rules:rulesFor(track),mode:'timeTrial'});
    return typeof ticket === 'string' ? ticket : null;
  } catch { return null; }
}
function receiptMessage({alias,outcome,bestTimeMs,rank,inTop10}) {
  const fallback = 'Chrono reçu pour ' + alias + '.';
  if (!Number.isSafeInteger(bestTimeMs) || bestTimeMs <= 0) return fallback;
  const time = Math.floor(bestTimeMs / 60000) + ':' +
    String(Math.floor(bestTimeMs / 1000) % 60).padStart(2,'0') + ',' + String(bestTimeMs % 1000).padStart(3,'0');
  // An older receipt without placement must not be reported as outside the Top 10.
  const place = Number.isInteger(rank) && rank >= 1 && rank <= 10
    ? ' Top 10 · place ' + rank + '.' : inTop10 === false ? ' Hors Top 10.' : '';
  switch (outcome) {
    case 'updated': return 'Publié sous le nom ' + alias + ' · ' + time + '.' + place;
    case 'equal': return 'Record en ligne égalé. ' + alias + ' conserve son chrono de ' + time + '.' + place;
    case 'slower': return 'Chrono plus lent. ' + alias + ' conserve son record en ligne de ' + time + '.' + place;
    case 'confirmed': return 'Record en ligne confirmé pour ' + alias + ' · ' + time + '.' + place;
    default: return fallback;
  }
}
function send(ticket) {
  if (sending.has(ticket)) return sending.get(ticket);
  const work = (async()=>{
    const key = queue + ticket, data = get(key);
    if (!data) return;
    try {
      const result = await request('results', data);
      localStorage.removeItem(key);
      notify(ticket, receiptMessage(result));
    } catch (e) {
      if ([400,403,409,410,422].includes(e.status)) {
        localStorage.removeItem(key);
        notify(ticket, 'Cette tentative reste dans tes résultats locaux.');
      } else {
        notify(ticket, 'Publication en attente de connexion.');
      }
    }
  })().finally(()=>sending.delete(ticket));
  sending.set(ticket,work);
  return work;
}
export async function retryPending() {
  let keys;
  try { keys = Object.keys(localStorage).filter(key=>key.startsWith(queue)); } catch { return; }
  for (const key of keys) await send(key.slice(queue.length));
}
export async function publishTrial(ticket,splitsMs,report,track) {
  const save = () => {
    const key = prefix + 'installation';
    const identity = get(key) || crypto.randomUUID();
    put(key,identity);
    put(queue+ticket,{identity,ticket,splitsMs,rules:rulesFor(track)});
  };
  try {
    if (navigator.locks) await navigator.locks.request(prefix+'identity',save);
    else save();
  } catch { report('Le stockage local est indisponible. Réessaie pour publier.'); return false; }
  const listener = event=>{if (event.detail.ticket === ticket) report(event.detail.message);};
  window.addEventListener('turbo-publication',listener);
  try { await send(ticket); } finally { window.removeEventListener('turbo-publication',listener); }
  return true;
}
export async function readBoard(track,difficulty) {
  difficulty = normalize(difficulty);
  const rules = rulesFor(track);
  const key = prefix + 'board/' + track + '/' + difficulty + (rules === 2 ? '' : '/v' + rules);
  const matches = board => Array.isArray(board?.entries) && board.track === track &&
    board.difficulty === difficulty && board.rules === rules;
  try {
    const board = await request('leaderboard?' + new URLSearchParams({track,difficulty,rules}));
    if (!matches(board)) throw new Error();
    try { put(key,board); } catch { /* The live table still works. */ }
    return {board,cached:false};
  } catch {
    const board = get(key);
    return {board:matches(board) ? board : null,cached:true};
  }
}
