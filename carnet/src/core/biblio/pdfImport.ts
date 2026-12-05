/**
 * Import of a folder of PDFs (Lectures → Importer des PDF): each PDF found on the PC is linked to
 * its reference — by the file name the library already gives, its DOI, its key or its title — or
 * offered as a new reference, its fields read in the PDF itself (document properties, XMP, first
 * page). Crossref, on demand only, completes what the PDF does not say. Nothing here reads a file:
 * the browser part hands over what pdf.js found (`PdfFacts`).
 *
 * Where a PDF is: `fichierPdf` keeps the old app's form — a name in `bibliotheque/pdf/` of the
 * « espace » folder, or a path in that folder — and, for a folder outside it, `pdf:chemin/x.pdf`,
 * the PC's « pdf » folder (Réglages → Fichiers sur ce PC).
 */
import { makeKey, nextReferenceId, patchReference, referencePath, type Reference } from "../library";
import { stableJson } from "../store/files";
import { normalize } from "../text";
import { authorName, bareDoi, doiKey, personName, type ImportedReference } from "./zotero";

// ---- Where the PDF is ---------------------------------------------------------------------------

export const PDF_ROOT = "pdf";

/** The places to look for a reference's PDF, in order: `{ root, path }` in a folder of the PC. */
export function pdfPlaces(fichierPdf: string): { root: string; path: string }[] {
  const f = fichierPdf.trim().replace(/\\/g, "/");
  if (!f) return [];
  // « pdf:Articles/x.pdf » (a root, as the old app's sources); « C:/… » is not one.
  const m = /^([a-z][\w-]+):(.+)$/i.exec(f);
  if (m) return [{ root: m[1]!.toLowerCase(), path: m[2]!.replace(/^\/+/, "") }];
  return [`bibliotheque/pdf/${f}`, `pdf/${f}`, f].map((path) => ({ root: "espace", path }));
}

/**
 * What to write in `fichierPdf` for a file found at `path` of the folder scanned: `inEspace`, the
 * place of that folder in « espace » (« » for espace itself), or null when it is outside.
 */
export function pdfField(path: string, inEspace: string | null): string {
  if (inEspace === null) return `${PDF_ROOT}:${path}`;
  const full = [inEspace, path].filter(Boolean).join("/");
  return full.startsWith("bibliotheque/pdf/") ? full.slice("bibliotheque/pdf/".length) : full;
}

const base = (p: string) => p.slice(p.replace(/\\/g, "/").lastIndexOf("/") + 1);

/** The file name alone, for the buttons (« Olard2003.pdf »). */
export const pdfName = (fichierPdf: string) => base(fichierPdf.replace(/^[a-z][\w-]+:/i, ""));

/** Why the PDF did not open, in words. */
export function pdfMissing(fichierPdf: string, why: "pas-de-dossier" | "refuse" | null): string {
  const root = pdfPlaces(fichierPdf)[0]?.root ?? "espace";
  if (why === "pas-de-dossier") return `Choisis d'abord le dossier « ${root} » sur ce PC (Réglages → Fichiers sur ce PC).`;
  if (why === "refuse") return "Accès au dossier refusé.";
  const where = root === "espace" ? "dans le dossier « espace » (ni dans bibliotheque/pdf)" : `dans le dossier « ${root} »`;
  return `« ${pdfName(fichierPdf)} » n'est pas ${where}. Lectures → Importer des PDF le retrouve où qu'il soit.`;
}

// ---- What the PDF says --------------------------------------------------------------------------

export interface PdfLine {
  text: string;
  /** Font size, in points. */
  size: number;
}

/** What pdf.js found in a PDF (see platform/pdfScan). */
export interface PdfFacts {
  /** Path in the folder scanned. */
  path: string;
  /** Document properties (Title, Author, Subject, Keywords, CreationDate…). */
  info: Record<string, unknown>;
  /** XMP metadata: « dc:title », « dc:creator », « prism:doi »… */
  xmp: Record<string, unknown>;
  /** Lines of the first page, top to bottom. */
  lines: PdfLine[];
  /** Text of the first two pages (the DOI is often in the footer). */
  text: string;
}

