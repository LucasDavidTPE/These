import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMETERS, parseReference } from "./library";
import { qrMatrix, qrPath } from "./qr";
import { readingSheet, sheetLink } from "./sheets";

describe("printed reading sheet", () => {
  it("links to the reference's photos, whatever page is open", () => {
    expect(sheetLink("https://x.github.io/These-versions/?demo#/lectures", "BIB-003")).toBe("https://x.github.io/These-versions/#/lectures/BIB-003?photos=1");
    expect(sheetLink("http://localhost:5173/", "BIB 1")).toBe("http://localhost:5173/#/lectures/BIB%201?photos=1");
  });

  it("has the reference, the reading-note headings and what is already written", () => {
    const r = parseReference(
      "BIB-007",
      JSON.stringify({
        cle: "Dupont2020",
        titre: "Asphalt at low temperature",
        auteurs: "Dupont, J.; Li, X.",
        annee: 2020,
        support: "Road Materials",
        doi: "10.1/abc",
        priorite: "Important",
        mois: 2,
        fiche: { objectif: "Mesurer la rupture." },
      }),
    );
    const s = readingSheet(r, DEFAULT_PARAMETERS, "2026-11-28", "https://x.github.io/These-versions/");
    expect(s.heading).toBe("Dupont & Li (2020)");
    expect(s.details).toEqual(["Dupont, J. ; Li, X.", "Road Materials, 2020", "doi:10.1/abc", expect.stringMatching(/^Important · plan de lecture : /)]);
    expect(s.fields.map((f) => f.label)).toEqual(["Objectif", "Méthode", "Résultats", "Limites", "Pour la thèse"]);
    expect(s.fields[0]!.text).toBe("Mesurer la rupture.");
    expect(s.footer).toBe("BIB-007 · Dupont2020 · imprimé le 28 nov. 2026");
    expect(s.summary).toBe("");
    expect(readingSheet(parseReference("BIB-009", JSON.stringify({ cle: "X", titre: "T", contribution: "Apporte ceci." })), DEFAULT_PARAMETERS, "2026-11-28", "https://x/").summary).toBe(
      "Apporte ceci.",
    );
    expect(qrMatrix(s.link).length).toBeGreaterThan(20);
  });

  it("names a reference without authors by its key", () => {
    const r = parseReference("BIB-008", JSON.stringify({ cle: "Rapport2024", titre: "" }));
    const s = readingSheet(r, DEFAULT_PARAMETERS, "2026-11-28", "https://x/");
    expect([s.heading, s.title]).toEqual(["Rapport2024", "Rapport2024"]);
  });

  it("merges horizontal runs in the QR path", () => {
    expect(qrPath([[true, true, false, true]], 0)).toBe("M0 0h2v1h-2zM3 0h1v1h-1z");
  });
});
