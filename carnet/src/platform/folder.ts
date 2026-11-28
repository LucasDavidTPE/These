/**
 * The folder of large files on this PC (the old « Espace », or a kDrive / OneDrive folder):
 * PDFs, Word files. Access is given once (Edge / Chrome on a computer); the handle is kept on
 * this device only. Phones do not have this: the Carnet says so instead of failing.
 */

interface DirectoryPickerWindow {
  showDirectoryPicker?: (o?: { id?: string; mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
}
type PermissionHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
};

const DB = "carnet-poste";
const STORE = "poignees";
const KEY = "dossier-fichiers";

export const folderSupported = () => typeof window !== "undefined" && typeof (window as DirectoryPickerWindow).showDirectoryPicker === "function";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = f(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savedFolder(): Promise<FileSystemDirectoryHandle | null> {
  if (!folderSupported()) return null;
  try {
    return ((await store("readonly", (s) => s.get(KEY))) as FileSystemDirectoryHandle | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  const pick = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!pick) return null;
  try {
    const h = await pick({ id: "carnet-fichiers", mode: "read" });
    await store("readwrite", (s) => s.put(h, KEY));
    return h;
  } catch {
    return null; // cancelled
  }
}

export async function forgetFolder(): Promise<void> {
  await store("readwrite", (s) => s.delete(KEY));
}

/** Asks again for read access if needed (must follow a click). */
async function allowed(h: FileSystemDirectoryHandle): Promise<boolean> {
  const p = h as PermissionHandle;
  if (!p.queryPermission) return true;
  if ((await p.queryPermission({ mode: "read" })) === "granted") return true;
  return (await p.requestPermission?.({ mode: "read" })) === "granted";
}

async function fileAt(root: FileSystemDirectoryHandle, rel: string): Promise<File | null> {
  const parts = rel.split("/").filter(Boolean);
  let dir = root;
  try {
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
    return await (await dir.getFileHandle(parts[parts.length - 1]!)).getFile();
  } catch {
    return null;
  }
}

/** The first of `candidates` (paths relative to the folder) that exists, or null. */
export async function findFile(candidates: string[]): Promise<File | null | "pas-de-dossier" | "refuse"> {
  const h = await savedFolder();
  if (!h) return "pas-de-dossier";
  if (!(await allowed(h))) return "refuse";
  for (const c of candidates) {
    const f = await fileAt(h, c);
    if (f) return f;
  }
  return null;
}

export function openFile(file: File): void {
  const url = URL.createObjectURL(file);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
