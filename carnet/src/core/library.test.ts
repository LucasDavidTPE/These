import { describe, expect, it } from "vitest";
import {
  byTheme,
  citation,
  currentMonth,
  DEFAULT_PARAMETERS,
  makeKey,
  monthLabel,
  nextReferenceId,
  onShelf,
  paragraphContent,
  paragraphPath,
  parseParagraph,
  parseParameters,
  parseReference,
  patchReference,
  photoPath,
  rank,
  score,
  sortRanked,
  state,
  type RankedReference,
  themeDraft,
  type Reference,
} from "./library";

// A reference as written by the old app (abridged: real files have ~45 fields).
const OLD =
  JSON.stringify(
    {
      id: "BIB-020",
      cle: "Olard2003",
      titre: "General 2S2P1D model and relation between the linear viscoelastic behaviours of bituminous binders and mixes",
      auteurs: "Olard, F.; Di Benedetto, H.",
      annee: 2003,
      support: "Road Materials and Pavement Design",
      priorite: "INCONTOURNABLE",
      mois: 1,
      statut: "À lire",
      fichierPdf: "BIB-020_Olard2003.pdf",
      accesDocument: "Éditeur (abonnement)",
      verification: "Vérifié",
      tfe: false,
      lecture: { methode: { etiquettes: ["2S2P1D"], note: "", valide: true } },
      fiche: { objectif: "Unifier liants et enrobés", pneu: "" },
      liens: [],
    },
    null,
    2,
  ) + "\n"; // written by the old app with jsonStable: 2-space indent, final newline

const ref = (m: Partial<Reference>): Reference => ({ ...parseReference("BIB-001", JSON.stringify({ cle: "K", titre: "T" })), ...m });

describe("library: old app files", () => {
  it("reads a reference of the old app", () => {
    const r = parseReference("BIB-020", OLD);
    expect(r).toMatchObject({ cle: "Olard2003", annee: 2003, statut: "À lire", priorite: "INCONTOURNABLE", mois: 1 });
    expect(r.fiche.objectif).toBe("Unifier liants et enrobés");
    expect(r.fiche.pourThese).toBe("");
    expect(() => parseReference("BIB-021", JSON.stringify({ annee: 2000 }))).toThrow(/clé ni titre/);
  });

  it("changes only the given fields and keeps everything else, in order", () => {
    const out = patchReference("BIB-020", OLD, { statut: "Lu", dateLecture: "2026-11-28", fiche: { pourThese: "Base du calage" } });
    const o = JSON.parse(out);
    expect(o.statut).toBe("Lu");
    expect(o.dateLecture).toBe("2026-11-28");
    expect(o.fiche).toEqual({ objectif: "Unifier liants et enrobés", pneu: "", pourThese: "Base du calage" });
    expect(o.lecture).toEqual({ methode: { etiquettes: ["2S2P1D"], note: "", valide: true } });
    expect(Object.keys(o).slice(0, 3)).toEqual(["id", "cle", "titre"]);
    expect(patchReference("BIB-020", OLD, {})).toBe(OLD);
    const created = JSON.parse(patchReference("BIB-181", null, { cle: "Pham2015", titre: "TSRST" }));
    expect(Object.keys(created)[0]).toBe("id");
    expect(created.id).toBe("BIB-181");
  });

  it("numbers and keys new references", () => {
    expect(nextReferenceId(["BIB-001", "BIB-180", "PH-0999"])).toBe("BIB-181");
    expect(nextReferenceId([])).toBe("BIB-001");
    expect(makeKey("Di Benedetto, H.; Olard, F.", 2004, () => false)).toBe("DiBenedetto2004");
    expect(makeKey("Pham, N.", 2015, (k) => k === "Pham2015")).toBe("Pham2015a");
    expect(makeKey("", null, () => false)).toBe("Ref");
  });

  it("reads the plan parameters, with defaults", () => {
    expect(parseParameters(null)).toBe(DEFAULT_PARAMETERS);
    const p = parseParameters(JSON.stringify({ debutPlan: "2026-09-01", nbMois: 8, bareme: { retard: 50 } }));
    expect(p.debutPlan).toBe("2026-09-01");
    expect(p.bareme.retard).toBe(50);
    expect(p.bareme.priorites.Important).toBe(60);
  });
});

