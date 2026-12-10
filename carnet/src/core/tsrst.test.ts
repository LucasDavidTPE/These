import { describe, expect, it } from "vitest";
import { essaiTsrstContent, essaisTsrst, masseRetenue, variationMasse, veilleDe, formulationId, lireMesures, reduire, resultats, stat, synthese, type EssaiTsrst } from "./tsrst";

/** Essai synthétique : 20 °C → refroidissement à 10 °C/h ; relaxation puis droite à partir de 5 °C ; rupture à −20 °C. */
function essai(sep = "\t", negatif = false): string {
  const l = [
    [
      "Temps (h)",
      "Temps de cycle écoulé (s)",
      "Position(8800 (0,1):Position) (mm)",
      "Force(8800 (0,1):Charge) (kN)",
      "Modale(8800 (0,1):Modal:Déconnecté) (mm)",
      "Déformation(8800 (0,1):G3) (%)",
      "Déformation(103 (0,3):G2) (%)",
      "Déformation(103 (0,3):G1) (%)",
      "Personnalisée(103 (0,4):TEMP) (°C)",
      "Contrainte (MPa)",
    ].join(sep),
  ];
  for (let i = 0; i <= 4200; i++) {
    const h = i / 1000; // 0 → 4,2 h
    const T = 20 - 10 * h;
    let s = T > 5 ? 0.01 * (20 - T) : 0.15 + 0.15 * (5 - T);
    if (T < -20) s = 0.05; // rupture : la contrainte chute
    if (negatif) s = -s;
    const v = (x: number) => x.toFixed(6).replace(".", ",");
    l.push([v(h), v(h * 3600), "0,0465", v(s * 0.0044), "-0,37", "-0,36", "-0,58", "-0,29", v(T), v(s)].join(sep));
  }
  return l.join("\r\n");
}

describe("TSRST : lecture et résultats", () => {
  it("lit le tableau collé depuis Excel (tabulations, virgule décimale) et trouve les colonnes", () => {
    const m = lireMesures(essai());
    expect(m.t.length).toBe(4201);
    expect(m.colonnes.temperature).toMatch(/TEMP/);
    expect(m.colonnes.contrainte).toBe("Contrainte (MPa)");
    expect(m.signe).toBe(1);
  });

  it("rupture, transition (deux droites), pente et vitesse de refroidissement", () => {
    const r = resultats(lireMesures(essai(";")));
    expect(r.rompu).toBe(true);
    expect(r.tempRupture).toBeCloseTo(-20, 1);
    expect(r.sigmaRupture).toBeCloseTo(3.9, 2);
    expect(r.tempTransition!).toBeCloseTo(5, 0);
    expect(r.pente!).toBeCloseTo(0.15, 3);
    expect(r.vitesse!).toBeCloseTo(10, 2);
    expect(r.tempInitiale).toBeCloseTo(20, 3);
  });

  it("traction donnée en négatif : retournée", () => {
    const m = lireMesures(essai("\t", true));
    expect(m.signe).toBe(-1);
    expect(resultats(m).sigmaRupture).toBeCloseTo(3.9, 2);
  });

  it("messages clairs quand une colonne manque", () => {
    expect(() => lireMesures("Temps (h)\tTEMP (°C)\n0\t20")).toThrow(/Contrainte/);
    expect(() => lireMesures("a\tb\n1\t2")).toThrow(/En-tête/);
  });

  it("courbe réduite à 500 points au plus, qui garde la rupture", () => {
    const m = lireMesures(essai());
    const r = resultats(m);
    const c = reduire(m, r);
    expect(c.t.length).toBeLessThanOrEqual(503);
    expect(Math.max(...c.s)).toBeCloseTo(r.sigmaRupture, 3);
  });
});

describe("TSRST : fichiers et synthèse", () => {
  it("relit ce qu'il écrit ; moyennes sans les essais écartés", () => {
    const m = lireMesures(essai());
    const r = resultats(m);
    const base: Omit<EssaiTsrst, "formulation" | "nom"> = {
      date: "2026-12-05",
      pesees: { initiale: { date: "2026-11-20", masses: { "Masse (g)": 1240 } }, veille: { date: "2026-12-04", masses: { "Masse (g)": 1234.5 } } },
      validite: "",
      notes: "",
      fichier: "E1.txt",
      lignes: 4201,
      resultats: r,
      courbe: reduire(m, r),
    };
    const ws = {
      read: () => null,
      list: () => [
        { path: "campagnes/c/tsrst/f1/essais/E1.json", content: essaiTsrstContent(base) },
        { path: "campagnes/c/tsrst/f1/essais/E2.json", content: essaiTsrstContent({ ...base, resultats: { ...r, tempRupture: -24 } }) },
        { path: "campagnes/c/tsrst/f1/essais/E3.json", content: essaiTsrstContent({ ...base, validite: "ecarte", resultats: { ...r, tempRupture: 0 } }) },
      ],
    };
    const es = essaisTsrst(ws, "c");
    expect(es.map((e) => e.nom)).toEqual(["E1", "E2", "E3"]);
    expect(masseRetenue(es[0]!, "Masse (g)")).toBe(1234.5);
    expect(variationMasse(es[0]!, "Masse (g)")!).toBeCloseTo(-0.4435, 3);
    const s = synthese(es, "f1");
    expect(s.tempRupture.n).toBe(2);
    expect(s.tempRupture.moyenne!).toBeCloseTo(-22, 1);
    expect(stat([1, 3]).ecartType!).toBeCloseTo(Math.SQRT2, 6);
  });

  it("identifiants de formulation lisibles et uniques", () => {
    expect(formulationId("Formule A — 5 % RAP", [])).toBe("formule-a-5-rap");
    expect(formulationId("F1", ["f1"])).toBe("f1-2");
  });
});

