/**
 * The passages not found in the text of their PDF (`checkAnchors`), all in one list: why each one
 * is not found, the best guess, and what fixes it — placed on the words found near (« C'est ici »),
 * placed by hand, left as it is. What the check found is kept on the device that checked (the PDF
 * is on that device only), never in the repository: one record per reference, for the PDF checked.
 */
import { noteKey } from "./plan";
import { byPosition, cleanQuote, type Annotation, type AnnotationDoc, type Box } from "./model";
import { ANCHOR_VERSION, matchKey, type Unfound, type UnfoundReason } from "./anchors";

/** A short fingerprint of a text (FNV-1a). */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
/** The quote as checked: another quote (edited, replaced by the PDF's words) is another check. */
export const quoteHash = (quote: string): string => hash(matchKey(quote));
/** Its place: moved since (by hand, by another device), it is not the one found missing. */
export const boxesHash = (a: Pick<Annotation, "page" | "boxes">): string => hash(`${a.page}:${a.boxes.map((b) => b.map((x) => x.toFixed(3)).join(",")).join(";")}`);

export interface StoredUnfound {
  /** `quoteHash` and `boxesHash` of the note when it was checked. */
  q: string;
  b: string;
  reason: UnfoundReason;
}
/** What the check of a reference's PDF found missing, on this device. */
export interface UnfoundRecord {
  /** pdf.js fingerprint of the PDF checked, version of the check, when. */
  fp: string;
  v: number;
  at: string;
  items: Record<string, StoredUnfound>;
}
export type UnfoundRecords = Record<string, UnfoundRecord>;
/** Passages left as they are on purpose (« Laisser tel quel »), by reference: id → `quoteHash`. */
export type LeftAsIs = Record<string, Record<string, string>>;

export function unfoundRecord(unfound: readonly Unfound[], doc: AnnotationDoc, fp: string, at: string, version = ANCHOR_VERSION): UnfoundRecord {
  const byId = new Map(doc.annotations.map((a) => [a.id, a]));
  const items: Record<string, StoredUnfound> = {};
  for (const u of unfound) {
    const a = byId.get(u.id);
    if (a) items[u.id] = { q: quoteHash(a.quote), b: boxesHash(a), reason: u.reason };
  }
  return { fp, v: version, at, items };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Read back (anything unreadable is dropped). */
export function parseUnfound(text: string | null): { records: UnfoundRecords; left: LeftAsIs } {
  try {
    const o = text ? (JSON.parse(text) as unknown) : null;
    if (!isObj(o)) return { records: {}, left: {} };
    const records: UnfoundRecords = {};
    for (const [ref, r] of Object.entries(isObj(o.records) ? o.records : {}))
      if (isObj(r) && typeof r.fp === "string" && typeof r.v === "number" && isObj(r.items)) {
        const items: Record<string, StoredUnfound> = {};
        for (const [id, x] of Object.entries(r.items)) if (isObj(x) && typeof x.q === "string" && typeof x.b === "string" && isObj(x.reason) && typeof x.reason.kind === "string") items[id] = x as unknown as StoredUnfound;
        records[ref] = { fp: r.fp, v: r.v, at: typeof r.at === "string" ? r.at : "", items };
      }
    const left: LeftAsIs = {};
    for (const [ref, ids] of Object.entries(isObj(o.left) ? o.left : {})) if (isObj(ids)) left[ref] = Object.fromEntries(Object.entries(ids).filter((e): e is [string, string] => typeof e[1] === "string"));
    return { records, left };
  } catch {
    return { records: {}, left: {} };
  }
}

export const unfoundJson = (records: UnfoundRecords, left: LeftAsIs): string => JSON.stringify({ records, left });

export interface UnfoundNote {
  refId: string;
  id: string;
  /** `noteKey`: `BIB-001/<id>`. */
  key: string;
  reason: UnfoundReason;
}

/**
 * The passages still not found: in the last check of their PDF on this device (this version of the
 * check), unchanged since (same quote, same place) and not left as they are on purpose.
 */
export function unfoundNotes(notes: readonly { refId: string; a: Annotation }[], records: UnfoundRecords, left: LeftAsIs): Map<string, UnfoundNote> {
  const out = new Map<string, UnfoundNote>();
  for (const { refId, a } of notes) {
    const r = records[refId];
    const s = r && r.v === ANCHOR_VERSION ? r.items[a.id] : undefined;
    if (!s || s.q !== quoteHash(a.quote) || s.b !== boxesHash(a) || left[refId]?.[a.id] === s.q) continue;
    const key = noteKey(refId, a.id);
    out.set(key, { refId, id: a.id, key, reason: s.reason });
  }
  return out;
}

/** « 9 passages introuvables » */
export const unfoundLabel = (n: number): string => `${n} passage${n > 1 ? "s" : ""} introuvable${n > 1 ? "s" : ""}`;

/**
 * A few words of the quote to look for with the reader's search (Ctrl+F, which takes the words as
 * they are written): three words side by side, long ones, without punctuation or figures between
 * them (an OCR misreads figures, a quote changes its punctuation).
 */
export function distinctivePart(quote: string): string {
  const pieces = quote.split(/\[[^\]]*\]|\(\s*(?:…|\.{3})\s*\)|…|\.{3,}|[,;:.!?«»"“”()]/);
  let best = "";
  let bestScore = -1;
  for (const piece of pieces) {
    const words = piece.split(/\s+/).filter((w) => w && !/\d/.test(w));
    for (let i = 0; i < words.length; i++) {
      const run = words.slice(i, i + 3);
      const score = run.reduce((s, w) => s + matchKey(w).length, 0) + (run.length === 3 ? 4 : 0);
      if (score > bestScore) [best, bestScore] = [run.join(" "), score];
    }
  }
  return best || quote.trim().split(/\s+/).slice(0, 3).join(" ");
}

/**
 * A note put at a new place (the words found near it, or a passage selected by hand): its page and
 * its boxes; `quote`: the words of the PDF there, to take as its quote (null: kept as it was).
 */
export function reanchor(doc: AnnotationDoc, id: string, place: { page: number; boxes: Box[] }, quote: string | null, now: string): AnnotationDoc {
  return {
    ...doc,
    annotations: doc.annotations.map((a) => (a.id === id ? { ...a, page: place.page, boxes: place.boxes, ...(quote !== null && cleanQuote(quote) ? { quote: cleanQuote(quote) } : {}), modified: now } : a)).sort(byPosition),
  };
}