describe("library: formulas of the old app", () => {
  const p = DEFAULT_PARAMETERS; // plan starting October 2026, 6 months

  it("citation like the workbook", () => {
    expect(citation({ cle: "a", auteurs: "Tielking, J.", annee: 1989 })).toBe("Tielking (1989)");
    expect(citation({ cle: "a", auteurs: "Olard, F.; Di Benedetto, H.", annee: 2003 })).toBe("Olard & Di Benedetto (2003)");
    expect(citation({ cle: "a", auteurs: "De Beer, M.; Fisher, C.; Jooste, F.", annee: 2012 })).toBe("De Beer et al. (2012)");
    expect(citation({ cle: "", auteurs: "X, Y.", annee: 2000 })).toBe("");
  });

  it("current month of the plan and its label", () => {
    expect(currentMonth("2026-11-28", p)).toBe(2);
    expect(currentMonth("2026-08-01", p)).toBe(1);
    expect(currentMonth("2027-12-01", p)).toBe(7);
    expect(monthLabel(2, p)).toBe("novembre 2026");
  });

  it("state and score", () => {
    const mc = 2;
    expect(state(ref({ statut: "Lu" }), mc)).toBe("Lu");
    expect(state(ref({ mois: 1 }), mc)).toBe("EN RETARD");
    expect(state(ref({ mois: null }), mc)).toBe("EN RETARD");
    expect(state(ref({ mois: 2 }), mc)).toBe("Ce mois-ci");
    expect(state(ref({ mois: 3 }), mc)).toBe("Mois prochain");
    expect(state(ref({ mois: 5 }), mc)).toBe("À venir");
    // INCONTOURNABLE 100 + 5 × (7 − 1) + retard 40 + TFE 10 + non vérifié 15 + PDF libre absent 5
    expect(score(ref({ priorite: "INCONTOURNABLE", mois: 1, tfe: true, verification: "Partiel", accesDocument: "PDF libre" }), p, mc)).toBe(200);
    expect(score(ref({ priorite: "Important", mois: 2, verification: "Vérifié", fichierPdf: "x.pdf", accesDocument: "PDF libre" }), p, mc)).toBe(85);
    expect(score(ref({ statut: "Lu", priorite: "INCONTOURNABLE" }), p, mc)).toBe(0);
  });

  it("ranks the reading list: best score first, then the workbook order", () => {
    const refs = [
      ref({ id: "BIB-002", cle: "b", priorite: "A consulter", mois: 3, verification: "Vérifié" }),
      ref({ id: "BIB-010", cle: "c", priorite: "INCONTOURNABLE", mois: 2, verification: "Vérifié" }),
      ref({ id: "BIB-003", cle: "d", priorite: "A consulter", mois: 3, verification: "Vérifié" }),
    ];
    expect(rank(refs, p, "2026-11-28").map((r) => r.ref.id)).toEqual(["BIB-010", "BIB-002", "BIB-003"]);
    expect(rank(refs, p, "2026-11-28")[0]!.hours).toBe(6);
  });

  it("shelves", () => {
    expect(onShelf(ref({ statut: "À lire" }), "a-lire")).toBe(true);
    expect(onShelf(ref({ statut: "En cours" }), "a-lire")).toBe(false);
    expect(onShelf(ref({ statut: "En cours" }), "en-cours")).toBe(true);
    expect(onShelf(ref({ statut: "Écarté" }), "a-lire")).toBe(false);
    expect(onShelf(ref({ statut: "Écarté" }), "toutes")).toBe(true);
  });
});

describe("library: photos and paragraphs", () => {
  const now = new Date(2026, 10, 28, 14, 30, 5);

  it("names photos per reference", () => {
    expect(photoPath("BIB-020", now, () => false)).toBe("bibliotheque/photos/BIB-020/2026-11-28-143005.jpg");
    expect(photoPath("BIB-020", now, (x) => x.endsWith("143005.jpg"))).toBe("bibliotheque/photos/BIB-020/2026-11-28-143005-2.jpg");
  });

  it("writes and reads a paragraph with its header", () => {
    const c = paragraphContent({ reference: "BIB-020", theme: " Basse  température ", date: "2026-11-28", text: "Le TSRST… [@BIB-020]\n\nSuite." });
    expect(c).toBe("---\nreference: BIB-020\ntheme: Basse température\ndate: 2026-11-28\n---\nLe TSRST… [@BIB-020]\n\nSuite.\n");
    const path = paragraphPath("BIB-020", now, () => false);
    expect(path).toBe("bibliotheque/paragraphes/BIB-020-2026-11-28-143005.md");
    expect(parseParagraph(path, c)).toEqual({ path, reference: "BIB-020", theme: "Basse température", date: "2026-11-28", text: "Le TSRST… [@BIB-020]\n\nSuite." });
    expect(parseParagraph("x.md", "Juste du texte")).toMatchObject({ theme: "Sans thème", reference: "", text: "Juste du texte" });
  });

  it("drafts a theme with readable citations and the list of references", () => {
    const refs = new Map([
      ["BIB-020", parseReference("BIB-020", OLD)],
      ["BIB-030", ref({ id: "BIB-030", cle: "Pham2015", auteurs: "Pham, N.; Sauzéat, C.; Di Benedetto, H.", annee: 2015, titre: "TSRST et module complexe", doi: "10.1/x" })],
    ]);
    const ps = [
      parseParagraph("b.md", paragraphContent({ reference: "BIB-030", theme: "Froid", date: "2026-11-29", text: "Le retrait empêché crée une contrainte." })),
      parseParagraph("a.md", paragraphContent({ reference: "", theme: "Froid", date: "2026-11-28", text: "Le modèle [@BIB-020] relie liants et enrobés ; voir aussi [@BIB-999]." })),
      parseParagraph("c.md", paragraphContent({ reference: "", theme: "Autre", date: "2026-11-28", text: "x" })),
    ];
    const groups = byTheme(ps);
    expect(groups.map(([t]) => t)).toEqual(["Autre", "Froid"]);
    const draft = themeDraft("Froid", groups[1]![1], refs);
    expect(draft).toContain("Le modèle Olard & Di Benedetto (2003) relie liants et enrobés ; voir aussi [@BIB-999].");
    expect(draft).toContain("Le retrait empêché crée une contrainte. (Pham et al. (2015))");
    expect(draft.indexOf("Le modèle")).toBeLessThan(draft.indexOf("Le retrait"));
    expect(draft).toContain("- Olard, F.; Di Benedetto, H. (2003). General 2S2P1D model");
    expect(draft).toContain("https://doi.org/10.1/x");
  });
});

