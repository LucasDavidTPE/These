/**
 * The figures of a manuscript, taken out of its Word file (journals often ask for each figure as
 * its own file, and for the captions apart): every image of the text in the order of the
 * document, with its caption, its size on the page and its resolution at that size.
 *
 * A `.docx` is a zip: the images are `word/media/*`, placed in the text by `a:blip r:embed`
 * (in `w:drawing`) or `v:imagedata r:id` (older VML pictures), the ids resolved through
 * `word/_rels/document.xml.rels`. Pure: nothing here touches the browser.
 *
 * Also: which PDF of the manuscript's folder is its export (same name as the Word file, or the
 * most recent), and whether it is older than the Word file.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { attr, lireStyles, parcourir, type Styles } from "./word/ooxml";

export type ImageFormat = "png" | "jpeg" | "gif" | "bmp" | "webp" | "tiff" | "svg" | "emf" | "wmf" | "autre";

/** One place of an image in the text. */
export interface FigureUse {
  /** The caption found next to it (« Figure 3 : Module complexe… »), « » when none. */
  caption: string;
  /** Number read in the caption (« 3 », « 2.4 »), « » when none. */
  number: string;
  /** Size on the page (cm), null when Word does not say. */
  widthCm: number | null;
  heightCm: number | null;
}

export interface Figure {
  /** Path of the image in the Word file (`word/media/image3.png`). */
  media: string;
  /** Extension of the file as stored (« png », « jpeg », « emf »…), lower case. */
  ext: string;
  format: ImageFormat;
  mime: string;
  /** Drawn by lines (SVG, EMF, WMF): no resolution to check. */
  vector: boolean;
  /** The browser can show it as an image (an EMF or a TIFF cannot). */
  previewable: boolean;
  bytes: Uint8Array;
  /** An image the browser can show instead (the PNG Word keeps beside an SVG). */
  preview: { bytes: Uint8Array; mime: string } | null;
  /** Size of the image in pixels (null: vector, or a format not read). */
  pixels: { width: number; height: number } | null;
  /** Every place of the image in the text (an image used twice is listed once). */
  uses: FigureUse[];
  /** The first caption found, « » when none. */
  caption: string;
  /** Every different caption, in the order of the text. */
  captions: string[];
  /** Number of the figure (from its caption), « » when none. */
  number: string;
  /** « a », « b »… when several images share one caption (sub-figures), else « ». */
  part: string;
  /** Largest size on the page (cm). */
  widthCm: number | null;
  heightCm: number | null;
  /** Resolution at the largest printed size (pixels per inch), null when not known. */
  dpi: number | null;
  /** The alternative text written in Word (« Texte de remplacement »). */
  alt: string;
}

export interface FiguresResult {
  figures: Figure[];
  /** Things seen but not taken as figures. */
  skipped: { charts: number; equations: number; linked: number; missing: number };
}

/** Resolution journals ask for (photographs; line art often more). */
export const JOURNAL_DPI = 300;

const EMU_PER_CM = 360_000;

// ---- Opening the file ---------------------------------------------------------------------------

/** A clear message for a file that is not a readable Word document (never a raw error). */
export function notReadable(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return "Ce fichier est vide (encore en cours de synchronisation ?).";
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)
    return "Ce fichier est protégé par un mot de passe, ou au vieux format Word (.doc) : enregistre-le en .docx sans mot de passe.";
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return "Ce fichier n'est pas un document Word (.docx).";
  return null;
}

function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  const why = notReadable(bytes);
  if (why) throw new Error(why);
  try {
    return unzipSync(bytes, {
      filter: (f) => f.name === "word/document.xml" || f.name === "word/_rels/document.xml.rels" || f.name === "word/styles.xml" || (f.name.startsWith("word/") && /\/media\//.test(f.name) && !f.name.endsWith("/")),
    });
  } catch {
    throw new Error("Ce fichier Word est abîmé ou incomplet (encore en cours de synchronisation ?). Ouvre-le dans Word et enregistre-le à nouveau.");
  }
}

