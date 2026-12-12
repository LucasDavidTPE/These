import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  captionNumber,
  captionText,
  captionsText,
  dpiAt,
  extractFigures,
  figureFileName,
  figuresZip,
  imageFormat,
  notReadable,
  pdfOlderThanDocx,
  pickManuscriptPdf,
  pixelSize,
  readRelationships,
  safeFileName,
  zipName,
  zipNames,
} from "./manuscriptFigures";

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';
const STYLES = `<w:styles ${NS}><w:style w:type="paragraph" w:styleId="Lgende"><w:name w:val="caption"/></w:style><w:style w:type="paragraph" w:styleId="LegendeFig"><w:name w:val="Légende figure"/><w:basedOn w:val="Lgende"/></w:style><w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/></w:style></w:styles>`;

/** A PNG header of the given size (enough for the size to be read). */
function png(w: number, h: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const v = new DataView(b.buffer);
  v.setUint32(16, w);
  v.setUint32(20, h);
  return b;
}
/** A JPEG start: SOI, an APP0 segment, then a SOF2 (progressive) frame of the given size. */
function jpeg(w: number, h: number): Uint8Array {
  const app0 = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sof = [0xff, 0xc2, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0];
  return new Uint8Array([0xff, 0xd8, ...app0, ...sof, 0xff, 0xd9]);
}
const emf = () => {
  const b = new Uint8Array(60);
  b.set([1, 0, 0, 0]);
  b.set(strToU8(" EMF"), 40);
  return b;
};
const SVG = strToU8('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');

function docx(body: string, media: Record<string, Uint8Array>, rels: Record<string, string>, extra: Record<string, string> = {}): Uint8Array {
  const relXml = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Object.entries(rels)
    .map(([id, t]) => (t.startsWith("http") ? `<Relationship Id="${id}" Type="image" Target="${t}" TargetMode="External"/>` : `<Relationship Id="${id}" Type="image" Target="${t}"/>`))
    .join("")}</Relationships>`;
  const files: Record<string, Uint8Array> = {
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document ${NS}><w:body>${body}</w:body></w:document>`),
    "word/styles.xml": strToU8(STYLES),
    "word/_rels/document.xml.rels": strToU8(relXml),
    ...media,
  };
  for (const [n, c] of Object.entries(extra)) files[n] = strToU8(c);
  return zipSync(files);
}

