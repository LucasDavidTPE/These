/**
 * Highlights checked against the text of their PDF. A highlight whose boxes do not cover the words
 * it quotes — made on a device whose fonts set the text layer off, imported from another program,
 * placed by an AI, or kept from another copy of the article (one passed through OCR) — is put back
 * on the quoted words. Pure: the pages come as pdf.js structures, and the width of each letter
 * from the caller (a canvas in the browser; equal widths in the tests).
 */
import type { ContenuTexte } from "../word/lirePdf";
import { byPosition, type Annotation, type AnnotationDoc, type Box } from "./model";

/** Raised when the check changes: each device checks its PDFs once more. */
export const ANCHOR_VERSION = 1;

/** The text content of a page, with the font of each piece (as pdf.js gives it). */
export interface PageText extends ContenuTexte {
  items: { str?: string; transform: number[]; width: number; height: number; fontName?: string }[];
  styles?: Record<string, { fontFamily?: string } | undefined>;
}
export interface AnchorPage {
  /** [x0, y0, x1, y1] of the page in PDF units (y upwards). */
  view: number[];
  /** Pages turned by the PDF itself are left as they are. */
  rotate?: number;
  getTextContent(): Promise<PageText>;
}
export interface AnchorDocument {
  numPages: number;
  getPage(n: number): Promise<AnchorPage>;
}
/** Widths of the letters of `s` in `fontFamily`, in any unit (only their ratios count). */
export type LetterWidths = (s: string, fontFamily: string) => number[];

/** Letters and digits only, lower case, no accents, ligatures opened: the text as compared. */
export function matchKey(s: string): string {
  return s
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .replace(/ﬀ/g, "ff")
    .replace(/ﬃ/g, "ffi")
    .replace(/ﬄ/g, "ffl")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const r4 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 10000) / 10000;

/** One compared letter of the page, where it is drawn (PDF units). */
interface Glyph {
  item: number;
  x1: number;
  x2: number;
  /** Baseline and height of its line. */
  y: number;
  h: number;
}

/** The page as compared: its letters in reading order, each with its place. */
export interface PageLetters {
  text: string;
  at: Glyph[];
  view: [number, number, number, number];
}

export function pageLetters(content: PageText, view: readonly number[], widths?: LetterWidths): PageLetters {
  let text = "";
  const at: Glyph[] = [];
  content.items.forEach((it, i) => {
    const s = it.str ?? "";
    if (!s) return;
    const family = (it.fontName && content.styles?.[it.fontName]?.fontFamily) || "sans-serif";
    const w = widths?.(s, family);
    const raw = w && w.length === s.length && w.every((x) => x >= 0) ? w : null;
    const sum = raw ? raw.reduce((a, b) => a + b, 0) : s.length;
    const unit = sum > 0 ? it.width / sum : 0;
    const x0 = it.transform[4]!;
    const y = it.transform[5]!;
    const h = it.height || Math.abs(it.transform[3] ?? 10);
    let x = x0;
    for (let k = 0; k < s.length; k++) {
      const adv = (raw ? raw[k]! : 1) * unit;
      for (const ch of matchKey(s[k]!)) {
        text += ch;
        at.push({ item: i, x1: x, x2: x + adv, y, h });
      }
      x += adv;
    }
  });
  const [x0, y0, x1, y1] = view as [number, number, number, number];
  return { text, at, view: [x0, y0, x1, y1] };
}

/** The boxes (fractions of the page, from the top left) of the letters from..to: one per line. */
export function boxesOf(p: PageLetters, from: number, to: number): Box[] {
  const [vx0, vy0, vx1, vy1] = p.view;
  const W = vx1 - vx0 || 1;
  const H = vy1 - vy0 || 1;
  const lines: { y: number; x1: number; x2: number; top: number; bottom: number }[] = [];
  for (let c = from; c <= to; c++) {
    const g = p.at[c];
    if (!g) continue;
    const line = lines.find((l) => Math.abs(l.y - g.y) < g.h * 0.5);
    if (line) [line.x1, line.x2, line.top, line.bottom] = [Math.min(line.x1, g.x1), Math.max(line.x2, g.x2), Math.max(line.top, g.y + g.h * 0.85), Math.min(line.bottom, g.y - g.h * 0.25)];
    else lines.push({ y: g.y, x1: g.x1, x2: g.x2, top: g.y + g.h * 0.85, bottom: g.y - g.h * 0.25 });
  }
  return lines
    .sort((l, m) => m.y - l.y)
    .map((l): Box => [r4((l.x1 - vx0) / W), r4((vy1 - l.top) / H), r4((l.x2 - l.x1) / W), r4((l.top - l.bottom) / H)])
    .filter((b) => b[2] > 0 && b[3] > 0);
}

