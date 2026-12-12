/**
 * An archive of the PDFs of a bibliography (a manuscript's, or a list of Lectures): one .zip with
 * the PDFs found on this device, named and numbered in order (« 001 - Bernard & Moreau 2017 - A
 * unified model.pdf »), the bibliography as BibTeX and RIS, and MANQUANTS.txt for the PDFs not
 * on this device. Names are safe for Windows. Loaded on demand (fflate).
 */
import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from "fflate";
import type { CitedWork } from "./citations";
import { plainTitle } from "./titles";
import { bibliographyLine, citation, type Reference } from "./library";

export type ArchiveOrder = "citation" | "alphabetique";

type Named = Pick<Reference, "id" | "auteurs" | "annee" | "titre" | "cle">;

/** Characters Windows refuses in a file name, and control characters, out; spaces folded. */
export function safeName(s: string, end = true): string {
  const safe = s
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s*:\s*/g, " - ")
      .replace(/[<>"/\\|?*]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  // Windows drops a dot or a space at the end of a name.
  return end ? safe.replace(/[. ]+$/, "") : safe;
}

/** Cut at a word under `max` characters (never in the middle of a word when a space is near). */
function cut(s: string, max: number): string {
  if (s.length <= max) return s;
  const c = s.slice(0, max);
  const sp = c.lastIndexOf(" ");
  return (sp > max * 0.6 ? c.slice(0, sp) : c).replace(/[\s.,;\-–—]+$/, "");
}

/** « Bernard & Moreau 2017 », « Martin et al. 2019 », « Garcia s.d. ». */
export function authorYear(r: Pick<Reference, "auteurs" | "annee" | "titre" | "cle">): string {
  const c = r.auteurs.trim() ? citation({ ...r, cle: r.cle || "x" }) : "";
  const who = c ? c.replace(/\s*\([^)]*\)$/, "") : "";
  return [who, r.annee ?? "s.d."].filter(Boolean).join(" ");
}

export const MAX_NAME = 120;

/** « 001 - Bernard & Moreau 2017 - A unified model for the linear behaviour.pdf », at most 120 characters. */
export function pdfFileName(rank: number, total: number, r: Named): string {
  const num = String(rank).padStart(Math.max(3, String(total).length), "0");
  const head = safeName(`${num} - ${cut(authorYear(r), 50)}`, false);
  const room = MAX_NAME - head.length - " - ".length - ".pdf".length;
  const title = cut(safeName(plainTitle(r.titre) || r.cle || r.id), Math.max(10, room));
  return `${head}${title ? ` - ${title}` : ""}`.slice(0, MAX_NAME - 4).replace(/[. ]+$/, "") + ".pdf";
}

/** The references in the order of the archive: as given (the order of citation), or by first author. */
export function orderReferences<T extends Named>(refs: readonly T[], order: ArchiveOrder): T[] {
  if (order === "citation") return [...refs];
  const key = (r: T) => `${(r.auteurs.trim() ? authorYear(r) : "\uffff").toLocaleLowerCase("fr")} ${r.titre.toLocaleLowerCase("fr")}`;
  return [...refs].sort((a, b) => key(a).localeCompare(key(b), "fr", { numeric: true }));
}

export interface ArchivePlan<T extends Named> {
  /** Each reference with its PDF, its name in the archive. */
  files: { ref: T; name: string }[];
  /** References whose PDF is not on this device. */
  missing: T[];
  /** The number of each reference (by id), PDF or not. */
  rank: Map<string, number>;
}

/** Numbers follow the whole bibliography: a missing PDF leaves its number free (« 004 » absent). */
export function planArchive<T extends Named>(refs: readonly T[], order: ArchiveOrder, hasPdf: (r: T) => boolean): ArchivePlan<T> {
  const all = orderReferences(refs, order);
  const plan: ArchivePlan<T> = { files: [], missing: [], rank: new Map() };
  all.forEach((ref, i) => {
    plan.rank.set(ref.id, i + 1);
    if (hasPdf(ref)) plan.files.push({ ref, name: pdfFileName(i + 1, all.length, ref) });
    else plan.missing.push(ref);
  });
  return plan;
}

