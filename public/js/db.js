// IndexedDB access, wrapped in promises.
// Two object stores: "pairs" (shoes) and "runs" (distance entries, used from phase 2).

const DB_NAME = 'shoedometer';
const DB_VERSION = 1;

let dbPromise;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      // Runs only when the database is created or DB_VERSION goes up: this is where the schema lives.
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('pairs')) {
          db.createObjectStore('pairs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('runs')) {
          const runs = db.createObjectStore('runs', { keyPath: 'id' });
          runs.createIndex('pairId', 'pairId');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

/**
 * Run `work(stores)` inside one transaction and resolve once it is committed.
 * `work` may return an IDBRequest; its result becomes the promise's value.
 */
async function transaction(storeNames, mode, work) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    const stores = Object.fromEntries([storeNames].flat().map((name) => [name, tx.objectStore(name)]));
    let result;
    const request = work(stores);
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ---------- Pairs ----------

/** All pairs, oldest first. */
export async function getPairs() {
  const pairs = await transaction('pairs', 'readonly', ({ pairs }) => pairs.getAll());
  return pairs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function getPair(id) {
  return transaction('pairs', 'readonly', ({ pairs }) => pairs.get(id));
}

/** Create or update a pair (same id = update). */
export function savePair(pair) {
  return transaction('pairs', 'readwrite', ({ pairs }) => pairs.put(pair));
}

// ---------- Runs ----------

export function addRun(run) {
  return transaction('runs', 'readwrite', ({ runs }) => runs.add(run));
}

export function getRun(id) {
  return transaction('runs', 'readonly', ({ runs }) => runs.get(id));
}

/** Update an existing run (same id). */
export function saveRun(run) {
  return transaction('runs', 'readwrite', ({ runs }) => runs.put(run));
}

export function deleteRun(id) {
  return transaction('runs', 'readwrite', ({ runs }) => runs.delete(id));
}

/** A pair's runs, most recent first (by run date, then by entry time). */
export async function getRunsForPair(pairId) {
  const list = await transaction('runs', 'readonly', ({ runs }) => runs.index('pairId').getAll(pairId));
  return list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

function getAllRuns() {
  return transaction('runs', 'readonly', ({ runs }) => runs.getAll());
}

/** Total run distance per pair: { [pairId]: km }. */
export async function getRunTotals() {
  const totals = {};
  for (const run of await getAllRuns()) {
    totals[run.pairId] = (totals[run.pairId] ?? 0) + run.km;
  }
  return totals;
}

/** Id of the pair used for the most recently logged run, or null. */
export async function getLastUsedPairId() {
  let last = null;
  for (const run of await getAllRuns()) {
    if (!last || run.createdAt > last.createdAt) last = run;
  }
  return last?.pairId ?? null;
}

// ---------- Backup ----------

/** Every pair and run, for export. */
export async function exportAll() {
  const [pairs, runs] = await Promise.all([getPairs(), getAllRuns()]);
  return { pairs, runs };
}

/** Replace all data in one transaction: if anything fails, nothing changes. */
export function replaceAll(pairList, runList) {
  return transaction(['pairs', 'runs'], 'readwrite', ({ pairs, runs }) => {
    pairs.clear();
    runs.clear();
    pairList.forEach((pair) => pairs.put(pair));
    runList.forEach((run) => runs.put(run));
  });
}

/** Delete a pair and all of its runs, together. */
export function deletePair(id) {
  return transaction(['pairs', 'runs'], 'readwrite', ({ pairs, runs }) => {
    pairs.delete(id);
    runs.index('pairId').openKeyCursor(IDBKeyRange.only(id)).onsuccess = (event) => {
      const cursor = event.target.result;
      if (!cursor) return;
      runs.delete(cursor.primaryKey);
      cursor.continue();
    };
  });
}