const run = (t: string) => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`;
const p = (t: string, style = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${t ? run(t) : ""}</w:p>`;
/** An inline picture `cm` wide (and high), drawn from relationship `rid`. */
const drawing = (rid: string, wCm: number, hCm = wCm, more = "", alt = "") =>
  `<w:r><w:drawing><wp:inline><wp:extent cx="${Math.round(wCm * 360000)}" cy="${Math.round(hCm * 360000)}"/><wp:docPr id="1" name="Image 1" descr="${alt}"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="${rid}">${more}</a:blip>${more.includes("srcRect") ? "" : ""}</pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1" cy="1"/></a:xfrm></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const imgP = (...drawings: string[]) => `<w:p>${drawings.join("")}</w:p>`;
/** A caption « Figure N : text » written by Word: label, SEQ field (its result split in runs), text. */
const seqCaption = (n: string, text: string, style = "Lgende") =>
  `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${run("Fig")}${run("ure ")}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> SEQ Figure \\* ARABIC </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${n ? run(n) : ""}<w:r><w:fldChar w:fldCharType="end"/></w:r>${run(` : ${text}`)}</w:p>`;

describe("image formats and sizes", () => {
  it("reads PNG, JPEG (any frame kind), GIF and BMP sizes", () => {
    expect(pixelSize(png(1200, 800))).toEqual({ width: 1200, height: 800 });
    expect(pixelSize(jpeg(640, 480))).toEqual({ width: 640, height: 480 });
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x20, 0x03, 0x58, 0x02]);
    expect(pixelSize(gif)).toEqual({ width: 800, height: 600 });
    const bmp = new Uint8Array(30);
    bmp.set([0x42, 0x4d]);
    const v = new DataView(bmp.buffer);
    v.setUint32(14, 40, true);
    v.setInt32(18, 300, true);
    v.setInt32(22, -200, true);
    expect(pixelSize(bmp)).toEqual({ width: 300, height: 200 });
  });

  it("knows vector formats and gives up gracefully on the others", () => {
    expect(imageFormat(emf())).toBe("emf");
    expect(imageFormat(new Uint8Array([0xd7, 0xcd, 0xc6, 0x9a, 0, 0]))).toBe("wmf");
    expect(imageFormat(SVG)).toBe("svg");
    expect(imageFormat(new Uint8Array([0x49, 0x49, 0x2a, 0]))).toBe("tiff");
    expect(imageFormat(new Uint8Array([1, 2, 3]), "x.jpg")).toBe("jpeg");
    expect(pixelSize(emf())).toBeNull();
    expect(pixelSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "png")).toBeNull();
    expect(pixelSize(new Uint8Array([0xff, 0xd8, 0xff]), "jpeg")).toBeNull();
  });

  it("resolution at the printed size: the smaller direction", () => {
    // 1417 px over 12 cm = 300 dpi.
    expect(dpiAt({ width: 1417, height: 1000 }, 12, 8)).toBe(300);
    expect(dpiAt({ width: 850, height: 850 }, 12, 12)).toBe(180);
    expect(dpiAt({ width: 100, height: 100 }, 0, 1)).toBeNull();
  });
});

describe("figures of a Word file", () => {
  it("lists images in document order with their caption, size and dpi", () => {
    const bytes = docx(
      [
        p("Chapitre 1", "Titre1"),
        p("Du texte avant."),
        imgP(drawing("rId1", 12, 8)),
        seqCaption("1", "Module complexe des enrobés à 15 °C"),
        p("Encore du texte."),
        imgP(drawing("rId2", 15, 10)),
        p("Fig. 2. Essai de retrait empêché (TSRST)"),
        p("Fin."),
      ].join(""),
      { "word/media/image1.png": png(1417, 945), "word/media/image2.jpeg": jpeg(1063, 709) },
      { rId1: "media/image1.png", rId2: "media/image2.jpeg" },
    );
    const { figures } = extractFigures(bytes);
    expect(figures.map((f) => f.media)).toEqual(["word/media/image1.png", "word/media/image2.jpeg"]);
    const [a, b] = figures;
    expect(a!.caption).toBe("Figure 1 : Module complexe des enrobés à 15 °C");
    expect(a!.number).toBe("1");
    expect(a!.widthCm).toBeCloseTo(12, 5);
    expect(a!.heightCm).toBeCloseTo(8, 5);
    expect(a!.pixels).toEqual({ width: 1417, height: 945 });
    expect(a!.dpi).toBe(300);
    expect(a!.format).toBe("png");
    expect(b!.caption).toBe("Fig. 2. Essai de retrait empêché (TSRST)");
    expect(b!.number).toBe("2");
    expect(b!.dpi).toBe(180);
    expect(b!.ext).toBe("jpeg");
    expect(figureFileName(b!, 1)).toBe("Figure 02 - Essai de retrait empêché (TSRST).jpeg");
  });

  it("captions above the figures when the document puts them there", () => {
    const bytes = docx(
      [seqCaption("1", "Première", "LegendeFig"), imgP(drawing("rId1", 5)), p("Texte."), seqCaption("2", "Deuxième", "LegendeFig"), imgP(drawing("rId2", 5)), p("Texte.")].join(""),
      { "word/media/a.png": png(10, 10), "word/media/b.png": png(10, 10) },
      { rId1: "media/a.png", rId2: "media/b.png" },
    );
    expect(extractFigures(bytes).figures.map((f) => f.caption)).toEqual(["Figure 1 : Première", "Figure 2 : Deuxième"]);
  });

  it("a caption by its style alone, a table caption is not taken, tables are not figures", () => {
    const bytes = docx(
      [
        `<w:tbl><w:tr><w:tc>${p("cellule")}</w:tc></w:tr></w:tbl>`,
        p("Tableau 1 : Résultats", "Lgende"),
        imgP(drawing("rId1", 5)),
        p("Vue de l'éprouvette après essai", "Lgende"),
        imgP(drawing("rId2", 5)),
        p("Tableau 2 : Autre chose", "Lgende"),
      ].join(""),
      { "word/media/a.png": png(10, 10), "word/media/b.png": png(10, 10) },
      { rId1: "media/a.png", rId2: "media/b.png" },
    );
    const { figures } = extractFigures(bytes);
    expect(figures).toHaveLength(2);
    expect(figures[0]!.caption).toBe("Vue de l'éprouvette après essai");
    expect(figures[0]!.number).toBe("");
    expect(figures[1]!.caption).toBe("");
    expect(figureFileName(figures[1]!, 1)).toBe("Image 02.png");
  });

  it("an image used twice is listed once, with both captions", () => {
    const bytes = docx(
      [imgP(drawing("rId1", 8)), seqCaption("1", "Schéma du dispositif"), p("Texte."), imgP(drawing("rId9", 16)), seqCaption("4", "Rappel du dispositif")].join(""),
      { "word/media/image1.png": png(1890, 1890) },
      { rId1: "media/image1.png", rId9: "media/image1.png" },
    );
    const { figures } = extractFigures(bytes);
    expect(figures).toHaveLength(1);
    expect(figures[0]!.uses).toHaveLength(2);
    expect(figures[0]!.captions).toEqual(["Figure 1 : Schéma du dispositif", "Figure 4 : Rappel du dispositif"]);
    // The resolution at the largest size: 1890 px over 16 cm.
    expect(figures[0]!.dpi).toBe(300);
    expect(figures[0]!.widthCm).toBeCloseTo(16, 5);
  });

  it("sub-figures under one caption get a, b; letters written under them are used", () => {
    const one = docx(
      [imgP(drawing("rId1", 6), drawing("rId2", 6)), seqCaption("3", "Deux vues")].join(""),
      { "word/media/a.png": png(10, 10), "word/media/b.png": png(10, 10) },
      { rId1: "media/a.png", rId2: "media/b.png" },
    );
    const f = extractFigures(one).figures;
    expect(f.map((x) => [x.number, x.part])).toEqual([
      ["3", "a"],
      ["3", "b"],
    ]);
    expect(figureFileName(f[1]!, 1)).toBe("Figure 03b - Deux vues.png");
    // In a table: (b) then (a) written under each picture.
    const table = docx(
      [
        `<w:tbl><w:tr><w:tc>${imgP(drawing("rId1", 6))}${p("(b) Après")}</w:tc><w:tc>${imgP(drawing("rId2", 6))}${p("(a) Avant")}</w:tc></w:tr></w:tbl>`,
        seqCaption("5", "Éprouvette avant et après"),
      ].join(""),
      { "word/media/a.png": png(10, 10), "word/media/b.png": png(10, 10) },
      { rId1: "media/a.png", rId2: "media/b.png" },
    );
    expect(extractFigures(table).figures.map((x) => [x.caption, x.part])).toEqual([
      ["Figure 5 : Éprouvette avant et après", "b"],
      ["Figure 5 : Éprouvette avant et après", "a"],
    ]);
  });

  it("SEQ fields: a simple field, a number not updated yet, chapter numbers", () => {
    const bytes = docx(
      [
        imgP(drawing("rId1", 5)),
        `<w:p><w:pPr><w:pStyle w:val="Lgende"/></w:pPr>${run("Figure ")}<w:fldSimple w:instr=" SEQ Figure \\* ARABIC ">${run("7")}</w:fldSimple>${run(" – Simple")}</w:p>`,
        imgP(drawing("rId2", 5)),
        seqCaption("", "Pas encore numérotée"),
        imgP(drawing("rId3", 5)),
        p("Figure 2.4 : Avec le chapitre"),
      ].join(""),
      { "word/media/a.png": png(10, 10), "word/media/b.png": png(10, 10), "word/media/c.png": png(10, 10) },
      { rId1: "media/a.png", rId2: "media/b.png", rId3: "media/c.png" },
    );
    const f = extractFigures(bytes).figures;
    expect(f.map((x) => x.number)).toEqual(["7", "8", "2.4"]);
    expect(f[0]!.caption).toBe("Figure 7 – Simple");
    expect(captionNumber("Figure 2-3 : x")).toBe("2-3");
    expect(captionText("Figure 2.4 : Avec le chapitre")).toBe("Avec le chapitre");
    expect(captionText("Fig. 3a. Vue")).toBe("Vue");
  });

  it("EMF, SVG (with its PNG preview), legacy VML pictures; equations and charts are not figures", () => {
    const svgBlip = '<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId3"/></a:ext></a:extLst>';
    const bytes = docx(
      [
        imgP(drawing("rId1", 10)),
        p("Figure 1 : Courbe (EMF)"),
        imgP(drawing("rId2", 10, 10, svgBlip)),
        p("Figure 2 : Schéma (SVG)"),
        `<w:p><w:r><w:pict><v:shape style="width:144pt;height:72pt"><v:imagedata r:id="rId4" o:title=""/></v:shape></w:pict></w:r></w:p>`,
        p("Figure 3 : Ancienne image"),
        `<w:p><w:r><w:object><v:shape style="width:40pt;height:12pt"><v:imagedata r:id="rId5"/></v:shape><o:OLEObject Type="Embed" ProgID="Equation.DSMT4" r:id="rId6"/></w:object></w:r></w:p>`,
        `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="100" cy="100"/><a:graphic><a:graphicData><c:chart xmlns:c="x" r:id="rId7"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
        p("Figure 4 : Un graphique Word"),
      ].join(""),
      { "word/media/image1.emf": emf(), "word/media/image2.png": png(600, 600), "word/media/image3.svg": SVG, "word/media/image4.png": png(800, 400), "word/media/image5.wmf": new Uint8Array([0xd7, 0xcd, 0xc6, 0x9a]) },
      { rId1: "media/image1.emf", rId2: "media/image2.png", rId3: "media/image3.svg", rId4: "media/image4.png", rId5: "media/image5.wmf" },
    );
    const { figures, skipped } = extractFigures(bytes);
    expect(figures.map((f) => [f.number, f.format, f.dpi])).toEqual([
      ["1", "emf", null],
      ["2", "svg", null],
      ["3", "png", 400],
    ]);
    expect(figures[0]!.vector && !figures[0]!.previewable).toBe(true);
    expect(figures[1]!.preview?.mime).toBe("image/png");
    expect(figures[2]!.widthCm).toBeCloseTo(5.08, 2);
    expect(skipped).toMatchObject({ equations: 1, charts: 1 });
  });

  it("the fallback copy of mc:AlternateContent is not counted twice; deleted pictures are left out", () => {
    const bytes = docx(
      [
        `<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps">${drawing("rId1", 5).replace(/^<w:r>|<\/w:r>$/g, "")}</mc:Choice><mc:Fallback><w:pict><v:shape style="width:50pt;height:50pt"><v:imagedata r:id="rId1"/></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>`,
        `<w:p><w:del w:id="1" w:author="X">${drawing("rId2", 5)}</w:del></w:p>`,
      ].join(""),
      { "word/media/a.png": png(10, 10), "word/media/b.png": png(10, 10) },
      { rId1: "media/a.png", rId2: "media/b.png" },
    );
    expect(extractFigures(bytes).figures.map((f) => f.media)).toEqual(["word/media/a.png"]);
  });

  it("a crop in Word lowers the pixels used", () => {
    const bytes = docx(imgP(drawing("rId1", 10, 10, "")).replace("</a:blip>", '</a:blip><a:srcRect l="25000" r="25000"/>'), { "word/media/a.png": png(2362, 1181) }, { rId1: "media/a.png" });
    // Half of 2362 px over 10 cm = 300 dpi (and 1181 px over 10 cm = 300 dpi).
    expect(extractFigures(bytes).figures[0]!.dpi).toBe(300);
  });

  it("missing media, linked images and odd relationship paths", () => {
    const rels = readRelationships(
      '<Relationships><Relationship Id="a" Target="../word/media/x.png"/><Relationship Id="b" Target="/word/media/y.png"/><Relationship Id="c" Target="http://x/y.png" TargetMode="External"/></Relationships>',
    );
    expect([...rels]).toEqual([
      ["a", "word/media/x.png"],
      ["b", "word/media/y.png"],
      ["c", "external"],
    ]);
    const bytes = docx(
      [imgP(drawing("rId1", 5)), imgP(drawing("rId2", 5)), `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="1" cy="1"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:link="rId3"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`].join(""),
      {},
      { rId1: "media/none.png", rId2: "http://example.org/a.png" },
    );
    const r = extractFigures(bytes);
    expect(r.figures).toEqual([]);
    expect(r.skipped).toMatchObject({ missing: 1, linked: 2 });
  });

  it("a damaged, protected or wrong file: a clear message, never a raw error", () => {
    expect(() => extractFigures(new Uint8Array())).toThrow(/vide/);
    expect(() => extractFigures(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2]))).toThrow(/mot de passe/);
    expect(() => extractFigures(strToU8("%PDF-1.7"))).toThrow(/n'est pas un document Word/);
    const good = docx(p("x"), {}, {});
    expect(() => extractFigures(good.slice(0, good.length - 30))).toThrow(/abîmé/);
    expect(() => extractFigures(zipSync({ "a.txt": strToU8("x") }))).toThrow(/word\/document.xml/);
    expect(notReadable(good)).toBeNull();
    // A document without images nor relationships.
    expect(extractFigures(zipSync({ "word/document.xml": strToU8(`<w:document ${NS}><w:body>${p("x")}</w:body></w:document>`) })).figures).toEqual([]);
  });
});

