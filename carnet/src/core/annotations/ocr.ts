/**
 * Text recognised in a scanned PDF (OCR, done on the device by Tesseract): which pages need it,
 * the words read turned into a text layer like the one pdf.js gives for a PDF with text (so that
 * the search, the selection, the highlights and the citations work the same), and the invisible
 * text written into a copy of the PDF. Pure: the pages' geometry comes as pdf.js gives it.
 */

/** [x0, y0, x1, y1]: fractions of the page as it is shown (origin at the top left). */
export type Rect = [number, number, number, number];

export interface OcrWord {
  text: string;
  box: Rect;
}
export interface OcrLine {
  box: Rect;
  words: OcrWord[];
}
export interface OcrPage {
  lines: OcrLine[];
  /** Tesseract's languages (« fra+eng »). */
  lang: string;
}
/** The text recognised in one PDF, kept on the device by the fingerprint of the PDF. */
export interface OcrDoc {
  fingerprint: string;
  /** By page number. */
  pages: Record<number, OcrPage>;
  modified: string;
}

/** The languages offered, as Tesseract names them. */
export type OcrLang = "fra" | "eng" | "fra+eng";
export const OCR_LANGS: [OcrLang, string][] = [
  ["fra", "Français"],
  ["eng", "Anglais"],
  ["fra+eng", "Les deux"],
];

// ---- Which pages have no text -----------------------------------------------------------------

/** Fewer letters than this: no real text (a scan, perhaps with a line « Downloaded from… »). */
export const MIN_LETTERS = 40;

export const letterCount = (s: string): number => s.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

export const hasText = (pageText: string): boolean => letterCount(pageText) >= MIN_LETTERS;

/** The pages (from 1) whose text is too short to be the text of the page. */
export function textlessPages(texts: readonly string[]): number[] {
  return texts.flatMap((t, i) => (hasText(t) ? [] : [i + 1]));
}

/**
 * Is the PDF a scan? « scan » when most of its pages have no text, « pages » when a few of them
 * (a scanned appendix; a page with only a figure is one too, so the notice stays discreet), null
 * when every page has its text.
 */
export function scanKind(textless: readonly number[], total: number): "scan" | "pages" | null {
  if (!textless.length || !total) return null;
  return textless.length >= Math.max(1, total * 0.3) ? "scan" : "pages";
}

/** The pages still to recognise: without text, not done yet. */
export function pagesToRead(textless: readonly number[], doc: OcrDoc | null): number[] {
  return textless.filter((p) => !doc?.pages[p]);
}

/** The language to offer first, from the title of the reference: French when it reads French. */
export function guessLanguage(title: string): OcrLang {
  const words = title.toLowerCase().match(/\p{L}+/gu) ?? [];
  const fr = new Set(["le", "la", "les", "des", "du", "de", "et", "une", "un", "sur", "pour", "dans", "par", "au", "aux", "en", "étude", "essais", "chaussées", "enrobés", "comportement"]);
  const en = new Set(["the", "of", "and", "on", "for", "in", "with", "a", "an", "to", "from", "study", "tests", "behaviour", "behavior"]);
  let score = 0;
  for (const w of words) score += fr.has(w) ? 1 : en.has(w) ? -1 : 0;
  if (/[éèêàùçœ]/.test(title.toLowerCase())) score += 1;
  return score > 0 ? "fra" : "eng";
}

// ---- What Tesseract read ----------------------------------------------------------------------

/** The part of Tesseract's result that is used (`blocks`, in pixels of the image read). */
export interface TesseractBlock {
  paragraphs: { lines: { bbox: Box4; words: { text: string; confidence: number; bbox: Box4 }[] }[] }[];
}
interface Box4 {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const r5 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100000) / 100000;

/**
 * The lines and words read, in fractions of the image (`width` × `height` pixels, the page drawn
 * whole). Blanks dropped, and the noise of a figure or a stain: short words of no letter read with
 * little confidence.
 */
export function fromTesseract(blocks: readonly TesseractBlock[] | null | undefined, width: number, height: number): OcrLine[] {
  const out: OcrLine[] = [];
  const rect = (b: Box4): Rect => [r5(b.x0 / width), r5(b.y0 / height), r5(b.x1 / width), r5(b.y1 / height)];
  for (const block of blocks ?? [])
    for (const para of block.paragraphs ?? [])
      for (const line of para.lines ?? []) {
        const words = (line.words ?? [])
          .map((w) => ({ text: w.text.replace(/\s+/g, ""), conf: w.confidence, box: rect(w.bbox) }))
          .filter((w) => w.text && w.box[2] > w.box[0] && w.box[3] > w.box[1])
          .filter((w) => w.conf >= 50 || /[\p{L}\p{N}]{2}/u.test(w.text) || (w.conf >= 30 && /[\p{L}\p{N}]/u.test(w.text)))
          .map(({ text, box }) => ({ text, box }));
        if (words.length) out.push({ box: rect(line.bbox), words });
      }
  return out;
}

