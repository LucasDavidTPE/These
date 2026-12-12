import { describe, expect, it } from "vitest";
import { citationsOfFields } from "./citations";
import { referencePath } from "./library";
import {
  autoBibliographyAfterReading,
  bibliographies,
  bibliographyOf,
  biblioPath,
  citedIn,
  inWordFile,
  libraryIndex,
  manualJson,
  manualPath,
  matchWork,
  missingReferenceFiles,
  parseAutoBibliography,
  parseManual,
  resolveBibliography,
  setCited,
  workLabel,
} from "./manuscriptBiblio";
import { planPath } from "./manuscripts";
import type { FileRecord } from "./store/files";
import type { Reader } from "./views";
import { ecrireManuscrit, manuscritVide } from "./word/plan";
import { BERNARD, MARTIN, UNKNOWN, zotero } from "./tests/citationFixtures";

const files = (m: Record<string, string>): Reader => ({
  read: (p: string) => m[p] ?? null,
  list: (prefix: string) =>
    Object.entries(m)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content }) as FileRecord),
});

const ref = (id: string, x: Partial<{ titre: string; auteurs: string; annee: number | null; doi: string; cle: string }>) => ({ id, titre: "", auteurs: "", annee: null, doi: "", cle: "", ...x });
const LIB = [
  ref("BIB-001", { titre: "A unified model for the linear behaviour of a family of materials", auteurs: "Bernard, C.; Moreau, L.", annee: 2017, doi: "https://doi.org/10.1234/jms.2017.001", cle: "Bernard2017" }),
  ref("BIB-002", { titre: "From small samples to full-scale structures: a review", auteurs: "Martin, A.; Bernard, C.", annee: 2019, cle: "Martin2019" }),
  ref("BIB-003", { titre: "Restrained specimen tests at low temperature", auteurs: "Dubois, M.", annee: 2021, cle: "Dubois2021" }),
  ref("BIB-004", { titre: "Discussion", auteurs: "Garcia, E.", annee: 2018, cle: "Garcia2018" }),
];
const ix = libraryIndex(LIB);
const work = (x: Partial<{ titre: string; auteurs: string; annee: number | null; doi: string; cle: string; url: string }>) => ({ titre: "", auteurs: "", annee: null, doi: "", cle: "", url: "", ...x });

describe("matching a cited work to the library", () => {
  it("by DOI, whatever its case or form", () => {
    expect(matchWork(work({ doi: "10.1234/JMS.2017.001", titre: "Another title" }), ix)).toEqual({ id: "BIB-001", reason: "doi" });
    expect(matchWork(work({ url: "https://doi.org/10.1234/jms.2017.001" }), ix)?.id).toBe("BIB-001");
  });

  it("by title (case, accents, punctuation) and a close year", () => {
    expect(matchWork(work({ titre: "From Small Samples to Full-Scale Structures — A Review", annee: 2020 }), ix)).toEqual({ id: "BIB-002", reason: "titre" });
    expect(matchWork(work({ titre: "From small samples to full-scale structures: a review", annee: 2009 }), ix)).toBeNull();
    expect(matchWork(work({ titre: "From small samples to full-scale structures: a review" }), ix)?.id).toBe("BIB-002");
  });

  it("a short title needs its year and first author", () => {
    expect(matchWork(work({ titre: "Discussion", annee: 2018 }), ix)).toBeNull();
    expect(matchWork(work({ titre: "Discussion", annee: 2018, auteurs: "Garcia, E." }), ix)?.id).toBe("BIB-004");
    expect(matchWork(work({ titre: "Discussion", annee: 2019, auteurs: "Garcia, E." }), ix)).toBeNull();
  });

  it("by citation key; then a title without its subtitle, same first author and year", () => {
    expect(matchWork(work({ cle: "dubois2021", titre: "Restrained tests" }), ix)).toEqual({ id: "BIB-003", reason: "cle" });
    expect(matchWork(work({ titre: "From small samples to full-scale structures", auteurs: "Martin, Anne", annee: 2019 }), ix)).toEqual({ id: "BIB-002", reason: "debut-du-titre" });
    expect(matchWork(work({ titre: "From small samples to full-scale structures", auteurs: "Petit, J.", annee: 2019 }), ix)).toBeNull();
    expect(matchWork(work({ titre: "A completely different paper on pavements", annee: 2019 }), ix)).toBeNull();
  });
});

