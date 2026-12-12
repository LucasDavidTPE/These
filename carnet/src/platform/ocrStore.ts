/**
 * The text recognised in scanned PDFs (OCR), kept on this device in IndexedDB by the fingerprint of
 * each PDF — beside the copy of the PDF itself, never in the repository. Kept in memory once read,
 * with listeners: the pages of the reader and the pupitre show it as soon as a page is read.
 */
import { parseOcrDoc, type OcrDoc } from "../core/annotations/ocr";

const DB = "carnet-ocr";
const STORE = "textes";

let db: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  db ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null); // no IndexedDB (a private window of an old browser): kept in memory only
    }
  });
  return db;
}

function request<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return open().then(
    (d) =>
      new Promise<T | undefined>((resolve) => {
        if (!d) return resolve(undefined);
        try {
          const r = run(d.transaction(STORE, mode).objectStore(STORE));
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      }),
  );
}

const cache = new Map<string, OcrDoc | null>();
const loading = new Map<string, Promise<OcrDoc | null>>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export function subscribeOcr(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What is known now of the PDF (undefined: not read from the device yet). */
export const cachedOcr = (fingerprint: string): OcrDoc | null | undefined => cache.get(fingerprint);

/** The text recognised in the PDF of this fingerprint, if any. */
export function ocrOf(fingerprint: string): Promise<OcrDoc | null> {
  if (!fingerprint) return Promise.resolve(null);
  if (cache.has(fingerprint)) return Promise.resolve(cache.get(fingerprint) ?? null);
  let p = loading.get(fingerprint);
  if (!p) {
    p = request("readonly", (s) => s.get(fingerprint)).then((v) => {
      const doc = parseOcrDoc(v);
      if (!cache.has(fingerprint)) {
        cache.set(fingerprint, doc?.fingerprint === fingerprint ? doc : null);
        changed();
      }
      loading.delete(fingerprint);
      return cache.get(fingerprint) ?? null;
    });
    loading.set(fingerprint, p);
  }
  return p;
}

export async function saveOcr(doc: OcrDoc): Promise<void> {
  cache.set(doc.fingerprint, doc);
  changed();
  await request("readwrite", (s) => s.put(doc, doc.fingerprint));
}

export async function forgetOcr(fingerprint: string): Promise<void> {
  if (!fingerprint) return;
  cache.set(fingerprint, null);
  changed();
  await request("readwrite", (s) => s.delete(fingerprint));
}
