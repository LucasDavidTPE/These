import { describe, expect, it } from "vitest";
import {
  authorsFromLines,
  authorsList,
  crossrefAnswer,
  crossrefSearchUrl,
  crossrefWorkUrl,
  findDoi,
  fromFileName,
  matchPdfs,
  metaFromPdf,
  pdfField,
  pdfPlaces,
  pdfReferenceFiles,
  importWrites,
  checkedAtFirst,
  plausibleTitle,
  titleFromLines,
  withCrossref,
  yearFromText,
  type PdfFacts,
  type ScannedPdf,
} from "./pdfImport";

const lines = (...l: [string, number][]) => l.map(([text, size]) => ({ text, size }));

/** A first page as Elsevier prints it. */
const elsevier: PdfFacts = {
  path: "Articles/Olard 2003.pdf",
  info: { Title: "Microsoft Word - olard_final.docx", Author: "admin", CreationDate: "D:20120101120000" },
  xmp: {},
  lines: lines(
    ["Contents lists available at ScienceDirect", 8],
    ["Construction and Building Materials", 12],
    ["journal homepage: www.elsevier.com/locate/conbuildmat", 8],
    ["General relationship between complex modulus and", 17],
    ["complex Poisson's ratio of bituminous mixtures", 17],
    ["François Olard a,*, Hervé Di Benedetto b", 11],
    ["a Laboratoire DGCB, ENTPE, Vaulx-en-Velin, France", 8],
    ["Received 12 May 2002; accepted 3 January 2003", 8],
  ),
  text: "Construction and Building Materials 17 (2003) 1-12. © 2003 Elsevier Ltd. All rights reserved. doi:10.1016/S0950-0618(03)00010-2.",
};

describe("PDF of the folder → reference", () => {
  it("finds the DOI, without the punctuation after it", () => {
    expect(findDoi("see https://doi.org/10.1016/j.conbuildmat.2017.01.001.")).toBe("10.1016/j.conbuildmat.2017.01.001");
    expect(findDoi("(doi: 10.1061/(ASCE)0733-947X(2005)131:3(171))")).toBe("10.1061/(ASCE)0733-947X(2005)131:3(171)");
    expect(findDoi("rien")).toBe("");
  });

  it("keeps real titles from the document properties only", () => {
    expect(plausibleTitle("Microsoft Word - these.docx")).toBe(false);
    expect(plausibleTitle("untitled")).toBe(false);
    expect(plausibleTitle("PII: S0950-0618(03)00010-2")).toBe(false);
    expect(plausibleTitle("Fatigue of bituminous mixtures")).toBe(true);
  });

  it("reads the authors however they are written", () => {
    expect(authorsList("Cédric Bernard and Luc Moreau")).toBe("Bernard, C.; Moreau, L.");
    expect(authorsList("Bernard, C.; Moreau, L.")).toBe("Bernard, C.; Moreau, L.");
    expect(authorsList("Bernard, C., Moreau, L.")).toBe("Bernard, C.; Moreau, L.");
    expect(authorsList("François Olard a,*, Hervé Di Benedetto b")).toBe("Olard, F.; Di Benedetto, H.");
  });

  it("finds the printed title and its authors on the first page", () => {
    const t = titleFromLines(elsevier.lines);
    expect(t).toBe("General relationship between complex modulus and complex Poisson's ratio of bituminous mixtures");
    expect(authorsFromLines(elsevier.lines, t)).toBe("Olard, F.; Di Benedetto, H.");
    expect(titleFromLines(lines(["RESEARCH ARTICLE", 20], ["Short", 18], ["Fatigue of bituminous mixtures in the lab", 16]))).toBe("Fatigue of bituminous mixtures in the lab");
  });

  it("the year printed with ©, else « received », else the one repeated, else nothing", () => {
    expect(yearFromText("Received 2002 … © 2003 Elsevier", 2026)).toBe(2003);
    expect(yearFromText("Received 12 May 2002; accepted 2003", 2026)).toBe(2002);
    expect(yearFromText("© 2003 Elsevier Ltd", 2026)).toBe(2003);
    expect(yearFromText("Vol 12 (2017) pages … 2017 … 1998", 2026)).toBe(2017);
    expect(yearFromText("tested in 1998", 2026)).toBe(null);
  });

  it("reads Zotero's and the old workbook's file names", () => {
    expect(fromFileName("x/Olard et Di Benedetto - 2003 - General relationship.pdf")).toEqual({ auteurs: "Olard; Di Benedetto", annee: 2003, titre: "General relationship" });
    expect(fromFileName("BIB-020_Olard2003.pdf")).toEqual({ auteurs: "Olard", annee: 2003, titre: "" });
    expect(fromFileName("scan0001.pdf")).toEqual({ auteurs: "", annee: null, titre: "" });
  });

  it("a reference from what the PDF says, each field with where it came from", () => {
    const r = metaFromPdf(elsevier, 2026);
    expect(r).toMatchObject({
      doi: "10.1016/S0950-0618(03)00010-2",
      titre: "General relationship between complex modulus and complex Poisson's ratio of bituminous mixtures",
      auteurs: "Olard, F.; Di Benedetto, H.",
      annee: 2003,
      origine: { doi: "texte", titre: "texte", auteurs: "texte", annee: "texte" },
    });
    const props = metaFromPdf({
      path: "a.pdf",
      info: { Title: "Fatigue of bituminous mixtures", Author: "J. Smith; K. Lee", CreationDate: "D:2015" },
      xmp: { "prism:doi": "10.1/abc" },
      lines: [],
      text: "",
    });
    expect(props).toMatchObject({ titre: "Fatigue of bituminous mixtures", auteurs: "Smith, J.; Lee, K.", annee: 2015, doi: "10.1/abc", origine: { titre: "pdf", annee: "pdf", doi: "pdf" } });
    expect(metaFromPdf({ path: "Smith - 2010 - Rutting.pdf", info: {}, xmp: {}, lines: [], text: "" })).toMatchObject({ titre: "Rutting", auteurs: "Smith", annee: 2010, origine: { titre: "nom" } });
  });
});

