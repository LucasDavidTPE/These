import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readOutline } from "./outline";

describe("outline of a PDF", () => {
  it("reads the bookmarks of the demo PDF, with page and height, through pdf.js", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync("public/demo/Bernard2017.pdf")), verbosity: 0 }).promise;
    const outline = await readOutline(doc as never);
    await doc.loadingTask.destroy();
    expect(outline.map((o) => [o.title, o.page, o.depth])).toEqual([
      ["Abstract", 1, 0],
      ["1. Introduction", 1, 0],
      ["2. Materials and method", 1, 0],
      ["3. The model", 1, 0],
      ["4. Results", 2, 0],
      ["5. Discussion", 2, 0],
      ["6. Conclusion", 2, 0],
      ["References (fictional)", 2, 0],
    ]);
    expect(outline[0]!.y).toBeCloseTo(0.1877, 3);
    expect(outline[4]!.y).toBeCloseTo(0.0784, 3);
  });

  it("nested entries, depth limit, broken destinations", async () => {
    const page = { view: [0, 0, 600, 800] };
    const doc = {
      getOutline: async () => [
        { title: " Part  I ", dest: "p1", items: [{ title: "Chapter 1", dest: [1, { name: "FitH" }, 400], items: [{ title: "Too deep", dest: [1, { name: "Fit" }], items: [] }] }] },
        { title: "Lost", dest: "nowhere", items: [] },
        { title: "", dest: null, items: [] },
      ],
      getDestination: async (id: string) => (id === "p1" ? [0, { name: "XYZ" }, 0, 800, 0] : null),
      getPageIndex: async () => 0,
      getPage: async () => page,
    };
    expect(await readOutline(doc as never, 2)).toEqual([
      { title: "Part I", depth: 0, page: 1, y: 0 },
      { title: "Chapter 1", depth: 1, page: 2, y: 0.5 },
      { title: "Lost", depth: 0, page: null, y: 0 },
    ]);
  });
});
