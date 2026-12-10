import { describe, expect, it } from "vitest";
import { emptyItem } from "../../planning";
import { barresDuPlanning, deplacer, ganttSvg, grouper } from "..";
import { DEFAULT_CATEGORIES } from "../../planning";

describe("drag on the Gantt", () => {
  const period = emptyItem("PH-0001", "2026-12-01", { titre: "Essais", fin: "2026-12-10", categorie: "essais" });

  it("moves a period, keeping its length", () => {
    expect(deplacer(period, 3, 3)).toMatchObject({ debut: "2026-12-04", fin: "2026-12-13" });
  });

  it("stretches the end, never before the start", () => {
    expect(deplacer(period, 0, 5).fin).toBe("2026-12-15");
    expect(deplacer(period, 0, -20).fin).toBe("2026-12-01");
  });

  it("a milestone has no end, a timed item stays on one day", () => {
    expect(deplacer(emptyItem("PH-0002", "2026-12-01", { titre: "CSI", fin: "" }), 7, 7)).toMatchObject({ debut: "2026-12-08", fin: "" });
    const rdv = emptyItem("PH-0003", "2026-12-01", { titre: "Réunion", fin: "2026-12-01", heureDebut: "10:00", heureFin: "11:00" });
    expect(deplacer(rdv, 2, 2)).toMatchObject({ debut: "2026-12-03", fin: "2026-12-03", heureDebut: "10:00" });
  });

  it("draws the Carnet's planning as the old app did", () => {
    const items = [
      period,
      emptyItem("PH-0002", "2027-01-15", { titre: "CSI", fin: "", categorie: "reunion" }),
      emptyItem("PH-0004", "2026-12-02", { titre: "Caché", fin: "2026-12-03", actif: false }),
    ];
    const bars = barresDuPlanning(items);
    expect(bars.map((b) => b.id)).toEqual(["PH-0001", "PH-0002"]);
    const svg = ganttSvg(grouper(bars, DEFAULT_CATEGORIES), "2026-12-05", { titre: "Planning" });
    expect(svg).toContain(">Essais</text>");
    expect(svg).not.toMatch(/NaN|undefined/);
  });
});