describe("files for a journal", () => {
  const bytes = docx(
    [
      imgP(drawing("rId1", 12, 8)),
      seqCaption("1", 'Module complexe : E* = f(ω, T) "isotherme"/«maître» ?'),
      imgP(drawing("rId2", 5)),
      imgP(drawing("rId3", 5)),
      p("Figure 2 : Une autre légende très longue qui continue encore et encore bien au-delà de ce qu'un nom de fichier devrait porter"),
    ].join(""),
    { "word/media/image1.png": png(10, 10), "word/media/image2.emf": emf(), "word/media/logo.png": png(10, 10) },
    { rId1: "media/image1.png", rId2: "media/logo.png", rId3: "media/image2.emf" },
  );
  const { figures } = extractFigures(bytes);

  it("Windows-safe names keeping the original extension", () => {
    expect(safeFileName('a<b>c:d"e/f\\g|h?i*j. ')).toBe("a b c d e f g h i j");
    expect(figureFileName(figures[0]!, 0)).toBe("Figure 01 - Module complexe E = f(ω, T) isotherme «maître».png");
    expect(figureFileName(figures[2]!, 2)).toMatch(/^Figure 02b - Une autre légende très longue qui continue encore et encore\.emf$/);
    expect(zipName("Thèse v3.docx")).toBe("Figures - Thèse v3.zip");
  });

  it("names made distinct, captions in legendes.txt, images stored as they are", () => {
    const names = zipNames([figures[0]!, figures[0]!]);
    expect(names[1]).toMatch(/ \(2\)\.png$/);
    const zip = unzipSync(figuresZip(figures, "Thèse", "These.docx", new Date(2026, 11, 12)));
    expect(Object.keys(zip).sort()).toEqual([...zipNames(figures), "legendes.txt"].sort());
    expect([...zip["legendes.txt"]!.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const txt = strFromU8(zip["legendes.txt"]!);
    expect(txt).toContain("Légendes des figures — Thèse\r\n");
    expect(txt).toContain("Figure 1 : Module complexe");
    // The shared caption of figures 2a and 2b once.
    expect(txt.split("Figure 2 :").length).toBe(2);
    expect(captionsText([], "T", "x.docx")).toContain("aucune légende");
  });
});

describe("the PDF of the manuscript", () => {
  const files = [
    { name: "These.docx", lastModified: 100 },
    { name: "brouillon.pdf", lastModified: 900 },
    { name: "these.PDF", lastModified: 50 },
    { name: "~$These.pdf", lastModified: 1000 },
  ];
  it("the one named like the Word file first, else the most recent", () => {
    expect(pickManuscriptPdf(files, "These.docx")).toEqual({ file: files[2], sameName: true });
    expect(pickManuscriptPdf(files, "Article.docx")).toEqual({ file: files[1], sameName: false });
    expect(pickManuscriptPdf([files[0]!], "These.docx")).toBeNull();
  });
  it("older than the Word file, with two minutes allowed", () => {
    const t = Date.UTC(2026, 11, 12, 10);
    expect(pdfOlderThanDocx(t, t + 60_000)).toBe(false);
    expect(pdfOlderThanDocx(t, t + 3 * 60_000)).toBe(true);
    expect(pdfOlderThanDocx(t + 5, t)).toBe(false);
    expect(pdfOlderThanDocx(0, t)).toBe(false);
  });
});

describe("the demonstration's manuscript (public/demo, made by scripts/demo-manuscrit.py)", () => {
  it("three figures with their captions: one sharp, one under 300 dpi, one SVG; the table is not one", async () => {
    const { readFileSync } = await import("node:fs");
    const bytes = new Uint8Array(readFileSync(new URL("../../public/demo/These_demonstration.docx", import.meta.url)));
    const { figures } = extractFigures(bytes);
    expect(figures.map((f) => [figureFileName(f, 0), f.dpi])).toEqual([
      ["Figure 01 - Courbe maîtresse du module complexe à 15 °C et 30 °C.png", 300],
      ["Figure 02 - Éprouvette après un essai de retrait empêché.jpeg", 180],
      ["Figure 03 - Schéma de l'essai de retrait empêché.svg", null],
    ]);
    expect(figures[2]!.preview?.mime).toBe("image/png");
  });
});

describe("names shown", () => {
  it("Figure 3, Figure 2.4b, Image 2", async () => {
    const { figureTitle } = await import("./manuscriptFigures");
    const base = extractFigures(docx([imgP(drawing("rId1", 5)), p("Figure 2.4 : X")].join(""), { "word/media/a.png": png(1, 1) }, { rId1: "media/a.png" })).figures[0]!;
    expect(figureTitle(base, 0)).toBe("Figure 2.4");
    expect(figureTitle({ ...base, part: "b" }, 0)).toBe("Figure 2.4b");
    expect(figureTitle({ ...base, number: "" }, 1)).toBe("Image 2");
  });
});
