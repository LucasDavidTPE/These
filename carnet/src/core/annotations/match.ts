/**
 * The words of a quote looked for in the text of a PDF when they are not there exactly: an AI that
 * changed a word, the text layer of an old scan read by OCR (« l » for « 1 », « rn » for « m »,
 * words cut), a footnote number or a figure label in the middle, a quote running over two pages,
 * cut by « … ». Pure: the pages come as their letters (`PageLetters`, see `anchors.ts`).
 *
 * How: the letters of every page put end to end (the whole PDF, or a few pages), indexed by their
 * runs of 8 letters. Runs of the quote found there give the places where it may be; each is aligned
 * with the quote (edit distance, free ends) and scored by the letters in common (`lcs`), divided by
 * the longer of the two: a place much longer than the quote (its words spread among others) scores low.
 */
import type { PageLetters } from "./anchors";

/** Between the two orders of the same page (see `columnLetters`): no quote runs across it. */
export const SEP = "|";

/** Letters an OCR mixes up, read as one for the approximate comparison (same length). */
export const fold = (s: string): string => s.replace(/[il1]/g, "l").replace(/0/g, "o");

/** A share of letters in common from which a place is taken. */
export const ACCEPT = 0.85;
/** From which a place below `ACCEPT` is shown as « mots proches ». */
export const NEAR = 0.6;
/** Shortest quote (letters) looked for approximately: shorter ones only exactly. */
export const APPROX_MIN = 20;

/** Length of a run of letters indexed. */
const K = 8;
/** A run found more often than this says nothing (« ofthesame »). */
const MAX_HITS = 300;

export interface Part {
  page: number;
  letters: PageLetters;
  /** The same page in the order its lines are read (see `readingLetters`). */
  variant?: boolean;
}
interface Placed extends Part {
  start: number;
}
interface SeedIndex {
  bits: number;
  heads: Uint32Array;
  pos: Uint32Array;
}

/** The letters of some pages end to end (folded), each page where it starts. */
export interface DocText {
  text: string;
  parts: Placed[];
  index: SeedIndex | null;
}

export function docText(parts: readonly Part[]): DocText {
  let text = "";
  const out: Placed[] = [];
  for (const p of parts) {
    if (p.variant && text) text += SEP;
    out.push({ ...p, start: text.length });
    text += fold(p.letters.text);
  }
  return { text, parts: out, index: null };
}

const hashAt = (t: string, i: number): number => {
  let h = 0;
  for (let j = 0; j < K; j++) h = (Math.imul(h, 131) + t.charCodeAt(i + j)) | 0;
  return h;
};
const bucket = (h: number, bits: number) => Math.imul(h, 0x9e3779b1) >>> (32 - bits);

function buildIndex(t: string): SeedIndex {
  const n = Math.max(0, t.length - K + 1);
  const bits = Math.max(8, Math.min(22, Math.ceil(Math.log2(n + 1))));
  const size = 1 << bits;
  const heads = new Uint32Array(size + 1);
  const of = new Int32Array(n);
  let nextSep = t.indexOf(SEP);
  for (let i = 0; i < n; i++) {
    while (nextSep >= 0 && nextSep < i) nextSep = t.indexOf(SEP, nextSep + 1);
    if (nextSep >= 0 && nextSep < i + K) {
      of[i] = -1;
      continue;
    }
    const b = bucket(hashAt(t, i), bits);
    of[i] = b;
    heads[b + 1]!++;
  }
  for (let b = 0; b < size; b++) heads[b + 1]! += heads[b]!;
  const pos = new Uint32Array(heads[size]!);
  const fill = heads.slice(0, size);
  for (let i = 0; i < n; i++) if (of[i]! >= 0) pos[fill[of[i]!]!++] = i;
  return { bits, heads, pos };
}

/** Where a run of `K` letters is in the text. */
function seedHits(d: DocText, seed: string): number[] {
  d.index ??= buildIndex(d.text);
  const { bits, heads, pos } = d.index;
  const b = bucket(hashAt(seed, 0), bits);
  const out: number[] = [];
  for (let k = heads[b]!; k < heads[b + 1]!; k++) {
    const p = pos[k]!;
    if (d.text.startsWith(seed, p)) out.push(p);
  }
  return out;
}