// ---- As a text layer --------------------------------------------------------------------------

/** A pdf.js matrix [a, b, c, d, e, f]. */
export type Matrix = [number, number, number, number, number, number];

/** m1 × m2 (m2 applied first), as pdf.js's `Util.transform`. */
export function compose(m1: readonly number[], m2: readonly number[]): Matrix {
  const [a1, b1, c1, d1, e1, f1] = m1 as Matrix;
  const [a2, b2, c2, d2, e2, f2] = m2 as Matrix;
  return [a1 * a2 + c1 * b2, b1 * a2 + d1 * b2, a1 * c2 + c1 * d2, b1 * c2 + d1 * d2, a1 * e2 + c1 * f2 + e1, b1 * e2 + d1 * f2 + f1];
}

export function invert(m: readonly number[]): Matrix {
  const [a, b, c, d, e, f] = m as Matrix;
  const det = a * d - b * c || 1;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

/** The page as pdf.js shows it at scale 1: its size and the matrix from the PDF to the screen. */
export interface PageView {
  width: number;
  height: number;
  transform: readonly number[];
}

/** A piece of text as pdf.js gives it (`getTextContent`), the fields the reader uses. */
export interface TextItem {
  str: string;
  dir: "ltr";
  transform: Matrix;
  width: number;
  height: number;
  fontName: string;
  hasEOL: boolean;
}
export interface OcrTextContent {
  items: TextItem[];
  styles: Record<string, { fontFamily: string; ascent: number; descent: number; vertical: boolean }>;
  lang: string | null;
}

export const OCR_FONT = "ocr";
/** Where the baseline is in a line's box (its top 0, its bottom 1): as the text layer places it. */
const BASELINE = 0.8;

/** A word on the screen (scale 1) → PDF units: its matrix, for a font `h` high stretched to `w`. */
function placed(view: PageView, x: number, top: number, h: number, sx: number): Matrix {
  return compose(invert(view.transform), [sx, 0, 0, -h, x, top + BASELINE * h]);
}

/**
 * The words read as the text content of the page: one piece per word and one per space (so the
 * selection gives « two words », not « twowords »), the last word of a line ending it. Each word
 * the height of its line, at its place in PDF units: the text layer of pdf.js draws it over the
 * word of the image.
 */
export function ocrTextContent(page: OcrPage, view: PageView): OcrTextContent {
  const W = view.width;
  const H = view.height;
  const items: TextItem[] = [];
  for (const line of page.lines) {
    const top = line.box[1] * H;
    const h = Math.max(1, (line.box[3] - line.box[1]) * H);
    line.words.forEach((w, i) => {
      const x0 = w.box[0] * W;
      const x1 = w.box[2] * W;
      const last = i === line.words.length - 1;
      items.push({ str: w.text, dir: "ltr", transform: placed(view, x0, top, h, h), width: x1 - x0, height: h, fontName: OCR_FONT, hasEOL: last });
      const next = line.words[i + 1];
      if (next) {
        const gap = Math.max(0, next.box[0] * W - x1);
        items.push({ str: " ", dir: "ltr", transform: placed(view, x1, top, h, h), width: gap, height: h, fontName: OCR_FONT, hasEOL: false });
      }
    });
  }
  return { items, styles: { [OCR_FONT]: { fontFamily: "sans-serif", ascent: BASELINE, descent: BASELINE - 1, vertical: false } }, lang: page.lang.startsWith("fra") ? "fr" : "en" };
}

/** The plain text of a page's content, as the reader searches it (a line break after each line). */
export function contentText(items: readonly { str?: string; hasEOL?: boolean }[]): string {
  return items.map((it) => (it.str ?? "") + (it.hasEOL ? "\n" : "")).join("");
}

export const ocrPageText = (page: OcrPage): string => page.lines.map((l) => l.words.map((w) => w.text).join(" ")).join("\n") + (page.lines.length ? "\n" : "");

/** The text of each page: the PDF's own, or the text recognised when the page has none. */
export function mergeTexts(native: readonly string[], doc: OcrDoc | null): string[] {
  return native.map((t, i) => {
    const o = doc?.pages[i + 1];
    return o && !hasText(t) ? ocrPageText(o) : t;
  });
}

// ---- Written into a copy of the PDF -----------------------------------------------------------

/** The width of every letter of the invisible font, in thousandths of its size (all the same). */
export const GLYPH_WIDTH = 500;

/** WinAnsi codes of a few letters outside Latin-1 (the encoding of the invisible font). */
const WIN_ANSI: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};
const LIGATURES: Record<string, string> = { "ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff", "ﬃ": "ffi", "ﬄ": "ffl" };

