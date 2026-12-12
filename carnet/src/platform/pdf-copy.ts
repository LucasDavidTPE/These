/**
 * A copy of a scanned PDF carrying the text recognised on it, invisible over the image (as
 * Acrobat's OCR does): Edge, Zotero and the phone can then search and select it. Made with pdf-lib
 * (MIT), loaded only for this. Pages are not touched: the same images, boxes and sizes, the text
 * added on top in a separate content stream (so the highlights still fit). The copy keeps the
 * fingerprint of the original (its /ID), so the Carnet knows it as the same document.
 */
import { fingerprintBytes, GLYPH_WIDTH, invisibleText, type OcrDoc, type PageView } from "../core/annotations/ocr";

export class ProtectedPdf extends Error {}

export async function pdfWithText(bytes: Uint8Array, ocr: OcrDoc, views: readonly PageView[]): Promise<Uint8Array> {
  const { PDFDocument, PDFHexString, EncryptedPDFError } = await import("pdf-lib");
  let pdf: Awaited<ReturnType<typeof PDFDocument.load>>;
  try {
    pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (e instanceof EncryptedPDFError) throw new ProtectedPdf();
    throw e;
  }
  const ctx = pdf.context;
  // A font whose letters are all as wide (they are never drawn): each word fits its box exactly.
  const widths = Array.from({ length: 224 }, () => GLYPH_WIDTH);
  const font = ctx.register(
    ctx.obj({ Type: "Font", Subtype: "Type1", BaseFont: "Helvetica", Encoding: "WinAnsiEncoding", FirstChar: 32, LastChar: 255, Widths: widths }),
  );
  pdf.getPages().forEach((page, i) => {
    const read = ocr.pages[i + 1];
    const view = views[i];
    if (!read || !view) return;
    const name = page.node.newFontDictionaryKey("FOcr");
    const content = invisibleText(read, view, name.asString().slice(1));
    if (!content) return;
    // normalize(): the page's own content wrapped in q … Q, so ours starts from a clean state.
    page.node.normalize();
    page.node.setFontDictionary(name, font);
    page.node.addContentStream(ctx.register(ctx.flateStream(content)));
  });
  const id = fingerprintBytes(ocr.fingerprint);
  if (id) {
    const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    const changed = crypto.getRandomValues(new Uint8Array(16));
    ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(toHex(id)), PDFHexString.of(toHex(changed))]);
  }
  return pdf.save();
}
