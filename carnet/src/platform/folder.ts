/**
 * Folders of large files on this PC, by root name, as in the old app's sources
 * (`espace:…`, `onedrive:…`, `manuscrits:…`):
 *  - « espace »: the old « Espace » folder (PDFs, saved versions, merged documents);
 *  - other roots: where Word parts of a manuscript live (OneDrive root, a local folder…).
 * Access is given once per folder (Edge / Chrome on a computer); handles stay on this device.
 * Phones do not have this: the Carnet says so instead of failing.
 */

interface PickerWindow {
  showDirectoryPicker?: (o?: { id?: string; mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
  showOpenFilePicker?: (o?: { id?: string; multiple?: boolean; types?: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle[]>;
}
type Mode = "read" | "readwrite";
type PermissionHandle = FileSystemHandle & {
  queryPermission?: (o: { mode: Mode }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: Mode }) => Promise<PermissionState>;
};

const DB = "carnet-poste";
const STORE = "poignees";
const LEGACY_KEY = "dossier-fichiers";
const key = (root: string) => `racine:${root}`;

export const ESPACE = "espace";
export type Missing = "pas-de-dossier" | "refuse";

const picker = () => (typeof window === "undefined" ? ({} as PickerWindow) : (window as PickerWindow));
export const folderSupported = () => typeof picker().showDirectoryPicker === "function";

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

export async function savedFolder(root: string = ESPACE): Promise<FileSystemDirectoryHandle | null> {
  if (!folderSupported()) return null;
  try {
    const h = (await store("readonly", (s) => s.get(key(root)))) as FileSystemDirectoryHandle | undefined;
    if (h) return h;
    if (root === ESPACE) return ((await store("readonly", (s) => s.get(LEGACY_KEY))) as FileSystemDirectoryHandle | undefined) ?? null;
    return null;
  } catch {
    return null;
  }
}

/** Root name → folder name, for the settings. */
export async function savedRoots(): Promise<Record<string, string>> {
  if (!folderSupported()) return {};
  const out: Record<string, string> = {};
  try {
    const keys = (await store("readonly", (s) => s.getAllKeys())) as string[];
    for (const k of keys) {
      const root = k === LEGACY_KEY ? ESPACE : k.startsWith("racine:") ? k.slice(7) : null;
      if (!root) continue;
      const h = await savedFolder(root);
      if (h) out[root] = h.name;
    }
  } catch {
    // no database yet
  }
  return out;
}

export async function pickFolder(root: string = ESPACE, mode: Mode = "readwrite"): Promise<FileSystemDirectoryHandle | null> {
  const pick = picker().showDirectoryPicker;
  if (!pick) return null;
  try {
    const h = await pick({ id: `carnet-${root}`.slice(0, 32), mode });
    await store("readwrite", (s) => s.put(h, key(root)));
    if (root === ESPACE) await store("readwrite", (s) => s.delete(LEGACY_KEY));
    return h;
  } catch {
    return null; // cancelled
  }
}

export async function forgetFolder(root: string = ESPACE): Promise<void> {
  await store("readwrite", (s) => s.delete(key(root)));
  if (root === ESPACE) await store("readwrite", (s) => s.delete(LEGACY_KEY));
}

/** Asks again for access if needed (must follow a click). */
async function allowed(h: FileSystemHandle, mode: Mode): Promise<boolean> {
  const p = h as PermissionHandle;
  if (!p.queryPermission) return true;
  if ((await p.queryPermission({ mode })) === "granted") return true;
  return (await p.requestPermission?.({ mode })) === "granted";
}

async function dirAt(root: FileSystemDirectoryHandle, parts: string[], create: boolean): Promise<FileSystemDirectoryHandle | null> {
  let dir = root;
  try {
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
    return dir;
  } catch {
    return null;
  }
}

/** A file of a root folder, or why not. Null: the file is not there. */
export async function readFile(root: string, path: string): Promise<File | null | Missing> {
  const h = await savedFolder(root);
  if (!h) return "pas-de-dossier";
  if (!(await allowed(h, "read"))) return "refuse";
  const parts = path.split("/").filter(Boolean);
  const dir = await dirAt(h, parts.slice(0, -1), false);
  if (!dir) return null;
  try {
    return await (await dir.getFileHandle(parts[parts.length - 1]!)).getFile();
  } catch {
    return null;
  }
}

/** Writes a file in a root folder (folders created as needed); never overwrites unless asked. */
export async function writeFile(root: string, path: string, bytes: Uint8Array, overwrite = false): Promise<true | Missing | "existe"> {
  const h = await savedFolder(root);
  if (!h) return "pas-de-dossier";
  if (!(await allowed(h, "readwrite"))) return "refuse";
  const parts = path.split("/").filter(Boolean);
  const dir = await dirAt(h, parts.slice(0, -1), true);
  if (!dir) return "refuse";
  const name = parts[parts.length - 1]!;
  if (!overwrite) {
    try {
      await dir.getFileHandle(name);
      return "existe";
    } catch {
      // not there yet: good
    }
  }
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(bytes as unknown as ArrayBuffer);
  await w.close();
  return true;
}

/** The first of `candidates` (paths in the « espace » folder) that exists. */
export async function findFile(candidates: string[], root: string = ESPACE): Promise<File | null | Missing> {
  for (const c of candidates) {
    const f = await readFile(root, c);
    if (f === "pas-de-dossier" || f === "refuse") return f;
    if (f) return f;
  }
  return null;
}

/** Word files chosen by the user, with the root and path they are in (if inside a known root). */
export async function pickWordFiles(roots: string[]): Promise<{ name: string; source: { root: string; path: string } | null }[]> {
  const pick = picker().showOpenFilePicker;
  if (!pick) return [];
  let handles: FileSystemFileHandle[];
  try {
    handles = await pick({ id: "carnet-word", multiple: true, types: [{ description: "Documents Word", accept: { "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"] } }] });
  } catch {
    return [];
  }
  const out: { name: string; source: { root: string; path: string } | null }[] = [];
  for (const fh of handles) {
    let source: { root: string; path: string } | null = null;
    for (const root of roots) {
      const dir = await savedFolder(root);
      const rel = dir ? await dir.resolve(fh).catch(() => null) : null;
      if (rel) {
        source = { root, path: rel.join("/") };
        break;
      }
    }
    out.push({ name: fh.name, source });
  }
  return out;
}

export function openFile(file: Blob, name?: string): void {
  const url = URL.createObjectURL(file);
  if (name && /\.docx$/i.test(name)) {
    // A Word file: saved, then opened by Windows in Word.
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, "_blank", "noopener");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
