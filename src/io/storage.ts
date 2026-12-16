// Where the open project is kept between visits.
//
// IndexedDB holds hundreds of megabytes, where localStorage holds about 5 MB and
// fails silently past that, which lost big projects on reload. Projects saved by
// earlier versions in localStorage move here on first start. If IndexedDB is
// unavailable (some private windows), localStorage is still tried, and a failed
// save is reported so the person can download a copy.

const DB_NAME = 'ldgraph';
const STORE = 'kv';
export const LEGACY_PROJECT_KEY = 'ldgraph.project.v1';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        if (!db) return reject(new Error('IndexedDB is unavailable'));
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
      }),
  );
}

/** Read a value; undefined when it isn't there or can't be read. */
export async function getItem<T>(key: string): Promise<T | undefined> {
  try {
    return (await run('readonly', (s) => s.get(key))) as T | undefined;
  } catch {
    return undefined;
  }
}

/** Write a value. Resolves true once it is stored. Values are stored as structured clones, so file handles survive. */
export async function setItem(key: string, value: unknown): Promise<boolean> {
  try {
    await run('readwrite', (s) => s.put(value, key));
    return true;
  } catch {
    return false;
  }
}

export async function removeItem(key: string): Promise<void> {
  try {
    await run('readwrite', (s) => s.delete(key));
  } catch {
    /* nothing to remove */
  }
}

/** True when IndexedDB opened; false means saves fall back to localStorage. */
export async function hasDatabase(): Promise<boolean> {
  return (await openDb()) !== null;
}