describe("where the PDF is", () => {
  it("the old app's places, or a root", () => {
    expect(pdfPlaces("Olard2003.pdf").map((p) => p.path)).toEqual(["bibliotheque/pdf/Olard2003.pdf", "pdf/Olard2003.pdf", "Olard2003.pdf"]);
    expect(pdfPlaces("pdf:Articles/x.pdf")).toEqual([{ root: "pdf", path: "Articles/x.pdf" }]);
    expect(pdfPlaces("")).toEqual([]);
    expect(pdfField("Olard.pdf", "bibliotheque/pdf")).toBe("Olard.pdf");
    expect(pdfField("a/Olard.pdf", "")).toBe("a/Olard.pdf");
    expect(pdfField("a/Olard.pdf", null)).toBe("pdf:a/Olard.pdf");
    for (const f of ["Olard.pdf", "a/Olard.pdf", "pdf:a/Olard.pdf"]) expect(pdfPlaces(f).length).toBeGreaterThan(0);
  });
});

describe("which reference", () => {
  const ref = (id: string, cle: string, titre: string, doi = "", fichierPdf = "") => ({ id, cle, titre, auteurs: "", doi, fichierPdf });
  const refs = [
    ref("BIB-001", "Bernard2017", "A unified model for the linear behaviour of materials", "", "Bernard2017.pdf"),
    ref("BIB-002", "Olard2003", "General relationship between complex modulus and complex Poisson's ratio"),
    ref("BIB-003", "Smith2010", "Rutting of asphalt pavements under aircraft", "10.1/rut"),
    ref("BIB-004", "Lee2019", "Fatigue of bituminous mixtures at low temperature"),
    ref("BIB-005", "Moreau2020", "Thermal cracking", "", "vieux/Moreau.pdf"),
  ];
  const pdf = (path: string, field: string, meta: Partial<ScannedPdf["meta"]> | null = null): ScannedPdf => ({
    path,
    field,
    meta: meta ? { cle: "", titre: "", auteurs: "", annee: null, typeRis: "", support: "", volume: "", numero: "", pages: "", editeur: "", doi: "", url: "", origine: {}, ...meta } : null,
  });

  it("already linked, mended, by key, DOI or title, new, twice", () => {
    const m = matchPdfs(
      [
        pdf("Bernard2017.pdf", "Bernard2017.pdf"),
        pdf("copie/Bernard2017.pdf", "copie/Bernard2017.pdf"),
        pdf("Moreau.pdf", "Moreau.pdf"),
        pdf("BIB-002_scan.pdf", "BIB-002_scan.pdf"),
        pdf("x.pdf", "x.pdf", { doi: "10.1/RUT" }),
        pdf("y.pdf", "y.pdf", { titre: "Fatigue of bituminous mixtures at low temperatures" }),
        pdf("z.pdf", "z.pdf", { titre: "Something else entirely here", doi: "10.9/new" }),
        pdf("z2.pdf", "z2.pdf", { doi: "10.9/NEW" }),
        pdf("Lee2019_notes.pdf", "Lee2019_notes.pdf"),
      ],
      refs,
    );
    expect(m).toEqual([
      { kind: "relie", id: "BIB-001" },
      { kind: "doublon", of: "Bernard2017.pdf" },
      { kind: "relier", id: "BIB-005", reason: "nom", remplace: "vieux/Moreau.pdf" },
      { kind: "relier", id: "BIB-002", reason: "clé", remplace: "" },
      { kind: "relier", id: "BIB-003", reason: "DOI", remplace: "" },
      { kind: "relier", id: "BIB-004", reason: "titre", remplace: "" },
      { kind: "nouvelle" },
      { kind: "doublon", of: "z.pdf" },
      { kind: "doublon", of: "y.pdf" },
    ]);
  });
});

