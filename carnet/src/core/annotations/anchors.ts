/**
 * Highlights checked against the text of their PDF. A highlight whose boxes do not cover the words
 * it quotes — made on a device whose fonts set the text layer off, imported from another program,
 * placed by an AI, or kept from another copy of the article (one passed through OCR) — is put back
 * on the quoted words. Pure: the pages come as pdf.js structures, and the width of each letter
 * from the caller (a canvas in the browser; equal widths in the tests).
 */
import type { ContenuTexte } from "../word/lirePdf";
import { byPosition, type Annotation, type AnnotationDoc, type Box } from "./model";
import { ACCEPT, NEAR, docText, findPlaces, fold, partsOf, type DocText, type Hit, type Part } from "./match";

/** Raised when the check changes: each device checks its PDFs once more. */
export const ANCHOR_VERSION = 2;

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

/** Letters and digits only, lower case, no accents, ligatures and exponents opened: the text as compared. */
export function matchKey(s: string): string {
  return s
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const r4 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 10000) / 10000;

/** One compared letter of the page, where it is drawn (PDF units). */
interface Glyph {
  item: number;
  /** Its character in the text of the item. */
  c: number;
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
  /** The pieces of text of the page (to give back the words of a place). */
  src: { str: string; x1: number; x2: number; y: number; h: number }[];
}

function lettersFrom(content: PageText, view: readonly number[], widths: LetterWidths | undefined, order: readonly number[]): PageLetters {
  let text = "";
  const at: Glyph[] = [];
  const src = content.items.map((it) => {
    const h = it.height || Math.abs(it.transform[3] ?? 10);
    return { str: it.str ?? "", x1: it.transform[4]!, x2: it.transform[4]! + it.width, y: it.transform[5]!, h };
  });
  for (const i of order) {
    const it = content.items[i]!;
    const s = it.str ?? "";
    if (!s) continue;
    const family = (it.fontName && content.styles?.[it.fontName]?.fontFamily) || "sans-serif";
    const w = widths?.(s, family);
    const raw = w && w.length === s.length && w.every((x) => x >= 0) ? w : null;
    const sum = raw ? raw.reduce((a, b) => a + b, 0) : s.length;
    const unit = sum > 0 ? it.width / sum : 0;
    const { y, h } = src[i]!;
    let x = src[i]!.x1;
    for (let k = 0; k < s.length; k++) {
      const adv = (raw ? raw[k]! : 1) * unit;
      for (const ch of matchKey(s[k]!)) {
        text += ch;
        at.push({ item: i, c: k, x1: x, x2: x + adv, y, h });
      }
      x += adv;
    }
  }
  const [x0, y0, x1, y1] = view as [number, number, number, number];
  return { text, at, view: [x0, y0, x1, y1], src };
}

export function pageLetters(content: PageText, view: readonly number[], widths?: LetterWidths): PageLetters {
  return lettersFrom(
    content,
    view,
    widths,
    content.items.map((_, i) => i),
  );
}

/**
 * The page in the order its lines are read, from where they are drawn, when the PDF gives its
 * pieces of text in another order: a two-column page whose lines come across the page (its left
 * column from top to bottom, then its right one; a title across both cuts them in bands), a figure
 * label given in the middle of a paragraph. Null when the PDF's order is already that one.
 */
export function readingLetters(content: PageText, view: readonly number[], widths?: LetterWidths): PageLetters | null {
  const [vx0, , vx1] = view as [number, number, number, number];
  const W = vx1 - vx0 || 1;
  const runs = content.items.map((it, i) => ({ i, x1: it.transform[4]!, x2: it.transform[4]! + it.width, y: it.transform[5]!, n: matchKey(it.str ?? "").length })).filter((r) => r.n > 0 && r.x2 > r.x1);
  const total = runs.reduce((s, r) => s + r.n, 0);
  // The gutter: the line down the middle of the page that the fewest pieces of text cross.
  let gutter = 0;
  let crossing = Infinity;
  for (let f = 0.3; f <= 0.7001; f += 0.005) {
    const x = vx0 + f * W;
    const c = runs.reduce((s, r) => (r.x1 < x && r.x2 > x ? s + r.n : s), 0);
    if (c < crossing) [crossing, gutter] = [c, x];
  }
  const left = runs.filter((r) => r.x2 <= gutter).reduce((s, r) => s + r.n, 0);
  const right = runs.filter((r) => r.x1 >= gutter).reduce((s, r) => s + r.n, 0);
  const columns = total >= 200 && crossing <= total * 0.15 && left >= total * 0.25 && right >= total * 0.25;
  const across = columns ? runs.filter((r) => r.x1 < gutter && r.x2 > gutter).sort((a, b) => b.y - a.y) : [];
  const band = (y: number) => across.filter((r) => r.y > y + 0.5).length;
  const col = (r: (typeof runs)[number]) => (!columns ? 0 : r.x1 < gutter && r.x2 > gutter ? 2 : r.x2 <= gutter ? 0 : 1);
  const key = (r: (typeof runs)[number]) => [band(r.y), col(r), -Math.round(r.y / 2), r.x1] as const;
  const sorted = [...runs].sort((a, b) => {
    const [p, q] = [key(a), key(b)];
    for (let k = 0; k < 4; k++) if (p[k] !== q[k]) return p[k]! - q[k]!;
    return a.i - b.i;
  });
  const order = sorted.map((r) => r.i);
  const before = runs.map((r) => r.i);
  if (order.every((i, k) => i === before[k])) return null;
  return lettersFrom(content, view, widths, order);
}

