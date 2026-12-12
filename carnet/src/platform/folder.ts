/**
 * Folders of large files on this PC, by root name, as in the old app's sources
 * (`espace:…`, `onedrive:…`, `manuscrits:…`):
 *  - « espace »: the old « Espace » folder (PDFs, saved versions, merged documents);
 *  - other roots: where Word parts of a manuscript live (OneDrive root, a local folder…).
 * Access is given once per folder (Edge / Chrome on a computer); handles stay on this device.
 * Phones do not have this: the Carnet says so instead of failing.
 */

import { pdfPlaces } from "../core/biblio/pdfImport";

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

/** Why this browser cannot open a folder, and what to do instead (shown where a folder is needed). */
export function folderBlocker(): { title: string; text: string } {
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { brave?: unknown });
  const ua = nav?.userAgent ?? "";
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches && !matchMedia("(pointer: fine)").matches;
  const pc = "ouvre le Carnet dans Edge ou Chrome sur ce PC : même adresse, et relie-le à ton dépôt comme ici.";
  if (/iPad|iPhone|Android/.test(ua) || touch || (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1))
    return { title: "Sur un PC, avec Edge ou Chrome.", text: "Un iPad ou un téléphone ne laisse pas un site parcourir un dossier." };
  if (nav?.brave) return { title: "Brave bloque l'accès aux dossiers.", text: `Active « File System Access API » dans brave://flags puis relance Brave, ou ${pc}` };
  if (/Firefox\//.test(ua)) return { title: "Firefox ne laisse pas un site ouvrir un dossier.", text: `Pour importer tes PDF, ${pc}` };
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return { title: "Safari ne laisse pas un site ouvrir un dossier.", text: `Pour importer tes PDF, ${pc}` };
  return { title: "Ce navigateur ne laisse pas un site ouvrir un dossier.", text: `Pour importer tes PDF, ${pc}` };
}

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

/** Folders chosen in this session that could not be kept in the database (kept until the page closes). */
const session = new Map<string, FileSystemDirectoryHandle>();

export async function savedFolder(root: string = ESPACE): Promise<FileSystemDirectoryHandle | null> {
  if (!folderSupported()) return null;
  if (session.has(key(root))) return session.get(key(root))!;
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
  for (const [k, h] of session) out[k.slice(7)] = h.name;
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
    session.delete(key(root));
    try {
      await store("readwrite", (s) => s.put(h, key(root)));
      if (root === ESPACE) await store("readwrite", (s) => s.delete(LEGACY_KEY));
    } catch {
      session.set(key(root), h);
    }
    return h;
  } catch {
    return null; // cancelled
  }
}

export async function forgetFolder(root: string = ESPACE): Promise<void> {
  session.delete(key(root));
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

/** Whether a root folder can be read now without asking (« prompt »: a click is needed first). */
export async function folderAccess(root: string): Promise<"granted" | "prompt" | "none"> {
  const h = await savedFolder(root);
  if (!h) return "none";
  const p = h as PermissionHandle;
  if (!p.queryPermission) return "granted";
  return (await p.queryPermission({ mode: "read" }).catch(() => "prompt")) === "granted" ? "granted" : "prompt";
}

/** Names of the files directly in a root folder (asks for access if needed: must follow a click). */
export async function listFiles(root: string): Promise<string[] | Missing> {
  const h = await savedFolder(root);
  if (!h) return "pas-de-dossier";
  if (!(await allowed(h, "read").catch(() => false))) return "refuse";
  const out: string[] = [];
  for await (const e of (h as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) if (e.kind === "file") out.push(e.name);
  return out;
}

/** A file of a root folder, or why not. Null: the file is not there. */
export async function readFile(root: string, path: string): Promise<File | null | Missing> {
  const h = await savedFolder(root);
  if (!h) return "pas-de-dossier";
  if (!(await allowed(h, "read").catch(() => false))) return "refuse";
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

/** A reference's PDF (`fichierPdf`, see core/biblio/pdfImport): the first of its places that exists. */
export async function findPdf(fichierPdf: string): Promise<File | null | Missing> {
  let why: Missing | null = null;
  for (const { root, path } of pdfPlaces(fichierPdf)) {
    const f = await readFile(root, path);
    if (f === "pas-de-dossier" || f === "refuse") why ??= f;
    else if (f) return f;
  }
  return why ?? null;
}

/** Where `dir` is in the « espace » folder (« » for espace itself), or null if it is not inside. */
export async function placeInEspace(dir: FileSystemDirectoryHandle): Promise<string | null> {
  const espace = await savedFolder(ESPACE);
  if (!espace) return null;
  try {
    const parts = await espace.resolve(dir);
    return parts ? parts.join("/") : null;
  } catch {
    return null;
  }
}

/** Word files chosen by the user, with the root and path they are in (if inside a known root). */
export async function pickWordFiles(roots: string[]): Promise<{ name: string; source: { root: string; path: string } | null }[]> {
  const pick = picker().showOpenFilePicker;
  if (!pick) return [];
  let handles: FileSystemFileHandle[];
  try {
    handles = await pick({
      id: "carnet-word",
      multiple: true,
      types: [{ description: "Documents Word", accept: { "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"] } }],
    });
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

/**
 * Any file chosen by the user (the source of a figure: Origin, Inkscape, a CSV…), with the root
 * folder and path it is in when it is inside one of `roots`. Null: cancelled, or no picker here.
 */
export async function pickFileInRoots(roots: string[]): Promise<{ name: string; source: { root: string; path: string } | null } | null> {
  const pick = picker().showOpenFilePicker;
  if (!pick) return null;
  let handles: FileSystemFileHandle[];
  try {
    handles = await pick({ id: "carnet-source", multiple: false });
  } catch {
    return null;
  }
  const fh = handles[0];
  if (!fh) return null;
  for (const root of roots) {
    const dir = await savedFolder(root);
    const rel = dir ? await dir.resolve(fh).catch(() => null) : null;
    if (rel) return { name: fh.name, source: { root, path: rel.join("/") } };
  }
  return { name: fh.name, source: null };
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