/** Length of the longest common subsequence of two strings (letters in the same order). */
export function lcs(a: string, b: string): number {
  if (!a || !b) return 0;
  let prev = new Int32Array(b.length + 1);
  let row = new Int32Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const c = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) row[j] = c === b.charCodeAt(j - 1) ? prev[j - 1]! + 1 : Math.max(prev[j]!, row[j - 1]!);
    [prev, row] = [row, prev];
  }
  return prev[b.length]!;
}

/**
 * The part of `t` the whole of `q` aligns with best (fewest letters changed, added or left out;
 * free start and end in `t`): [first, last] letters of `t`, or null when `t` is empty.
 */
export function align(q: string, t: string): [number, number] | null {
  const m = q.length;
  const w = t.length;
  if (!m || !w) return null;
  // Column by column of t: cost of q[0..i) ending at column j, and where that alignment starts.
  let d = new Int32Array(m + 1);
  let s = new Int32Array(m + 1);
  let nd = new Int32Array(m + 1);
  let ns = new Int32Array(m + 1);
  for (let i = 0; i <= m; i++) d[i] = i;
  let best = d[m]!;
  let bestEnd = 0;
  let bestStart = 0;
  for (let j = 1; j <= w; j++) {
    nd[0] = 0;
    ns[0] = j;
    const c = t.charCodeAt(j - 1);
    for (let i = 1; i <= m; i++) {
      let cost = d[i - 1]! + (q.charCodeAt(i - 1) === c ? 0 : 1);
      let from = s[i - 1]!;
      if (d[i]! + 1 < cost) {
        cost = d[i]! + 1;
        from = s[i]!;
      }
      if (nd[i - 1]! + 1 < cost) {
        cost = nd[i - 1]! + 1;
        from = ns[i - 1]!;
      }
      nd[i] = cost;
      ns[i] = from;
    }
    if (nd[m]! < best) {
      best = nd[m]!;
      bestEnd = j;
      bestStart = ns[m]!;
    }
    [d, nd] = [nd, d];
    [s, ns] = [ns, s];
  }
  if (bestEnd <= bestStart) return null;
  return [bestStart, bestEnd - 1];
}

/** A place of the quote in the text: its letters [from, to], its score (0 to 1), its pieces when cut by « … ». */
export interface Hit {
  from: number;
  to: number;
  score: number;
  pieces: [number, number][];
}

/** Letters in common over the longer of the two (the quote, the place). */
const scoreOf = (q: string, t: string) => lcs(q, t) / Math.max(q.length, t.length);

/** The places of a (folded) quote approximately: best first; scores below `ACCEPT` included. */
export function approximate(d: DocText, q: string, max = 4): Hit[] {
  const L = q.length;
  if (L < APPROX_MIN || d.text.length < K) return [];
  const stride = Math.max(2, Math.ceil((L - K) / 60));
  const offsets: number[] = [];
  for (let o = 0; o + K <= L; o += stride) offsets.push(o);
  if (offsets[offsets.length - 1] !== L - K) offsets.push(L - K);
  const pairs: [number, number][] = [];
  for (const o of offsets) {
    const seed = q.slice(o, o + K);
    if (seed.includes(SEP)) continue;
    const hits = seedHits(d, seed);
    if (hits.length > MAX_HITS) continue;
    for (const t of hits) pairs.push([t - o, o]);
  }
  if (!pairs.length) return [];
  pairs.sort((x, y) => x[0] - y[0]);
  // Runs whose place implies about the same start of the quote: one candidate.
  const tol = 0.25 * L + 8;
  const groups: { lo: number; hi: number; seen: Set<number> }[] = [];
  for (const [s, o] of pairs) {
    const g = groups[groups.length - 1];
    if (g && s - g.hi <= tol) {
      g.hi = s;
      g.seen.add(o);
    } else groups.push({ lo: s, hi: s, seen: new Set([o]) });
  }
  const strong = groups.filter((g) => g.seen.size >= 2);
  const picked = (strong.length ? strong : groups).sort((x, y) => y.seen.size - x.seen.size).slice(0, strong.length ? 6 : 3);
  const out: Hit[] = [];
  for (const g of picked) {
    const r0 = Math.max(0, Math.floor(g.lo - 0.2 * L - 8));
    const r1 = Math.min(d.text.length, Math.ceil(g.hi + 1.25 * L + 8));
    const at = align(q, d.text.slice(r0, r1));
    if (!at) continue;
    const from = r0 + at[0];
    const to = r0 + at[1];
    if (out.some((h) => from <= h.to && to >= h.from)) continue;
    out.push({ from, to, score: scoreOf(q, d.text.slice(from, to + 1)), pieces: [[from, to]] });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, max);
}