/** Where each field was found: shown so that what is uncertain gets checked. */
export type Origin = "pdf" | "texte" | "nom" | "crossref";

export interface FoundReference extends ImportedReference {
  origine: Partial<Record<"titre" | "auteurs" | "annee" | "doi", Origin>>;
}

const DOI = /\b(10\.\d{4,9}\/[^\s"<>]+)/i;

/** The first DOI of a text, without the punctuation that follows it. */
export function findDoi(text: string): string {
  const m = DOI.exec(text.replace(/\u00ad/g, ""));
  if (!m) return "";
  let d = m[1]!.replace(/[.,;:]+$/, "");
  // A closing bracket that was not opened in the DOI belongs to the sentence.
  while (/[)\]]$/.test(d) && (d.match(/[([]/g)?.length ?? 0) < (d.match(/[)\]]/g)?.length ?? 0)) d = d.slice(0, -1);
  return d;
}

const str = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.filter((x) => typeof x === "string").join("; ") : "").replace(/\s+/g, " ").trim();

/** A title worth keeping from the document properties (not « Microsoft Word - x.docx », « untitled »…). */
export function plausibleTitle(t: string): boolean {
  const s = t.trim();
  if (s.length < 12 || s.split(/\s+/).length < 3) return false;
  if (/\.(docx?|pdf|tex|dvi|indd|qxd|rtf)\b/i.test(s)) return false;
  if (/^(microsoft (word|powerpoint)|untitled|sans titre|titre|title|article|paper|document|pii|doi|s\d{4}-)/i.test(s)) return false;
  if (/^[\d\s\-_.:/()]+$/.test(s) || /^[A-Z0-9_-]+$/.test(s)) return false;
  return true;
}

/** Authors from the document properties, when they look like people (not « admin », « Elsevier »). */
function plausibleAuthors(a: string): boolean {
  const s = a.trim();
  if (s.length < 4 || /@|\b(admin|user|utilisateur|elsevier|springer|wiley|taylor|ieee|asce|editor|journal|press|ltd|inc|copyright|cnki|tex|www)\b/i.test(s)) return false;
  return /[A-ZÀ-Ý][a-zà-ÿ]/.test(s);
}