describe("TSRST : pesées", () => {
  it("J-1 proposée la veille de l'essai ; masse retenue : J-1, sinon la première pesée", () => {
    expect(veilleDe("2026-03-01")).toBe("2026-02-28");
    expect(veilleDe("")).toBe("");
    const e = { pesees: { initiale: { date: "2026-01-02", masses: { m: 100, n: 50 } }, veille: { date: "", masses: { m: 99, n: null } } } };
    expect(masseRetenue(e, "m")).toBe(99);
    expect(masseRetenue(e, "n")).toBe(50);
    expect(masseRetenue(e, "absent")).toBeNull();
    expect(variationMasse(e, "n")).toBeNull();
  });

  it("anciens fichiers (une seule série de masses) : lue comme la pesée J-1", () => {
    const ws = { read: () => null, list: () => [{ path: "campagnes/c/tsrst/f/essais/E1.json", content: JSON.stringify({ date: "2026-12-05", masses: { "Masse (g)": 12 } }) }] };
    const [e] = essaisTsrst(ws, "c");
    expect(e!.pesees.veille.masses["Masse (g)"]).toBe(12);
    expect(e!.pesees.initiale.date).toBe("");
  });
});

describe("TSRST : classeur Excel", () => {
  it("synthèse, éprouvettes (deux pesées) et une feuille de courbes par formulation, relus par Excel", async () => {
    const { readXlsx } = await import("./biblio/ancien/xlsx");
    const { classeurTsrst } = await import("./tsrstExcel");
    const m = lireMesures(essai());
    const r = resultats(m);
    const e = (formulation: string, nom: string, validite = ""): EssaiTsrst => ({
      formulation,
      nom,
      date: "2026-12-05",
      pesees: { initiale: { date: "2026-11-20", masses: { "Masse (g)": 1240 } }, veille: { date: "2026-12-04", masses: { "Masse (g)": 1234.5 } } },
      validite,
      notes: "",
      fichier: "E1.txt",
      lignes: 4201,
      resultats: r,
      courbe: reduire(m, r),
    });
    const fs = [
      { id: "f1", nom: "F1 — référence", couleur: "#000", notes: "" },
      { id: "f2", nom: "F2 / 20 % AE : liant [mou]", couleur: "#000", notes: "" },
    ];
    const octets = classeurTsrst(fs, [e("f1", "E1"), e("f1", "E2", "ecarte"), e("f2", "E1")], ["Masse (g)"]);
    const feuilles = readXlsx(octets);
    expect(feuilles.map((f) => f.name)).toEqual(["Synthèse", "Éprouvettes", "F1 — référence", "F2 - 20 % AE - liant -mou-"]);
    const [synth, ep, c1] = feuilles;
    expect(synth!.rows[1]![0]).toBe("F1 — référence");
    expect(synth!.rows[1]![1]).toBe(2);
    expect(synth!.rows[1]![4]).toBe(1); // n de la température de rupture : l'éprouvette écartée n'y est pas
    const h = ep!.rows[0] as string[];
    expect(ep!.rows[1]![h.indexOf("Masse (g) — première pesée")]).toBe(1240);
    expect(ep!.rows[1]![h.indexOf("Masse (g) — retenue")]).toBe(1234.5);
    expect(ep!.rows[2]![h.indexOf("Validité")]).toBe("écartée");
    expect(c1!.rows[0]).toEqual(["E1 — temps (h)", "E1 — T (°C)", "E1 — σ (MPa)", "E2 — temps (h)", "E2 — T (°C)", "E2 — σ (MPa)"]);
    expect(c1!.rows.length).toBe(reduire(m, r).t.length + 1);
    expect(classeurTsrst(fs, [e("f1", "E1")], ["Masse (g)"])).toEqual(classeurTsrst(fs, [e("f1", "E1")], ["Masse (g)"]));
  });
});
