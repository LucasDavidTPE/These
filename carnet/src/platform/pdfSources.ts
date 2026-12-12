/**
 * Where the PDF of a reference is on this device, the ways the reader finds it: the copy kept by
 * the reader (Cache Storage, phone included), the file in a folder of the PC (`fichierPdf`, in
 * « espace » or « pdf »), or the demonstration's PDF.
 */
import { pdfPlaces } from "../core/biblio/pdfImport";
import type { Reference } from "../core/library";
import { folderAccess, folderSupported, readFile } from "./folder";
import { demoPdfBytes, demoPdfUrl, keptPdf, keptPdfs } from "./pdf";

export type PdfWhere = "appareil" | "dossier" | "demo";

export interface Availability {
  where: Map<string, PdfWhere>;
  /** Folders of the PC holding PDFs that could not be looked in (not chosen, or access to give). */
  closed: { root: string; why: "pas-de-dossier" | "prompt" | "refuse" }[];
}

/**
 * The references whose PDF is on this device. `ask` (after a click): access to a folder is asked
 * for if needed; otherwise only folders already open are looked in.
 */
export async function pdfAvailability(refs: readonly Pick<Reference, "id" | "fichierPdf">[], demo: boolean, ask: boolean): Promise<Availability> {
  const where = new Map<string, PdfWhere>();
  const closed = new Map<string, Availability["closed"][number]["why"]>();
  const kept = await keptPdfs();
  const state = new Map<string, "granted" | "prompt" | "none">();
  for (const r of refs) {
    if (kept.has(r.id)) where.set(r.id, "appareil");
    else if (demo && demoPdfUrl(r.fichierPdf)) where.set(r.id, "demo");
  }
  if (!folderSupported()) return { where, closed: [] };
  for (const r of refs) {
    if (where.has(r.id) || !r.fichierPdf.trim()) continue;
    for (const { root, path } of pdfPlaces(r.fichierPdf)) {
      if (closed.has(root)) continue;
      if (!state.has(root)) state.set(root, await folderAccess(root).catch(() => "none" as const));
      const s = state.get(root)!;
      if (s === "none") {
        closed.set(root, "pas-de-dossier");
        continue;
      }
      if (s === "prompt" && !ask) {
        closed.set(root, "prompt");
        continue;
      }
      const f = await readFile(root, path).catch(() => null);
      if (f === "pas-de-dossier" || f === "refuse") {
        closed.set(root, f);
        continue;
      }
      state.set(root, "granted");
      if (f) {
        where.set(r.id, "dossier");
        break;
      }
    }
  }
  // A folder is only worth mentioning if a PDF is still missing.
  const missing = refs.some((r) => r.fichierPdf.trim() && !where.has(r.id));
  return { where, closed: missing ? [...closed].map(([root, why]) => ({ root, why })) : [] };
}

/** The bytes of the PDF of a reference (null: not found after all, or unreadable). */
export async function pdfBytesOf(r: Pick<Reference, "id" | "fichierPdf">, where: PdfWhere | undefined): Promise<{ bytes: Uint8Array; mtime?: number } | null> {
  try {
    if (where === "appareil") {
      const k = await keptPdf(r.id);
      return k ? { bytes: k.bytes } : null;
    }
    if (where === "demo") {
      const b = await demoPdfBytes(r.fichierPdf);
      return b ? { bytes: b } : null;
    }
    if (where === "dossier") {
      for (const { root, path } of pdfPlaces(r.fichierPdf)) {
        const f = await readFile(root, path);
        if (f instanceof File) return { bytes: new Uint8Array(await f.arrayBuffer()), mtime: f.lastModified };
      }
    }
  } catch {
    // unreadable: listed among the missing ones
  }
  return null;
}
