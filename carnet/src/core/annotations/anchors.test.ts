import { describe, expect, it } from "vitest";
import { anchorSummary, applyCheck, boxesOf, checkAnchors, columnOf, commonLength, covers, findQuote, lettersUnder, locateQuote, pageLetters, samePlace, type PageText } from "./anchors";
import type { Annotation, AnnotationDoc, Box } from "./model";

const view = [0, 0, 600, 800];
/** A line of text at (x, y), its letters all as wide (6 units each). */
const line = (str: string, x: number, y: number) => ({ str, transform: [10, 0, 0, 10, x, y], width: str.length * 6, height: 10 });
const page1: PageText = {
  items: [
    line("Small samples do not see the same boundary conditions as the structure.", 60, 700),
    line("A specimen glued between two caps is held at both ends, while a layer", 60, 686),
    line("is held by the layers around it and by friction. Two specimens only.", 60, 672),
    line("The temperature field is also different from one test to the next one.", 60, 640),
    line("Two specimens only were tested for each material in this campaign.", 60, 600),
  ],
};
const empty: PageText = { items: [] };

const note = (id: string, page: number, quote: string, boxes: Box[]): Annotation => ({
  id,
  kind: "surlignage",
  page,
  color: "jaune",
  quote,
  note: "",
  tags: [],
  boxes,
  created: "t",
  modified: "t",
});
const docOf = (...annotations: Annotation[]): AnnotationDoc => ({ reference: "BIB-002", pdf: null, annotations });
const pdfOf = (...pages: (PageText & { rotate?: number })[]) => ({
  numPages: pages.length,
  getPage: async (n: number) => ({ view, rotate: pages[n - 1]!.rotate, getTextContent: async () => pages[n - 1]! }),
});
const right = (quote: string, p: PageText = page1) => locateQuote(p, view, quote)!;

describe("the letters of a page", () => {
  it("are compared without spaces, accents, case nor ligatures, each with its place", () => {
    const p = pageLetters({ items: [line("Éta ﬁn", 0, 10)] }, view);
    expect(p.text).toBe("etafin");
    // « f » and « i » come from one ligature: the same place.
    expect(p.at[3]!.x1).toBe(p.at[4]!.x1);
  });

  it("take the widths of the letters when given (a canvas in the browser)", () => {
    const narrow = pageLetters({ items: [line("iiWW", 0, 10)] }, view, (s) => [...s].map((c) => (c === "i" ? 1 : 3)));
    // 24 units for 1 + 1 + 3 + 3: the « W » are three times wider than the « i ».
    expect(narrow.at.map((g) => g.x2 - g.x1)).toEqual([3, 3, 9, 9]);
    // A wrong answer (not one width per letter) is ignored.
    const even = pageLetters({ items: [line("iiWW", 0, 10)] }, view, () => [1]);
    expect(even.at.map((g) => g.x2 - g.x1)).toEqual([6, 6, 6, 6]);
  });

  it("under some boxes: the words drawn there", () => {
    const p = pageLetters(page1, view);
    const boxes = right("glued between two caps");
    expect(lettersUnder(p, boxes)).toBe("gluedbetweentwocaps");
    expect(commonLength("gluedbetweentwocaps", "xgluedxbetween")).toBe(12);
  });
});

describe("checking a highlight", () => {
  it("boxes on the words cover the quote; boxes a line off do not", () => {
    const p = pageLetters(page1, view);
    const boxes = right("A specimen glued between two caps");
    expect(covers(p, boxes, "A specimen glued between two caps")).toBe(true);
    const off = boxes.map(([x, y, w, h]): Box => [x, y + 14 / 800, w, h]);
    expect(covers(p, off, "A specimen glued between two caps")).toBe(false);
    // A box over the whole paragraph covers the words, but much else: not a good place.
    expect(covers(p, [[0, 0.1, 1, 0.1]], "glued between two caps")).toBe(false);
  });

  it("finds every place of the words, or their ends when the middle differs", () => {
    const p = pageLetters(page1, view);
    expect(findQuote(p, "Two specimens only")).toHaveLength(2);
    expect(findQuote(p, "A specimen glued between three caps is held at both ends")).toHaveLength(1);
    expect(findQuote(p, "short")).toEqual([]);
  });

  it("one box per line across a line end", () => {
    const p = pageLetters(page1, view);
    const [hit] = findQuote(p, "while a layer is held by the layers");
    expect(boxesOf(p, hit![0], hit![1])).toHaveLength(2);
  });

  it("two places mostly the same are the same place", () => {
    const a: Box[] = [[0.1, 0.1, 0.4, 0.02]];
    expect(samePlace(a, [[0.11, 0.101, 0.39, 0.02]])).toBe(true);
    expect(samePlace(a, [[0.1, 0.2, 0.4, 0.02]])).toBe(false);
  });
});

