import { describe, expect, it } from "vitest";
import { activityByDay, calendarWeeks, levels, summarize } from "./activity";
import { paragraphContent } from "./library";

const map = (files: Record<string, string>) => ({
  read: (p: string) => files[p] ?? null,
  list: (prefix: string) =>
    Object.entries(files)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
});

describe("activity", () => {
  it("counts each thing done once, on its day", () => {
    const ws = map({
      "journal/2026-11-23.md": "# lundi\n\n## À faire\n- [x] Relire E3\n- [ ] Figures\n\n## Notes\n\nBonne journée.\n",
      // Carried over: « Relire E3 » done again is not counted twice.
      "journal/2026-11-24.md": "# mardi\n\n## À faire\n- [x] Relire E3\n- [x] Figures\n",
      "bibliotheque/references/BIB-001.json": JSON.stringify({ cle: "A2020", titre: "T", statut: "Lu", dateLecture: "2026-11-24" }),
      "bibliotheque/references/BIB-002.json": JSON.stringify({ cle: "B2020", titre: "T", statut: "À lire", dateLecture: "2026-11-24" }),
      "bibliotheque/paragraphes/BIB-001-2026-11-25-101500.md": paragraphContent({ reference: "BIB-001", theme: "Froid", date: "2026-11-25", text: "x" }),
      "campagnes/serie-a/campagne.json": JSON.stringify({ titre: "Série A" }),
      "campagnes/serie-a/notes/2026-11-25_capteur.md": "# Capteur\n\nRecollé.",
      "campagnes/serie-a/figures/module.svg": "<svg/>",
      "campagnes/serie-a/figures/module.json": JSON.stringify({ titre: "Module", date: "2026-11-26T10:00:00" }),
    });
    const a = activityByDay(ws);
    expect(a.get("2026-11-23")).toEqual({ count: 2, byKind: { tâche: 1, note: 1 } });
    expect(a.get("2026-11-24")).toEqual({ count: 2, byKind: { tâche: 1, lecture: 1 } });
    expect(a.get("2026-11-25")?.byKind).toEqual({ paragraphe: 1, essai: 1 });
    expect(a.get("2026-11-26")?.byKind).toEqual({ figure: 1 });
  });

  it("streak of working days (weekends without activity do not break it), active days", () => {
    const act = (days: string[]) => new Map(days.map((d) => [d, { count: 1, byKind: {} }]));
    // Thu 19, Fri 20, (weekend), Mon 23, Tue 24; today Wed 25 with nothing yet.
    const s = summarize(act(["2026-11-17", "2026-11-19", "2026-11-20", "2026-11-23", "2026-11-24"]), "2026-11-25");
    expect(s).toEqual({ activeDays30: 5, streak: 4, total: 5 });
    expect(summarize(act([]), "2026-11-25").streak).toBe(0);
  });

  it("levels by quartiles of the active days", () => {
    const l = levels([0, 1, 1, 2, 3, 5, 8, 13]);
    // Active days 1 1 2 3 5 8 13: quartiles 1, 3, 8.
    expect([0, 1, 2, 3, 5, 8, 13, 40].map(l)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
    expect(levels([0, 0])(3)).toBe(0);
  });

  it("53 weeks of Monday-to-Sunday, the last with today", () => {
    const w = calendarWeeks("2026-11-29");
    expect(w).toHaveLength(53);
    expect(w.at(-1)).toEqual(["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]);
    expect(w[0]![0]).toBe("2025-11-24");
  });
});