/**
 * The column a passage is written in, as fractions of the page width: the text of its lines that runs
 * on from it across the gaps between words — not across the gutter to the other column of a
 * two-column article. For a preview that shows whole lines. Null when the page has no text there.
 */
export function columnOf(content: PageText, view: readonly number[], boxes: readonly Box[]): [number, number] | null {
  if (!boxes.length) return null;
  const [vx0, vy0, vx1, vy1] = view as [number, number, number, number];
  const W = vx1 - vx0 || 1;
  const H = vy1 - vy0 || 1;
  const top = Math.min(...boxes.map((b) => b[1]));
  const bottom = Math.max(...boxes.map((b) => b[1] + b[3]));
  const runs = content.items
    .filter((it) => (it.str ?? "").trim() && it.width > 0)
    .map((it) => {
      const h = it.height || Math.abs(it.transform[3] ?? 10);
      return { x1: (it.transform[4]! - vx0) / W, x2: (it.transform[4]! + it.width - vx0) / W, mid: (vy1 - (it.transform[5]! + h * 0.35)) / H };
    })
    .filter((r) => r.mid >= top && r.mid <= bottom);
  if (!runs.length) return null;
  let lo = Math.min(...boxes.map((b) => b[0]));
  let hi = Math.max(...boxes.map((b) => b[0] + b[2]));
  // A gap wider than this between two runs of a line is a gutter, not a space.
  const GAP = 0.02;
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of runs)
      if (r.x2 >= lo - GAP && r.x1 <= hi + GAP && (r.x1 < lo - 1e-6 || r.x2 > hi + 1e-6)) {
        lo = Math.min(lo, r.x1);
        hi = Math.max(hi, r.x2);
        grew = true;
      }
  }
  return [r4(Math.max(0, lo)), r4(Math.min(1, hi))];
}

/** The letters of the page drawn inside the boxes (the middle of each letter, a third up its line). */
export function lettersUnder(p: PageLetters, boxes: readonly Box[]): string {
  const [vx0, vy0, vx1, vy1] = p.view;
  const W = vx1 - vx0 || 1;
  const H = vy1 - vy0 || 1;
  const rects = boxes.map(([x, y, w, h]) => [vx0 + x * W, vy1 - (y + h) * H, vx0 + (x + w) * W, vy1 - y * H] as const);
  let out = "";
  for (let c = 0; c < p.at.length; c++) {
    const g = p.at[c]!;
    const mx = (g.x1 + g.x2) / 2;
    const my = g.y + g.h * 0.35;
    if (rects.some(([a, b, cc, d]) => mx >= a && mx <= cc && my >= b && my <= d)) out += p.text[c];
  }
  return out;
}

/** Length of the longest common subsequence (in order, not necessarily side by side). */
export function commonLength(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a.length * b.length > 4_000_000) return b.includes(a) ? a.length : a.includes(b) ? b.length : 0;
  let prev = new Uint16Array(b.length + 1);
  let row = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) row[j] = a[i - 1] === b[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, row[j - 1]!);
    [prev, row] = [row, prev];
  }
  return prev[b.length]!;
}

/** Shortest quote (letters and digits) that can be checked: shorter ones are found everywhere. */
const MIN_KEY = 8;

/** Do the boxes cover the quote? Most of its letters under them, and not much else. */
export function covers(p: PageLetters, boxes: readonly Box[], quote: string): boolean {
  const q = matchKey(quote);
  const under = lettersUnder(p, boxes);
  if (!under) return false;
  const common = commonLength(q, under);
  return common >= q.length * 0.8 && common >= under.length * 0.5;
}

