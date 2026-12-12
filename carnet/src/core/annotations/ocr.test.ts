import { describe, expect, it } from "vitest";
import { findInPages, findRanges } from "./fulltext";
import { boxesOf, locateQuote, pageLetters } from "./anchors";
import {
  compose,
  contentText,
  copyName,
  fingerprintBytes,
  fromTesseract,
  guessLanguage,
  hasText,
  invert,
  invisibleText,
  mergeTexts,
  ocrPageText,
  ocrTextContent,
  pagesToRead,
  parseOcrDoc,
  scanKind,
  textlessPages,
  winAnsi,
  withPage,
  type OcrDoc,
  type OcrPage,
  type PageView,
  type TesseractBlock,
} from "./ocr";

/** An A4 page shown upright, as pdf.js gives its viewport at scale 1 (y downwards on the screen). */
const a4: PageView = { width: 595, height: 842, transform: [1, 0, 0, -1, 0, 842] };

const word = (text: string, x0: number, y0: number, x1: number, y1: number, confidence = 90) => ({ text, confidence, bbox: { x0, y0, x1, y1 } });
/** What Tesseract gives for an image 1190 × 1684 (the page drawn at scale 2). */
const blocks: TesseractBlock[] = [
  {
    paragraphs: [
      {
        lines: [
          { bbox: { x0: 100, y0: 200, x1: 700, y1: 240 }, words: [word("Fissuration", 100, 200, 340, 240), word("thermique", 360, 200, 560, 240), word("des", 580, 205, 640, 240)] },
          { bbox: { x0: 100, y0: 260, x1: 500, y1: 300 }, words: [word("enrobés.", 100, 260, 300, 300), word(" ", 310, 260, 320, 300), word("~", 400, 260, 420, 300, 12)] },
          { bbox: { x0: 900, y0: 900, x1: 950, y1: 950 }, words: [word("|", 900, 900, 950, 950, 20)] },
        ],
      },
    ],
  },
];
const read: OcrPage = { lines: fromTesseract(blocks, 1190, 1684), lang: "fra" };

describe("pages without text", () => {
  it("are those with a few letters only (a scan with « Downloaded from… » still is one)", () => {
    expect(hasText("")).toBe(false);
    expect(hasText("Downloaded from x.org on 3 May")).toBe(false);
    expect(hasText("The modulus of the mix drops by half when the temperature rises by ten degrees.")).toBe(true);
    expect(textlessPages(["Long enough text on this page to be its real text, surely.", "", "  \n "])).toEqual([2, 3]);
  });

  it("make a scan when most pages have none, a discreet notice when a few", () => {
    expect(scanKind([], 10)).toBeNull();
    expect(scanKind([1, 2, 3, 4], 4)).toBe("scan");
    expect(scanKind([2, 3, 4], 10)).toBe("scan");
    expect(scanKind([7], 12)).toBe("pages");
    expect(scanKind([1], 1)).toBe("scan");
  });

  it("are read once: those done are not read again", () => {
    const doc = withPage(null, "f", 2, read, "t");
    expect(pagesToRead([1, 2, 3], doc)).toEqual([1, 3]);
    expect(pagesToRead([1, 2], null)).toEqual([1, 2]);
  });

  it("the language offered follows the title", () => {
    expect(guessLanguage("Fissuration thermique des enrobés sur chaussées aéronautiques")).toBe("fra");
    expect(guessLanguage("Restrained specimen tests at low temperature")).toBe("eng");
    expect(guessLanguage("")).toBe("eng");
  });
});

describe("what Tesseract read", () => {
  it("becomes lines of words in fractions of the page, the noise left out", () => {
    expect(read.lines.map((l) => l.words.map((w) => w.text))).toEqual([["Fissuration", "thermique", "des"], ["enrobés."]]);
    expect(read.lines[0]!.words[0]!.box).toEqual([0.08403, 0.11876, 0.28571, 0.14252]);
    expect(read.lines[0]!.box).toEqual([0.08403, 0.11876, 0.58824, 0.14252]);
    expect(fromTesseract(null, 10, 10)).toEqual([]);
  });

  it("gives the text of the page, a line per line", () => {
    expect(ocrPageText(read)).toBe("Fissuration thermique des\nenrobés.\n");
    expect(ocrPageText({ lines: [], lang: "fra" })).toBe("");
  });
});

