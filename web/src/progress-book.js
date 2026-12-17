// One atomic snapshot contains both drivers' awards and the next starting grid.
// Never decode/re-encode the Swift payload: an RNG seed may exceed JS's safe integer range.
const key = 'turbo-miette.progress.v1';
export const cupNames = {
  championship: 'Championnat', houseCup: 'Coupe de la maison', promenadeCup: 'Coupe en promenade'
};
export const profileNames = ['J1','J2','Invité'];
export const titles = [[0,'Pilote du dimanche'],[3,'As de la tartine'],[9,'Roi de la glisse'],[18,'Légende des Miettes']];
export const titleOf = count => titles.filter(([threshold]) => count >= threshold).at(-1)[1];
const fresh = () => ({medals:[], rivals:[], podiums:0, cups:0, series:{}, receipts:[], stages:[], seasons:[], champions:[]});
const emptyBook = () => ({version:1, players:[fresh(),fresh()]});

export function decodeGrid(raw) {
  if (typeof raw !== 'string' || raw.length > 32768) return null;
  try {
    const grid = JSON.parse(raw);
    if (!Object.hasOwn(cupNames,grid?.mode) || ![1,2].includes(grid.humanCount) ||
        !Array.isArray(grid.driverIDs) || grid.driverIDs.length !== 4 ||
        !grid.driverIDs.every(id => typeof id === 'string') ||
        !Number.isSafeInteger(grid.roundNumber) || grid.roundNumber < 1 ||
        typeof grid.nextTrackID !== 'string') return null;
    return grid;
  } catch { return null; }
}

function decodeBook(raw, chapters) {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.players) || data.players.length !== 2) return null;
    const validMedals = new Set(chapters.flatMap(c => c.objectives.map(o => o.id)));
    const rivals = new Set(chapters.map(c=>c.rivalID));
    for (const p of data.players) {
      if (![p.podiums,p.cups].every(n => Number.isSafeInteger(n) && n >= 0) ||
          !Array.isArray(p.medals) || !Array.isArray(p.receipts) ||
          !p.receipts.every(x=>typeof x === 'string') || !p.series || Array.isArray(p.series) ||
          typeof p.series !== 'object') return null;
      for (const field of ['stages','seasons','champions','rivals']) {
        // These collections were added after the original v1 saves.
        if (p[field] === undefined) p[field] = [];
        if (!Array.isArray(p[field]) || !p[field].every(id => typeof id === 'string')) return null;
        p[field] = [...new Set(p[field])];
      }
      p.rivals = p.rivals.filter(id=>rivals.has(id));
      p.medals = [...new Set(p.medals.filter(id => validMedals.has(id)))];
      for (const [mode,entry] of Object.entries(p.series)) {
        if (!Object.hasOwn(cupNames,mode) || typeof entry?.id !== 'string' ||
            decodeGrid(entry.raw)?.mode !== mode) return null;
      }
    }
    return data;
  } catch { return null; }
}

export function progressBook(chapters, storage) {
  const backupKey = key + '.backup';
  let book = emptyBook(), volatile = false, restored = false;
  function refresh() {
    if (volatile) return;
    try {
      const current = storage.getItem(key);
      const data = decodeBook(current,chapters);
      const backup = !data && decodeBook(storage.getItem(backupKey),chapters);
      restored = !!backup;
      book = data || backup || emptyBook();
    } catch { volatile = true; }
  }
  refresh();
  function write() {
    if (volatile) return;
    const raw = JSON.stringify(book);
    try { storage.setItem(key,raw); restored = false; }
    catch { volatile = true; return; }
    try { storage.setItem(backupKey,raw); }
    catch { /* The primary atomic write succeeded. */ }
  }
  function player(index) { return book.players[index] ?? fresh(); }
  function podium(session,state) {
    if (state.demo || state.friendChallenge || state.mode==='sprint' || !session || session.owner === 2 || !['roundOver','finished'].includes(state.phase)) return;
    refresh();
    const p = player(session.owner);
    const cup = Object.hasOwn(cupNames,state.mode);
    const final = state.phase === 'finished';
    const receipt = session.id + '/' + state.round;
    if (p.receipts.includes(receipt)) return;
    if (cup) {
      const previous = p.series[state.mode];
      // A newer cup or a different tab may have overtaken this one.
      if ((previous?.id ?? null) !== session.previous) return;
      if (session.previousRaw && previous?.raw !== session.previousRaw) return;
      if (previous?.id === session.id && decodeGrid(previous.raw).roundNumber >= state.round) return;
      if (final) delete p.series[state.mode];
      else if (decodeGrid(state.cupResume)?.mode === state.mode) {
        p.series[state.mode] = {id:session.id,raw:state.cupResume};
        session.previous = session.id;
        session.previousRaw = state.cupResume;
      } else return;
    }
    p.receipts = [...p.receipts.slice(-127),receipt];
    if (state.mode === 'grandPrix' && final && state.grandPrixStatus?.trackID === state.track) {
      const earned = new Set(state.grandPrixStatus.earned);
      const chapter = chapters.find(c=>c.trackID === state.track);
      const rival = state.rivalFinish;
      if (rival?.won && rival.driverID===chapter?.rivalID && !p.rivals.includes(rival.driverID)) p.rivals.push(rival.driverID);
      for (const {id} of chapter?.objectives ?? []) {
        if (earned.has(id) && !p.medals.includes(id)) p.medals.push(id);
      }
    }
    const season = state.seasonStatus;
    if (season && ['season','special'].includes(state.mode) &&
        state.results.some(r=>r.id===state.racerIDs[0] && r.rank && !r.isDNF)) {
      const earn = (items,id) => { if (typeof id === 'string' && !items.includes(id)) items.push(id); };
      earn(p.stages,season.stageID);
      if (final && !season.standalone) {
        earn(p.seasons,season.seasonID);
        if (state.winnerID && state.winnerID === state.racerIDs[0]) earn(p.champions,season.seasonID);
      }
    }
    if (state.mode !== 'timeTrial') {
      const owners = session.duel ? [session.owner,1-session.owner] : [session.owner];
      for (const [index,owner] of owners.entries()) {
        const driver = state.racers[index].id;
        const rank = state.results.find(r=>r.id===driver)?.rank;
        if (rank && rank <= 3) player(owner).podiums++;
        if ((cup || (state.mode === 'season' && season?.standalone === false)) && final && driver === state.winnerID) player(owner).cups++;
      }
    }
    write();
    return true;
  }
  // One level of explicit local undo is separate from corruption recovery. The
  // primary key is the commit point. If saving undo fails, nothing is replaced.
  const undoKey = key + '.before-transfer';
  function snapshot() {
    refresh();
    return JSON.stringify(book);
  }
  function undoSnapshot() {
    try {
      const old = storage.getItem(undoKey);
      return decodeBook(old,chapters) ? old : null;
    } catch { return null; }
  }
  function replace(raw, expected) {
    const next = decodeBook(raw, chapters);
    if (!next || snapshot() !== expected || volatile) return false;
    const value = JSON.stringify(next);
    let old;
    try {
      old = storage.getItem(undoKey);
      storage.setItem(undoKey,expected);
      try { storage.setItem(key,value); }
      catch (error) {
        if (old == null) storage.removeItem(undoKey); else storage.setItem(undoKey,old);
        throw error;
      }
    } catch { return false; }
    book = next;
    restored = false;
    try { storage.setItem(backupKey,value); } catch { /* Primary and undo are durable. */ }
    return true;
  }
  return {player, refresh, podium, snapshot, undoSnapshot, replace,
    get memoryOnly() { return volatile; }, get restored() { return restored; }
  };
}
