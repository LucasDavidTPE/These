/**
 * The « pupitre »: reading notes seen inside their PDF page, beside the list they come from, and
 * several of them side by side to set two articles against each other. What is on it is a few
 * sheets, each showing one note (`BIB-001/<id>`); one sheet follows the list (it changes when
 * another note is opened), the others are kept to compare. Remembered on the device only.
 */

/** At most three sheets side by side: beyond, the pages are too narrow to read. */
export const MAX_SHEETS = 3;

export interface Sheet {
  /** The note shown: `BIB-001/<annotation id>`. */
  key: string;
  /** Kept to compare: opening another note does not replace it. */
  kept: boolean;
}

export interface Pupitre {
  sheets: Sheet[];
  /** The sheet that J / K move through the list, and that the list highlights. */
  focus: number;
}

export const EMPTY_PUPITRE: Pupitre = { sheets: [], focus: 0 };

const isKey = (k: unknown): k is string => typeof k === "string" && /^BIB-\d{3,}\/\S+$/.test(k);

/** What was on the pupitre of this device (tolerant: anything odd is left out). */
export function parsePupitre(text: string | null): Pupitre {
  try {
    const raw = JSON.parse(text ?? "") as { sheets?: unknown; focus?: unknown };
    const seen = new Set<string>();
    const sheets = (Array.isArray(raw.sheets) ? raw.sheets : [])
      .flatMap((s: { key?: unknown; kept?: unknown }) => (isKey(s?.key) && !seen.has(s.key) && seen.add(s.key) ? [{ key: s.key, kept: s.kept === true }] : []))
      .slice(0, MAX_SHEETS);
    return withOneFollowing({ sheets, focus: Math.min(Math.max(0, Number(raw.focus) || 0), Math.max(0, sheets.length - 1)) });
  } catch {
    return EMPTY_PUPITRE;
  }
}

export const pupitreJson = (p: Pupitre) => JSON.stringify(p);

/** At most one sheet follows the list: the others are kept. */
function withOneFollowing(p: Pupitre): Pupitre {
  let following = false;
  const sheets = p.sheets.map((s) => {
    if (s.kept) return s;
    if (following) return { ...s, kept: true };
    following = true;
    return s;
  });
  return { ...p, sheets };
}

/**
 * Opens a note: in the sheet that follows the list (or a new one beside the kept ones). When three
 * are kept, the last one is given back to the list. A note already on the pupitre is only focused.
 */
export function showNote(p: Pupitre, key: string): Pupitre {
  const at = p.sheets.findIndex((s) => s.key === key);
  if (at >= 0) return { ...p, focus: at };
  const following = p.sheets.findIndex((s) => !s.kept);
  if (following >= 0) return { sheets: p.sheets.map((s, i) => (i === following ? { key, kept: false } : s)), focus: following };
  if (p.sheets.length < MAX_SHEETS) return { sheets: [...p.sheets, { key, kept: false }], focus: p.sheets.length };
  const last = p.sheets.length - 1;
  return { sheets: p.sheets.map((s, i) => (i === last ? { key, kept: false } : s)), focus: last };
}

/** Replaces the note of one sheet (a highlight clicked in its page, J / K), keeping its state. */
export function replaceNote(p: Pupitre, index: number, key: string): Pupitre {
  if (!p.sheets[index]) return showNote(p, key);
  const other = p.sheets.findIndex((s, i) => i !== index && s.key === key);
  if (other >= 0) return { ...p, focus: other };
  return { sheets: p.sheets.map((s, i) => (i === index ? { ...s, key } : s)), focus: index };
}

/**
 * « Comparer »: the sheet is kept, and the next note opened goes beside it. Kept again: it follows
 * the list (the one that followed it is kept in its place).
 */
export function toggleKept(p: Pupitre, index: number): Pupitre {
  const s = p.sheets[index];
  if (!s) return p;
  if (s.kept) return withOneFollowing({ sheets: p.sheets.map((x, i) => (i === index ? { ...x, kept: false } : x.kept ? x : { ...x, kept: true })), focus: index });
  return { ...p, sheets: p.sheets.map((x, i) => (i === index ? { ...x, kept: true } : x)) };
}

