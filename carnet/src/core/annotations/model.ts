/**
 * Reading notes on a PDF: highlights, notes and boxed areas, one file per reference
 * (`bibliotheque/annotations/BIB-003.json`). The PDF itself never goes into the repository; the
 * notes do, so they are readable everywhere — the phone included — even without the PDF.
 *
 * Positions are fractions of the page (0 to 1), so they do not depend on the zoom or the device.
 */
import { stableJson } from "../store/files";

export const ANNOTATIONS_DIR = "bibliotheque/annotations";
export const annotationsPath = (ref: string) => `${ANNOTATIONS_DIR}/${ref}.json`;

/** The colours mean something, as on paper; their names can be changed in the settings. */
export const COLORS = [
  ["jaune", "À retenir", "#f5d547"],
  ["vert", "Méthode", "#7fd18b"],
  ["bleu", "Résultat", "#79b8f2"],
  ["rose", "Limite, critique", "#f29bb8"],
  ["violet", "À citer", "#b9a0f0"],
] as const;
export type Color = (typeof COLORS)[number][0];
export const colorOf = (c: string) => COLORS.find(([id]) => id === c) ?? COLORS[0];

/**
 * The names given to the colours (Réglages → Notes de lecture), in `bibliotheque/couleurs-notes.json`:
 * `{ "jaune": "Définition", … }`; a colour not named keeps its default name. The colour still goes to
 * the same field of the reading sheet.
 */
export const COLOR_NAMES_PATH = "bibliotheque/couleurs-notes.json";
export type ColorNames = Readonly<Partial<Record<Color, string>>>;

export function parseColorNames(text: string | null): ColorNames {
  const out: Partial<Record<Color, string>> = {};
  try {
    const o = text ? (JSON.parse(text) as unknown) : null;
    if (o && typeof o === "object" && !Array.isArray(o))
      for (const [c] of COLORS) {
        const v = (o as Record<string, unknown>)[c];
        if (typeof v === "string" && v.trim()) out[c] = v.trim().slice(0, 40);
      }
  } catch {
    // unreadable: default names
  }
  return out;
}

/** Only the names that differ from the defaults are written. */
export function colorNamesJson(names: ColorNames): string {
  const out: Record<string, string> = {};
  for (const [c, label] of COLORS) {
    const v = names[c]?.trim();
    if (v && v !== label) out[c] = v;
  }
  return stableJson(out);
}

export const colorLabel = (c: string, names?: ColorNames): string => names?.[c as Color] || colorOf(c)[1];

/** The colours with the names given to them. */
export const palette = (names?: ColorNames): readonly (readonly [Color, string, string])[] => COLORS.map(([c, label, hex]) => [c, names?.[c] || label, hex] as const);

export type Kind = "surlignage" | "note" | "zone";

/** [x, y, width, height] as fractions of the page. */
export type Box = [number, number, number, number];

export interface Annotation {
  id: string;
  kind: Kind;
  /** 1-based page number. */
  page: number;
  color: Color;
  /** The highlighted text (« surlignage »). */
  quote: string;
  /** What you think of it. */
  note: string;
  tags: string[];
  boxes: Box[];
  created: string;
  modified: string;
}

export interface AnnotationDoc {
  reference: string;
  /** pdf.js fingerprint of the PDF annotated, and its page count: to warn when another PDF is opened. */
  pdf: { fingerprint: string; pages: number } | null;
  annotations: Annotation[];
  /** Ids of the notes deleted, so that a merge with another device does not bring them back. */
  removed?: string[];
}

const txt = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const frac = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);

function readBox(v: unknown): Box | null {
  if (!Array.isArray(v) || v.length !== 4) return null;
  const n = v.map(frac);
  return n.every((x) => x !== null) ? (n as Box) : null;
}

function readAnnotation(v: unknown): Annotation | null {
  const o = obj(v);
  const id = txt(o.id);
  const page = typeof o.page === "number" && Number.isInteger(o.page) && o.page >= 1 ? o.page : null;
  if (!id || page === null) return null;
  const kind: Kind = o.type === "note" || o.type === "zone" ? o.type : "surlignage";
  return {
    id,
    kind,
    page,
    color: (COLORS.some(([c]) => c === o.couleur) ? o.couleur : "jaune") as Color,
    quote: txt(o.texte),
    note: txt(o.note),
    tags: Array.isArray(o.etiquettes) ? [...new Set(o.etiquettes.filter((t): t is string => typeof t === "string" && t.trim() !== "").map((t) => t.trim()))] : [],
    boxes: Array.isArray(o.zones) ? o.zones.map(readBox).filter((b): b is Box => b !== null) : [],
    created: txt(o.cree),
    modified: txt(o.modifie) || txt(o.cree),
  };
}

export function parseAnnotations(ref: string, text: string | null): AnnotationDoc {
  if (!text) return { reference: ref, pdf: null, annotations: [] };
  let b: Record<string, unknown>;
  try {
    b = obj(JSON.parse(text));
  } catch {
    return { reference: ref, pdf: null, annotations: [] };
  }
  const p = obj(b.pdf);
  return {
    reference: ref,
    pdf: txt(p.empreinte)
      ? {
          fingerprint: txt(p.empreinte),
          pages: typeof p.pages === "number" ? p.pages : 0,
        }
      : null,
    annotations: (Array.isArray(b.annotations) ? b.annotations : [])
      .map(readAnnotation)
      .filter((a): a is Annotation => a !== null)
      .sort(byPosition),
    ...(Array.isArray(b.supprimees) && b.supprimees.length ? { removed: b.supprimees.filter((x): x is string => typeof x === "string") } : {}),
  };
}

