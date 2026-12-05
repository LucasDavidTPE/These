import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addAiPassages, aiBrief, aiId, anchorPassages, anchorQuote, colorFrom, parseAiReading, readingReference } from "./aiReading";
import type { AnnotationDoc } from "./model";

const view = [0, 0, 600, 800];
const item = (str: string, x: number, y: number, width: number) => ({ str, transform: [10, 0, 0, 10, x, y], width, height: 10 });
/** Two lines of a page, the second word cut by a hyphen at the end of the first line. */
const page = {
  items: [item("Engineers need a model. The complex Pois-", 60, 700, 300), item("son’s ratio is not constant and depends on", 60, 686, 300), item("temperature (Fig. 3).", 60, 672, 150)],
};

describe("instructions for an AI", () => {
  it("say the colours with their names, the tags in use and the references with their PDF", () => {
    const b = aiBrief({
      names: { jaune: "Définition" },
      tags: ["module complexe"],
      refs: [{ id: "BIB-020", cle: "Olard2003", auteurs: "Olard, F.; Di Benedetto, H.", annee: 2003, titre: "T", fichierPdf: "pdf:Articles/BIB-020_Olard2003.pdf" }],
    });
    expect(b).toContain("| `jaune` | Définition |");
    expect(b).toContain("`module complexe`");
    expect(b).toContain("| BIB-020 | Olard2003 | BIB-020_Olard2003.pdf | Olard et al. (2003) |");
    expect(b).toContain('"format": "carnet-lecture/1"');
  });

  it("the copy in the docs is the one the Carnet gives (default colours, no list)", () => {
    const doc = readFileSync(new URL("../../../docs/CONSIGNES_IA_LECTURE.md", import.meta.url), "utf8");
    expect(doc).toContain(aiBrief());
  });
});