/** « Cédric Bernard and Luc Moreau », « Bernard, C.; Moreau, L. », « C. Bernard, L. Moreau » → « Bernard, C.; Moreau, L. ». */
export function authorsList(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (!t) return "";
  let parts: string[];
  if (t.includes(";")) parts = t.split(";");
  // « Bernard, C., Moreau, L. »: a comma between a name and initials.
  else if (/^[^,]+, (\p{Lu}\.[\s-]?)+(,|$)/u.test(t) && !/ and | et | & /.test(t)) parts = t.split(/,(?=\s*\p{Lu}[\p{Ll}'’-])/u).map((x) => x.replace(/,\s*$/, ""));
  else parts = t.split(/\s*,\s*|\s+(?:and|et|&)\s+/i);
  return parts
    .map((p) => p.replace(/[*†‡§¶⁎∗]|\b[a-z]\b(?=[,\s]|$)|\d+/g, " ").trim())
    .filter((p) => p.length > 1)
    .map(personName)
    .filter(Boolean)
    .join("; ");
}

const JUNK =
  /journal|elsevier|sciencedirect|springer|wiley|taylor & francis|contents lists|available online|homepage|www\.|https?:|doi|issn|isbn|vol\.|volume|©|copyright|received|accepted|downloaded|article in press|creative commons|licen[cs]e|all rights|proceedings|conference|congress|symposium|university|université|universidad|laborato|department|institute|institut|preprint|manuscript|abstract|résumé|keywords|mots[- ]clés|page \d|^\d+$/i;
const KIND = /^(research|original|review|technical|short|full)\s+(article|paper|note|communication)s?$/i;

/** The title printed on the first page: the largest line (and those next to it in the same size). */
export function titleFromLines(lines: readonly PdfLine[]): string {
  const head = lines.slice(0, 60);
  const ok = (l: PdfLine) => l.text.trim().length >= 4 && !JUNK.test(l.text) && !KIND.test(l.text.trim()) && /\p{L}{3}/u.test(l.text);
  let best = -1;
  for (let i = 0; i < head.length; i++) if (ok(head[i]!) && head[i]!.text.trim().length >= 10 && (best < 0 || head[i]!.size > head[best]!.size + 0.3)) best = i;
  if (best < 0) return "";
  const size = head[best]!.size;
  const same = (l: PdfLine | undefined) => !!l && Math.abs(l.size - size) < 0.6 && ok(l);
  let a = best;
  let b = best;
  while (same(head[a - 1]) && best - a < 3) a--;
  while (same(head[b + 1]) && b - best < 3) b++;
  return head
    .slice(a, b + 1)
    .map((l) => l.text.trim())
    .join(" ")
    .replace(/\s*[*†‡⁎∗]+$/, "")
    .replace(/(\p{L})- (\p{Ll})/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** The authors printed under the title: the next lines made of names only. */
export function authorsFromLines(lines: readonly PdfLine[], title: string): string {
  if (!title) return "";
  const t = normalize(title);
  const i = lines.findIndex((l) => l.text.trim().length > 3 && t.includes(normalize(l.text).slice(0, 40)));
  if (i < 0) return "";
  let j = i;
  while (j + 1 < lines.length && t.includes(normalize(lines[j + 1]!.text).slice(0, 40)) && lines[j + 1]!.text.trim().length > 3) j++;
  const names: string[] = [];
  for (const l of lines.slice(j + 1, j + 4)) {
    const s = l.text.trim();
    if (!s) continue;
    if (JUNK.test(s) || /\d{3,}|@|:/.test(s)) break;
    const clean = s
      .replace(/[*†‡§¶⁎∗]/g, "")
      .replace(/(^|[\s,])[a-z](?=[,\s]|$)/g, "$1")
      .replace(/(?<=\p{L})\d+(,\d+)*/gu, "");
    const words = clean.split(/[\s,]+/).filter(Boolean);
    // Names: words with a capital, a few connectors.
    if (!words.length || words.some((w) => !/^(\p{Lu}[\p{L}'’.-]*|and|et|&|de|di|da|van|von|der|du|le|la)$/u.test(w))) break;
    names.push(clean);
  }
  const a = authorsList(names.join(", "));
  return a.split(";").length && a.length > 3 ? a : "";
}

/**
 * The year of publication: the one printed with © or « Published », then « Accepted » or « Received », else the most frequent
 * plausible year of the first page; null when nothing is said.
 */
export function yearFromText(text: string, now = new Date().getFullYear()): number | null {
  const ok = (y: number) => y >= 1900 && y <= now + 1;
  for (const re of [/(?:©|\(c\)|copyright|published(?: online)?|publié)[^\n]{0,40}?\b(19\d\d|20\d\d)\b/i, /(?:accepted|received|reçu|accepté)[^\n]{0,40}?\b(19\d\d|20\d\d)\b/i]) {
    const m = re.exec(text);
    if (m && ok(Number(m[1]))) return Number(m[1]);
  }
  const seen = new Map<number, number>();
  for (const x of text.slice(0, 4000).matchAll(/\b(19[5-9]\d|20\d\d)\b/g)) if (ok(Number(x[1]))) seen.set(Number(x[1]), (seen.get(Number(x[1])) ?? 0) + 1);
  const top = [...seen].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  return top && top[1] >= 2 ? top[0] : null;
}

/** What a file name says: « Olard et al. - 2003 - Title.pdf » (Zotero), « BIB-020_Olard2003.pdf », « Olard_2003_title.pdf ». */
export function fromFileName(path: string): { auteurs: string; annee: number | null; titre: string } {
  const n = base(path)
    .replace(/\.pdf$/i, "")
    .replace(/^BIB-\d{3,}[_\s-]*/i, "");
  const zotero = /^(.+?)\s+-\s+((?:19|20)\d\d)\s+-\s+(.+)$/.exec(n);
  if (zotero)
    return {
      auteurs: zotero[1]!
        .replace(/\s+et al\.?$/i, "")
        .replace(/\s+(et|and|&)\s+/g, "; ")
        .split(";")
        .map((a) => a.trim())
        .filter(Boolean)
        .join("; "),
      annee: Number(zotero[2]),
      titre: zotero[3]!.trim(),
    };
  const key = /^(\p{Lu}[\p{L}'’-]+)[_\s-]*((?:19|20)\d\d)[a-z]?(?:[_\s-]+(.*))?$/u.exec(n);
  if (key) return { auteurs: key[1]!, annee: Number(key[2]), titre: (key[3] ?? "").replace(/[_]+/g, " ").trim() };
  return { auteurs: "", annee: null, titre: "" };
}

const DATE = /^D?:?((?:19|20)\d\d)/;

/** A reference from what the PDF says, each field with where it came from. */
export function metaFromPdf(f: PdfFacts, now = new Date().getFullYear()): FoundReference {
  const r: FoundReference = { cle: "", titre: "", auteurs: "", annee: null, typeRis: "JOUR", support: "", volume: "", numero: "", pages: "", editeur: "", doi: "", url: "", origine: {} };
  const named = fromFileName(f.path);
  // DOI: XMP, properties, then the text of the first pages.
  const doi = bareDoi(str(f.xmp["prism:doi"]) || findDoi(str(f.xmp["dc:identifier"])) || str(f.info.doi) || findDoi(str(f.info.Subject)) || findDoi(str(f.info.Keywords)));
  if (doi) [r.doi, r.origine.doi] = [doi, "pdf"];
  else if (findDoi(f.text)) [r.doi, r.origine.doi] = [findDoi(f.text), "texte"];
  // Title: properties when they are a real title, else the first page, else the file name.
  const props = [str(f.xmp["dc:title"]), str(f.info.Title)].find(plausibleTitle);
  const printed = titleFromLines(f.lines);
  if (props) [r.titre, r.origine.titre] = [props, "pdf"];
  else if (printed) [r.titre, r.origine.titre] = [printed, "texte"];
  else if (named.titre) [r.titre, r.origine.titre] = [named.titre, "nom"];
  // Authors.
  const by = [str(f.xmp["dc:creator"]), str(f.info.Author)].find(plausibleAuthors);
  const byText = authorsFromLines(f.lines, printed);
  if (by) [r.auteurs, r.origine.auteurs] = [authorsList(by), "pdf"];
  else if (byText) [r.auteurs, r.origine.auteurs] = [byText, "texte"];
  else if (named.auteurs) [r.auteurs, r.origine.auteurs] = [named.auteurs, "nom"];
  // Year: printed, then the file name, then the date the PDF was made.
  const printedYear = yearFromText(f.text, now);
  const made = DATE.exec(str(f.info.CreationDate)) ?? DATE.exec(str(f.xmp["xmp:createdate"]));
  if (printedYear) [r.annee, r.origine.annee] = [printedYear, "texte"];
  else if (named.annee) [r.annee, r.origine.annee] = [named.annee, "nom"];
  else if (made) [r.annee, r.origine.annee] = [Number(made[1]), "pdf"];
  return r;
}

// ---- Which reference ----------------------------------------------------------------------------

/** Words of a title, for comparing two titles (a final s dropped). */
const words = (t: string) =>
  new Set(
    normalize(t)
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 2)
      // « temperatures » and « temperature » are the same word.
      .map((w) => (w.length > 4 ? w.replace(/s$/, "") : w)),
  );

/** 0 to 1: how alike two titles are (Dice on their words). */
export function titleLikeness(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (x.size < 2 || y.size < 2) return 0;
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  return (2 * common) / (x.size + y.size);
}

export type Match =
  | { kind: "relie"; id: string }
  | { kind: "relier"; id: string; reason: "nom" | "DOI" | "clé" | "titre"; /** The reference has another PDF already. */ remplace: string }
  | { kind: "nouvelle" }
  | { kind: "doublon"; of: string };

export interface ScannedPdf {
  path: string;
  /** Value for `fichierPdf` (see `pdfField`). */
  field: string;
  meta: FoundReference | null;
}

type Ref = Pick<Reference, "id" | "cle" | "titre" | "auteurs" | "doi" | "fichierPdf">;

/**
 * Each PDF of the folder with its reference. In order: the file a reference already names (its
 * path, or the same file name); a reference whose number or key is in the file name; the same DOI;
 * a title alike (0.85). A reference gets one PDF only: the other copies are « doublon ».
 */
export function matchPdfs(pdfs: readonly ScannedPdf[], refs: readonly Ref[]): Match[] {
  const out: (Match | null)[] = pdfs.map(() => null);
  const taken = new Map<string, string>(); // ref id → path
  const take = (i: number, id: string, m: Match) => {
    const had = taken.get(id);
    if (had) out[i] = { kind: "doublon", of: had };
    else {
      taken.set(id, pdfs[i]!.path);
      out[i] = m;
    }
  };
  const field = (r: Ref) => r.fichierPdf.trim().replace(/\\/g, "/");
  // 1. Already where the reference says.
  pdfs.forEach((p, i) => {
    const r = refs.find((x) => field(x) && field(x).toLowerCase() === p.field.toLowerCase());
    if (r) take(i, r.id, { kind: "relie", id: r.id });
  });
  // 2. The same file name elsewhere: the reference's link is mended.
  pdfs.forEach((p, i) => {
    if (out[i]) return;
    const r = refs.find((x) => field(x) && !taken.has(x.id) && base(field(x)).toLowerCase() === base(p.path).toLowerCase());
    if (r) take(i, r.id, { kind: "relier", id: r.id, reason: "nom", remplace: r.fichierPdf });
  });
  const free = (r: Ref) => !taken.has(r.id);
  const byDoi = new Map(refs.filter((r) => doiKey(r.doi)).map((r) => [doiKey(r.doi), r]));
  pdfs.forEach((p, i) => {
    if (out[i]) return;
    const name = base(p.path).replace(/\.pdf$/i, "");
    // 3. « BIB-020_… » or the key (« Olard2003 ») in the file name.
    const num = /\bBIB-(\d{3,})/i.exec(name);
    const byNum = num ? refs.find((r) => r.id.toUpperCase() === `BIB-${num[1]}`) : undefined;
    const byKey = refs.find((r) => r.cle.length >= 5 && new RegExp(`(^|[^\\p{L}])${r.cle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\d])`, "iu").test(name));
    // 4. DOI, 5. title.
    const d = p.meta ? doiKey(p.meta.doi) : "";
    const byD = d ? byDoi.get(d) : undefined;
    let byT: Ref | undefined;
    if (p.meta?.titre) {
      let best = 0.85;
      for (const r of refs) {
        const s = titleLikeness(p.meta.titre, r.titre);
        if (s >= best) [best, byT] = [s, r];
      }
    }
    const hit: [Ref | undefined, "clé" | "DOI" | "titre"][] = [
      [byNum, "clé"],
      [byKey, "clé"],
      [byD, "DOI"],
      [byT, "titre"],
    ];
    const found = hit.find(([r]) => r);
    if (!found) return;
    const r = found[0]!;
    if (!free(r)) out[i] = { kind: "doublon", of: taken.get(r.id)! };
    else take(i, r.id, { kind: "relier", id: r.id, reason: found[1], remplace: r.fichierPdf });
  });
  // 6. New ones: twice the same DOI or title in the folder is one reference.
  const seen = new Map<string, string>();
  pdfs.forEach((p, i) => {
    if (out[i]) return;
    const keys = [p.meta && doiKey(p.meta.doi), p.meta?.titre && p.meta.titre.length > 20 ? [...words(p.meta.titre)].sort().join(" ") : ""].filter((k): k is string => !!k);
    const twin = keys.map((k) => seen.get(k)).find(Boolean);
    if (twin) out[i] = { kind: "doublon", of: twin };
    else {
      keys.forEach((k) => seen.set(k, p.path));
      out[i] = { kind: "nouvelle" };
    }
  });
  return out as Match[];
}

// ---- Crossref -----------------------------------------------------------------------------------

export const CROSSREF = "https://api.crossref.org";
const FIELDS = "DOI,title,author,issued,published-print,published-online,container-title,volume,issue,page,publisher,type";

export const crossrefWorkUrl = (doi: string) => `${CROSSREF}/works/${encodeURIComponent(doiKey(doi))}`;
export function crossrefSearchUrl(r: Pick<ImportedReference, "titre" | "auteurs" | "annee">): string {
  const q = [r.titre, r.auteurs.split(/[;,]/)[0] ?? "", r.annee ?? ""].join(" ").replace(/\s+/g, " ").trim();
  return `${CROSSREF}/works?rows=3&select=${FIELDS}&query.bibliographic=${encodeURIComponent(q)}`;
}

const TYPES: Record<string, string> = {
  "journal-article": "JOUR",
  "proceedings-article": "CONF",
  "book-chapter": "CHAP",
  book: "BOOK",
  monograph: "BOOK",
  "edited-book": "BOOK",
  dissertation: "THES",
  report: "RPRT",
  standard: "STAND",
  "posted-content": "GEN",
};

/** One Crossref « work » → the old app's fields (null if it has no title). */
export function fromCrossref(work: unknown): ImportedReference | null {
  if (typeof work !== "object" || work === null) return null;
  const o = work as Record<string, unknown>;
  const first = (v: unknown) => str(Array.isArray(v) ? v[0] : v);
  const titre = first(o.title).replace(/<[^>]+>/g, "");
  if (!titre) return null;
  const date = (k: string) => (o[k] as { "date-parts"?: unknown[][] } | undefined)?.["date-parts"]?.[0]?.[0];
  const y = [date("published-print"), date("issued"), date("published-online")].find((x) => typeof x === "number") as number | undefined;
  const auteurs = (Array.isArray(o.author) ? o.author : [])
    .map((p) => {
      const a = (typeof p === "object" && p !== null ? p : {}) as Record<string, unknown>;
      return str(a.name) || authorName(str(a.family), str(a.given));
    })
    .filter(Boolean)
    .join("; ");
  return {
    cle: "",
    titre,
    auteurs,
    annee: y ?? null,
    typeRis: TYPES[str(o.type)] ?? "GEN",
    support: first(o["container-title"]),
    volume: str(o.volume),
    numero: str(o.issue),
    pages: str(o.page).replace(/\s*[-–]+\s*/, "-"),
    editeur: str(o.publisher),
    doi: bareDoi(str(o.DOI)),
    url: "",
  };
}

/** The answer of `/works/{doi}` or of a search: the work that fits (a search needs a title alike, 0.85). */
export function crossrefAnswer(json: unknown, wanted: Pick<ImportedReference, "titre">): ImportedReference | null {
  const msg = (json as { message?: unknown } | null)?.message;
  if (!msg || typeof msg !== "object") return null;
  const items = (msg as { items?: unknown }).items;
  if (!Array.isArray(items)) return fromCrossref(msg);
  let best: ImportedReference | null = null;
  let score = 0.85;
  for (const it of items) {
    const r = fromCrossref(it);
    const s = r ? titleLikeness(r.titre, wanted.titre) : 0;
    if (r && s >= score) [best, score] = [r, s];
  }
  return best;
}

/** Crossref's fields over what the PDF said (a field Crossref leaves empty keeps the PDF's). */
export function withCrossref(found: FoundReference, c: ImportedReference): FoundReference {
  const out = { ...found, origine: { ...found.origine } };
  for (const k of Object.keys(c) as (keyof ImportedReference)[]) {
    const v = c[k];
    if (k === "cle" || v === "" || v === null) continue;
    (out as Record<string, unknown>)[k] = v;
    if (k === "titre" || k === "auteurs" || k === "annee" || k === "doi") out.origine[k] = "crossref";
  }
  return out;
}

// ---- Writing --------------------------------------------------------------------------------------

/** Files of the new references (old app's format), with their PDF. */
export function pdfReferenceFiles(
  add: readonly { ref: ImportedReference; fichierPdf: string }[],
  library: readonly { id: string; cle: string }[],
  options: { priorite: string; statut: string },
): { path: string; content: string; id: string }[] {
  const ids = library.map((r) => r.id);
  const keys = new Set(library.map((r) => r.cle.toLowerCase()));
  return add.map(({ ref: r, fichierPdf }) => {
    const id = nextReferenceId(ids);
    ids.push(id);
    const cle = makeKey(r.auteurs, r.annee, (k) => keys.has(k.toLowerCase()));
    keys.add(cle.toLowerCase());
    const raw: Record<string, unknown> = {
      id,
      cle,
      titre: r.titre || base(fichierPdf).replace(/\.pdf$/i, ""),
      auteurs: r.auteurs,
      annee: r.annee,
      typeRis: r.typeRis,
      support: r.support,
      volume: r.volume,
      numero: r.numero,
      pages: r.pages,
      editeur: r.editeur,
      doi: r.doi,
      url: r.url,
      fichierPdf,
      priorite: options.priorite,
      statut: options.statut,
    };
    for (const [k, v] of Object.entries(raw)) if (v === "" || v === null) delete raw[k];
    return { id, path: referencePath(id), content: stableJson(raw) };
  });
}

/** One PDF of the folder in the import page. */
export interface ImportRow {
  path: string;
  field: string;
  meta: FoundReference | null;
  match: Match;
  checked: boolean;
  /** Why the PDF could not be read. */
  error?: string;
  crossref?: "ok" | "rien" | "erreur";
}

/** Ticked at first: every new reference, and a link that replaces nothing (or the same file name in another folder). */
export const checkedAtFirst = (m: Match) => (m.kind === "relier" && (!m.remplace || m.reason === "nom")) || m.kind === "nouvelle";

/**
 * What the import writes, in one go: the references linked get their `fichierPdf` (and the DOI
 * found, if they had none); the new ones are created after the last number.
 */
export function importWrites(
  rows: readonly ImportRow[],
  refs: readonly Pick<Reference, "id" | "cle" | "doi">[],
  read: (path: string) => string | null,
  options: { priorite: string; statut: string },
): { writes: { path: string; content: string }[]; linked: number; added: string[] } {
  const writes: { path: string; content: string }[] = [];
  let linked = 0;
  for (const r of rows) {
    if (!r.checked || r.match.kind !== "relier") continue;
    const { id } = r.match;
    const ref = refs.find((x) => x.id === id);
    const doi = !ref?.doi && r.meta?.doi ? r.meta.doi : undefined;
    writes.push({ path: referencePath(id), content: patchReference(id, read(referencePath(id)), { fichierPdf: r.field, ...(doi ? { doi } : {}) }) });
    linked++;
  }
  const files = pdfReferenceFiles(
    rows.filter((r) => r.checked && r.match.kind === "nouvelle").map((r) => ({ ref: r.meta ?? metaFromPdf({ path: r.path, info: {}, xmp: {}, lines: [], text: "" }), fichierPdf: r.field })),
    refs,
    options,
  );
  writes.push(...files.map(({ path, content }) => ({ path, content })));
  return { writes, linked, added: files.map((f) => f.id) };
}
