import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { addProgress, parseProgress, parseState, stateJson, totals, usedRoots } from "./manuscripts";
import { analyseDocument, chapterWords, chapters, goalOf, manuscriptRoot, sectionKey, unchanged, wordFiles, wordsSince } from "./manuscriptFile";
import { ecrireManuscrit, lireManuscrit, manuscritVide } from "./word/plan";

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"';
const STYLES = `<w:styles ${NS}>${[1, 2, 3].map((n) => `<w:style w:type="paragraph" w:styleId="Titre${n}"><w:name w:val="heading ${n}"/></w:style>`).join("")}<w:style w:type="paragraph" w:styleId="Consigne"><w:name w:val="Consigne"/></w:style></w:styles>`;

function docx(body: string, extra: Record<string, string> = {}): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document ${NS}><w:body>${body}</w:body></w:document>`),
    "word/styles.xml": strToU8(STYLES),
  };
  for (const [n, c] of Object.entries(extra)) files[n] = strToU8(c);
  return zipSync(files);
}
const p = (text: string, style = "", inner = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${inner}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const words = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");

const THESIS = docx(
  [
    p("Thèse de doctorat"),
    p("Résumé de la thèse en quelques mots"),
    p("Chapitre 1 – État de l'art", "Titre1"),
    p(words(10)),
    p("1.1 Contexte", "Titre2"),
    p(words(20), "", '<w:commentRangeStart w:id="0"/>'),
    p("À rédiger : la partie sur les avions", "Consigne"),
    p("1.1.1 Trafic", "Titre3"),
    p(words(5)),
    `<w:tbl><w:tr><w:tc>${p("cellule")}</w:tc></w:tr></w:tbl>`,
    p("1.2 Modèles", "Titre2"),
    p(words(7)),
    p("Chapitre 2 – Matériaux et méthodes", "Titre1"),
    p(words(30)),
  ].join(""),
  {
    "word/comments.xml": `<w:comments ${NS}><w:comment w:id="0" w:author="Directeur" w:date="2026-12-01T10:00:00Z"><w:p><w:r><w:t>Préciser.</w:t></w:r></w:p></w:comment></w:comments>`,
  },
);

describe("manuscript in one Word file", () => {
  it("keys of headings: numbers, chapter words and accents removed", () => {
    expect(sectionKey("Chapitre 2 – Matériaux et méthodes")).toBe("materiaux et methodes");
    expect(sectionKey("2.1. Matériaux et méthodes")).toBe("materiaux et methodes");
    expect(sectionKey("Annexe A : Résultats")).toBe("resultats");
    expect(sectionKey("Introduction")).toBe("introduction");
    expect(sectionKey("2050")).toBe("2050");
  });

  it("counts per section, in the order of the document", () => {
    const d = analyseDocument(THESIS, "These.docx", 1000);
    expect(d.fichier).toBe("These.docx");
    expect(d.titre).toBe("Chapitre 1 – État de l'art");
    expect(d.sections.map((s) => [s.niveau, s.texte])).toEqual([
      [0, ""],
      [1, "Chapitre 1 – État de l'art"],
      [2, "1.1 Contexte"],
      [3, "1.1.1 Trafic"],
      [2, "1.2 Modèles"],
      [1, "Chapitre 2 – Matériaux et méthodes"],
    ]);
    const [head, ch1, ctx, trafic] = d.sections;
    expect(head!.mots).toBe(3 + 7);
    expect(ch1!.mots).toBe(6 + 10);
    expect(ctx!).toMatchObject({ mots: 20 + 2, aRediger: 1, commentaires: 1 });
    expect(trafic!).toMatchObject({ mots: 5 + 2 + 1, tableaux: 1 });
    expect(d.commentaires).toBe(1);
    expect(d.aRediger).toBe(1);
    expect(d.mots).toBe(d.sections.reduce((n, s) => n + s.mots, 0));
  });

  it("no text before the first heading: no « Début du document »", () => {
    const d = analyseDocument(docx(p("Introduction", "Titre1") + p(words(3))), "a.docx", 1);
    expect(d.sections.map((s) => s.texte)).toEqual(["Introduction"]);
  });

  it("chapters add up their sections; deeper headings stay under their section", () => {
    const chs = chapters(analyseDocument(THESIS, "These.docx", 1000));
    expect(chs.map((c) => c.texte)).toEqual(["Début du document", "Chapitre 1 – État de l'art", "Chapitre 2 – Matériaux et méthodes"]);
    const ch1 = chs[1]!;
    expect(ch1.mots).toBe(16 + 22 + 8 + 9);
    expect(ch1.sections.map((s) => [s.texte, s.mots, s.sous.map((x) => x.texte)])).toEqual([
      ["1.1 Contexte", 22 + 8, ["1.1.1 Trafic"]],
      ["1.2 Modèles", 9, []],
    ]);
    expect(ch1.commentaires).toBe(1);
    expect(chapterWords(chs)).toEqual({ "etat de l art": ch1.mots, "materiaux et methodes": 6 + 30 });
  });

  it("an article whose headings start at Titre 2 still has chapters", () => {
    const chs = chapters(analyseDocument(docx(p("Introduction", "Titre2") + p(words(4)) + p("Detail", "Titre3") + p("Methods", "Titre2")), "a.docx", 1));
    expect(chs.map((c) => [c.texte, c.sections.length])).toEqual([
      ["Introduction", 1],
      ["Methods", 0],
    ]);
  });

  it("a file already read (same date and size) is not read again", () => {
    const d = analyseDocument(THESIS, "These.docx", 1000);
    expect(unchanged(d, { size: THESIS.length, lastModified: 1000 })).toBe(true);
    expect(unchanged(d, { size: THESIS.length, lastModified: 2000 })).toBe(false);
    expect(unchanged(null, { size: 1, lastModified: 1 })).toBe(false);
  });

  it("goals of the chapters still in the document; words written since a date", () => {
    const chs = chapters(analyseDocument(THESIS, "These.docx", 1000));
    expect(goalOf({ "etat de l art": 12000, "materiaux et methodes": 8000, "chapitre retire": 5000 }, chs)).toBe(20000);
    expect(goalOf({ a: 1 }, null)).toBe(1);
    expect(goalOf(undefined, chs)).toBe(0);
    const points = [
      { date: "2026-11-20", chapitres: { a: 100 } },
      { date: "2026-11-28", chapitres: { a: 400 } },
      { date: "2026-12-04", chapitres: { a: 900 } },
    ];
    expect(wordsSince(points, "a", "2026-11-29", 1000)).toBe(600);
    expect(wordsSince(points, "a", "2026-11-01", 1000)).toBeNull();
  });

  it("the Word files of a folder, lock files aside", () => {
    expect(wordFiles(["~$These.docx", "These.docx", "notes.txt", "Brouillon.DOCX", ".cache.docx"])).toEqual(["Brouillon.DOCX", "These.docx"]);
  });
});

describe("the rest of the Carnet sees a manuscript in one file", () => {
  const m = { ...manuscritVide("Thèse"), fichier: `${manuscriptRoot("these")}:These.docx`, objectifs: { "etat de l art": 12000 } };

  it("plan file keeps the file and the goals", () => {
    const back = lireManuscrit(JSON.parse(ecrireManuscrit(m)));
    expect(back.fichier).toBe("manuscrit-these:These.docx");
    expect(back.objectifs).toEqual({ "etat de l art": 12000 });
    expect("fichier" in lireManuscrit({ titre: "x" })).toBe(false);
  });

  it("state, totals, roots and progress", () => {
    const document = analyseDocument(THESIS, "These.docx", 1000);
    const s = parseState(stateJson({ date: "2026-12-05", poste: "PC", parties: {}, erreurs: {}, document }))!;
    expect(s.document?.sections.length).toBe(6);
    expect(totals(m, s)).toEqual({ mots: document.mots, objectif: 12000, aRediger: 1, commentaires: 1, modifications: 0 });
    expect(totals(m, null).mots).toBe(0);
    expect(usedRoots([{ projet: "these", m }])).toEqual(["manuscrit-these"]);
    const text = addProgress(null, { date: "2026-12-05T10:00:00", mots: 10, objectif: 0, chapitres: { a: 10 } });
    expect(parseProgress(text)[0]).toEqual({ date: "2026-12-05", mots: 10, objectif: 0, chapitres: { a: 10 } });
  });
});
