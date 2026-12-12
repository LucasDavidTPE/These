/**
 * The PDF and the Word file of a manuscript, for its « PDF » and « Figures » tabs:
 *  - on a PC where the manuscript's folder is chosen, read there (the PDF exported beside the
 *    Word file: same name, else the most recent);
 *  - elsewhere (phone, Firefox), a file chosen once and kept on this device (Cache Storage), like
 *    the reader's PDFs. Never sent anywhere, never in the repository.
 *  - the demonstration (`?demo`): files of the site.
 */
import { pickManuscriptPdf } from "../core/manuscriptFigures";
import { listFiles, readFile, type Missing } from "./folder";

export type CopyKind = "pdf" | "docx";

export interface ManuscriptCopy {
  bytes: Uint8Array;
  name: string;
  /** Date of the file (ms), 0 when unknown. */
  lastModified: number;
  size: number;
}

const CACHE = "manuscrit-sur-cet-appareil";
const key = (projet: string, kind: CopyKind) => new Request(`/__manuscrit__/${encodeURIComponent(projet)}/${kind}`);

export async function keepCopy(projet: string, kind: CopyKind, copy: ManuscriptCopy): Promise<boolean> {
  if (!("caches" in globalThis)) return false;
  try {
    const c = await caches.open(CACHE);
    await c.put(
      key(projet, kind),
      new Response(copy.bytes.slice(), {
        headers: {
          "content-type": kind === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "x-nom": encodeURIComponent(copy.name),
          "x-date": String(copy.lastModified),
          "x-garde": String(Date.now()),
        },
      }),
    );
    return true;
  } catch {
    return false; // storage full or refused: the file is simply asked for again
  }
}

export async function keptCopy(projet: string, kind: CopyKind): Promise<(ManuscriptCopy & { keptAt: number }) | null> {
  if (!("caches" in globalThis)) return null;
  try {
    const r = await (await caches.open(CACHE)).match(key(projet, kind));
    if (!r) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    return {
      bytes,
      name: decodeURIComponent(r.headers.get("x-nom") ?? "") || (kind === "pdf" ? "manuscrit.pdf" : "manuscrit.docx"),
      lastModified: Number(r.headers.get("x-date")) || 0,
      size: bytes.length,
      keptAt: Number(r.headers.get("x-garde")) || 0,
    };
  } catch {
    return null;
  }
}

export async function forgetCopy(projet: string, kind: CopyKind): Promise<void> {
  if (!("caches" in globalThis)) return;
  try {
    await (await caches.open(CACHE)).delete(key(projet, kind));
  } catch {
    // nothing kept
  }
}

export async function fileCopy(f: File): Promise<ManuscriptCopy> {
  return { bytes: new Uint8Array(await f.arrayBuffer()), name: f.name, lastModified: f.lastModified, size: f.size };
}

/** The demonstration's manuscript (`public/demo/These_demonstration.*`), null when it cannot be fetched. */
export async function demoCopy(kind: CopyKind): Promise<ManuscriptCopy | null> {
  const name = `These_demonstration.${kind}`;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}demo/${name}`);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { bytes, name, lastModified: 0, size: bytes.length };
  } catch {
    return null;
  }
}

/**
 * The PDF of the manuscript in its folder (asks for access if needed: must then follow a click).
 * Null: the folder has no PDF.
 */
export async function folderPdf(root: string, docxName: string): Promise<File | null | Missing> {
  const names = await listFiles(root);
  if (typeof names === "string") return names;
  const files: File[] = [];
  for (const n of names) {
    if (!/\.pdf$/i.test(n)) continue;
    const f = await readFile(root, n);
    if (f && typeof f !== "string") files.push(f);
  }
  return pickManuscriptPdf(files, docxName)?.file ?? null;
}