/** Every place of the quote on the page (letters from..to), the exact ones, else by its first and last words. */
export function findQuote(p: PageLetters, quote: string): [number, number][] {
  const q = matchKey(quote);
  if (q.length < MIN_KEY) return [];
  const out: [number, number][] = [];
  for (let i = p.text.indexOf(q); i >= 0; i = p.text.indexOf(q, i + 1)) out.push([i, i + q.length - 1]);
  if (out.length) return out;
  // A few letters differ in the middle (an AI's slip, an OCR error): its ends, not too far apart.
  const n = Math.min(30, Math.floor(q.length / 3));
  for (let head = p.text.indexOf(q.slice(0, n)); head >= 0; head = p.text.indexOf(q.slice(0, n), head + 1)) {
    const tail = p.text.indexOf(q.slice(-n), head + n);
    if (tail >= 0 && tail + n - head <= q.length * 1.3 + 10) out.push([head, tail + n - 1]);
  }
  return out;
}

/** Where a quote is on a page: one box per line, in fractions of the page; null if not there. */
export function locateQuote(content: PageText, view: readonly number[], quote: string, widths?: LetterWidths): Box[] | null {
  const p = pageLetters(content, view, widths);
  const hit = findQuote(p, quote)[0];
  if (!hit) return null;
  const boxes = boxesOf(p, hit[0], hit[1]);
  return boxes.length ? boxes : null;
}

const area = (b: readonly Box[]) => b.reduce((s, [, , w, h]) => s + w * h, 0);
function overlap(a: readonly Box[], b: readonly Box[]): number {
  let s = 0;
  for (const [ax, ay, aw, ah] of a)
    for (const [bx, by, bw, bh] of b) {
      const w = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
      const h = Math.min(ay + ah, by + bh) - Math.max(ay, by);
      if (w > 0 && h > 0) s += w * h;
    }
  return s;
}
/** Two places that are mostly the same (the check's own imprecision, not a misplaced highlight). */
export function samePlace(a: readonly Box[], b: readonly Box[]): boolean {
  const o = overlap(a, b);
  return o > 0 && o >= 0.5 * Math.min(area(a), area(b));
}
const middle = (b: readonly Box[]): [number, number] => {
  if (!b.length) return [0.5, 0.5];
  const [x, y, w, h] = b[0]!;
  return [x + w / 2, y + h / 2];
};

export interface AnchorCheck {
  doc: AnnotationDoc;
  /** Highlights whose place was checked (a quote long enough, a page with text). */
  checked: number;
  /** Put back on their words: where they were, where they are now. */
  moved: { id: string; from: { page: number; boxes: Box[] }; to: { page: number; boxes: Box[] } }[];
  /** Their words are not in the text of the PDF (a scanned page, another article, a quote edited). */
  missing: string[];
  /** Pages without any text: probably scanned, nothing can be checked there. */
  scanned: number[];
}

/**
 * Checks every highlight with a quote: kept if its boxes cover the quote; otherwise moved to the
 * quote's place on its page (the nearest one when the words are there twice), then on the pages
 * next to it, then anywhere in the PDF. Nothing is moved when the words are not found.
 */
