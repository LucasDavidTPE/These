/**
 * Notes already in a PDF — highlights, underlines, sticky notes, boxes made in Acrobat, Edge,
 * Zotero, Okular, Preview… — turned into notes of the Carnet. Read with pdf.js, passed here as
 * structural types (testable without a browser). Importing twice adds nothing: each note gets an
 * id made from its place in the PDF.
 */
import { texteSous, type AnnotationBrute, type ContenuTexte } from "../word/lirePdf";
import { dateIsoPdf } from "../word/retours";
import { cleanQuote, type Annotation, type AnnotationDoc, type Box, type Color, type Kind, byPosition } from "./model";

export interface RawAnnotation extends AnnotationBrute {
  color?: ArrayLike<number> | null;
}
export interface ImportPage {
  /** [x0, y0, x1, y1] of the page in PDF units (y upwards). */
  view: number[];
  getAnnotations(): Promise<RawAnnotation[]>;
  getTextContent(): Promise<ContenuTexte>;
}
export interface ImportDocument {
  numPages: number;
  getPage(n: number): Promise<ImportPage>;
}

const MARKUP = ["Highlight", "Underline", "Squiggly", "StrikeOut"];
const PINS = ["Text", "FreeText"];
const AREAS = ["Square", "Circle", "Polygon", "Ink"];

/** RGB of our five colours, to find the nearest. */
const RGB: [Color, number, number, number][] = [
  ["jaune", 255, 230, 0],
  ["vert", 90, 200, 90],
  ["bleu", 80, 150, 240],
  ["rose", 240, 100, 140],
  ["violet", 160, 110, 230],
];

/** The nearest of the five colours (red and orange read as « Limite, critique »). */
export function nearestColor(c: ArrayLike<number> | null | undefined, fallback: Color = "jaune"): Color {
  if (!c || c.length < 3) return fallback;
  let [r, g, b] = [c[0]!, c[1]!, c[2]!];
  // Colours given 0..1 (some writers) instead of 0..255.
  if (r <= 1 && g <= 1 && b <= 1) [r, g, b] = [r * 255, g * 255, b * 255];
  if (r > 180 && g < 120 && b < 120) return "rose";
  let best = fallback;
  let d = Infinity;
  for (const [name, R, G, B] of RGB) {
    const e = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    if (e < d) [best, d] = [name, e];
  }
  return best;
}

/** Rectangles [x1, y1, x2, y2] of a markup annotation, one per line (QuadPoints), or its Rect. */
function rects(a: RawAnnotation): number[][] {
  const q = a.quadPoints ? Array.from(a.quadPoints) : [];
  const out: number[][] = [];
  for (let i = 0; i + 7 < q.length; i += 8) {
    const xs = [q[i]!, q[i + 2]!, q[i + 4]!, q[i + 6]!];
    const ys = [q[i + 1]!, q[i + 3]!, q[i + 5]!, q[i + 7]!];
    out.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  }
  return out.length ? out : a.rect.length === 4 ? [a.rect] : [];
}

const r4 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 10000) / 10000;

/** A PDF rectangle (y upwards) as a box of the Carnet (fractions, y downwards). */
function toBox([x1, y1, x2, y2]: number[], view: number[]): Box {
  const [vx0, vy0, vx1, vy1] = view as [number, number, number, number];
  const w = vx1 - vx0 || 1;
  const h = vy1 - vy0 || 1;
  return [r4((x1! - vx0) / w), r4((vy1 - y2!) / h), r4((x2! - x1!) / w), r4((y2! - y1!) / h)];
}

/** A short stable id from the page and the place: importing again finds the same notes. */
export function importId(page: number, box: Box, kind: Kind): string {
  const s = `${page}|${kind}|${box.map((x) => x.toFixed(3)).join(",")}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `pdf${h.toString(16).padStart(8, "0")}`;
}

export type FoundNote = Omit<Annotation, "created" | "modified"> & { date: string; author: string };

/** The notes found in a PDF, in reading order. */
export async function readPdfNotes(doc: ImportDocument): Promise<FoundNote[]> {
  const out: FoundNote[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const raw = (await page.getAnnotations()).filter((a) => MARKUP.includes(a.subtype) || PINS.includes(a.subtype) || AREAS.includes(a.subtype));
    if (!raw.length) continue;
    let text: ContenuTexte | null = null;
    for (const a of raw) {
      const comment = (a.contentsObj?.str ?? a.contents ?? "").trim();
      const base = { page: n, tags: [] as string[], date: dateIsoPdf(a.modificationDate ?? null), author: (a.titleObj?.str ?? a.title ?? "").trim() };
      if (MARKUP.includes(a.subtype)) {
        text ??= await page.getTextContent();
        const zones = rects(a);
        const boxes = zones.map((z) => toBox(z, page.view)).filter((b) => b[2] > 0 && b[3] > 0);
        if (!boxes.length) continue;
        const quote = cleanQuote(texteSous(text, zones));
        const color = a.subtype === "StrikeOut" ? "rose" : nearestColor(a.color);
        out.push({ ...base, id: importId(n, boxes[0]!, "surlignage"), kind: "surlignage", color, quote, note: comment, boxes });
      } else if (PINS.includes(a.subtype)) {
        if (!comment) continue;
        const [x1, , , y2] = a.rect as [number, number, number, number];
        const box = toBox([x1, y2, x1, y2], page.view);
        out.push({ ...base, id: importId(n, box, "note"), kind: "note", color: nearestColor(a.color), quote: "", note: comment, boxes: [box] });
      } else {
        const box = toBox(a.rect, page.view);
        if (box[2] <= 0 || box[3] <= 0) continue;
        out.push({ ...base, id: importId(n, box, "zone"), kind: "zone", color: nearestColor(a.color, "bleu"), quote: "", note: comment, boxes: [box] });
      }
    }
  }
  return out;
}

/** The notes added to a reference's file: those not already there (nor deleted on purpose). */
export function addFoundNotes(doc: AnnotationDoc, found: readonly FoundNote[], now: string): { doc: AnnotationDoc; added: number } {
  const known = new Set([...doc.annotations.map((a) => a.id), ...(doc.removed ?? [])]);
  const fresh = found.filter((f) => !known.has(f.id));
  if (!fresh.length) return { doc, added: 0 };
  const annotations = [
    ...doc.annotations,
    ...fresh.map(
      (f): Annotation => ({ id: f.id, kind: f.kind, page: f.page, color: f.color, quote: f.quote, note: f.note, tags: f.tags, boxes: f.boxes, created: f.date || now, modified: f.date || now }),
    ),
  ].sort(byPosition);
  return { doc: { ...doc, annotations }, added: fresh.length };
}