/**
 * The words of the page drawn by the letters from..to, as they are written (case, accents,
 * punctuation, spaces; a word cut at the end of a line joined again).
 */
export function wordsOf(p: PageLetters, from: number, to: number): string {
  let out = "";
  let last: Glyph | null = null;
  for (let c = Math.max(0, from); c <= Math.min(to, p.at.length - 1); c++) {
    const g = p.at[c]!;
    const str = p.src[g.item]?.str ?? "";
    if (last && last.item === g.item) {
      if (g.c === last.c) continue; // two letters of one ligature
      out += str.slice(last.c + 1, g.c + 1);
    } else if (last) {
      const prev = p.src[last.item]!;
      const here = p.src[g.item]!;
      const tail = (prev.str ?? "").slice(last.c + 1);
      const head = str.slice(0, g.c);
      const newLine = Math.abs(prev.y - here.y) > Math.max(prev.h, here.h) * 0.5;
      const gap = here.x1 - prev.x2 > Math.min(prev.h, here.h) * 0.15;
      out += tail + (/\s$/.test(tail) || /^\s/.test(head) || !(newLine || gap) ? "" : " ") + head + str[g.c]!;
    } else out += str[g.c]!;
    last = g;
  }
  return out
    .replace(/(\p{L})[-\u00ad]\s+(\p{Ll})/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** The boxes (fractions of the page, from the top left) of the letters from..to: one per line. */
export function boxesOf(p: PageLetters, from: number, to: number): Box[] {
  const [vx0, vy0, vx1, vy1] = p.view;
  const W = vx1 - vx0 || 1;
  const H = vy1 - vy0 || 1;
  const lines: { y: number; h: number; x1: number; x2: number; top: number; bottom: number }[] = [];
  for (let c = from; c <= to; c++) {
    const g = p.at[c];
    if (!g) continue;
    // An exponent (a footnote number) belongs to its line.
    const line = lines.find((l) => Math.abs(l.y - g.y) < Math.max(g.h, l.h) * 0.6);
    if (line) [line.x1, line.x2, line.top, line.bottom] = [Math.min(line.x1, g.x1), Math.max(line.x2, g.x2), Math.max(line.top, g.y + g.h * 0.85), Math.min(line.bottom, g.y - g.h * 0.25)];
    else lines.push({ y: g.y, h: g.h, x1: g.x1, x2: g.x2, top: g.y + g.h * 0.85, bottom: g.y - g.h * 0.25 });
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

/** Shortest quote (letters and digits) that can be checked anywhere: shorter ones are found everywhere. */
export const MIN_KEY = 8;
/** Shortest quote looked for at all (on its own page only, below `MIN_KEY`). */
const TINY_KEY = 3;

/** Do the boxes cover the quote? Most of its letters under them, and not much else. */
export function covers(p: PageLetters, boxes: readonly Box[], quote: string): boolean {
  const q = fold(matchKey(quote));
  const under = fold(lettersUnder(p, boxes));
  if (!under) return false;
  const common = commonLength(q, under);
  return common >= q.length * 0.8 && common >= under.length * 0.5;
}

const onePage = (p: PageLetters) => docText([{ page: 1, letters: p }]);

/**
 * Every place of the quote on the page (letters from..to): the exact ones, else the places where
 * most of its letters are (an AI's slip, an OCR error, a footnote number in the middle).
 */
export function findQuote(p: PageLetters, quote: string): [number, number][] {
  if (matchKey(quote).length < MIN_KEY) return [];
  return findPlaces(onePage(p), quote, matchKey)
    .filter((h) => h.score >= ACCEPT)
    .map((h): [number, number] => [h.from, h.to]);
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

/** Why a passage is not found in the text of the PDF; the best guess when there is one. */
export type UnfoundReason =
  /** Most of its words, but not enough to place it alone: the place, its score, the PDF's words there. */
  | { kind: "proche"; page: number; score: number; boxes: Box[]; words: string; spans?: number[] }
  /** Its page is after the last one (`pages`: how many the PDF has). */
  | { kind: "au-dela"; pages: number }
  /** Its page has no text (a scan not read by OCR). */
  | { kind: "scan" }
  /** Fewer than 8 letters: found everywhere, or nowhere on its page. */
  | { kind: "courte" }
  | { kind: "absente" };

export interface Unfound {
  id: string;
  reason: UnfoundReason;
}

export interface Place {
  page: number;
  boxes: Box[];
}

export interface Moved {
  id: string;
  from: Place;
  to: Place;
  /** Share of the quote's letters found there, when not all of them. */
  score?: number;
  /** The pages the passage runs over (two): it is highlighted on the one holding most of it. */
  spans?: number[];
}

export interface AnchorCheck {
  doc: AnnotationDoc;
  /** Highlights whose place was checked (a quote long enough, a page with text). */
  checked: number;
  /** Put back on their words: where they were, where they are now. */
  moved: Moved[];
  /** Their words are not in the text of the PDF (the ids of `unfound`). */
  missing: string[];
  /** Pages without any text: probably scanned, nothing can be checked there. */
  scanned: number[];
  /** The passages not found, each with why. */
  unfound: Unfound[];
  /** Stopped before the end (`CheckOptions.stopped`): nothing to keep. */
  stopped?: boolean;
}

export interface CheckOptions {
  /** Called between two notes: lets the page breathe during a long check. */
  pause?(): Promise<void>;
  /** True to stop (« Arrêter »). */
  stopped?(): boolean;
  /** Only these notes. */
  only?: ReadonlySet<string>;
}

/** A place found for a quote. */
export interface Candidate extends Place {
  score: number;
  spans?: number[];
  /** The words of the PDF there. */
  words: string;
}

/** The letters from..to widened to whole words (a place found approximately may end inside one). */
export function wholeWords(p: PageLetters, from: number, to: number): [number, number] {
  const joined = (a: Glyph | undefined, b: Glyph | undefined) => !!a && !!b && a.item === b.item && b.c - a.c <= 1;
  while (from > 0 && joined(p.at[from - 1], p.at[from])) from--;
  while (to < p.at.length - 1 && joined(p.at[to], p.at[to + 1])) to++;
  return [from, to];
}

/** A place in the text as a page and its boxes: on the page holding most of it, whole words. */
export function placeOf(d: DocText, h: Hit): Candidate | null {
  if (h.score < 1) {
    const first = partsOf(d, h.from, h.from)[0];
    const last = partsOf(d, h.to, h.to)[0];
    const from = first ? first.part.start + wholeWords(first.part.letters, first.from, first.from)[0] : h.from;
    const to = last ? last.part.start + wholeWords(last.part.letters, last.to, last.to)[1] : h.to;
    h = { ...h, from, to, pieces: h.pieces.map(([f, t], i, all) => [i === 0 ? from : f, i === all.length - 1 ? to : t]) };
  }
  const parts = partsOf(d, h.from, h.to);
  if (!parts.length) return null;
  const main = parts.reduce((x, y) => (y.to - y.from > x.to - x.from ? y : x));
  const boxes = boxesOf(main.part.letters, main.from, main.to);
  if (!boxes.length) return null;
  const pages = [...new Set(parts.map((p) => p.part.page))].sort((x, y) => x - y);
  const words = h.pieces
    .map(([f, t]) =>
      partsOf(d, f, t)
        .map((x) => wordsOf(x.part.letters, x.from, x.to))
        .join(" "),
    )
    .join(" […] ");
  return { page: main.part.page, boxes, score: h.score, words, ...(pages.length > 1 ? { spans: pages } : {}) };
}

/** The best places (scores within 2 points of the best): the nearest to the page given, then to where it was. */
function pick(cands: readonly Candidate[], prefer: number, old: Place): Candidate | undefined {
  if (!cands.length) return undefined;
  const top = Math.max(...cands.map((c) => c.score));
  const [mx, my] = middle(old.boxes);
  return cands
    .filter((c) => c.score >= top - 0.02)
    .sort(
      (x, y) =>
        Math.abs(x.page - prefer) - Math.abs(y.page - prefer) ||
        x.page - y.page ||
        (old.boxes.length ? dist(middle(x.boxes), mx, my) - dist(middle(y.boxes), mx, my) : 0) ||
        y.score - x.score,
    )[0];
}

/** The gap between the pages an AI gives and those of the PDF (printed numbers), when several passages agree. */
function pageOffset(deltas: readonly number[]): number {
  const n = new Map<number, number>();
  for (const d of deltas) n.set(d, (n.get(d) ?? 0) + 1);
  const [d, count] = [...n].sort((x, y) => y[1] - x[1])[0] ?? [0, 0];
  return d !== 0 && count >= 2 && count * 2 > deltas.length ? d : 0;
}

/** Found near its page with this score: taken without looking further (else the whole PDF is compared). */
const SURE = 0.95;

/**
 * Checks every highlight with a quote: kept if its boxes cover the quote; otherwise moved to the
 * quote's place — on its page or the pages next to it (the nearest place when the words are there
 * twice), else anywhere in the PDF (nearest to the page given, allowing for an offset between the
 * printed numbers and those of the PDF that several passages agree on). The words are found
 * exactly, else by most of their letters (≥ `ACCEPT`), cut by « … » piece by piece, across two
 * pages or two columns. Nothing is moved when they are not found: each such passage says why.
 */
export async function checkAnchors(pdf: AnchorDocument, ann: AnnotationDoc, widths?: LetterWidths, opts: CheckOptions = {}): Promise<AnchorCheck> {
  const todo = ann.annotations.filter((a) => a.kind === "surlignage" && matchKey(a.quote).length >= TINY_KEY && a.page >= 1 && (!opts.only || opts.only.has(a.id)));
  const result: AnchorCheck = { doc: ann, checked: 0, moved: [], missing: [], scanned: [], unfound: [] };
  if (!todo.length) return result;
  type Read = { own: PageLetters; cols: PageLetters | null } | null;
  const pages = new Map<number, Read>();
  const read = async (n: number): Promise<Read> => {
    if (!pages.has(n)) {
      const page = await pdf.getPage(n);
      // A page turned by the PDF: its boxes are not in the same frame; left alone.
      if (page.rotate && page.rotate % 360) pages.set(n, null);
      else {
        const content = await page.getTextContent();
        const own = pageLetters(content, page.view, widths);
        pages.set(n, { own, cols: own.text ? readingLetters(content, page.view, widths) : null });
      }
    }
    return pages.get(n)!;
  };
  const partsOfPage = (n: number, r: Read): Part[] => (r?.own.text ? [{ page: n, letters: r.own }, ...(r.cols ? [{ page: n, letters: r.cols, variant: true }] : [])] : []);
  const scanned = new Set<number>();
  const moved = new Map<string, Moved>();
  const unfound: Unfound[] = [];
  const deltas: number[] = [];
  const stop = (): AnchorCheck => ({ ...result, stopped: true });
  const place = (a: Annotation, c: Candidate) => {
    if (c.page === a.page && samePlace(c.boxes, a.boxes)) return;
    moved.set(a.id, { id: a.id, from: { page: a.page, boxes: a.boxes }, to: { page: c.page, boxes: c.boxes }, ...(c.score < 1 ? { score: Math.floor(c.score * 100) / 100 } : {}), ...(c.spans ? { spans: c.spans } : {}) });
  };
  const later: { a: Annotation; beyond: boolean; scan: boolean }[] = [];
  for (const a of todo) {
    if (opts.stopped?.()) return stop();
    await opts.pause?.();
    const beyond = a.page > pdf.numPages;
    const here = beyond ? undefined : await read(a.page);
    if (here === null) continue;
    const text = !!here?.own.text;
    if (!beyond && !text) {
      scanned.add(a.page);
      // Placed by hand on a scan (or on another copy): nothing to check it against.
      if (a.boxes.length) continue;
    }
    if (matchKey(a.quote).length < MIN_KEY) {
      // A few letters are everywhere: only placed when once on their own page, and never moved.
      if (a.boxes.length) continue;
      const d = docText(text ? partsOfPage(a.page, here!).slice(0, 1) : []);
      const exact = findPlaces(d, a.quote, matchKey).filter((h) => h.score === 1);
      const c = exact.length === 1 ? placeOf(d, exact[0]!) : null;
      if (c) place(a, c);
      else unfound.push({ id: a.id, reason: { kind: "courte" } });
      continue;
    }
    if (text) {
      result.checked++;
      if (a.boxes.length && covers(here!.own, a.boxes, a.quote)) continue;
      const near: Part[] = [];
      for (const n of [a.page - 1, a.page, a.page + 1]) if (n >= 1 && n <= pdf.numPages) near.push(...partsOfPage(n, await read(n)));
      const d = docText(near);
      const cands = findPlaces(d, a.quote, matchKey)
        .filter((h) => h.score >= SURE)
        .map((h) => placeOf(d, h))
        .filter((c): c is Candidate => c !== null);
      const c = pick(cands, a.page, a);
      if (c) {
        place(a, c);
        if (!a.boxes.length && cands.length === 1) deltas.push(c.page - a.page);
        continue;
      }
    }
    later.push({ a, beyond, scan: !beyond && !text });
  }
  if (later.length) {
    // The whole PDF, once, for the passages not found near their page.
    const all: Part[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      if (opts.stopped?.()) return stop();
      if (n % 25 === 0) await opts.pause?.();
      all.push(...partsOfPage(n, await read(n)));
    }
    const d = docText(all);
    const found: { a: Annotation; beyond: boolean; scan: boolean; cands: Candidate[] }[] = [];
    for (const l of later) {
      if (opts.stopped?.()) return stop();
      await opts.pause?.();
      const cands = findPlaces(d, l.a.quote, matchKey)
        .map((h) => placeOf(d, h))
        .filter((c): c is Candidate => c !== null);
      found.push({ ...l, cands });
      const ok = cands.filter((c) => c.score >= ACCEPT);
      if (!l.a.boxes.length && ok.length === 1) deltas.push(ok[0]!.page - l.a.page);
    }
    const offset = pageOffset(deltas);
    for (const f of found) {
      const c = pick(
        f.cands.filter((x) => x.score >= ACCEPT),
        f.a.page + offset,
        f.a,
      );
      if (c) {
        place(f.a, c);
        continue;
      }
      const best = [...f.cands].sort((x, y) => y.score - x.score)[0];
      const reason: UnfoundReason =
        best && best.score >= NEAR
          ? { kind: "proche", page: best.page, score: Math.floor(best.score * 100) / 100, boxes: best.boxes, words: best.words, ...(best.spans ? { spans: best.spans } : {}) }
          : f.beyond
            ? { kind: "au-dela", pages: pdf.numPages }
            : f.scan
              ? { kind: "scan" }
              : { kind: "absente" };
      unfound.push({ id: f.a.id, reason });
    }
  }
  const order = new Map(todo.map((a, i) => [a.id, i]));
  result.unfound = unfound.sort((x, y) => order.get(x.id)! - order.get(y.id)!);
  result.missing = result.unfound.map((u) => u.id);
  result.moved = todo.filter((a) => moved.has(a.id)).map((a) => moved.get(a.id)!);
  result.scanned = [...scanned].sort((x, y) => x - y);
  if (moved.size) {
    const annotations: Annotation[] = ann.annotations.map((a) => (moved.has(a.id) ? { ...a, ...moved.get(a.id)!.to } : a)).sort(byPosition);
    result.doc = { ...ann, annotations };
  }
  return result;
}

const dist = ([x, y]: [number, number], mx: number, my: number) => (x - mx) ** 2 + (y - my) ** 2;

/** Why a passage is not found, in a few words: « mots proches trouvés p. 12 (78 %) ». */
export function reasonText(r: UnfoundReason): string {
  switch (r.kind) {
    case "proche":
      return `mots proches trouvés p. ${r.page} (${Math.floor(r.score * 100)} %)`;
    case "au-dela":
      return `page au-delà de la fin du PDF (il a ${r.pages} page${r.pages > 1 ? "s" : ""})`;
    case "scan":
      return "page sans texte (scan)";
    case "courte":
      return "citation trop courte pour être vérifiée";
    default:
      return "absent du PDF";
  }
}

/** « 2 surlignages replacés sur le texte cité » — what the check did, in one line (null: nothing). */
export function anchorSummary(c: Pick<AnchorCheck, "moved" | "missing" | "scanned">): string | null {
  const parts: string[] = [];
  const n = c.moved.length;
  if (n) parts.push(`${n} surlignage${n > 1 ? "s" : ""} replacé${n > 1 ? "s" : ""} sur le texte cité`);
  const two = c.moved.filter((x) => (x.spans?.length ?? 0) > 1).length;
  if (two) parts.push(`${two > 1 ? `${two} passages` : "un passage"} sur deux pages, surligné${two > 1 ? "s" : ""} sur celle qui en a le plus`);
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