/** Every exact place of a (folded) quote, up to `max`. */
function exactly(d: DocText, q: string, max = 40): Hit[] {
  const out: Hit[] = [];
  for (let i = d.text.indexOf(q); i >= 0 && out.length < max; i = d.text.indexOf(q, i + 1)) out.push({ from: i, to: i + q.length - 1, score: 1, pieces: [[i, i + q.length - 1]] });
  return out;
}

/**
 * The pieces of a quote cut by « … », « ... », « [...] » or a word added in brackets (« [the binder] »):
 * each as compared (letters, folded). Pieces of fewer than 4 letters are left out.
 */
export function quotePieces(quote: string, key: (s: string) => string): string[] {
  const pieces = quote
    .split(/\[[^\]]{0,60}\]|\(\s*(?:…|\.{3})\s*\)|…|\.{3,}/)
    .map((s) => fold(key(s)))
    .filter((s) => s.length >= 4);
  return pieces.length ? pieces : [fold(key(quote))];
}

/** Pieces of one quote further apart than this (letters, about two pages) are not one passage. */
const MAX_GAP = 6000;

/**
 * The places of a quote in the text, best first: exact ones (score 1), else approximate ones;
 * a quote cut by « … » by its pieces in order, scored by their letters.
 */
export function findPlaces(d: DocText, quote: string, key: (s: string) => string): Hit[] {
  const pieces = quotePieces(quote, key);
  if (pieces.length === 1) {
    const q = pieces[0]!;
    const exact = exactly(d, q);
    return exact.length ? exact : approximate(d, q);
  }
  const each = pieces.map((q) => {
    const exact = exactly(d, q, 10);
    return exact.length ? exact : q.length >= APPROX_MIN ? approximate(d, q, 3) : [];
  });
  const total = pieces.reduce((s, q) => s + q.length, 0);
  const chains: Hit[] = [];
  for (const first of each[0]!.length ? each[0]! : []) {
    const got: Hit[] = [first];
    let sum = first.score * pieces[0]!.length;
    for (let k = 1; k < pieces.length; k++) {
      const prev = got[got.length - 1]!;
      const next = each[k]!.filter((h) => h.from > prev.to && h.from - prev.to <= MAX_GAP).sort((x, y) => y.score - x.score || x.from - y.from)[0];
      if (!next) continue;
      got.push(next);
      sum += next.score * pieces[k]!.length;
    }
    chains.push({ from: got[0]!.from, to: got[got.length - 1]!.to, score: sum / total, pieces: got.map((h) => [h.from, h.to]) });
  }
  return chains.sort((x, y) => y.score - x.score);
}

/** The pages (and the letters on each) a stretch of the text falls on. */
export function partsOf(d: DocText, from: number, to: number): { part: Placed; from: number; to: number }[] {
  const out: { part: Placed; from: number; to: number }[] = [];
  for (const p of d.parts) {
    const a = Math.max(from, p.start);
    const b = Math.min(to, p.start + p.letters.text.length - 1);
    if (a <= b) out.push({ part: p, from: a - p.start, to: b - p.start });
  }
  return out;
}
