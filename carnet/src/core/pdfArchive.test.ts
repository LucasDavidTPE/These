import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ArchiveBuilder, MAX_NAME, archiveName, authorYear, missingText, orderReferences, pdfFileName, planArchive, safeName } from "./pdfArchive";

const r = (id: string, auteurs: string, annee: number | null, titre: string, more: Record<string, string> = {}) => ({ id, auteurs, annee, titre, cle: id, support: "", doi: "", url: "", ...more });
const REFS = [
  r("BIB-002", "Martin, A.; Bernard, C.; Petit, J.", 2019, "From small samples to full-scale structures: a review"),
  r("BIB-001", "Bernard, C.; Moreau, L.", 2017, "A unified model for the linear behaviour of a family of materials"),
  r("BIB-004", "Garcia, E.", 2018, "Design methods in practice: a survey", { doi: "10.5555/ijep" }),
  r("BIB-005", "", null, 'Norme NF EN 12697-26 <i>Mélanges</i> : "module" / rigidité?*|'),
];

describe("names of the PDFs in the archive", () => {
  it("number, authors and year, short title; safe for Windows", () => {
    expect(pdfFileName(1, 27, REFS[0]!)).toBe("001 - Martin et al. 2019 - From small samples to full-scale structures - a review.pdf");
    expect(pdfFileName(12, 27, REFS[1]!)).toBe("012 - Bernard & Moreau 2017 - A unified model for the linear behaviour of a family of materials.pdf");
    const odd = pdfFileName(4, 4, REFS[3]!);
    expect(odd).toBe("004 - s.d. - Norme NF EN 12697-26 Mélanges - module rigidité.pdf");
    expect(odd).not.toMatch(/[<>:"/\\|?*]/);
    expect(pdfFileName(1, 1234, REFS[2]!).startsWith("0001 - ")).toBe(true);
  });

  it("at most 120 characters, cut between words", () => {
    const long = r("BIB-009", "Van der Berg, A.; Smith, B.", 2020, "word ".repeat(60));
    const n = pdfFileName(1, 1, long);
    expect(n.length).toBeLessThanOrEqual(MAX_NAME);
    expect(n).toMatch(/word\.pdf$/);
    expect(safeName("a\u0007b:  c. ")).toBe("a b - c");
    expect(authorYear(r("x", "OECD", 2001, ""))).toBe("OECD 2001");
  });

  it("order of citation as given, or by first author", () => {
    expect(orderReferences(REFS, "citation").map((x) => x.id)).toEqual(["BIB-002", "BIB-001", "BIB-004", "BIB-005"]);
    expect(orderReferences(REFS, "alphabetique").map((x) => x.id)).toEqual(["BIB-001", "BIB-004", "BIB-002", "BIB-005"]);
  });

  it("a missing PDF keeps its number free, and is listed in MANQUANTS.txt with its DOI", () => {
    const plan = planArchive(REFS, "citation", (x) => x.id !== "BIB-004");
    expect(plan.files.map((f) => f.name.slice(0, 3))).toEqual(["001", "002", "004"]);
    expect(plan.missing.map((x) => x.id)).toEqual(["BIB-004"]);
    const txt = missingText("Thèse", "2026-12-12", [{ ...plan.missing[0]!, numero: 3 }], [
      { ...r("", "Nobody, N.", 2005, "A study not in the library"), typeRis: "", volume: "", numero: "", pages: "", editeur: "", n: 1, uri: "" },
    ]);
    expect(txt).toContain("PDF manquants — Thèse\r\nArchive faite le 12/12/2026");
    expect(txt).toContain("003. Garcia, E. (2018). Design methods in practice: a survey. https://doi.org/10.5555/ijep\r\n     https://doi.org/10.5555/ijep");
    expect(txt).toContain("pas dans la bibliothèque du Carnet (1)");
    expect(txt).toContain("- Nobody, N. (2005). A study not in the library.");
    expect(missingText("X", "2026-12-12", [])).toContain("Rien ne manque");
  });

  it("the archive: PDFs stored as they are, texts compressed, names unique, accents kept", () => {
    const b = new ArchiveBuilder();
    const pdf = new Uint8Array(5000).map((_, i) => i % 251);
    expect(b.addPdf("001 - Été.pdf", pdf)).toBe("001 - Été.pdf");
    expect(b.addPdf("001 - été.pdf", pdf.slice(0, 10))).toBe("001 - été (2).pdf");
    b.addText("MANQUANTS.txt", "Rien ne manque — é");
    b.addText("bibliographie.bib", "@article{x,}");
    const chunks = b.finish();
    const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.length;
    }
    const out = unzipSync(all);
    expect(Object.keys(out)).toEqual(["001 - Été.pdf", "001 - été (2).pdf", "MANQUANTS.txt", "bibliographie.bib"]);
    expect(out["001 - Été.pdf"]).toEqual(pdf);
    expect([...out["MANQUANTS.txt"]!.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(strFromU8(out["MANQUANTS.txt"]!)).toContain("Rien ne manque — é");
    expect(strFromU8(out["bibliographie.bib"]!)).toBe("@article{x,}");
  });

  it("name of the archive", () => {
    expect(archiveName("Thèse : chapitre 1", "2026-12-12")).toBe("PDF - These - chapitre 1 - 2026-12-12.zip");
    expect(archiveName("Œuvre — étude", "2026-12-12")).toBe("PDF - Oeuvre etude - 2026-12-12.zip");
  });
});