describe("kDrive link of a PDF", () => {
  it("tells a private link from a public share, refuses other addresses", async () => {
    const { kdriveLink, parseReference, patchReference } = await import("./library");
    expect(kdriveLink("")).toBeNull();
    expect(kdriveLink("https://kdrive.infomaniak.com/app/drive/123456/files/789/preview/pdf/1011")).toMatchObject({ ok: true, publicShare: false });
    expect(kdriveLink("https://kdrive.infomaniak.com/app/share/123456/abcd-ef01")).toMatchObject({ ok: true, publicShare: true });
    expect(kdriveLink("http://kdrive.infomaniak.com/app/drive/1")?.ok).toBe(false);
    expect(kdriveLink("https://evil.example.com/infomaniak.com")?.ok).toBe(false);
    expect(kdriveLink("pas un lien")?.ok).toBe(false);
    // Kept in the reference file, other fields untouched.
    const text = patchReference("BIB-001", JSON.stringify({ id: "BIB-001", cle: "A2020", titre: "T", inconnu: 1 }), { lienKdrive: "https://kdrive.infomaniak.com/app/drive/1/files/2" });
    expect(JSON.parse(text)).toMatchObject({ inconnu: 1, lienKdrive: "https://kdrive.infomaniak.com/app/drive/1/files/2" });
    expect(parseReference("BIB-001", text).lienKdrive).toBe("https://kdrive.infomaniak.com/app/drive/1/files/2");
  });
});

describe("other orders of the reading list", () => {
  const r = (id: string, auteurs: string, annee: number | null): RankedReference => ({
    ref: { id, auteurs, annee, cle: auteurs ? `${id}k` : "" } as Reference,
    citation: auteurs ? `${auteurs} (${annee})` : "",
    state: "",
    score: 0,
    hours: 0,
  });
  const list = [r("BIB-001", "Martin", 2019), r("BIB-002", "", null), r("BIB-003", "Bernard", 2017), r("BIB-004", "Dubois", 2021)];
  const notes = new Map([
    ["BIB-003", 7],
    ["BIB-004", 2],
  ]);
  const last = new Map([
    ["BIB-003", "2026-11-01T10:00:00Z"],
    ["BIB-004", "2026-12-01T10:00:00Z"],
  ]);
  const ids = (by: Parameters<typeof sortRanked>[1]) => sortRanked(list, by, notes, last).map((x) => x.ref.id);
  it("priority kept, or recently annotated, most annotated, newest, by author (ties in the given order)", () => {
    expect(ids("priorite")).toEqual(["BIB-001", "BIB-002", "BIB-003", "BIB-004"]);
    expect(ids("annotees")).toEqual(["BIB-004", "BIB-003", "BIB-001", "BIB-002"]);
    expect(ids("notes")).toEqual(["BIB-003", "BIB-004", "BIB-001", "BIB-002"]);
    expect(ids("annee")).toEqual(["BIB-004", "BIB-001", "BIB-003", "BIB-002"]);
    expect(ids("auteur")).toEqual(["BIB-003", "BIB-004", "BIB-001", "BIB-002"]);
  });
  it("best ranked first (Q1 / A*), the unsaid last", () => {
    const ranked = list.map((x, i) => ({ ...x, ref: { ...x.ref, classement: ["B", "", "Q1", "Non classée"][i]! } }));
    expect(sortRanked(ranked, "classement", notes, last).map((x) => x.ref.id)).toEqual(["BIB-003", "BIB-001", "BIB-004", "BIB-002"]);
  });
});