export async function checkAnchors(pdf: AnchorDocument, ann: AnnotationDoc, widths?: LetterWidths): Promise<AnchorCheck> {
  const todo = ann.annotations.filter((a) => a.kind === "surlignage" && matchKey(a.quote).length >= MIN_KEY && a.page >= 1);
  const result: AnchorCheck = { doc: ann, checked: 0, moved: [], missing: [], scanned: [] };
  if (!todo.length) return result;
  const pages = new Map<number, PageLetters | null>();
  const letters = async (n: number): Promise<PageLetters | null> => {
    if (!pages.has(n)) {
      const page = await pdf.getPage(n);
      // A page turned by the PDF: its boxes are not in the same frame; left alone.
      pages.set(n, page.rotate && page.rotate % 360 ? null : pageLetters(await page.getTextContent(), page.view, widths));
    }
    return pages.get(n)!;
  };
  const scanned = new Set<number>();
  const moved = new Map<string, { page: number; boxes: Box[] }>();
  for (const a of todo) {
    if (a.page > pdf.numPages) {
      result.missing.push(a.id);
      continue;
    }
    const here = await letters(a.page);
    if (!here) continue;
    if (!here.text) {
      scanned.add(a.page);
      continue;
    }
    result.checked++;
    if (a.boxes.length && covers(here, a.boxes, a.quote)) continue;
    const order = [a.page, a.page - 1, a.page + 1, ...Array.from({ length: pdf.numPages }, (_, i) => i + 1)].filter((n, i, all) => n >= 1 && n <= pdf.numPages && all.indexOf(n) === i);
    let hit: { page: number; boxes: Box[] } | null = null;
    for (const n of order) {
      const p = await letters(n);
      if (!p?.text) continue;
      const places = findQuote(p, a.quote)
        .map(([from, to]) => boxesOf(p, from, to))
        .filter((b) => b.length);
      if (!places.length) continue;
      // The words twice on the page: the place nearest to where the highlight was.
      const [mx, my] = middle(a.boxes);
      const best = n === a.page ? places.reduce((x, y) => (dist(middle(y), mx, my) < dist(middle(x), mx, my) ? y : x)) : places[0]!;
      hit = { page: n, boxes: best };
      break;
    }
    if (!hit) result.missing.push(a.id);
    else if (!(hit.page === a.page && samePlace(hit.boxes, a.boxes))) {
      moved.set(a.id, hit);
      result.moved.push({ id: a.id, from: { page: a.page, boxes: a.boxes }, to: hit });
    }
  }
  result.scanned = [...scanned].sort((x, y) => x - y);
  if (moved.size) {
    const annotations: Annotation[] = ann.annotations.map((a) => (moved.has(a.id) ? { ...a, ...moved.get(a.id)! } : a)).sort(byPosition);
    result.doc = { ...ann, annotations };
  }
  return result;
}

const dist = ([x, y]: [number, number], mx: number, my: number) => (x - mx) ** 2 + (y - my) ** 2;

/** « 2 surlignages replacés sur le texte cité » — what the check did, in one line (null: nothing). */
export function anchorSummary(c: Pick<AnchorCheck, "moved" | "missing" | "scanned">): string | null {
  const parts: string[] = [];
  const n = c.moved.length;
  if (n) parts.push(`${n} surlignage${n > 1 ? "s" : ""} replacé${n > 1 ? "s" : ""} sur le texte cité`);
  const m = c.missing.length;
  if (m) parts.push(`${m} passage${m > 1 ? "s" : ""} introuvable${m > 1 ? "s" : ""} dans le texte du PDF`);
  if (c.scanned.length && !n && !m) parts.push(`${c.scanned.length > 1 ? "des pages" : "une page"} sans texte (PDF scanné ?)`);
  return parts.length ? parts.join(" · ") : null;
}

const sameBoxes = (a: readonly Box[], b: readonly Box[]) => a.length === b.length && a.every((x, i) => x.every((v, j) => v === b[i]![j]));

/**
 * What the check found, applied to the notes as they are now (one may have been added or moved by
 * hand while the PDF was being read): a highlight is moved only if it is still where it was. When
 * every highlight checked was found, and the PDF is another copy of the article (passed through OCR,
 * downloaded again), that copy becomes the PDF of the notes: the reader stops warning about it.
 */
export function applyCheck(doc: AnnotationDoc, c: Pick<AnchorCheck, "moved" | "missing" | "checked">, fingerprint: string, pages: number): AnnotationDoc {
  const moves = new Map(c.moved.map((m) => [m.id, m]));
  let changed = false;
  const annotations = doc.annotations.map((a) => {
    const m = moves.get(a.id);
    if (!m || a.page !== m.from.page || !sameBoxes(a.boxes, m.from.boxes)) return a;
    changed = true;
    return { ...a, page: m.to.page, boxes: m.to.boxes };
  });
  let out: AnnotationDoc = changed ? { ...doc, annotations: annotations.sort(byPosition) } : doc;
  if (c.checked > 0 && !c.missing.length && fingerprint && out.pdf?.fingerprint && out.pdf.fingerprint !== fingerprint) out = { ...out, pdf: { fingerprint, pages } };
  return out;
}