describe("the AI's answer", () => {
  it("read inside text and fences, French or English keys, colours by name", () => {
    const answer = `Voici le fichier :\n\`\`\`json\n{"lectures":[{"fichier":"BIB-020_Olard2003.pdf","reference":"bib-020","passages":[
      {"page":3,"texte":"The  complex Poisson's ratio","couleur":"Résultat","etiquettes":["Poisson", "poisson"]},
      {"page":"4","quote":"","note":"Idée pour 2.3","color":"pink","tags":"essais; fatigue"},
      {"texte":"sans page"}]},
      {"file":"Smith.pdf","highlights":[]}, {"passages":[]}]}\n\`\`\`\nBonne lecture !`;
    const { readings, errors } = parseAiReading(answer);
    expect(readings).toEqual([
      {
        fichier: "BIB-020_Olard2003.pdf",
        reference: "BIB-020",
        passages: [
          { page: 3, quote: "The complex Poisson's ratio", color: "bleu", note: "", tags: ["poisson"] },
          { page: 4, quote: "", color: "rose", note: "Idée pour 2.3", tags: ["essais", "fatigue"] },
        ],
      },
      { fichier: "Smith.pdf", reference: "", passages: [] },
    ]);
    expect(errors).toEqual(["BIB-020_Olard2003.pdf, passage 3 : page manquante.", "Lecture 3 : ni « fichier » ni « reference »."]);
    expect(parseAiReading("pas du json").errors[0]).toMatch(/^Ce n'est pas du JSON lisible/);
    expect(colorFrom("Définition", { jaune: "Définition" })).toBe("jaune");
    expect(colorFrom("violette")).toBe("violet");
    expect(colorFrom("?")).toBe("jaune");
  });

  it("finds the reference: its number, the PDF the library names, a number or key in the name", () => {
    const refs = [
      { id: "BIB-001", cle: "Bernard2017", fichierPdf: "Bernard2017.pdf" },
      { id: "BIB-020", cle: "Olard2003", fichierPdf: "" },
      { id: "BIB-021", cle: "Olard2003a", fichierPdf: "pdf:x/Autre nom.pdf" },
    ];
    expect(readingReference({ fichier: "", reference: "BIB-020" }, refs)).toBe("BIB-020");
    expect(readingReference({ fichier: "Bernard2017.pdf", reference: "BIB-999" }, refs)).toBe("BIB-001");
    expect(readingReference({ fichier: "Autre nom.pdf", reference: "" }, refs)).toBe("BIB-021");
    expect(readingReference({ fichier: "BIB-020_scan.pdf", reference: "" }, refs)).toBe("BIB-020");
    expect(readingReference({ fichier: "Olard2003a - notes.pdf", reference: "" }, refs)).toBe("BIB-021");
    expect(readingReference({ fichier: "inconnu.pdf", reference: "" }, refs)).toBe(null);
  });

  it("adds the passages once, not those deleted on purpose", () => {
    const doc: AnnotationDoc = { reference: "BIB-020", pdf: null, annotations: [], removed: [aiId({ page: 9, quote: "gone away", note: "" })] };
    const passages = [
      { page: 3, quote: "The complex Poisson's ratio", color: "bleu" as const, note: "", tags: [] },
      { page: 4, quote: "", color: "rose" as const, note: "Idée", tags: [] },
      { page: 9, quote: "gone away", color: "jaune" as const, note: "", tags: [] },
    ];
    const once = addAiPassages(doc, passages, "2026-12-05T10:00:00Z");
    expect(once.added).toBe(2);
    expect(once.doc.annotations.map((a) => [a.kind, a.boxes.length])).toEqual([
      ["surlignage", 0],
      ["note", 0],
    ]);
    expect(addAiPassages(once.doc, passages, "x").added).toBe(0);
  });
});

describe("placing a quote on the page", () => {
  it("one box per line, across a hyphen, whatever the quotes and spaces", () => {
    const boxes = anchorQuote(page, view, "The complex Poisson's ratio is not constant");
    expect(boxes).toHaveLength(2);
    const a = boxes![0]!;
    const b = boxes![1]!;
    // Starts after « Engineers need a model. » on the first line, ends inside the second.
    expect(a[0]).toBeGreaterThan(0.2);
    expect(a[1]).toBeLessThan(b[1]);
    expect(b[0]).toBeCloseTo(0.1, 2);
    expect(b[2]).toBeLessThan(0.5);
  });

  it("an AI's slip in the middle is forgiven; another text is not found", () => {
    expect(anchorQuote(page, view, "The complex Poisson's ratio is NEVER constant and depends on temperature")).not.toBeNull();
    expect(anchorQuote(page, view, "Something that is not on this page at all")).toBeNull();
    expect(anchorQuote(page, view, "short")).toBeNull();
  });

  it("looks on the page given, then elsewhere; pins the remarks; leaves what is not there", async () => {
    const empty = { items: [item("Nothing here.", 60, 700, 80)] };
    const pdf = { numPages: 3, getPage: async (n: number) => ({ view, getTextContent: async () => (n === 2 ? page : empty), getAnnotations: async () => [] }) };
    const doc = addAiPassages(
      { reference: "BIB-020", pdf: null, annotations: [] },
      [
        { page: 7, quote: "depends on temperature", color: "bleu", note: "", tags: [] },
        { page: 1, quote: "", color: "rose", note: "Idée", tags: [] },
        { page: 1, quote: "Not in this document anywhere", color: "jaune", note: "", tags: [] },
      ],
      "now",
    ).doc;
    const out = await anchorPassages(pdf as never, doc);
    expect([out.placed, out.missed]).toEqual([1, 1]);
    const by = (q: string) => out.doc.annotations.find((a) => a.quote === q || a.note === q)!;
    expect(by("depends on temperature")).toMatchObject({ page: 2 });
    expect(by("depends on temperature").boxes.length).toBeGreaterThan(0);
    expect(by("Idée").boxes).toEqual([[0.02, 0.06, 0, 0]]);
    expect(by("Not in this document anywhere").boxes).toEqual([]);
  });
});
