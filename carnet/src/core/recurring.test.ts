import { describe, expect, it } from "vitest";
import { tasks } from "./journal";
import { daysLabel, isoWeekday, parseRecurring, recurringJson, recurringOn } from "./recurring";
import { noteFor } from "./views";

const files = (f: Record<string, string>) => ({
  read: (p: string) => f[p] ?? null,
  list: (prefix: string) =>
    Object.entries(f)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
});

describe("recurring tasks", () => {
  const rec = recurringJson([
    { texte: "Sauvegarder les exports de la machine", jours: [5] },
    { texte: "Relire la note de la veille", jours: [1, 2, 3, 4, 5] },
  ]);

  it("are read leniently and written stably", () => {
    expect(parseRecurring(rec)).toHaveLength(2);
    expect(parseRecurring('[{"texte":" ","jours":[1]},{"texte":"x","jours":[0,8,"1"]},{"texte":"y","jours":[3,3,1]}]')).toEqual([{ texte: "y", jours: [1, 3] }]);
    expect(parseRecurring("{ cassé")).toEqual([]);
    expect(isoWeekday("2026-11-29")).toBe(7);
    expect(isoWeekday("2026-11-27")).toBe(5);
    expect(recurringOn(parseRecurring(rec), "2026-11-27")).toEqual(["Sauvegarder les exports de la machine", "Relire la note de la veille"]);
    expect(daysLabel([1, 2, 3, 4, 5])).toBe("en semaine");
    expect(daysLabel([5, 1])).toBe("lun. ven.");
  });

  it("join a new day's note, after yesterday's open tasks, without duplicates", () => {
    const ws = files({
      "journal/recurrentes.json": rec,
      "journal/2026-11-26.md": "# jeudi\n\n## À faire\n- [ ] Relire la note de la veille\n- [ ] Finir la figure\n\n## Notes\n",
    });
    const friday = noteFor(ws, "2026-11-27", "2026-11-27");
    expect(friday.exists).toBe(false);
    expect(tasks(friday.content).map((t) => t.text)).toEqual(["Relire la note de la veille", "Finir la figure", "Sauvegarder les exports de la machine"]);
    // A note that exists is never changed; a Sunday has none of them.
    expect(noteFor(ws, "2026-11-26", "2026-11-27").content).toBe(ws.read("journal/2026-11-26.md"));
    expect(tasks(noteFor(ws, "2026-11-29", "2026-11-27").content)).toEqual([]);
  });
});