describe("checking the highlights of a PDF", () => {
  it("keeps the good ones, puts back the misplaced, says which are missing", async () => {
    const good = note("a", 1, "glued between two caps", right("glued between two caps"));
    const lineOff = note("b", 1, "The temperature field is also different", right("A specimen glued between two caps"));
    const nowhere = note("c", 1, "A sentence that is not in this article", right("Small samples do not see"));
    const out = await checkAnchors(pdfOf(page1), docOf(good, lineOff, nowhere));
    expect(out.checked).toBe(3);
    expect(out.moved.map((m) => m.id)).toEqual(["b"]);
    expect(out.missing).toEqual(["c"]);
    const b = out.doc.annotations.find((x) => x.id === "b")!;
    expect(b.boxes).toEqual(right("The temperature field is also different"));
    // The others are untouched (same objects).
    expect(out.doc.annotations.find((x) => x.id === "a")).toBe(good);
    expect(out.doc.annotations.find((x) => x.id === "c")).toBe(nowhere);
    expect(anchorSummary(out)).toBe("1 surlignage replacé sur le texte cité · 1 passage introuvable dans le texte du PDF");
  });

  it("words twice on the page: the place nearest to where it was", async () => {
    const [first, second] = findQuote(pageLetters(page1, view), "Two specimens only").map(([f, t]) => boxesOf(pageLetters(page1, view), f, t));
    // Half a line above the second place: put on the second, not the first.
    const near = second!.map(([x, y, w, h]): Box => [x, y - 8 / 800, w, h]);
    const out = await checkAnchors(pdfOf(page1), docOf(note("a", 1, "Two specimens only", near)));
    const placed = out.doc.annotations[0]!.boxes;
    expect(samePlace(placed, second!)).toBe(true);
    expect(samePlace(placed, first!)).toBe(false);
  });

  it("on another page when the words are not on the page given", async () => {
    const other: PageText = { items: [line("Nothing about the specimens on this page at all.", 60, 700)] };
    const out = await checkAnchors(pdfOf(other, page1), docOf(note("a", 1, "glued between two caps", [[0.1, 0.1, 0.3, 0.02]])));
    expect(out.moved).toEqual([{ id: "a", from: { page: 1, boxes: [[0.1, 0.1, 0.3, 0.02]] }, to: { page: 2, boxes: right("glued between two caps") } }]);
    expect(out.doc.annotations[0]).toMatchObject({ page: 2 });
  });

  it("leaves alone what it cannot check: scanned pages, turned pages, short quotes, zones", async () => {
    const zone: Annotation = { ...note("z", 1, "", [[0.1, 0.1, 0.5, 0.5]]), kind: "zone" };
    const doc = docOf(note("a", 1, "glued between two caps", [[0.5, 0.5, 0.1, 0.01]]), note("b", 2, "anything at all on a scan", [[0.1, 0.1, 0.2, 0.02]]), note("c", 3, "glued between two caps", [[0.5, 0.5, 0.1, 0.01]]), note("d", 3, "caps", [[0.5, 0.5, 0.1, 0.01]]), zone);
    const out = await checkAnchors(pdfOf(page1, empty, { ...page1, rotate: 90 }), doc);
    expect(out.moved.map((m) => m.id)).toEqual(["a"]);
    expect(out.checked).toBe(1);
    expect(out.scanned).toEqual([2]);
    expect(out.missing).toEqual([]);
    expect(anchorSummary({ moved: [], missing: [], scanned: [2] })).toBe("une page sans texte (PDF scanné ?)");
    expect(anchorSummary({ moved: [], missing: [], scanned: [] })).toBeNull();
  });

  it("a highlight whose boxes are only a little off (another device's fonts) is not moved", async () => {
    const exact = right("A specimen glued between two caps is held at both ends");
    const slightly = exact.map(([x, y, w, h]): Box => [x + 0.004, y + 0.002, w - 0.002, h]);
    const out = await checkAnchors(pdfOf(page1), docOf(note("a", 1, "A specimen glued between two caps is held at both ends", slightly)));
    expect(out.moved).toEqual([]);
    expect(out.doc.annotations[0]!.boxes).toBe(slightly);
  });

  it("nothing to check: the same document back", async () => {
    const doc = docOf();
    expect((await checkAnchors(pdfOf(page1), doc)).doc).toBe(doc);
  });
});

