/** Local cache in IndexedDB: one store for the files, one for a few sync values. */
import type { FileRecord } from "../core/store/files";
import type { LocalStore } from "../core/store/local";

const FILES = "fichiers";
const META = "meta";

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction annulée"));
  });
}

export async function openIdbStore(name: string): Promise<LocalStore> {
  const req = indexedDB.open(name, 1);
  req.onupgradeneeded = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES, { keyPath: "path" });
    if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
  };
  const db = await promisify(req);

  return {
    async loadAll() {
      return promisify(db.transaction(FILES).objectStore(FILES).getAll() as IDBRequest<FileRecord[]>);
    },
    async put(record) {
      const tx = db.transaction(FILES, "readwrite");
      tx.objectStore(FILES).put(record);
      await done(tx);
    },
    async putMany(records) {
      if (!records.length) return;
      const tx = db.transaction(FILES, "readwrite");
      const store = tx.objectStore(FILES);
      for (const r of records) store.put(r);
      await done(tx);
    },
    async remove(path) {
      const tx = db.transaction(FILES, "readwrite");
      tx.objectStore(FILES).delete(path);
      await done(tx);
    },
    async getMeta<T>(key: string) {
      return promisify(db.transaction(META).objectStore(META).get(key)) as Promise<T | undefined>;
    },
    async setMeta(key, value) {
      const tx = db.transaction(META, "readwrite");
      tx.objectStore(META).put(value, key);
      await done(tx);
    },
    async clear() {
      const tx = db.transaction([FILES, META], "readwrite");
      tx.objectStore(FILES).clear();
      tx.objectStore(META).clear();
      await done(tx);
    },
  };
}