/** The codes of a word in the WinAnsi encoding: ligatures opened, accents kept, the rest « ? ». */
export function winAnsi(s: string): number[] {
  const out: number[] = [];
  for (const ch of s.normalize("NFC")) {
    const lig = LIGATURES[ch];
    if (lig) {
      for (const c of lig) out.push(c.charCodeAt(0));
      continue;
    }
    const code = ch.codePointAt(0)!;
    if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff)) out.push(code);
    else if (WIN_ANSI[ch] !== undefined) out.push(WIN_ANSI[ch]);
    else {
      const bare = ch.normalize("NFD").replace(/\p{M}/gu, "");
      const b = bare.codePointAt(0) ?? 0;
      out.push(bare.length === 1 && b >= 0x20 && b < 0x7f ? b : 0x3f);
    }
  }
  return out;
}

const num = (x: number) => {
  const r = Math.round(x * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};
const hex = (codes: readonly number[]) => `<${codes.map((c) => c.toString(16).padStart(2, "0")).join("")}>`;

/**
 * The content to add to a page so that it carries the text read, invisible (render mode 3, as
 * Acrobat's OCR does): each word at its place, stretched to its width; a space between words.
 * `font` is the resource name of a font whose letters are all `GLYPH_WIDTH` wide, in WinAnsi.
 */
export function invisibleText(page: OcrPage, view: PageView, font: string): string {
  const W = view.width;
  const H = view.height;
  const ops: string[] = [];
  const show = (codes: number[], x: number, top: number, h: number, width: number) => {
    if (!codes.length || width <= 0) return;
    const m = placed(view, x, top, h, (width * 1000) / (GLYPH_WIDTH * codes.length));
    ops.push(`${m.map(num).join(" ")} Tm ${hex(codes)} Tj`);
  };
  for (const line of page.lines) {
    const top = line.box[1] * H;
    const h = Math.max(1, (line.box[3] - line.box[1]) * H);
    line.words.forEach((w, i) => {
      const x1 = w.box[2] * W;
      show(winAnsi(w.text), w.box[0] * W, top, h, x1 - w.box[0] * W);
      const next = line.words[i + 1];
      if (next) show([0x20], x1, top, h, Math.max(0.5, next.box[0] * W - x1));
    });
  }
  return ops.length ? `q BT 3 Tr /${font} 1 Tf\n${ops.join("\n")}\nET Q\n` : "";
}

/** The pdf.js fingerprint (32 hex digits) as the 16 bytes of a PDF's /ID, so that a copy keeps it. */
export function fingerprintBytes(fingerprint: string): Uint8Array | null {
  if (!/^[0-9a-f]{32}$/i.test(fingerprint)) return null;
  return Uint8Array.from(fingerprint.match(/../g)!.map((h) => parseInt(h, 16)));
}

/** « Scan (texte reconnu).pdf » — the name of the copy with its text. */
export function copyName(name: string): string {
  const base = name.replace(/\.pdf$/i, "").replace(/ \(texte reconnu\)$/, "");
  return `${base || "document"} (texte reconnu).pdf`;
}

// ---- Kept on the device -----------------------------------------------------------------------

const isRect = (r: unknown): r is Rect => Array.isArray(r) && r.length === 4 && r.every((x) => typeof x === "number" && Number.isFinite(x));

/** What is read back from the device, checked (an older or damaged record gives null). */
export function parseOcrDoc(v: unknown): OcrDoc | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.fingerprint !== "string" || !o.pages || typeof o.pages !== "object") return null;
  const pages: Record<number, OcrPage> = {};
  for (const [k, p] of Object.entries(o.pages as Record<string, unknown>)) {
    const n = Number(k);
    const page = p as { lines?: unknown; lang?: unknown } | null;
    if (!Number.isInteger(n) || n < 1 || !page || !Array.isArray(page.lines)) continue;
    const lines = (page.lines as { box?: unknown; words?: unknown }[]).flatMap((l) => {
      if (!isRect(l?.box) || !Array.isArray(l.words)) return [];
      const words = (l.words as { text?: unknown; box?: unknown }[]).filter((w): w is OcrWord => typeof w?.text === "string" && !!w.text && isRect(w.box));
      return words.length ? [{ box: l.box, words }] : [];
    });
    pages[n] = { lines, lang: typeof page.lang === "string" ? page.lang : "" };
  }
  return { fingerprint: o.fingerprint, pages, modified: typeof o.modified === "string" ? o.modified : "" };
}

/** The document with one more page read. */
export function withPage(doc: OcrDoc | null, fingerprint: string, page: number, read: OcrPage, now: string): OcrDoc {
  return { fingerprint, pages: { ...(doc?.fingerprint === fingerprint ? doc.pages : {}), [page]: read }, modified: now };
}

/** « 3 pages » — how many pages were read. */
export const pagesWord = (n: number): string => `${n} page${n > 1 ? "s" : ""}`;