/** Relationship id → path in the zip (`word/media/image1.png`), or « external » for a linked image. */
export function readRelationships(xml: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!xml) return out;
  parcourir(xml, (e) => {
    if (e.type !== "ouvre" || e.nom !== "Relationship") return;
    const id = attr(e.attrs, "Id");
    const target = attr(e.attrs, "Target");
    if (!id || !target) return;
    if (attr(e.attrs, "TargetMode") === "External") return void out.set(id, "external");
    out.set(id, resolvePath("word", target));
  });
  return out;
}

/** `media/image1.png` seen from `word` → `word/media/image1.png` (also `../`, `/word/…`). */
function resolvePath(base: string, target: string): string {
  const parts = target.startsWith("/") ? [] : base.split("/");
  for (const p of target.replace(/\\/g, "/").split("/")) {
    if (!p || p === ".") continue;
    if (p === "..") parts.pop();
    else parts.push(p);
  }
  return parts.join("/");
}

// ---- Images: format and size in pixels -------------------------------------------------------

const MIME: Record<ImageFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp",
  tiff: "image/tiff",
  svg: "image/svg+xml",
  emf: "image/emf",
  wmf: "image/wmf",
  autre: "application/octet-stream",
};
const VECTOR = new Set<ImageFormat>(["svg", "emf", "wmf"]);
const SHOWN = new Set<ImageFormat>(["png", "jpeg", "gif", "bmp", "webp", "svg"]);

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** The format of an image, from its first bytes (the extension when they say nothing). */
export function imageFormat(bytes: Uint8Array, name = ""): ImageFormat {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 6 && ascii(b, 0, 4) === "GIF8") return "gif";
  if (b.length >= 2 && ascii(b, 0, 2) === "BM") return "bmp";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (b.length >= 4 && (ascii(b, 0, 4) === "II*\0" || ascii(b, 0, 4) === "MM\0*")) return "tiff";
  if (b.length >= 44 && ascii(b, 40, 4) === " EMF") return "emf";
  if (b.length >= 4 && ((b[0] === 0xd7 && b[1] === 0xcd && b[2] === 0xc6 && b[3] === 0x9a) || (b[0] === 0x01 && b[1] === 0x00 && b[2] === 0x09 && b[3] === 0x00))) return "wmf";
  const head = strFromU8(b.subarray(0, 2048), true).replace(/^\uFEFF/, "");
  if (/^\s*(<\?xml[\s\S]*?\?>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(head)) return "svg";
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  if (ext === "jpg" || ext === "jpeg") return "jpeg";
  if (["png", "gif", "bmp", "webp", "svg", "emf", "wmf"].includes(ext)) return ext as ImageFormat;
  if (ext === "tif" || ext === "tiff") return "tiff";
  return "autre";
}