/** MANQUANTS.txt: the PDFs to find, with what helps finding them (DOI, link), then the works not in the library. */
export function missingText(
  title: string,
  date: string,
  missing: readonly (Pick<Reference, "auteurs" | "annee" | "titre" | "support" | "doi" | "url" | "cle"> & { numero?: number })[],
  notInLibrary: readonly CitedWork[] = [],
): string {
  const lines = [`PDF manquants — ${title}`, `Archive faite le ${date.split("-").reverse().join("/")} par le Carnet.`, ""];
  if (!missing.length && !notInLibrary.length) lines.push("Rien ne manque : tous les PDF sont dans l'archive.");
  if (missing.length) {
    lines.push(`Pas de PDF sur l'appareil qui a fait l'archive (${missing.length}) :`, "");
    for (const r of missing) {
      lines.push(`${r.numero ? `${String(r.numero).padStart(3, "0")}. ` : "- "}${bibliographyLine(r)}`);
      if (r.doi) lines.push(`     https://doi.org/${r.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}`);
      else if (r.url) lines.push(`     ${r.url}`);
    }
    lines.push("");
  }
  if (notInLibrary.length) {
    lines.push(`Cités dans le document mais pas dans la bibliothèque du Carnet (${notInLibrary.length}) :`, "");
    for (const w of notInLibrary) {
      lines.push(`- ${bibliographyLine({ ...w, titre: plainTitle(w.titre) || "(sans titre)" })}`);
      if (w.url && !w.doi) lines.push(`     ${w.url}`);
    }
    lines.push("");
  }
  return lines.join("\r\n");
}

/**
 * Builds the .zip one file at a time: each PDF is stored as is (already compressed, and a big
 * PDF is not copied once more to be compressed), text files are compressed. The archive comes
 * out in pieces, to make a Blob of without joining them into one more buffer.
 */
export class ArchiveBuilder {
  private zip: Zip;
  readonly chunks: Uint8Array[] = [];
  private done = false;
  private error: Error | null = null;
  private names = new Set<string>();

  constructor() {
    this.zip = new Zip((err, chunk, final) => {
      if (err) this.error = err;
      else {
        this.chunks.push(chunk);
        if (final) this.done = true;
      }
    });
  }

  /** A name not used yet in the archive (« x (2).pdf »). */
  private unique(name: string): string {
    let n = name;
    for (let i = 2; this.names.has(n.toLowerCase()); i++) n = name.replace(/(\.[^.]+)?$/, (ext) => ` (${i})${ext}`);
    this.names.add(n.toLowerCase());
    return n;
  }

  addPdf(name: string, bytes: Uint8Array, mtime?: number): string {
    const n = this.unique(name);
    const f = new ZipPassThrough(n);
    if (mtime && mtime >= Date.UTC(1980, 1, 1)) f.mtime = mtime;
    this.zip.add(f);
    f.push(bytes, true);
    this.check();
    return n;
  }

  addText(name: string, text: string): string {
    const n = this.unique(name);
    const f = new ZipDeflate(n, { level: 6 });
    this.zip.add(f);
    // A BOM: Notepad and Excel read the accents of a .txt as UTF-8.
    f.push(strToU8(/\.txt$/i.test(n) ? `\ufeff${text}` : text), true);
    this.check();
    return n;
  }

  finish(): Uint8Array[] {
    this.zip.end();
    this.check();
    if (!this.done) throw new Error("Archive incomplète.");
    return this.chunks;
  }

  private check() {
    if (this.error) throw this.error;
  }
}

/**
 * « PDF - These (demonstration) - 2026-12-12.zip »: without accents, as a browser may not keep
 * them in the name of a downloaded file (Chromium names it « download » then).
 */
export const archiveName = (title: string, date: string) => {
  const ascii = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "Oe")
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "Ae")
    .replace(/[^\x20-\x7e]/g, " ");
  return `${cut(safeName(`PDF - ${ascii}`), 90)} - ${date}.zip`;
};
