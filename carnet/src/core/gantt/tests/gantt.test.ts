// Tests of the old app (modules/planning/tests/planning.test.ts, « Gantt »), unchanged but for the
// way an item is read (the Carnet's parseItem instead of the old lireElement).
import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES as CATEGORIES_PAR_DEFAUT, parseItem } from "../../planning";
import { barresDepuis, cetteSemaine, echelle, graduations, grouper, x, type Barre } from "../gantt";

const lireElement = (b: Record<string, unknown>) => {
  const { id: _id, ...v } = parseItem("PH-9999", JSON.stringify(b));
  return v;
};
const b = (id: string, categorie: string, debut: string, fin = ""): Barre => ({ id, titre: id, categorie, debut, fin, avancement: 0 });

describe("Gantt", () => {
  it("désactiver une phase masque aussi ses tâches ; une tâche hérite de la catégorie de sa phase", () => {
    const e = (titre: string, extra: object) => lireElement({ titre, debut: "2026-10-01", ...extra });
    const barres = barresDepuis([
      { id: "PH-0001", valeur: e("Biblio", { categorie: "biblio" }) },
      { id: "PH-0002", valeur: e("Mois 1", { parent: "PH-0001" }) },
      { id: "PH-0003", valeur: e("Essais", { categorie: "essais", actif: false }) },
      { id: "PH-0004", valeur: e("Éprouvettes", { parent: "PH-0003" }) },
    ]);
    expect(barres.map((x) => [x.id, x.titre, x.categorie])).toEqual([
      ["PH-0001", "Biblio", "biblio"],
      ["PH-0002", "Biblio › Mois 1", "biblio"],
    ]);
  });

  it("groupe par catégorie active, dans l'ordre des catégories, dates croissantes", () => {
    const cats = CATEGORIES_PAR_DEFAUT.map((c) => (c.id === "congres" ? { ...c, active: false } : c));
    const g = grouper(
      [b("r2", "redaction", "2027-05-01"), b("r1", "redaction", "2027-01-01"), b("bib", "biblio", "2026-10-01"), b("c", "congres", "2027-06-01"), b("?", "inconnue", "2026-12-01")],
      cats,
    );
    expect(g.map((x) => [x.categorie.nom, x.barres.map((y) => y.id)])).toEqual([
      ["Bibliographie", ["bib"]],
      ["Rédaction", ["r1", "r2"]],
      ["Sans catégorie", ["?"]],
    ]);
  });

  it("échelle et graduations mensuelles", () => {
    const e = echelle([b("a", "biblio", "2026-10-01", "2027-03-31")], "2026-09-26", "mois", 100);
    expect(e.pxParJour).toBe(5);
    expect(x(e, "2026-09-26") - x(e, "2026-09-25")).toBe(5);
    const g = graduations(e, "mois");
    expect(g.map((t) => t.libelle).slice(0, 5)).toEqual(["oct.", "nov.", "déc.", "2027", "févr."]);
    expect(g.find((t) => t.libelle === "2027")?.majeure).toBe(true);
  });

  it("« Cette semaine » : en cours, ou qui commence dans les 7 jours", () => {
    const s = cetteSemaine([b("en-cours", "", "2026-09-01", "2026-10-31"), b("passe", "", "2026-09-01", "2026-09-20"), b("bientot", "", "2026-10-01"), b("loin", "", "2026-11-01")], "2026-09-26");
    expect(s.map((x) => x.id)).toEqual(["en-cours", "bientot"]);
  });
});

describe("export SVG du Gantt", () => {
  const groupes = () =>
    grouper(
      [
        b("Revue <bibliographique> & état de l'art", "biblio", "2026-01-01", "2026-06-30"),
        b("Comité de suivi", "reunion", "2026-05-15"),
        { ...b("Mois 3", "biblio", "2026-03-01", "2026-03-31"), source: "bibliotheque", avancement: 40 },
      ],
      CATEGORIES_PAR_DEFAUT,
    );

  it("est un SVG autonome, déterministe, aux textes échappés", async () => {
    const { ganttSvg } = await import("../svg");
    const svg = ganttSvg(groupes(), "2026-04-01", { titre: "Planning — thèse" });
    expect(svg).toBe(ganttSvg(groupes(), "2026-04-01", { titre: "Planning — thèse" }));
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="')).toBe(true);
    expect(svg).toContain("Revue &lt;bibliographique&gt; &amp; état de l'art");
    expect(svg).toContain(">Bibliographie</text>");
    expect(svg).toContain(">aujourd'hui</text>");
    // Un jalon est un losange, une période une barre ; l'avancement est tracé.
    expect(svg.match(/<path d="M/g)).toHaveLength(1);
    expect(svg).toContain('fill-opacity="0.55"');
    expect(svg).toContain('fill-opacity="0.6"');
    expect(svg).not.toMatch(/NaN|undefined/);
  });

  it("la largeur de la frise est fixée, quelle que soit la durée", async () => {
    const { ganttSvg } = await import("../svg");
    const largeur = (s: string) => Number(/width="([\d.]+)"/.exec(s)![1]);
    const court = ganttSvg(grouper([b("a", "biblio", "2026-01-01", "2026-01-10")], CATEGORIES_PAR_DEFAUT), "2026-01-05", { largeurFrise: 600 });
    const long = ganttSvg(grouper([b("a", "biblio", "2026-01-01", "2029-12-31")], CATEGORIES_PAR_DEFAUT), "2026-01-05", { largeurFrise: 600 });
    expect(largeur(court)).toBe(largeur(long));
  });
});

describe("avancement de la thèse (Accueil)", () => {
  it("part écoulée, jours restants, prochain jalon", async () => {
    const { avancement } = await import("../gantt");
    const b = (id: string, debut: string, fin: string) => ({ id, titre: id, categorie: "", debut, fin, avancement: 0 });
    const a = avancement([b("thèse", "2025-10-01", "2028-09-30"), b("CSI 1", "2026-06-15", ""), b("CSI 2", "2027-06-15", ""), b("passé", "2026-01-10", "")], "2026-09-28")!;
    expect(a.debut).toBe("2025-10-01");
    expect(a.fin).toBe("2028-09-30");
    expect(a.part).toBeCloseTo(362 / 1095, 6);
    expect(a.joursRestants).toBe(733);
    expect(a.prochainJalon).toEqual({ titre: "CSI 2", date: "2027-06-15", dans: 260 });
    expect(avancement([], "2026-09-28")).toBeNull();
  });
});
