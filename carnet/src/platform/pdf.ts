/**
 * PDF reading for the reader page: pdf.js (Mozilla, Apache-2.0), loaded only when a PDF is opened,
 * and a copy of each opened PDF kept on this device (Cache Storage) so that it opens again without
 * looking for it — on the phone above all. The copy never leaves the device: it is not synced.
 */
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { prefs } from "./prefs";
import { contentText, hasText, mergeTexts, ocrTextContent } from "../core/annotations/ocr";
import { ocrOf } from "./ocrStore";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
export type PdfDocument = Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>;
export type PdfPage = Awaited<ReturnType<PdfDocument["getPage"]>>;

let lib: Promise<PdfJs> | null = null;

export function pdfjs(): Promise<PdfJs> {
  lib ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
    m.GlobalWorkerOptions.workerSrc = workerUrl;
    return m;
  });
  return lib;
}

export async function openPdf(bytes: Uint8Array): Promise<PdfDocument> {
  const m = await pdfjs();
  // No font fetched from the network: everything comes from the file. The image decoders of
  // scans (JBIG2, CCITT, JPEG 2000) and of ICC colours are served by the site (vite.config.ts).
  return m.getDocument({ data: bytes.slice(), wasmUrl: new URL("pdf-wasm/", document.baseURI).href }).promise;
}

/** The PDF's own text of every page. */
export async function nativeTexts(doc: PdfDocument): Promise<string[]> {
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push(contentText((await (await doc.getPage(i)).getTextContent()).items as { str?: string; hasEOL?: boolean }[]));
  return out;
}

/** Plain text of every page (for the search in the document): the text recognised on a scanned page. */
export async function pagesText(doc: PdfDocument): Promise<string[]> {
  return mergeTexts(await nativeTexts(doc), await ocrOf(doc.fingerprints[0] ?? ""));
}

/**
 * The text content of a page as the reader uses it: the PDF's own, or, on a page without text, the
 * one recognised on it by OCR (placed like the PDF's: the text layer, the highlights, the checks).
 */
export async function pageTextContent(doc: PdfDocument, page: PdfPage): Promise<Awaited<ReturnType<PdfPage["getTextContent"]>>> {
  const own = await page.getTextContent();
  if (hasText(contentText(own.items as { str?: string; hasEOL?: boolean }[]))) return own;
  const read = (await ocrOf(doc.fingerprints[0] ?? ""))?.pages[page.pageNumber];
  return read ? (ocrTextContent(read, page.getViewport({ scale: 1 })) as unknown as typeof own) : own;
}

/** The document as the core reads it (`checkAnchors`, `anchorPassages`…), with the text recognised by OCR. */
export function withRecognisedText(doc: PdfDocument) {
  return {
    numPages: doc.numPages,
    getPage: async (n: number) => {
      const page = await doc.getPage(n);
      return {
        view: page.view,
        rotate: page.rotate,
        getTextContent: () => pageTextContent(doc, page),
        getAnnotations: () => page.getAnnotations(),
        getViewport: (o: { scale: number }) => page.getViewport(o),
      };
    },
  };
}

/** A box of a page (fractions) as a PNG image, about 1600 px wide for a full page width. */
export async function zoneImage(doc: PdfDocument, pageNumber: number, [x, y, w, h]: [number, number, number, number]): Promise<Blob | null> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(4, 1600 / base.width) });
  const full = document.createElement("canvas");
  full.width = Math.floor(vp.width);
  full.height = Math.floor(vp.height);
  await page.render({ canvas: full, viewport: vp }).promise;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(w * full.width));
  out.height = Math.max(1, Math.round(h * full.height));
  out.getContext("2d")?.drawImage(full, Math.round(x * full.width), Math.round(y * full.height), out.width, out.height, 0, 0, out.width, out.height);
  full.width = full.height = 0;
  return new Promise((done) => out.toBlob(done, "image/png"));
}

/**
 * A part of a page (fractions `[x0, y0, x1, y1]`) drawn `width` CSS pixels wide, sharp on the
 * screen (the previews of a passage): only that part is drawn.
 */
export async function pageCrop(doc: PdfDocument, pageNumber: number, [x0, y0, x1, y1]: readonly [number, number, number, number], width: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vp = page.getViewport({ scale: (width * dpr) / ((x1 - x0) * base.width) });
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round((x1 - x0) * vp.width));
  c.height = Math.max(1, Math.round((y1 - y0) * vp.height));
  await page.render({ canvas: c, viewport: vp, transform: [1, 0, 0, 1, -x0 * vp.width, -y0 * vp.height] }).promise;
  return c;
}

// ---- The demonstration ------------------------------------------------------------------------

/** The PDFs of the demonstration (`?demo`), on the site: fictional articles, never kept. */
const DEMO_PDFS = ["Bernard2017.pdf", "Martin2019.pdf", "Fournier1988.pdf"];

/** The address of a demonstration PDF, for the file named by a reference (null: not one of them). */
export const demoPdfUrl = (fichier: string | undefined): string | null => (fichier && DEMO_PDFS.includes(fichier) ? `${import.meta.env.BASE_URL}demo/${fichier}` : null);