describe("Crossref", () => {
  const work = {
    DOI: "10.1016/S0950-0618(03)00010-2",
    title: ["General relationship between complex modulus and complex Poisson's ratio of bituminous mixtures"],
    author: [
      { given: "François", family: "Olard" },
      { given: "Hervé", family: "Di Benedetto" },
    ],
    "container-title": ["Construction and Building Materials"],
    "published-print": { "date-parts": [[2003, 4]] },
    issued: { "date-parts": [[2002]] },
    volume: "17",
    issue: "3",
    page: "155–168",
    publisher: "Elsevier BV",
    type: "journal-article",
  };

  it("addresses: a DOI, or a search by title, author and year", () => {
    expect(crossrefWorkUrl("https://doi.org/10.1016/X(03)1")).toBe("https://api.crossref.org/works/10.1016%2Fx(03)1");
    expect(crossrefSearchUrl({ titre: "Rutting", auteurs: "Smith, J.; Lee, K.", annee: 2010 })).toContain("query.bibliographic=Rutting%20Smith%202010");
  });

  it("a work, or the search result whose title fits", () => {
    expect(crossrefAnswer({ message: work }, { titre: "" })).toMatchObject({
      auteurs: "Olard, F.; Di Benedetto, H.",
      annee: 2003,
      support: "Construction and Building Materials",
      pages: "155-168",
      typeRis: "JOUR",
      doi: "10.1016/S0950-0618(03)00010-2",
    });
    const search = { message: { items: [{ ...work, title: ["Another paper on mixtures"] }, work] } };
    expect(crossrefAnswer(search, { titre: "General relationship between complex modulus and complex Poisson ratio of bituminous mixtures" })?.volume).toBe("17");
    expect(crossrefAnswer(search, { titre: "Nothing alike at all, truly" })).toBe(null);
    expect(crossrefAnswer(null, { titre: "" })).toBe(null);
  });

  it("over what the PDF said; an empty Crossref field keeps the PDF's", () => {
    const found = metaFromPdf(elsevier, 2026);
    const c = crossrefAnswer({ message: { ...work, author: [] } }, { titre: "" })!;
    const r = withCrossref(found, c);
    expect(r).toMatchObject({ annee: 2003, auteurs: "Olard, F.; Di Benedetto, H.", volume: "17", origine: { annee: "crossref", auteurs: "texte", doi: "crossref" } });
  });
});

