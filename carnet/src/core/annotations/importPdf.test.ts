import { describe, expect, it } from "vitest";
import { addFoundNotes, importId, nearestColor, readPdfNotes } from "./importPdf";
import { removeAnnotation } from "./model";

/** A one-page PDF with notes as Acrobat or Zotero leave them. */
function annotatedPdf(): Uint8Array {
  const stream = "BT /F1 12 Tf 60 700 Td (The modulus drops) Tj 0 -20 Td (at high temperature) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> /Annots [6 0 R 7 0 R 8 0 R 9 0 R 10 0 R] >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    // Green highlight over two lines, with a comment.
    "<< /Type /Annot /Subtype /Highlight /Rect [58 676 200 714] /QuadPoints [58 714 170 714 58 698 170 698 58 694 175 694 58 678 175 678] /C [0 0.8 0.2] /Contents (Key result) /T (Lucas) /M (D:20261201093000Z) /F 4 >>",
    // Sticky note.
    "<< /Type /Annot /Subtype /Text /Rect [500 600 520 620] /Contents (Check the units) /C [1 1 0] /F 4 >>",
    // Red strike-out: a criticism.
    "<< /Type /Annot /Subtype /StrikeOut /Rect [60 696 110 712] /QuadPoints [60 712 110 712 60 698 110 698] /C [1 0 0] /F 4 >>",
    // A box around a figure.
    "<< /Type /Annot /Subtype /Square /Rect [100 300 400 500] /C [0 0 1] /F 4 >>",
    // An empty sticky note: nothing to import.
    "<< /Type /Annot /Subtype /Text /Rect [10 10 30 30] /F 4 >>",
  ];
  let s = "%PDF-1.4\n";
  const pos: number[] = [];
  objects.forEach((o, i) => {
    pos.push(s.length);
    s += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = s.length;
  s += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${pos.map((q) => `${String(q).padStart(10, "0")} 00000 n \n`).join("")}`;
  return new TextEncoder().encode(s + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
}

describe("notes already in a PDF", () => {
  it("nearest colour", () => {
    expect(nearestColor([255, 255, 0])).toBe("jaune");
    expect(nearestColor([0.2, 0.8, 0.2])).toBe("vert");
    expect(nearestColor([30, 120, 255])).toBe("bleu");
    expect(nearestColor([255, 0, 0])).toBe("rose");
    expect(nearestColor([255, 120, 200])).toBe("rose");
    expect(nearestColor([140, 80, 220])).toBe("violet");
    expect(nearestColor(null)).toBe("jaune");
  });

  it("reads highlights with their text, sticky notes, strike-outs and boxes, read by pdf.js", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({ data: annotatedPdf(), verbosity: 0 }).promise;
    const found = await readPdfNotes(doc as never);
    await doc.loadingTask.destroy();
    expect(found.map((f) => [f.kind, f.color, f.quote, f.note])).toEqual([
      ["surlignage", "vert", "The modulus drops at high temperature", "Key result"],
      ["note", "jaune", "", "Check the units"],
      ["surlignage", "rose", "The modulus", ""],
      ["zone", "bleu", "", ""],
    ]);
    expect(found[0]!.boxes).toEqual([
      [0.0967, 0.1075, 0.1867, 0.02],
      [0.0967, 0.1325, 0.195, 0.02],
    ]);
    expect(found[3]!.boxes).toEqual([[0.1667, 0.375, 0.5, 0.25]]);
    expect(found[0]!.date).toBe("2026-12-01T09:30:00Z");
    expect(found[0]!.id).toBe(importId(1, found[0]!.boxes[0]!, "surlignage"));

    // Once only; a note deleted after an import does not come back.
    const empty = { reference: "BIB-001", pdf: null, annotations: [] };
    const first = addFoundNotes(empty, found, "2026-12-05T00:00:00Z");
    expect(first.added).toBe(4);
    expect(first.doc.annotations[0]).toMatchObject({ created: "2026-12-01T09:30:00Z", kind: "surlignage" });
    expect(addFoundNotes(first.doc, found, "2026-12-06T00:00:00Z").added).toBe(0);
    const less = removeAnnotation(first.doc, found[1]!.id);
    expect(addFoundNotes(less, found, "2026-12-06T00:00:00Z").added).toBe(0);
  });
});