export function closeSheet(p: Pupitre, index: number): Pupitre {
  if (!p.sheets[index]) return p;
  const sheets = p.sheets.filter((_, i) => i !== index);
  const focus = index < p.focus ? p.focus - 1 : p.focus;
  return { sheets, focus: Math.max(0, Math.min(focus, sheets.length - 1)) };
}

/** The two notes to set against each other first: the first for and the first against, two articles if possible. */
export function confrontation(forKeys: readonly string[], againstKeys: readonly string[]): Pupitre {
  const a = forKeys[0];
  if (!a) return againstKeys[0] ? { sheets: [{ key: againstKeys[0], kept: false }], focus: 0 } : EMPTY_PUPITRE;
  const b = againstKeys.find((k) => refOfKey(k) !== refOfKey(a)) ?? againstKeys[0];
  return b ? { sheets: [{ key: a, kept: true }, { key: b, kept: false }], focus: 1 } : { sheets: [{ key: a, kept: false }], focus: 0 };
}

/** The note `delta` steps from `key` in the list shown (null at either end, or when the note is not in it). */
export function stepIn(sequence: readonly string[], key: string | undefined, delta: number): string | null {
  if (!sequence.length) return null;
  const at = key ? sequence.indexOf(key) : -1;
  if (at < 0) return delta > 0 ? sequence[0]! : sequence[sequence.length - 1]!;
  return sequence[at + delta] ?? null;
}

/** « 3 / 27 » : where the note stands in the list, or null when it is not in it. */
export function positionIn(sequence: readonly string[], key: string | undefined): { at: number; total: number } | null {
  const at = key ? sequence.indexOf(key) : -1;
  return at < 0 ? null : { at: at + 1, total: sequence.length };
}

export const refOfKey = (key: string) => key.slice(0, key.indexOf("/"));
export const idOfKey = (key: string) => key.slice(key.indexOf("/") + 1);

/** A part of a page: `[x0, y0, x1, y1]`, fractions of its width and height from the top left. */
export type Frame = [number, number, number, number];

/**
 * What the preview of a passage shows of its page: the passage and a little around it — its whole
 * column when known (`column`, fractions of the width), high enough to see the lines before and
 * after, never half a page.
 */
export function peekFrame(boxes: readonly (readonly [number, number, number, number])[], column?: readonly [number, number] | null, maxWidth = 0.62): Frame {
  const minWidth = 0.46;
  // Wider, the words get too small to read: a wide column is shown around the passage (drawn
  // large enough, as in the columns of a confrontation, the whole column).
  const minHeight = 0.14;
  const maxHeight = 0.42;
  if (!boxes.length) return [0, 0, 1, minHeight * 2];
  const clamp = (a: number, b: number, size: number): [number, number] => {
    // [a, b] made at least `size` long around its middle, then kept inside the page.
    const mid = (a + b) / 2;
    let lo = Math.min(a, mid - size / 2);
    let hi = Math.max(b, mid + size / 2);
    if (lo < 0) [lo, hi] = [0, Math.min(1, hi - lo)];
    if (hi > 1) [lo, hi] = [Math.max(0, lo - (hi - 1)), 1];
    return [lo, hi];
  };
  const PAD_X = 0.035;
  const PAD_Y = 0.03;
  const p0 = Math.min(...boxes.map((b) => b[0])) - PAD_X;
  const p1 = Math.max(...boxes.map((b) => b[0] + b[2])) + PAD_X;
  let x0 = Math.min(p0, (column?.[0] ?? 1) - PAD_X);
  let x1 = Math.max(p1, (column?.[1] ?? 0) + PAD_X);
  if (x1 - x0 > maxWidth) {
    const w = Math.max(maxWidth, p1 - p0);
    const left = Math.max(x0, Math.min((p0 + p1) / 2 - w / 2, x1 - w));
    [x0, x1] = [left, left + w];
  }
  let y0 = Math.min(...boxes.map((b) => b[1])) - PAD_Y;
  let y1 = Math.max(...boxes.map((b) => b[1] + b[3])) + PAD_Y;
  // A long passage: its beginning.
  if (y1 - y0 > maxHeight) y1 = y0 + maxHeight;
  [y0, y1] = clamp(y0, y1, minHeight);
  const [l, r] = clamp(x0, x1, minWidth);
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  return [r4(l), r4(y0), r4(r), r4(y1)];
}