/** The bytes of a demonstration PDF (null when it is not one, or cannot be fetched). */
export async function demoPdfBytes(fichier: string | undefined): Promise<Uint8Array | null> {
  const url = demoPdfUrl(fichier);
  if (!url) return null;
  try {
    const res = await fetch(url);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// ---- The copy kept on this device -----------------------------------------------------------

const CACHE = "pdf-sur-cet-appareil";
const key = (ref: string) => new Request(`/__pdf__/${encodeURIComponent(ref)}`);

export async function keepPdf(ref: string, bytes: Uint8Array, name: string): Promise<void> {
  if (!("caches" in globalThis)) return;
  try {
    await (await caches.open(TEXTS)).delete(key(ref));
    const c = await caches.open(CACHE);
    await c.put(
      key(ref),
      new Response(bytes.slice(), {
        headers: {
          "content-type": "application/pdf",
          "x-nom": encodeURIComponent(name),
        },
      }),
    );
  } catch {
    // Storage full or refused: the PDF will simply be asked for again.
  }
}

export async function keptPdf(ref: string): Promise<{ bytes: Uint8Array; name: string } | null> {
  if (!("caches" in globalThis)) return null;
  try {
    const r = await (await caches.open(CACHE)).match(key(ref));
    if (!r) return null;
    return {
      bytes: new Uint8Array(await r.arrayBuffer()),
      name: decodeURIComponent(r.headers.get("x-nom") ?? ""),
    };
  } catch {
    return null;
  }
}

export async function forgetPdf(ref: string): Promise<void> {
  if (!("caches" in globalThis)) return;
  try {
    await (await caches.open(CACHE)).delete(key(ref));
    await (await caches.open(TEXTS)).delete(key(ref));
  } catch {
    // nothing kept
  }
}

/** References whose PDF is kept on this device. */
export async function keptPdfs(): Promise<Set<string>> {
  if (!("caches" in globalThis)) return new Set();
  try {
    const keys = await (await caches.open(CACHE)).keys();
    return new Set(keys.map((r) => decodeURIComponent(new URL(r.url).pathname.replace("/__pdf__/", ""))));
  } catch {
    return new Set();
  }
}

// ---- Their text, for searching all of them -----------------------------------------------------

/** The text of each kept PDF, page by page, extracted once and kept beside it. */
const TEXTS = "pdf-texte-sur-cet-appareil";

/**
 * The pages' text of the PDF kept for a reference (null when none is kept). `fallback` gives the
 * bytes when the PDF is not kept (the demonstration's PDF, on the site).
 */
export async function pdfTexts(ref: string, fallback?: () => Promise<Uint8Array | null>): Promise<string[] | null> {
  const store = "caches" in globalThis ? await caches.open(TEXTS).catch(() => null) : null;
  const hit = await store?.match(key(ref)).catch(() => undefined);
  if (hit) return (await hit.json()) as string[];
  const bytes = (await keptPdf(ref))?.bytes ?? (await fallback?.()) ?? null;
  if (!bytes) return null;
  const doc = await openPdf(bytes);
  try {
    const texts = await pagesText(doc);
    await store?.put(key(ref), new Response(JSON.stringify(texts), { headers: { "content-type": "application/json" } })).catch(() => undefined);
    return texts;
  } finally {
    void doc.loadingTask.destroy();
  }
}

/** The text kept for searching every PDF, read again (after an OCR: the pages read have text now). */
export async function forgetPdfText(ref: string): Promise<void> {
  if (!("caches" in globalThis)) return;
  await (await caches.open(TEXTS)).delete(key(ref)).catch(() => undefined);
}

// ---- Highlights checked against the text of their PDF ---------------------------------------------

let measurer: CanvasRenderingContext2D | null | undefined;
const widthsSeen = new Map<string, number>();

/**
 * Widths of the letters of `s` in the font the text layer of pdf.js uses for it (the one the
 * selection was made on): the places of the letters inside a piece of text, as on screen.
 */
export function letterWidths(s: string, fontFamily: string): number[] {
  if (measurer === undefined) measurer = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  const ctx = measurer;
  if (!ctx) return [];
  ctx.font = `100px ${fontFamily}`;
  const out: number[] = [];
  for (let k = 0; k < s.length; k++) {
    const c = s[k]!;
    const id = `${fontFamily}\u0000${c}`;
    let w = widthsSeen.get(id);
    if (w === undefined) {
      w = ctx.measureText(c).width;
      widthsSeen.set(id, w);
    }
    out.push(w);
  }
  return out;
}

const demoMode = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
const CHECKED = demoMode ? "carnet.demo.ancrage" : "carnet.ancrage";
const checkedMap = (): Record<string, string> => {
  try {
    const v = JSON.parse(prefs.get(CHECKED) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
};

/** The highlights of this reference were checked on this device against this PDF (`fingerprint`). */
export const anchorsChecked = (ref: string, fingerprint: string, version: number): boolean => checkedMap()[ref] === `${fingerprint}:${version}`;

export function markAnchorsChecked(ref: string, fingerprint: string, version: number): void {
  prefs.set(CHECKED, JSON.stringify({ ...checkedMap(), [ref]: `${fingerprint}:${version}` }));
}