/** Width and height in pixels of a PNG, JPEG, GIF, BMP or WebP (null for the others, or a damaged file). */
export function pixelSize(bytes: Uint8Array, format: ImageFormat = imageFormat(bytes)): { width: number; height: number } | null {
  const b = bytes;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ok = (w: number, h: number) => (w > 0 && h > 0 && w < 1e6 && h < 1e6 ? { width: w, height: h } : null);
  try {
    switch (format) {
      case "png":
        return ascii(b, 12, 4) === "IHDR" ? ok(v.getUint32(16), v.getUint32(20)) : null;
      case "gif":
        return ok(v.getUint16(6, true), v.getUint16(8, true));
      case "bmp": {
        const size = v.getUint32(14, true);
        if (size === 12) return ok(v.getUint16(18, true), v.getUint16(20, true));
        return ok(Math.abs(v.getInt32(18, true)), Math.abs(v.getInt32(22, true)));
      }
      case "webp": {
        const kind = ascii(b, 12, 4);
        if (kind === "VP8 ") return ok(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
        if (kind === "VP8L") {
          const n = v.getUint32(21, true);
          return ok((n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1);
        }
        if (kind === "VP8X") return ok(1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16)), 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16)));
        return null;
      }
      case "jpeg": {
        let i = 2;
        while (i + 9 < b.length) {
          if (b[i] !== 0xff) {
            i++;
            continue;
          }
          const m = b[i + 1]!;
          if (m === 0xff) {
            i++;
            continue;
          }
          if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
            i += 2;
            continue;
          }
          if (m === 0xd9 || m === 0xda) return null;
          const len = v.getUint16(i + 2);
          // Start of frame (every kind but DHT C4, JPG C8, DAC CC): height, then width.
          if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok(v.getUint16(i + 7), v.getUint16(i + 5));
          i += 2 + len;
        }
        return null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/** Resolution at a printed size: the smaller of the two directions, rounded. */
export function dpiAt(pixels: { width: number; height: number }, widthCm: number, heightCm: number): number | null {
  if (!(widthCm > 0) || !(heightCm > 0)) return null;
  return Math.round(Math.min(pixels.width / (widthCm / 2.54), pixels.height / (heightCm / 2.54)));
}

// ---- Reading the text ---------------------------------------------------------------------------

interface Para {
  text: string;
  style: string;
  /** The label of a SEQ field in it (« Figure », « Tableau »), « » when none. */
  seq: string;
  images: number;
}

interface Placed {
  para: number;
  rid: string;
  /** The SVG of an image that has one (`asvg:svgBlip`), its PNG then being the preview. */
  svgRid: string;
  widthCm: number | null;
  heightCm: number | null;
  /** Part of the image kept by a crop in Word (1 = all of it). */
  keepX: number;
  keepY: number;
  alt: string;
}

const FIGURE_LABEL = "(?:Figures?|Figs?\\.?|Figura|Abbildung|Abb\\.|Illustration|Image|Photo|Planche|Plate)";
const FIGURE_CAPTION = new RegExp(`^${FIGURE_LABEL}\\s*(\\d+(?:\\s*[.\\-‑–]\\s*\\d+)*)?\\s*[a-z]?\\b`, "i");
const NUMBER = new RegExp(`^${FIGURE_LABEL}\\s*(\\d+(?:[.\\-‑–]\\d+)*)`, "i");
const NOT_FIGURE = /^(?:Tableaux?|Tables?|Tab\.|Équations?|Equations?|Éq\.|Eq\.|Annexe|Appendix)\b/i;
const SUB_LABEL = /^\(?([a-h])\)\s*\S?/;

const isCaptionStyle = (id: string, styles: Styles): boolean => {
  for (let s: string | undefined = id, n = 0; s && n < 10; s = styles.base.get(s), n++) {
    const name = (styles.noms.get(s) ?? "").toLowerCase();
    if (/^(caption|l[ée]gende)/i.test(name) || /^(caption|l[ée]?gende)/i.test(s)) return true;
  }
  return false;
};

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Size of a VML shape from its style (« width:240pt;height:3in »), in cm. */
function vmlSize(style: string): [number | null, number | null] {
  const one = (k: string): number | null => {
    const m = new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([\\d.]+)\\s*(pt|in|cm|mm|px)?`, "i").exec(style);
    if (!m) return null;
    const n = Number(m[1]);
    const unit = (m[2] ?? "px").toLowerCase();
    const cm = unit === "pt" ? (n / 72) * 2.54 : unit === "in" ? n * 2.54 : unit === "mm" ? n / 10 : unit === "cm" ? n : (n / 96) * 2.54;
    return cm > 0 ? cm : null;
  };
  return [one("width"), one("height")];
}

interface Scan {
  paras: Para[];
  placed: Placed[];
  skipped: FiguresResult["skipped"];
}

/** Walks the text: its paragraphs (with their text and style) and every image in them. */
function scan(xml: string): Scan {
  const paras: Para[] = [];
  const placed: Placed[] = [];
  const skipped = { charts: 0, equations: 0, linked: 0, missing: 0 };
  const stack: number[] = [];
  let fallback = 0;
  let deleted = 0;
  let styleChange = 0;
  let inText = false;
  let instr = "";
  let inInstr = false;
  // The drawing being read: its size and its pictures.
  let drawing: { cx: number; cy: number; alt: string; pics: { rid: string; svgRid: string; keepX: number; keepY: number; cx: number; cy: number }[]; chart: boolean } | null = null;
  let pic: { rid: string; svgRid: string; keepX: number; keepY: number; cx: number; cy: number } | null = null;
  let inBlip = false;
  let orphan = false;
  let inPicShape = 0;
  // VML: the shape's size, and the OLE object around it (an equation is not a figure).
  let vmlShape: [number | null, number | null] = [null, null];
  let object: { prog: string; images: Placed[] } | null = null;

  const current = () => stack[stack.length - 1];
  const seqOf = (s: string) => /\bSEQ\s+"?([^\s"\\]+)/i.exec(s)?.[1] ?? "";
  const place = (p: Placed) => {
    if (object) object.images.push(p);
    else placed.push(p);
  };

  parcourir(xml, (e) => {
    if (e.type === "ouvre" && e.nom === "mc:Fallback" && !e.vide) fallback++;
    if (e.type === "ferme" && e.nom === "mc:Fallback") fallback = Math.max(0, fallback - 1);
    if (fallback > 0) return;
    if (e.type === "ouvre" && !e.vide && (e.nom === "w:del" || e.nom === "w:moveFrom")) deleted++;
    if (e.type === "ferme" && (e.nom === "w:del" || e.nom === "w:moveFrom")) deleted = Math.max(0, deleted - 1);
    const p = current() === undefined ? undefined : paras[current()!];

    if (e.type === "texte") {
      if (!p || deleted) return;
      if (inText) p.text += e.texte;
      else if (inInstr) instr += e.texte;
      return;
    }
    if (e.type === "ferme") {
      switch (e.nom) {
        case "w:p":
          stack.pop();
          break;
        case "w:t":
          inText = false;
          break;
        case "w:instrText":
          inInstr = false;
          if (p && !p.seq) p.seq = seqOf(instr);
          break;
        case "w:pPrChange":
          styleChange = Math.max(0, styleChange - 1);
          break;
        case "a:blip":
          inBlip = false;
          if (orphan) pic = null;
          orphan = false;
          break;
        case "pic:spPr":
          inPicShape = Math.max(0, inPicShape - 1);
          break;
        case "pic:pic":
          if (pic && drawing && pic.rid) drawing.pics.push(pic);
          pic = null;
          break;
        case "w:drawing": {
          const d = drawing;
          drawing = null;
          if (!d || deleted || current() === undefined) break;
          if (!d.pics.length && d.chart) skipped.charts++;
          const one = d.pics.length === 1;
          for (const x of d.pics) {
            const cx = one ? d.cx || x.cx : x.cx || d.cx;
            const cy = one ? d.cy || x.cy : x.cy || d.cy;
            place({ para: current()!, rid: x.rid, svgRid: x.svgRid, widthCm: cx ? cx / EMU_PER_CM : null, heightCm: cy ? cy / EMU_PER_CM : null, keepX: x.keepX, keepY: x.keepY, alt: d.alt });
          }
          break;
        }
        case "w:object": {
          const o = object;
          object = null;
          if (!o) break;
          if (/^(Equation|MathType|DSMT)/i.test(o.prog)) skipped.equations += o.images.length ? 1 : 0;
          else for (const x of o.images) place(x);
          break;
        }
      }
      return;
    }

    // An opening tag.
    switch (e.nom) {
      case "w:p":
        paras.push({ text: "", style: "", seq: "", images: 0 });
        if (!e.vide) stack.push(paras.length - 1);
        break;
      case "w:t":
        if (!e.vide) inText = true;
        break;
      case "w:tab":
        if (p && !deleted) p.text += " ";
        break;
      case "w:br":
      case "w:cr":
        if (p && !deleted) p.text += " ";
        break;
      case "w:noBreakHyphen":
        if (p && !deleted) p.text += "-";
        break;
      case "w:instrText":
        if (!e.vide) {
          inInstr = true;
          instr = "";
        }
        break;
      case "w:fldSimple":
        if (p && !p.seq) p.seq = seqOf(attr(e.attrs, "w:instr"));
        break;
      case "w:pPrChange":
        if (!e.vide) styleChange++;
        break;
      case "w:pStyle":
        if (p && !styleChange) p.style = attr(e.attrs, "w:val");
        break;
      case "w:drawing":
        drawing = { cx: 0, cy: 0, alt: "", pics: [], chart: false };
        break;
      case "wp:extent":
        if (drawing && !drawing.cx) {
          drawing.cx = Number(attr(e.attrs, "cx")) || 0;
          drawing.cy = Number(attr(e.attrs, "cy")) || 0;
        }
        break;
      case "wp:docPr":
        if (drawing) drawing.alt = clean(attr(e.attrs, "descr") || "");
        break;
      case "c:chart":
        if (drawing) drawing.chart = true;
        break;
      case "pic:pic":
        if (drawing) pic = { rid: "", svgRid: "", keepX: 1, keepY: 1, cx: 0, cy: 0 };
        break;
      case "pic:spPr":
        if (!e.vide) inPicShape++;
        break;
      case "a:ext":
        if (pic && inPicShape && !pic.cx && attr(e.attrs, "cx")) {
          pic.cx = Number(attr(e.attrs, "cx")) || 0;
          pic.cy = Number(attr(e.attrs, "cy")) || 0;
        }
        break;
      case "a:blip": {
        if (!drawing) break;
        const rid = attr(e.attrs, "r:embed");
        if (!rid) {
          if (attr(e.attrs, "r:link")) skipped.linked++;
          break;
        }
        // A picture fill outside pic:pic (a shape filled with an image) still counts.
        if (!pic) {
          pic = { rid, svgRid: "", keepX: 1, keepY: 1, cx: 0, cy: 0 };
          drawing.pics.push(pic);
          orphan = true;
          inBlip = true;
          break;
        }
        pic.rid = rid;
        if (!e.vide) inBlip = true;
        break;
      }
      case "asvg:svgBlip":
        if (pic && inBlip) pic.svgRid = attr(e.attrs, "r:embed");
        break;
      case "a:srcRect":
        if (pic) {
          const n = (k: string) => Math.max(0, Number(attr(e.attrs, k)) || 0) / 100_000;
          pic.keepX = Math.max(0.01, 1 - n("l") - n("r"));
          pic.keepY = Math.max(0.01, 1 - n("t") - n("b"));
        }
        break;
      case "w:object":
        object = { prog: "", images: [] };
        break;
      case "o:OLEObject":
        if (object) object.prog = attr(e.attrs, "ProgID");
        break;
      case "v:shape":
        vmlShape = vmlSize(attr(e.attrs, "style"));
        break;
      case "v:imagedata": {
        const rid = attr(e.attrs, "r:id") || attr(e.attrs, "o:relid");
        if (!rid || current() === undefined || deleted || drawing) break;
        place({ para: current()!, rid, svgRid: "", widthCm: vmlShape[0], heightCm: vmlShape[1], keepX: 1, keepY: 1, alt: clean(attr(e.attrs, "o:title")) });
        break;
      }
    }
  });
  for (const x of placed) paras[x.para]!.images++;
  return { paras, placed, skipped };
}

/** Whether a paragraph is a figure caption (not a table's). */
function isFigureCaption(p: Para, styles: Styles): boolean {
  const t = clean(p.text);
  if (!t) return false;
  if (NOT_FIGURE.test(t) || /^(tab|eq|éq)/i.test(p.seq)) return false;
  if (FIGURE_CAPTION.test(t)) return true;
  if (p.seq && /^(fig|illus|image|photo|planche|plate|abb)/i.test(p.seq)) return true;
  return isCaptionStyle(p.style, styles) && t.length >= 3;
}

/**
 * The caption of the image in paragraph `i`: in the preferred direction first (the one the
 * document uses), then the other. Paragraphs of other images (sub-figures side by side) and short
 * labels « (a) » are passed over; text that is not a caption stops the search.
 */
function captionFor(paras: Para[], i: number, isCap: (k: number) => boolean, below: boolean): { at: number; sub: string } | null {
  const own = paras[i]!;
  const ownText = clean(own.text);
  if (ownText && isCap(i)) return { at: i, sub: "" };
  let sub = SUB_LABEL.exec(ownText)?.[1] ?? "";
  const look = (dir: 1 | -1): number | null => {
    for (let k = i + dir, n = 0; k >= 0 && k < paras.length && n < 10; k += dir, n++) {
      const p = paras[k]!;
      const t = clean(p.text);
      if (isCap(k)) return k;
      if (p.images) continue;
      if (!t) continue;
      const m = SUB_LABEL.exec(t);
      if (m && t.length <= 80) {
        if (dir === 1 && !sub && n === 0) sub = m[1]!;
        continue;
      }
      return null;
    }
    return null;
  };
  // The other way, a caption next to another image on its own side is that image's.
  const mine = (k: number | null, side: 1 | -1): number | null => {
    if (k === null) return null;
    for (let j = k + side, n = 0; j >= 0 && j < paras.length && n < 3; j += side, n++) {
      if (paras[j]!.images) return j === i ? k : null;
      if (clean(paras[j]!.text)) return k;
    }
    return k;
  };
  const at = (below ? look(1) : look(-1)) ?? (below ? mine(look(-1), -1) : mine(look(1), 1));
  return at === null ? null : { at, sub };
}

/** Number of a figure read in its caption (« Figure 2.4 : … » → « 2.4 »). */
export function captionNumber(caption: string): string {
  const m = NUMBER.exec(clean(caption));
  return m ? m[1]!.replace(/[‑–]/g, "-") : "";
}

/** Every figure of a Word file, in the order of the text. Throws a French message for a file that cannot be read. */
export function extractFigures(bytes: Uint8Array): FiguresResult {
  const files = unzip(bytes);
  try {
    return figuresOf(files);
  } catch (e) {
    if (e instanceof FrenchError) throw e;
    throw new Error("Les figures de ce fichier Word n'ont pas pu être lues (fichier inhabituel ou abîmé) : ouvre-le dans Word et enregistre-le à nouveau.", { cause: e });
  }
}

class FrenchError extends Error {}

function figuresOf(files: Record<string, Uint8Array>): FiguresResult {
  const docXml = files["word/document.xml"];
  if (!docXml) throw new FrenchError("Ce fichier n'est pas un document Word (.docx) : word/document.xml est absent.");
  const styles = lireStyles(files["word/styles.xml"] ? strFromU8(files["word/styles.xml"]) : undefined);
  const rels = readRelationships(files["word/_rels/document.xml.rels"] ? strFromU8(files["word/_rels/document.xml.rels"]) : undefined);
  const { paras, placed, skipped } = scan(strFromU8(docXml));

  const caps = new Map<number, boolean>();
  const isCap = (k: number) => {
    let v = caps.get(k);
    if (v === undefined) caps.set(k, (v = isFigureCaption(paras[k]!, styles)));
    return v;
  };
  // Where does this document put its captions? Below the figure unless most are above.
  let below = 0;
  let above = 0;
  for (let k = 0; k < paras.length; k++) {
    if (!isCap(k) || paras[k]!.images) continue;
    const near = (dir: 1 | -1) => {
      for (let j = k + dir, n = 0; j >= 0 && j < paras.length && n < 3; j += dir, n++) {
        if (paras[j]!.images) return true;
        if (clean(paras[j]!.text)) return false;
      }
      return false;
    };
    if (near(-1)) below++;
    else if (near(1)) above++;
  }
  const captionsBelow = below >= above;

  type Found = { use: FigureUse; capAt: number | null; sub: string; p: Placed; media: string; previewMedia: string };
  const found: Found[] = [];
  for (const p of placed) {
    const main = rels.get(p.svgRid || p.rid) ?? rels.get(p.rid);
    if (main === "external") {
      skipped.linked++;
      continue;
    }
    if (!main || !files[main]) {
      skipped.missing++;
      continue;
    }
    const fallback = p.svgRid ? rels.get(p.rid) : undefined;
    const c = captionFor(paras, p.para, isCap, captionsBelow);
    const caption = c ? clean(paras[c.at]!.text) : "";
    found.push({
      use: { caption, number: captionNumber(caption), widthCm: p.widthCm, heightCm: p.heightCm },
      capAt: c?.at ?? null,
      sub: c?.sub ?? "",
      p,
      media: main,
      previewMedia: fallback && fallback !== "external" && files[fallback] ? fallback : "",
    });
  }

  // Captions written with a SEQ field not yet updated by Word have no number: counted here.
  let count = 0;
  const seen = new Map<number, string>();
  for (const f of found) {
    if (f.capAt === null) continue;
    if (!seen.has(f.capAt)) {
      count++;
      seen.set(f.capAt, f.use.number || (paras[f.capAt]!.seq ? String(count) : ""));
    }
    if (!f.use.number) f.use.number = seen.get(f.capAt)!;
    else count = Number(f.use.number) || count;
  }

  // One figure per image file, its places in the text in order.
  const byMedia = new Map<string, Figure>();
  const order: Figure[] = [];
  const parts = new Map<Figure, { capAt: number | null; sub: string }>();
  for (const f of found) {
    let fig = byMedia.get(f.media);
    if (!fig) {
      const data = files[f.media]!;
      const format = imageFormat(data, f.media);
      const previewBytes = f.previewMedia ? files[f.previewMedia]! : null;
      const previewFormat = previewBytes ? imageFormat(previewBytes, f.previewMedia) : null;
      fig = {
        media: f.media,
        ext: (/\.([A-Za-z0-9]+)$/.exec(f.media)?.[1] ?? (format === "jpeg" ? "jpg" : format)).toLowerCase(),
        format,
        mime: MIME[format],
        vector: VECTOR.has(format),
        previewable: SHOWN.has(format),
        bytes: data,
        preview: previewBytes && previewFormat && SHOWN.has(previewFormat) ? { bytes: previewBytes, mime: MIME[previewFormat] } : null,
        pixels: VECTOR.has(format) ? null : pixelSize(data, format),
        uses: [],
        caption: "",
        captions: [],
        number: "",
        part: "",
        widthCm: null,
        heightCm: null,
        dpi: null,
        alt: f.p.alt,
      };
      byMedia.set(f.media, fig);
      order.push(fig);
      parts.set(fig, { capAt: f.capAt, sub: f.sub });
    }
    fig.uses.push(f.use);
    if (f.use.caption && !fig.captions.includes(f.use.caption)) fig.captions.push(f.use.caption);
    if (!fig.caption && f.use.caption) {
      fig.caption = f.use.caption;
      fig.number = f.use.number;
      parts.set(fig, { capAt: f.capAt, sub: f.sub });
    }
    if (!fig.alt) fig.alt = f.p.alt;
    // The largest printed size decides the resolution (the worst case).
    const w = f.use.widthCm;
    const h = f.use.heightCm;
    if (w && h && (!fig.widthCm || w * h > fig.widthCm * (fig.heightCm ?? 0))) {
      fig.widthCm = w;
      fig.heightCm = h;
      if (fig.pixels) fig.dpi = dpiAt({ width: fig.pixels.width * f.p.keepX, height: fig.pixels.height * f.p.keepY }, w, h);
    }
  }

  // Several images under one caption: sub-figures a, b, c (or the letters written under them).
  const groups = new Map<number, Figure[]>();
  for (const fig of order) {
    const at = parts.get(fig)?.capAt;
    if (at === null || at === undefined || !fig.caption) continue;
    groups.set(at, [...(groups.get(at) ?? []), fig]);
  }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const letters = g.map((f) => parts.get(f)?.sub ?? "");
    const distinct = new Set(letters.filter(Boolean)).size === g.length;
    g.forEach((f, i) => (f.part = distinct ? letters[i]! : String.fromCharCode(97 + i)));
  }
  return { figures: order, skipped };
}

// ---- Files to hand to a journal -------------------------------------------------------------------

/** A file name Windows accepts (no \ / : * ? " < > |, no final dot or space), at most `max` characters. */
export function safeFileName(s: string, max = 80): string {
  let out = s
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex -- control characters are refused by Windows
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (out.length > max) {
    const cut = out.slice(0, max);
    const space = cut.lastIndexOf(" ");
    out = space > max * 0.6 ? cut.slice(0, space) : cut;
  }
  return out.replace(/[ .]+$/, "").trim();
}

/** The caption without its « Figure 3 : » (the start of the text, for a file name). */
export function captionText(caption: string): string {
  return clean(caption).replace(new RegExp(`^${FIGURE_LABEL}\\s*(\\d+(?:[.\\-‑–]\\d+)*)?\\s*[a-z]?\\s*[:.\\-‑–—)]*\\s*`, "i"), "");
}

const pad = (n: string) => (/^\d+$/.test(n) ? n.padStart(2, "0") : n);

/** « Figure 03 », « Figure 2.4b », « Image 05 » (an image without a caption: its rank). */
export function figureLabel(fig: Figure, index: number): string {
  return fig.number ? `Figure ${pad(fig.number)}${fig.part}` : `Image ${String(index + 1).padStart(2, "0")}`;
}

/** « Figure 3 », « Figure 2.4b », « Image 2 »: the name shown (not padded). */
export function figureTitle(fig: Figure, index: number): string {
  return fig.number ? `Figure ${fig.number}${fig.part}` : `Image ${index + 1}`;
}

/** « Figure 03 - Module complexe des enrobés.png »: the label, the start of the caption, the original extension. */
export function figureFileName(fig: Figure, index: number): string {
  const label = figureLabel(fig, index);
  const short = safeFileName(captionText(fig.caption), 60).replace(/[,;:.]+$/, "").trim();
  return `${safeFileName(short ? `${label} - ${short}` : label, 90)}.${fig.ext}`;
}

/** The captions, one after the other, as journals ask for them (Windows line ends). */
export function captionsText(figures: readonly Figure[], title: string, source: string): string {
  const lines = [`Légendes des figures — ${title}`, `D'après ${source}`, ""];
  const done = new Set<string>();
  for (const f of figures)
    for (const c of f.captions) {
      if (done.has(c)) continue;
      done.add(c);
      lines.push(c, "");
    }
  if (done.size === 0) lines.push("(aucune légende trouvée)", "");
  return "\uFEFF" + lines.join("\r\n");
}

/** Names of the figures in the zip: their file names, made distinct. */
export function zipNames(figures: readonly Figure[]): string[] {
  const used = new Set<string>(["legendes.txt"]);
  return figures.map((f, i) => {
    const name = figureFileName(f, i);
    let out = name;
    for (let n = 2; used.has(out.toLowerCase()); n++) out = name.replace(/(\.[^.]+)$/, ` (${n})$1`);
    used.add(out.toLowerCase());
    return out;
  });
}

/** The zip of the figures and `legendes.txt` (images stored as they are: already compressed). */
export function figuresZip(figures: readonly Figure[], title: string, source: string, date: Date = new Date()): Uint8Array {
  const names = zipNames(figures);
  const entries: Zippable = {};
  figures.forEach((f, i) => {
    const packed = f.format === "png" || f.format === "jpeg" || f.format === "gif" || f.format === "webp";
    entries[names[i]!] = [f.bytes, { level: packed ? 0 : 6, mtime: date }];
  });
  entries["legendes.txt"] = [strToU8(captionsText(figures, title, source)), { level: 6, mtime: date }];
  return zipSync(entries);
}

/** The name of the zip: « Figures - These.zip ». */
export const zipName = (docxName: string) => `Figures - ${safeFileName(docxName.replace(/\.docx$/i, ""), 60) || "manuscrit"}.zip`;

// ---- The PDF exported beside the Word file -----------------------------------------------------

export interface FolderFile {
  name: string;
  lastModified: number;
}

const baseName = (n: string) =>
  n
    .replace(/\.[^.]+$/, "")
    .normalize("NFC")
    .toLowerCase()
    .trim();

/**
 * The PDF of a manuscript in its folder: the one with the Word file's name (« These.pdf » for
 * « These.docx »), else the most recent PDF. Null when the folder has none.
 */
export function pickManuscriptPdf<T extends FolderFile>(files: readonly T[], docxName: string): { file: T; sameName: boolean } | null {
  const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) && !f.name.startsWith("~$") && !f.name.startsWith("."));
  if (!pdfs.length) return null;
  const want = baseName(docxName);
  const same = pdfs.find((f) => baseName(f.name) === want);
  if (same) return { file: same, sameName: true };
  return { file: [...pdfs].sort((a, b) => b.lastModified - a.lastModified || a.name.localeCompare(b.name))[0]!, sameName: false };
}

/** The PDF was made before the last save of the Word file (two minutes allowed: Word saves while exporting). */
export const pdfOlderThanDocx = (pdfDate: number, docxDate: number): boolean => pdfDate > 0 && docxDate > 0 && pdfDate < docxDate - 120_000;
