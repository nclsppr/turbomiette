// A read-write IndexedDB transaction serializes competing finishes from different tabs.
let database;
function openRecords() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const open = indexedDB.open('TurboMietteRecords', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('ghosts');
      open.onsuccess = () => {
        open.result.onversionchange = () => { open.result.close(); database = undefined; };
        resolve(open.result);
      };
      open.onerror = () => reject(open.error);
    }).catch(error => { database = undefined; throw error; });
  }
  return database;
}

export async function readGhost(key) {
  try {
    const db = await openRecords();
    const record = await new Promise((resolve, reject) => {
      const read = db.transaction('ghosts').objectStore('ghosts').get(key);
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
    if (record) return record;
  } catch { /* The race is playable when persistent storage is unavailable. */ }
  try { return localStorage.getItem(key); } catch { return null; }
}

export async function saveGhostIfFaster(record) {
  const candidate = JSON.parse(record);
  const db = await openRecords();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('ghosts', 'readwrite');
    const store = transaction.objectStore('ghosts');
    const read = store.get(candidate.key);
    let status = 'saved';
    read.onsuccess = () => {
      let best;
      try { best = JSON.parse(read.result); } catch { /* Replace an unreadable entry. */ }
      if (best?.key === candidate.key && best.finishTime > 0 && best.finishTime <= candidate.finishTime &&
          best.splits?.length === candidate.splits.length && best.splits.at(-1) === best.finishTime &&
          best.frames?.[0]?.time === 0 && best.frames.at(-1)?.time === best.finishTime) {
        status = 'existing';
      } else {
        store.put(record, candidate.key);
      }
    };
    transaction.oncomplete = () => resolve(status);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}
