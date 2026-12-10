import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { docxFromBlocks, inlineRuns, stateOfArtBlocks, type Block } from "./docx";
import { byTheme, paragraphContent, parseParagraph, parseReference } from "./library";
import { lireDocument, lireStyles, niveauTitre, ouvrirDocx } from "./word/ooxml";

const refs = new Map([
  [
    "BIB-020",
    parseReference(
      "BIB-020",
      JSON.stringify({ cle: "Olard2003", titre: "General 2S2P1D model", auteurs: "Olard, F.; Di Benedetto, H.", annee: 2003, support: "Road Materials & Pavement Design", doi: "10.1/y" }),
    ),
  ],
  ["BIB-030", parseReference("BIB-030", JSON.stringify({ cle: "Pham2015", titre: "TSRST", auteurs: "Pham, N.; Sauzéat, C.; Di Benedetto, H.", annee: 2015 }))],
]);
const ps = [
  parseParagraph("b.md", paragraphContent({ reference: "BIB-030", theme: "Froid", date: "2026-11-29", text: "Le retrait **empêché** crée une contrainte." })),
  parseParagraph("a.md", paragraphContent({ reference: "", theme: "Froid", date: "2026-11-28", text: "Le modèle [@BIB-020] relie liants et enrobés <x> & co." })),
  parseParagraph("c.md", paragraphContent({ reference: "BIB-020", theme: "Autre", date: "2026-11-28", text: "Un _second_ thème\ncité deux fois.\n\nDeuxième paragraphe." })),
];

describe("state of the art in Word", () => {
  it("reads **bold** and *italic*", () => {
    expect(inlineRuns("un **gras** et *penché* et _aussi_, snake_case gardé")).toEqual([
      { text: "un " },
      { text: "gras", bold: true },
      { text: " et " },
      { text: "penché", italic: true },
      { text: " et " },
      { text: "aussi", italic: true },
      { text: ", snake_case gardé" },
    ]);
    expect(inlineRuns("")).toEqual([{ text: "" }]);
  });

  it("is a Word document the old app's reader understands: titles, paragraphs, references", () => {
    const blocks = stateOfArtBlocks(byTheme(ps), refs, "État de l'art", "Brouillon du 28 nov. 2026");
    const bytes = docxFromBlocks(blocks, "État de l'art", "2026-11-28T10:00:00Z");
    const pk = ouvrirDocx(bytes);
    const styles = lireStyles(pk.fichiers["word/styles.xml"]);
    const doc = lireDocument(pk.fichiers["word/document.xml"]!, styles);
    const lines = doc.paragraphes.map((p) => `${niveauTitre(p.style, styles) || p.style || "-"} ${p.texte}`);
    expect(lines).toEqual([
      "Title État de l'art",
      "- Brouillon du 28 nov. 2026",
      "1 Autre",
      "- Un second thème cité deux fois.",
      "- Deuxième paragraphe. (Olard & Di Benedetto (2003))",
      "1 Froid",
      "- Le modèle Olard & Di Benedetto (2003) relie liants et enrobés <x> & co.",
      "- Le retrait empêché crée une contrainte. (Pham et al. (2015))",
      "1 Références",
      "Bibliography Olard, F.; Di Benedetto, H. (2003). General 2S2P1D model. Road Materials & Pavement Design. https://doi.org/10.1/y",
      "Bibliography Pham, N.; Sauzéat, C.; Di Benedetto, H. (2015). TSRST.",
    ]);
    expect(pk.fichiers["docProps/core.xml"]).toContain("<dc:title>État de l'art</dc:title>");
    expect(pk.fichiers["word/document.xml"]).toContain('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">empêché</w:t></w:r>');
  });

  it("drops characters XML does not allow, keeps accents and emoji", () => {
    const blocks = [{ kind: "p" as const, runs: [{ text: "a\u0001b\u000bc é 🎉" }] }];
    expect(ouvrirDocx(docxFromBlocks(blocks, "T", "2026-11-28T10:00:00Z")).fichiers["word/document.xml"]).toContain(">abc é 🎉</w:t>");
  });

  it("gives the same bytes for the same draft", () => {
    const a = docxFromBlocks(stateOfArtBlocks(byTheme(ps), refs, "T", ""), "T", "2026-11-28T10:00:00Z");
    const b = docxFromBlocks(stateOfArtBlocks(byTheme(ps), refs, "T", ""), "T", "2026-11-28T10:00:00Z");
    expect(a).toEqual(b);
  });
});

describe("formulas in the Word export", () => {
  it("splits formulas out of the text, keeps prices and escaped dollars", () => {
    expect(inlineRuns("Le module **complexe** $E^*$ croît")).toEqual([{ text: "Le module " }, { text: "complexe", bold: true }, { text: " " }, { text: "E^*", math: true }, { text: " croît" }]);
    expect(inlineRuns("coûte 5 $ et \\$ 6")).toEqual([{ text: "coûte 5 $ et $ 6" }]);
    expect(inlineRuns("$$ \\frac{a}{b} $$")).toEqual([{ text: "\\frac{a}{b}", math: true, display: true }]);
  });
  it("writes Office Math in the document, a lone formula centred", () => {
    const blocks: Block[] = [
      { kind: "p", runs: inlineRuns("avec $\\delta$ la phase") },
      { kind: "p", runs: inlineRuns("$$ \\log a_T = 1 $$") },
    ];
    const doc = strFromU8(unzipSync(docxFromBlocks(blocks, "t", "2026-12-10T10:00:00Z"))["word/document.xml"]!);
    expect(doc).toContain('xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"');
    expect(doc).toContain('<w:t xml:space="preserve">avec </w:t></w:r><m:oMath><m:r><m:t xml:space="preserve">δ</m:t></m:r></m:oMath>');
    expect(doc).toContain("<w:p><m:oMathPara><m:oMath>");
  });
});