describe("the text layer of a scanned page", () => {
  const content = ocrTextContent(read, a4);

  it("has a piece per word and per space, the line ended by its last word", () => {
    expect(content.items.map((i) => i.str)).toEqual(["Fissuration", " ", "thermique", " ", "des", "enrobés."]);
    expect(content.items.map((i) => i.hasEOL)).toEqual([false, false, false, false, true, true]);
    expect(contentText(content.items)).toBe(ocrPageText(read));
    expect(content.styles.ocr?.fontFamily).toBe("sans-serif");
    expect(content.lang).toBe("fr");
  });

  it("puts each word at its place in PDF units, as high as its line", () => {
    const [w] = content.items;
    // x = 100 px of 1190 → 50 pt; line 200–240 px of 1684 → 100–120 pt from the top, 20 pt high.
    expect(w!.width).toBeCloseTo(120, 1);
    expect(w!.height).toBeCloseTo(20, 1);
    const [a, b, c, d, e, f] = w!.transform;
    expect([a, b, c, d]).toEqual([expect.closeTo(20, 1), 0, 0, expect.closeTo(20, 1)]);
    expect(e).toBeCloseTo(50, 1);
    // The baseline, 80 % down the line: 842 − (100 + 16).
    expect(f).toBeCloseTo(726, 1);
    // The space spans the gap to the next word.
    expect(content.items[1]!.width).toBeCloseTo(10, 1);
  });

  it("drawn by the viewport, lands on the word of the image (pdf.js: viewport × item)", () => {
    const scale = 1.5;
    const vp = [scale, 0, 0, -scale, 0, 842 * scale];
    const tx = compose(vp, content.items[2]!.transform);
    // « thermique » : x 360 px of 1190 → 180 pt; its line's baseline 116 pt from the top.
    expect(tx[4]).toBeCloseTo(180 * scale, 1);
    expect(tx[5]).toBeCloseTo(116 * scale, 1);
    expect(Math.hypot(tx[2], tx[3])).toBeCloseTo(20 * scale, 1);
  });

  it("follows a page turned by the PDF (/Rotate 90) and a crop box away from 0", () => {
    // pdf.js's viewport of a page [0 0 595 842] turned by 90°: 842 wide, 595 high.
    const turned: PageView = { width: 842, height: 595, transform: [0, 1, 1, 0, 0, 0] };
    const t = ocrTextContent({ lines: [{ box: [0.1, 0.2, 0.3, 0.25], words: [{ text: "mot", box: [0.1, 0.2, 0.3, 0.25] }] }], lang: "eng" }, turned).items[0]!;
    const onScreen = compose(turned.transform, t.transform);
    expect(onScreen[4]).toBeCloseTo(84.2, 1);
    expect(onScreen[5]).toBeCloseTo(0.2 * 595 + 0.8 * 0.05 * 595, 1);
    expect(Math.atan2(onScreen[1], onScreen[0])).toBeCloseTo(0, 5);
    const cropped: PageView = { width: 500, height: 700, transform: [1, 0, 0, -1, -50, 750] };
    const c = ocrTextContent({ lines: [{ box: [0, 0, 0.5, 0.1], words: [{ text: "x", box: [0, 0, 0.5, 0.1] }] }], lang: "eng" }, cropped).items[0]!;
    expect(c.transform[4]).toBeCloseTo(50, 5);
    expect(c.transform[5]).toBeCloseTo(750 - 56, 5);
  });

  it("inverts its matrices", () => {
    const m = [0.5, 0.2, -0.3, 2, 10, -4];
    const id = compose(m, invert(m));
    [1, 0, 0, 1, 0, 0].forEach((v, i) => expect(id[i]).toBeCloseTo(v, 9));
  });

  it("is searched like a PDF's text, and a quote found on it gets boxes over its words", () => {
    const texts = mergeTexts(["", "A page of the PDF with its own text, which stays as it is here."], { fingerprint: "f", pages: { 1: read, 2: read }, modified: "t" });
    expect(texts[0]).toBe("Fissuration thermique des\nenrobés.\n");
    expect(texts[1]).toContain("its own text");
    expect(findInPages(texts, "thermique des enrobes")).toEqual([{ page: 1, before: "Fissuration ", hit: "thermique des enrobés", after: ". " }]);
    expect(findRanges(contentText(content.items), "thermique")).toEqual([[12, 21]]);
    const boxes = locateQuote(content, [0, 0, 595, 842], "Fissuration thermique")!;
    expect(boxes).toHaveLength(1);
    const [x, y, w, h] = boxes[0]!;
    expect(x).toBeCloseTo(0.084, 2);
    expect(w).toBeCloseTo(0.47 - 0.084, 2);
    // The box covers the line of the image (11.9 % to 14.3 % of the page height), give or take.
    expect(y).toBeGreaterThan(0.11);
    expect(y + h).toBeLessThan(0.15);
    expect(boxesOf(pageLetters(content, [0, 0, 595, 842]), 0, 0)[0]![0]).toBeCloseTo(0.084, 2);
  });
});

