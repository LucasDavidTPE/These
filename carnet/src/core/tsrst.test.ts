import { describe, expect, it } from "vitest";
import { essaiTsrstContent, essaisTsrst, formulationId, lireMesures, reduire, resultats, stat, synthese, type EssaiTsrst } from "./tsrst";

/** Essai synthétique : 20 °C → refroidissement à 10 °C/h ; relaxation puis droite à partir de 5 °C ; rupture à −20 °C. */
function essai(sep = "\t", negatif = false): string {
  const l = [
    ["Temps (h)", "Temps de cycle écoulé (s)", "Position(8800 (0,1):Position) (mm)", "Force(8800 (0,1):Charge) (kN)", "Modale(8800 (0,1):Modal:Déconnecté) (mm)", "Déformation(8800 (0,1):G3) (%)", "Déformation(103 (0,3):G2) (%)", "Déformation(103 (0,3):G1) (%)", "Personnalisée(103 (0,4):TEMP) (°C)", "Contrainte (MPa)"].join(sep),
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
    const base: Omit<EssaiTsrst, "formulation" | "nom"> = { date: "2026-12-05", masses: { "Masse (g)": 1234.5 }, validite: "", notes: "", fichier: "E1.txt", lignes: 4201, resultats: r, courbe: reduire(m, r) };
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
    expect(es[0]!.masses["Masse (g)"]).toBe(1234.5);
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