describe("applying the check", () => {
  const moved = { id: "b", from: { page: 1, boxes: [[0.1, 0.1, 0.2, 0.02]] as Box[] }, to: { page: 1, boxes: [[0.1, 0.3, 0.2, 0.02]] as Box[] } };
  it("moves only what is still where it was, keeps what was added meanwhile", () => {
    const b = note("b", 1, "The temperature field", [[0.1, 0.1, 0.2, 0.02]]);
    const added = note("new", 1, "added while checking", [[0.5, 0.5, 0.1, 0.02]]);
    const out = applyCheck(docOf(b, added), { moved: [moved], missing: [], checked: 1 }, "", 1);
    expect(out.annotations.map((a) => [a.id, a.boxes[0]![1]])).toEqual([
      ["b", 0.3],
      ["new", 0.5],
    ]);
    // Moved by hand in the meantime: left where the hand put it.
    const byHand = note("b", 1, "The temperature field", [[0.1, 0.7, 0.2, 0.02]]);
    const doc = docOf(byHand);
    expect(applyCheck(doc, { moved: [moved], missing: [], checked: 1 }, "", 1)).toBe(doc);
  });

  it("all found on another copy of the article: that copy becomes the PDF of the notes", () => {
    const doc: AnnotationDoc = { ...docOf(note("a", 1, "x", [])), pdf: { fingerprint: "old", pages: 11 } };
    expect(applyCheck(doc, { moved: [], missing: [], checked: 3 }, "ocr", 11).pdf).toEqual({ fingerprint: "ocr", pages: 11 });
    // One not found: maybe another article; the warning stays.
    expect(applyCheck(doc, { moved: [], missing: ["a"], checked: 3 }, "ocr", 11)).toBe(doc);
    // Nothing checked (a scan): nothing to say it is the same article.
    expect(applyCheck(doc, { moved: [], missing: [], checked: 0 }, "ocr", 11)).toBe(doc);
  });
});

describe("the column of a passage", () => {
  // A page 600 × 800, y upwards: two columns, x 60–290 and 310–540; one line at y = 700.
  const view = [0, 0, 600, 800];
  const run = (x: number, w: number, y = 700) => ({ str: "word", transform: [10, 0, 0, 10, x, y], width: w, height: 10 });
  const content = { items: [run(60, 50), run(113, 80), run(196, 94), run(310, 100), run(414, 126), run(60, 230, 650)] };
  // The passage: the second word of the left column's line (y from the top: 800 − 700 − 8.5 = 91.5).
  const box: Box = [113 / 600, 91.5 / 800, 80 / 600, 11 / 800];
  it("runs on to the whole line of its column, not across the gutter", () => {
    const [lo, hi] = columnOf(content, view, [box])!;
    expect(lo).toBeCloseTo(60 / 600, 3);
    expect(hi).toBeCloseTo(290 / 600, 3);
  });
  it("is the other column for a passage there, and nothing on an empty line", () => {
    const [lo, hi] = columnOf(content, view, [[414 / 600, 91.5 / 800, 126 / 600, 11 / 800]])!;
    expect(lo).toBeCloseTo(310 / 600, 3);
    expect(hi).toBeCloseTo(540 / 600, 3);
    expect(columnOf(content, view, [[0.1, 0.5, 0.2, 0.01]])).toBeNull();
    expect(columnOf(content, view, [])).toBeNull();
  });
});