describe("the bibliography of a manuscript", () => {
  const c = citationsOfFields([zotero([BERNARD]), zotero([UNKNOWN, MARTIN]), zotero([BERNARD])]);
  const text = autoBibliographyAfterReading(null, c, "These.docx", "2026-12-11T10:00:00+01:00", "PC-BUREAU")!;

  it("the file keeps the works in order; written again only when they change", () => {
    const a = parseAutoBibliography(text)!;
    expect(a).toMatchObject({ fichier: "These.docx", outil: "zotero", champs: 3, poste: "PC-BUREAU" });
    expect(a.oeuvres.map((w) => [w.titre.slice(0, 20), w.n])).toEqual([
      ["A unified model for ", 2],
      ["A study not in the l", 1],
      ["From small samples t", 1],
    ]);
    expect(autoBibliographyAfterReading(text, c, "These.docx", "2026-12-12T09:00:00+01:00", "PC-MAISON")).toBeNull();
    const more = citationsOfFields([zotero([BERNARD]), zotero([UNKNOWN, MARTIN])]);
    expect(autoBibliographyAfterReading(text, more, "These.docx", "2026-12-12T09:00:00+01:00", "PC-MAISON")).toContain("PC-MAISON");
    // A document without citations writes nothing; one whose citations were all removed, yes.
    const none = citationsOfFields([]);
    expect(autoBibliographyAfterReading(null, none, "x.docx", "d", "p")).toBeNull();
    expect(autoBibliographyAfterReading(text, none, "x.docx", "d", "p")).not.toBeNull();
  });

  it("unreadable files give nothing, not an error", () => {
    expect(parseAutoBibliography("{")).toBeNull();
    expect(parseAutoBibliography("[]")).toBeNull();
    expect(parseAutoBibliography('{"oeuvres":[{"titre":"T"},3,null,{"n":-2}]}')!.oeuvres).toEqual([expect.objectContaining({ titre: "T", n: 1 })]);
    expect(parseManual("{")).toEqual({ ajoutees: [], retirees: [] });
    expect(parseManual('{"ajoutees":["BIB-001","x",3,"BIB-001"]}')).toEqual({ ajoutees: ["BIB-001"], retirees: [] });
  });

  it("matched now against the library: in citation order, the others listed as missing", () => {
    const b = resolveBibliography(parseAutoBibliography(text), parseManual(null), ix);
    expect(b.refs).toEqual([
      { id: "BIB-001", n: 2, auto: true, rang: 1 },
      { id: "BIB-002", n: 1, auto: true, rang: 2 },
    ]);
    expect(b.missing.map((w) => w.titre)).toEqual(["A study not in the library"]);
  });

  it("by hand: added (cited without Zotero), taken out, put back", () => {
    let m = setCited(parseManual(null), "BIB-004", true, false);
    m = setCited(m, "BIB-002", false, true);
    expect(manualJson(m)).toBe('{\n  "ajoutees": [\n    "BIB-004"\n  ],\n  "retirees": [\n    "BIB-002"\n  ]\n}\n');
    const b = resolveBibliography(parseAutoBibliography(text), m, ix);
    expect(b.refs.map((r) => [r.id, r.auto, r.rang])).toEqual([
      ["BIB-001", true, 1],
      ["BIB-004", false, 3],
    ]);
    expect(b.removed).toEqual(["BIB-002"]);
    expect(inWordFile(b, "BIB-002")).toBe(true);
    expect(inWordFile(b, "BIB-004")).toBe(false);
    const back = setCited(setCited(m, "BIB-002", true, true), "BIB-004", false, false);
    expect(back).toEqual({ ajoutees: [], retirees: [] });
    // A reference deleted from the library is not shown.
    expect(resolveBibliography(null, { ajoutees: ["BIB-999"], retirees: [] }, ix).refs).toEqual([]);
  });

  it("every manuscript, and for each reference the manuscripts citing it", () => {
    const ws = files({
      [planPath("these")]: ecrireManuscrit(manuscritVide("Thèse")),
      [planPath("article-tsrst")]: ecrireManuscrit(manuscritVide("Article TSRST 2026", "article")),
      [biblioPath("these")]: text,
      [manualPath("article-tsrst")]: manualJson({ ajoutees: ["BIB-001"], retirees: [] }),
      ...Object.fromEntries(LIB.map((r) => [referencePath(r.id), JSON.stringify(r)])),
    });
    expect(bibliographies(ws).map((b) => [b.projet, b.biblio.refs.length])).toEqual([
      ["these", 2],
      ["article-tsrst", 1],
    ]);
    expect(bibliographyOf(ws, "these")!.biblio.missing).toHaveLength(1);
    expect(citedIn(ws).get("BIB-001")).toEqual([
      { projet: "these", titre: "Thèse", auto: true },
      { projet: "article-tsrst", titre: "Article TSRST 2026", auto: false },
    ]);
    expect(citedIn(ws).get("BIB-003")).toBeUndefined();
  });

  it("missing works become references: what the citation says, « Lu », where they come from", () => {
    const b = resolveBibliography(parseAutoBibliography(text), parseManual(null), ix);
    const [f] = missingReferenceFiles(b.missing, LIB, "Thèse", "zotero");
    expect(f!.id).toBe("BIB-005");
    expect(JSON.parse(f!.content)).toMatchObject({
      id: "BIB-005",
      cle: "Nobody2005",
      titre: "A study not in the library",
      auteurs: "Nobody, N.",
      annee: 2005,
      doi: "10.9999/xyz",
      statut: "Lu",
      dansZotero: true,
      commentaire: "Ajoutée depuis la bibliographie de « Thèse ».",
    });
    expect(JSON.parse(missingReferenceFiles(b.missing, LIB, "Thèse", "mendeley")[0]!.content).dansZotero).toBeUndefined();
  });

  it("labels of a cited work", () => {
    expect(workLabel({ auteurs: "Bernard, C.; Moreau, L.", annee: 2017, titre: "x" })).toBe("Bernard & Moreau (2017)");
    expect(workLabel({ auteurs: "", annee: null, titre: "Norme NF EN 12697" })).toBe("Norme NF EN 12697");
  });
});
