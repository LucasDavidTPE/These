import { describe, expect, it } from "vitest";
import { mondayOf, shiftDay } from "./dates";
import { demoFiles } from "./demo";
import { docxFromBlocks } from "./docx";
import { defaultReportStart, progressReport, reportText } from "./report";
import { lireDocument, lireStyles, ouvrirDocx } from "./word/ooxml";

const today = "2026-11-25";
const files = new Map(demoFiles(today).map((f) => [f.path, f.content]));
const ws = {
  read: (p: string) => files.get(p) ?? null,
  list: (prefix: string) =>
    [...files].filter(([p]) => p.startsWith(`${prefix}/`)).map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
};

describe("progress report", () => {
  it("starts after the last follow-up committee of the planning", () => {
    // Demo: « Comité de suivi n° 1 » 200 days before the Monday of the week.
    expect(defaultReportStart(ws, today)).toBe(shiftDay(mondayOf(today), -200));
    const empty = { read: () => null, list: () => [] };
    expect(defaultReportStart(empty, today)).toBe("2025-11-25");
  });

  it("gathers the period from the files: readings, trials, writing, what comes next", () => {
    const from = defaultReportStart(ws, today);
    const text = reportText(progressReport(ws, from, today, "Doctorant"));
    expect(text).toMatch(/^# Rapport d'avancement\nDoctorant — du /);
    for (const h of ["## Où en est la thèse", "## Bibliographie", "## Travaux expérimentaux", "## Rédaction", "## Prochaines étapes", "## Difficultés et remarques"]) expect(text).toContain(h);
    expect(text).toMatch(/\d+ lectures? terminées? sur la période/);
    expect(text).toContain("Bernard & Moreau (2017) — A unified model");
    expect(text).toMatch(/### Campagne d'essais — série A|### Série A/);
    // French thousands separator: a narrow no-break space.
    expect(text).toMatch(/Thèse \(démonstration\) : 6\u202f080 mots sur un objectif de 22\u202f000 \(28 %\)/);
    expect(text).toContain("Rendu du résumé de congrès");
  });

  it("is a Word document with headings and bullets", () => {
    const blocks = progressReport(ws, defaultReportStart(ws, today), today, "");
    const pk = ouvrirDocx(docxFromBlocks(blocks, "Rapport d'avancement", `${today}T10:00:00Z`));
    const styles = lireStyles(pk.fichiers["word/styles.xml"]);
    const doc = lireDocument(pk.fichiers["word/document.xml"]!, styles);
    expect(doc.paragraphes.filter((p) => p.style === "Heading1").map((p) => p.texte)).toEqual([
      "Où en est la thèse",
      "Bibliographie",
      "Travaux expérimentaux",
      "Rédaction",
      "Valorisation, formation, réunions",
      "Prochaines étapes",
      "Difficultés et remarques",
    ]);
    expect(doc.paragraphes.some((p) => p.style === "ListParagraph" && p.texte.includes("•"))).toBe(true);
  });
});