const round = (x: number) => Math.round(x * 10000) / 10000;

/** The file, in French field names like the rest of the old app's data. */
export function annotationsJson(doc: AnnotationDoc): string {
  return stableJson({
    reference: doc.reference,
    ...(doc.pdf ? { pdf: { empreinte: doc.pdf.fingerprint, pages: doc.pdf.pages } } : {}),
    annotations: [...doc.annotations].sort(byPosition).map((a) => ({
      id: a.id,
      type: a.kind,
      page: a.page,
      couleur: a.color,
      ...(a.quote ? { texte: a.quote } : {}),
      ...(a.note ? { note: a.note } : {}),
      ...(a.tags.length ? { etiquettes: a.tags } : {}),
      zones: a.boxes.map((b) => b.map(round)),
      cree: a.created,
      modifie: a.modified,
    })),
    ...(doc.removed?.length ? { supprimees: doc.removed } : {}),
  });
}

/** Reading order: page, then from top to bottom, then left to right. */
export function byPosition(a: Annotation, b: Annotation): number {
  const ya = a.boxes[0]?.[1] ?? 0;
  const yb = b.boxes[0]?.[1] ?? 0;
  return a.page - b.page || (Math.abs(ya - yb) > 0.005 ? ya - yb : (a.boxes[0]?.[0] ?? 0) - (b.boxes[0]?.[0] ?? 0)) || a.id.localeCompare(b.id);
}

/** A short random id (enough for the notes of one PDF). */
export function newId(random: () => number = Math.random): string {
  return Array.from({ length: 8 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(random() * 32)]).join("");
}

export function addAnnotation(doc: AnnotationDoc, a: Omit<Annotation, "id" | "created" | "modified">, now: string, id = newId()): AnnotationDoc {
  return {
    ...doc,
    annotations: [...doc.annotations, { ...a, id, created: now, modified: now }].sort(byPosition),
  };
}

export function updateAnnotation(doc: AnnotationDoc, id: string, patch: Partial<Pick<Annotation, "color" | "note" | "tags" | "quote" | "boxes">>, now: string): AnnotationDoc {
  return {
    ...doc,
    annotations: doc.annotations.map((a) => (a.id === id ? { ...a, ...patch, modified: now } : a)),
  };
}

/** Removed from the file (the previous version stays in the repository's history). */
export function removeAnnotation(doc: AnnotationDoc, id: string): AnnotationDoc {
  return { ...doc, annotations: doc.annotations.filter((a) => a.id !== id), removed: [...new Set([...(doc.removed ?? []), id])] };
}

/**
 * Two versions of the same reference's notes (two devices, offline): every note of both; for one
 * changed on both sides, the latest change wins; one deleted on either side stays deleted.
 */
export function mergeAnnotationDocs(a: AnnotationDoc, b: AnnotationDoc): AnnotationDoc {
  const byId = new Map(a.annotations.map((x) => [x.id, x]));
  for (const x of b.annotations) {
    const y = byId.get(x.id);
    if (!y || x.modified > y.modified) byId.set(x.id, x);
  }
  const removed = [...new Set([...(a.removed ?? []), ...(b.removed ?? [])])];
  return {
    reference: a.reference,
    pdf: a.pdf ?? b.pdf,
    annotations: [...byId.values()].filter((x) => !removed.includes(x.id)).sort(byPosition),
    ...(removed.length ? { removed } : {}),
  };
}

/**
 * Rectangles of a text selection (one per line fragment) merged into one box per line, in
 * fractions of the page. `rects` are in page pixels; `w` and `h` the page size in the same pixels.
 */
export function selectionBoxes(rects: readonly { x: number; y: number; width: number; height: number }[], w: number, h: number): Box[] {
  const lines: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const r of [...rects].filter((r) => r.width > 0.5 && r.height > 0.5).sort((p, q) => p.y - q.y || p.x - q.x)) {
    const mid = r.y + r.height / 2;
    const line = lines.find((l) => mid >= l.y0 && mid <= l.y1);
    if (line) {
      line.x0 = Math.min(line.x0, r.x);
      line.x1 = Math.max(line.x1, r.x + r.width);
      line.y0 = Math.min(line.y0, r.y);
      line.y1 = Math.max(line.y1, r.y + r.height);
    } else lines.push({ x0: r.x, x1: r.x + r.width, y0: r.y, y1: r.y + r.height });
  }
  return lines.map((l) => [round(l.x0 / w), round(l.y0 / h), round((l.x1 - l.x0) / w), round((l.y1 - l.y0) / h)] as Box);
}

/** The text of a selection, cleaned: line breaks and hyphenation of the PDF removed. */
export function cleanQuote(s: string): string {
  return s
    .replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** Merge on sync of a notes file changed on two devices (see `WorkspaceOptions.merge`). */
export function mergeAnnotationFiles(path: string, ours: string, theirs: string): string | null {
  const m = /^bibliotheque\/annotations\/(BIB-\d+)\.json$/.exec(path);
  if (!m) return null;
  const merged = annotationsJson(mergeAnnotationDocs(parseAnnotations(m[1]!, ours), parseAnnotations(m[1]!, theirs)));
  return merged;
}