describe("new references", () => {
  it("numbered after the library, a key made, the PDF kept", () => {
    const found = metaFromPdf(elsevier, 2026);
    const files = pdfReferenceFiles(
      [
        { ref: found, fichierPdf: "pdf:Articles/Olard 2003.pdf" },
        { ref: { ...found, auteurs: "", titre: "", doi: "" }, fichierPdf: "scan0001.pdf" },
      ],
      [{ id: "BIB-009", cle: "Olard2002" }],
      { priorite: "Important", statut: "Lu" },
    );
    expect(files.map((f) => f.path)).toEqual(["bibliotheque/references/BIB-010.json", "bibliotheque/references/BIB-011.json"]);
    expect(JSON.parse(files[0]!.content)).toMatchObject({ cle: "Olard2003", fichierPdf: "pdf:Articles/Olard 2003.pdf", statut: "Lu", priorite: "Important", doi: "10.1016/S0950-0618(03)00010-2" });
    expect(JSON.parse(files[1]!.content)).toMatchObject({ titre: "scan0001", fichierPdf: "scan0001.pdf" });
    expect(JSON.parse(files[0]!.content)).not.toHaveProperty("origine");
  });
});

describe("what the import writes", () => {
  it("links the ticked ones (DOI added if missing), creates the new ones, leaves the rest; a link replacing another PDF waits for a tick", () => {
    const found = metaFromPdf(elsevier, 2026);
    const row = (path: string, match: Parameters<typeof checkedAtFirst>[0], meta = found) => ({ path, field: `pdf:${path}`, meta, match, checked: checkedAtFirst(match) });
    const rows = [
      row("a.pdf", { kind: "relier", id: "BIB-001", reason: "titre", remplace: "" }),
      row("b.pdf", { kind: "relier", id: "BIB-002", reason: "nom", remplace: "old/b.pdf" }),
      row("b2.pdf", { kind: "relier", id: "BIB-003", reason: "titre", remplace: "autre.pdf" }),
      row("c.pdf", { kind: "nouvelle" }),
      row("d.pdf", { kind: "doublon", of: "c.pdf" }),
      row("e.pdf", { kind: "relie", id: "BIB-003" }),
    ];
    const files: Record<string, string> = { "bibliotheque/references/BIB-001.json": '{"id":"BIB-001","titre":"T","autre":1}' };
    const out = importWrites(
      rows,
      [
        { id: "BIB-001", cle: "A", doi: "" },
        { id: "BIB-002", cle: "B", doi: "" },
        { id: "BIB-003", cle: "C", doi: "" },
      ],
      (p) => files[p] ?? null,
      { priorite: "Important", statut: "Lu" },
    );
    expect(out.linked).toBe(2);
    expect(out.added).toEqual(["BIB-004"]);
    expect(out.writes.map((w) => w.path)).toEqual(["bibliotheque/references/BIB-001.json", "bibliotheque/references/BIB-002.json", "bibliotheque/references/BIB-004.json"]);
    expect(JSON.parse(out.writes[0]!.content)).toEqual({ id: "BIB-001", titre: "T", autre: 1, fichierPdf: "pdf:a.pdf", doi: "10.1016/S0950-0618(03)00010-2" });
    expect(JSON.parse(out.writes[1]!.content)).toEqual({ id: "BIB-002", fichierPdf: "pdf:b.pdf", doi: "10.1016/S0950-0618(03)00010-2" });
    expect(JSON.parse(out.writes[2]!.content)).toMatchObject({ fichierPdf: "pdf:c.pdf", statut: "Lu" });
  });
});
