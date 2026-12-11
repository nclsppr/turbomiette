const rules = 2;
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
    const {ticket} = await request('runs',{track,difficulty:normalize(difficulty),driver,rules,mode:'timeTrial'});
    return typeof ticket === 'string' ? ticket : null;
  } catch { return null; }
}
function send(ticket) {
  if (sending.has(ticket)) return sending.get(ticket);
  const work = (async()=>{
    const key = queue + ticket, data = get(key);
    if (!data) return;
    try {
      const result = await request('results', data);
      localStorage.removeItem(key);
      notify(ticket, 'Publié sous le nom ' + result.alias + '.');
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
export async function publishTrial(ticket,splitsMs,report) {
  const save = () => {
    const key = prefix + 'installation';
    const identity = get(key) || crypto.randomUUID();
    put(key,identity);
    put(queue+ticket,{identity,ticket,splitsMs,rules});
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
  const key = prefix + 'board/' + track + '/' + difficulty;
  try {
    const board = await request('leaderboard?' + new URLSearchParams({track,difficulty,rules}));
    if (!Array.isArray(board.entries) || board.track !== track || board.difficulty !== difficulty || board.rules !== rules) throw new Error();
    try { put(key,board); } catch { /* The live table still works. */ }
    return {board,cached:false};
  } catch { return {board:get(key),cached:true}; }
}
