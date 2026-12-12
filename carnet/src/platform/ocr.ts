/**
 * Text recognition (OCR) of scanned pages, on this device: Tesseract compiled to WebAssembly
 * (tesseract.js, Apache-2.0), loaded only the first time it is used, served by the site itself
 * (`ocr/<version>/`, see vite.config.ts) and kept by the service worker for working offline.
 * Nothing is sent anywhere: the pages are drawn here, read in a Web Worker, their words kept here.
 */
import { fromTesseract, withPage, type OcrDoc, type OcrLang, type OcrPage, type TesseractBlock } from "../core/annotations/ocr";
import type { PdfDocument } from "./pdf";
import { ocrOf, saveOcr } from "./ocrStore";

type Tesseract = typeof import("tesseract.js");
type TWorker = Awaited<ReturnType<Tesseract["createWorker"]>>;

let engine: { worker: TWorker; langs: OcrLang } | null = null;

/** WebAssembly SIMD (every recent browser; an old phone gets the plain engine). */
function simd(): boolean {
  try {
    // A module of one function using a v128 instruction (the test of wasm-feature-detect).
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch {
    return false;
  }
}

export interface OcrProgress {
  /** Pages read so far, out of `total`; `page` is the one being read. */
  done: number;
  total: number;
  page: number;
  /** « moteur » while the engine and its language are downloaded (the first time), then « lecture ». */
  step: "moteur" | "lecture";
  /** Progress inside the page being read (0 to 1). */
  part: number;
}

async function startEngine(langs: OcrLang, onStep: (part: number) => void): Promise<TWorker> {
  if (engine?.langs === langs) return engine.worker;
  await stopEngine();
  const { default: T } = await import("tesseract.js/dist/tesseract.esm.min.js");
  const base = new URL(__OCR_DIR__, document.baseURI).href;
  const worker = await T.createWorker(langs.split("+"), T.OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}${simd() ? "tesseract-core-simd-lstm.js" : "tesseract-core-lstm.js"}`,
    langPath: base.replace(/\/$/, ""),
    // The service worker keeps these files: no second copy in IndexedDB.
    cacheMethod: "none",
    // A worker from a blob: address would be refused by the site's CSP (worker-src 'self').
    workerBlobURL: false,
    gzip: true,
    logger: (m) => {
      if (m.status === "recognizing text") listener?.(m.progress);
      else onStep(m.progress);
    },
  });
  engine = { worker, langs };
  return worker;
}

let listener: ((part: number) => void) | null = null;

async function stopEngine(): Promise<void> {
  const e = engine;
  engine = null;
  await e?.worker.terminate().catch(() => undefined);
}

/** The largest image read: about 2000 px wide (240 dpi for A4), smaller on a phone. */
const MAX_PIXELS = 7_000_000;

async function drawn(doc: PdfDocument, n: number, width: number): Promise<{ canvas: HTMLCanvasElement; dpi: number }> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(width / base.width, Math.sqrt(MAX_PIXELS / (base.width * base.height)), 5);
  const vp = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  await page.render({ canvas, viewport: vp, background: "#ffffff" }).promise;
  return { canvas, dpi: Math.round(72 * scale) };
}

export class OcrCancelled extends Error {}

/**
 * Reads the pages given, one after the other, each one kept as soon as it is read (stopping keeps
 * the pages done). `signal` stops it: the engine is shut, the page being read is dropped.
 */
export async function recognise(
  doc: PdfDocument,
  pages: readonly number[],
  langs: OcrLang,
  onProgress: (p: OcrProgress) => void,
  signal: AbortSignal,
): Promise<{ doc: OcrDoc | null; msPerPage: number }> {
  const fingerprint = doc.fingerprints[0] ?? "";
  let current = await ocrOf(fingerprint);
  const total = pages.length;
  const abort = () => void stopEngine();
  signal.addEventListener("abort", abort);
  const started = performance.now();
  let timed = 0;
  let done = 0;
  try {
    onProgress({ done: 0, total, page: pages[0] ?? 1, step: "moteur", part: 0 });
    const worker = await startEngine(langs, (part) => onProgress({ done: 0, total, page: pages[0] ?? 1, step: "moteur", part }));
    const width = window.matchMedia?.("(pointer: coarse)").matches ? 1700 : 2000;
    let readFrom = performance.now();
    for (const n of pages) {
      if (signal.aborted) throw new OcrCancelled();
      listener = (part) => onProgress({ done, total, page: n, step: "lecture", part });
      onProgress({ done, total, page: n, step: "lecture", part: 0 });
      if (done === 0) readFrom = performance.now();
      const { canvas, dpi } = await drawn(doc, n, width);
      await worker.setParameters({ user_defined_dpi: String(dpi) });
      const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
      const read: OcrPage = { lines: fromTesseract((data as { blocks?: TesseractBlock[] | null }).blocks, canvas.width, canvas.height), lang: langs };
      canvas.width = canvas.height = 0;
      if (signal.aborted) throw new OcrCancelled();
      current = withPage(current, fingerprint, n, read, new Date().toISOString());
      await saveOcr(current);
      done++;
      timed = (performance.now() - readFrom) / done;
    }
    onProgress({ done, total, page: pages[pages.length - 1] ?? 1, step: "lecture", part: 1 });
    return { doc: current, msPerPage: Math.round(timed || (performance.now() - started) / Math.max(1, done)) };
  } catch (e) {
    if (signal.aborted) throw new OcrCancelled();
    throw e;
  } finally {
    listener = null;
    signal.removeEventListener("abort", abort);
  }
}

/** The engine let go when the reader is left (its memory: tens of megabytes). */
export const releaseOcr = (): Promise<void> => stopEngine();
