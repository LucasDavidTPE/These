/**
 * PDF reading for the reader page: pdf.js (Mozilla, Apache-2.0), loaded only when a PDF is opened,
 * and a copy of each opened PDF kept on this device (Cache Storage) so that it opens again without
 * looking for it — on the phone above all. The copy never leaves the device: it is not synced.
 */
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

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
  // No font or image fetched from the network: everything comes from the file.
  return m.getDocument({ data: bytes.slice() }).promise;
}

/** Plain text of every page (for the search in the document). */
export async function pagesText(doc: PdfDocument): Promise<string[]> {
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    out.push(tc.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : "") : "")).join(""));
  }
  return out;
}

// ---- The copy kept on this device -----------------------------------------------------------

const CACHE = "pdf-sur-cet-appareil";
const key = (ref: string) => new Request(`/__pdf__/${encodeURIComponent(ref)}`);

export async function keepPdf(ref: string, bytes: Uint8Array, name: string): Promise<void> {
  if (!("caches" in globalThis)) return;
  try {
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
