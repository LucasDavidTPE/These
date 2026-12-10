import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { isoWithOffset, manuscripts, parseSource, parseState, partVersions, planPath, stateJson, statsOf, totals, usedRoots, versionRecord, versionsDir } from "./manuscripts";
import { inventorier } from "./word/inventaire";
import { ecrireManuscrit, manuscritVide, ajouterParties } from "./word/plan";
import { empreinte, nomVersion } from "./word/versions";

const files = (m: Record<string, string>) => ({
  read: (p: string) => m[p] ?? null,
  list: (prefix: string) =>
    Object.entries(m)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content })),
});

describe("manuscripts", () => {
  const these = ajouterParties(manuscritVide("Thèse L. David"), [
    { fichier: "00_Document_maitre.docx", source: "onedrive:Thèse/Rédaction/00_Document_maitre.docx" },
    { fichier: "01_Chapitre1_Etat_de_l_art.docx", source: "espace:manuscrits/these/parties/01_Chapitre1_Etat_de_l_art.docx" },
  ]);
  const article = { ...manuscritVide("Article Prony", "article"), parties: [] };
  const ws = files({
    [planPath("these")]: ecrireManuscrit(these),
    [planPath("article-prony")]: ecrireManuscrit(article),
    [planPath("casse")]: "{",
    [`${versionsDir("these", "chapitre1-etat-de-l-art")}/2026-09-26_1342_relecture.json`]: versionRecord({
      date: "2026-09-26T13:42:10+02:00",
      poste: "PC-BUREAU",
      note: "Relecture",
      taille: 12,
      empreinte: "abcd1234",
    }),
    [`${versionsDir("these", "chapitre1-etat-de-l-art")}/2026-10-02_0900.json`]: versionRecord({ date: "2026-10-02T09:00:00+02:00", poste: "PC-MAISON", note: "", taille: 13, empreinte: "ef567890" }),
  });

  it("lists documents of the old app, thesis first, and reports broken plans", () => {
    const { docs, problems } = manuscripts(ws);
    expect(docs.map((d) => d.projet)).toEqual(["these", "article-prony"]);
    expect(docs[0]!.m.parties.map((p) => p.genre)).toEqual(["liminaire", "chapitre"]);
    expect(problems.map((p) => p.path)).toEqual([planPath("casse")]);
    expect(usedRoots(docs)).toEqual(["espace", "onedrive"]);
  });

  it("parses sources « racine:chemin »", () => {
    expect(parseSource("onedrive:Thèse\\Rédaction\\x.docx")).toEqual({ root: "onedrive", path: "Thèse/Rédaction/x.docx" });
    expect(parseSource("espace:")).toBeNull();
    expect(parseSource("C:/x.docx")).toEqual({ root: "C", path: "x.docx" }); // a root named C, harmless
    expect(parseSource("espace:../x.docx")).toBeNull();
    expect(parseSource("pas de racine")).toBeNull();
  });

  it("lists versions of a part, most recent first", () => {
    const v = partVersions(ws, "these", "chapitre1-etat-de-l-art");
    expect(v.map((x) => [x.fichier, x.note, x.poste])).toEqual([
      ["2026-10-02_0900.docx", "", "PC-MAISON"],
      ["2026-09-26_1342_relecture.docx", "Relecture", "PC-BUREAU"],
    ]);
    expect(nomVersion("2026-09-26T13:42:10+02:00", "Relecture")).toBe("2026-09-26_1342_relecture");
    expect(isoWithOffset(new Date(2026, 10, 28, 14, 30, 5))).toMatch(/^2026-11-28T14:30:05[+-]\d\d:\d\d$/);
  });

  it("summarises a real Word file for the phone", () => {
    const octets = new Uint8Array(readFileSync(new URL("./word/tests/fixtures/manuscrit/Chapitres/01_Chapitre1_Etat_de_l_art.docx", import.meta.url)));
    const s = statsOf(inventorier(octets), empreinte(octets));
    expect(s.titre.length).toBeGreaterThan(0);
    expect(s.mots).toBeGreaterThan(0);
    expect(s.plan.length).toBeGreaterThan(0);
    const state = { date: "2026-11-28T14:30:05+01:00", poste: "PC", parties: { "chapitre1-etat-de-l-art": s }, erreurs: { "document-maitre": "introuvable" } };
    const back = parseState(stateJson(state))!;
    expect(back.parties["chapitre1-etat-de-l-art"]!.mots).toBe(s.mots);
    expect(parseState("pas du json")).toBeNull();
    const t = totals({ ...these, parties: these.parties.map((p) => ({ ...p, objectifMots: 1000 })) }, back);
    expect(t).toMatchObject({ mots: s.mots, objectif: 2000, aRediger: s.aRediger });
  });
});

describe("writing progress", () => {
  it("one point per day, the last analysis of the day, in date order", async () => {
    const { addProgress, parseProgress, progressPath } = await import("./manuscripts");
    let t = addProgress(null, { date: "2026-11-20T10:00:00+01:00", mots: 1000, objectif: 30000 });
    t = addProgress(t, { date: "2026-11-10", mots: 400, objectif: 30000 });
    t = addProgress(t, { date: "2026-11-20T18:00:00+01:00", mots: 1250, objectif: 30000 });
    expect(parseProgress(t)).toEqual([
      { date: "2026-11-10", mots: 400, objectif: 30000 },
      { date: "2026-11-20", mots: 1250, objectif: 30000 },
    ]);
    expect(parseProgress("{ cassé")).toEqual([]);
    expect(progressPath("these")).toBe("manuscrits/these/progression.json");
  });
});

describe("writing pace", () => {
  it("words per working day to the end of the writing phase", async () => {
    const { workingDays, writingPace } = await import("./manuscripts");
    expect(workingDays("2026-11-23", "2026-11-29")).toBe(5);
    expect(workingDays("2026-11-28", "2026-11-29")).toBe(0);
    const items = [
      { categorie: "redaction", fin: "2026-12-04", actif: true },
      { categorie: "redaction", fin: "2027-01-29", actif: false },
      { categorie: "essais", fin: "2027-06-01", actif: true },
    ];
    expect(writingPace({ mots: 6000, objectif: 8000 }, items, "2026-11-30")).toEqual({ end: "2026-12-04", days: 5, left: 2000, perDay: 400 });
    expect(writingPace({ mots: 9000, objectif: 8000 }, items, "2026-11-30")).toBeNull();
    expect(writingPace({ mots: 1, objectif: 8000 }, items, "2026-12-05")).toBeNull();
  });
});