describe("the invisible text of the copy", () => {
  it("writes each word stretched to its box, a space between them, in render mode 3", () => {
    const ops = invisibleText(read, a4, "FOcr");
    expect(ops.startsWith("q BT 3 Tr /FOcr 1 Tf\n")).toBe(true);
    expect(ops.endsWith("\nET Q\n")).toBe(true);
    const lines = ops.trim().split("\n").slice(1, -1);
    expect(lines).toHaveLength(6);
    // « Fissuration » : 11 letters of 500/1000 → 5.5 units, stretched to 120 pt; 20 pt high.
    expect(lines[0]).toBe("21.818 0 0 20.006 49.998 725.999 Tm <4669737375726174696f6e> Tj");
    expect(lines[1]).toMatch(/ Tm <20> Tj$/);
    // « enrobés. » : é in WinAnsi is E9.
    expect(lines[5]).toContain("<656e726f62e9732e>");
    expect(invisibleText({ lines: [], lang: "fra" }, a4, "F")).toBe("");
  });

  it("encodes letters in WinAnsi: accents and œ kept, ligatures opened, the rest « ? »", () => {
    expect(winAnsi("Été")).toEqual([0xc9, 0x74, 0xe9]);
    expect(winAnsi("cœur — ﬁn")).toEqual([0x63, 0x9c, 0x75, 0x72, 0x20, 0x97, 0x20, 0x66, 0x69, 0x6e]);
    expect(winAnsi("α")).toEqual([0x3f]);
    expect(winAnsi("ă")).toEqual([0x61]);
  });

  it("keeps the fingerprint of the PDF in the /ID of the copy", () => {
    expect([...fingerprintBytes("00ff10a17e864f1c5240f8c47ca4fae2")!].slice(0, 3)).toEqual([0, 255, 16]);
    expect(fingerprintBytes("abc")).toBeNull();
    expect(copyName("Fournier1988.pdf")).toBe("Fournier1988 (texte reconnu).pdf");
    expect(copyName("Fournier1988 (texte reconnu).pdf")).toBe("Fournier1988 (texte reconnu).pdf");
  });
});

describe("the text kept on the device", () => {
  it("is read back checked: damaged pages and words left out", () => {
    const doc: OcrDoc = withPage(withPage(null, "f", 1, read, "t1"), "f", 3, { lines: [], lang: "eng" }, "t2");
    expect(parseOcrDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
    expect(parseOcrDoc(null)).toBeNull();
    expect(parseOcrDoc({ fingerprint: 1 })).toBeNull();
    const bad = parseOcrDoc({ fingerprint: "f", pages: { x: {}, 2: { lines: [{ box: [0, 0, 1, 1], words: [{ text: "", box: [0, 0, 1, 1] }, { text: "ok", box: [0, 0, 1] }] }, { box: [0, 0, 1, 1], words: [{ text: "oui", box: [0, 0, 1, 1] }] }] } } });
    expect(bad?.pages).toEqual({ 2: { lines: [{ box: [0, 0, 1, 1], words: [{ text: "oui", box: [0, 0, 1, 1] }] }], lang: "" } });
  });

  it("of another PDF is not mixed with this one", () => {
    expect(Object.keys(withPage(withPage(null, "a", 1, read, "t"), "b", 2, read, "t").pages)).toEqual(["2"]);
  });
});
