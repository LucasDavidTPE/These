import { describe, expect, it } from "vitest";
import { MemoryLocalStore } from "./store/local";
import { Workspace } from "./store/workspace";
import { captures, conflicts, filterJournal, itemWhen, journalEntries, journalMonths, noteFor, planning, searchEntries } from "./views";
import { emptyItem, itemJson } from "./planning";

async function ws(files: Record<string, string>) {
  const w = await Workspace.open(new MemoryLocalStore(), { autoSyncDelay: null });
  await w.writeMany(Object.entries(files).map(([path, content]) => ({ path, content })));
  return w;
}

describe("views", () => {
  it("today's missing note carries over the latest open tasks; other days start empty", async () => {
    const w = await ws({ "journal/2026-11-26.md": "# j\n\n## À faire\n- [ ] Relire\n- [x] Fait\n" });
    const today = noteFor(w, "2026-11-28", "2026-11-28");
    expect(today.exists).toBe(false);
    expect(today.content).toContain("- [ ] Relire");
    expect(today.content).not.toContain("Fait");
    expect(noteFor(w, "2026-11-27", "2026-11-28").content).not.toContain("Relire");
    expect(noteFor(w, "2026-11-26", "2026-11-28")).toEqual({ exists: true, content: "# j\n\n## À faire\n- [ ] Relire\n- [x] Fait\n" });
  });

  it("lists journal entries newest first with task counts", async () => {
    const w = await ws({
      "journal/2026-11-26.md": "## À faire\n- [ ] a\n- [x] b\n\n## Notes\n\nBonne journée.",
      "journal/2026-11-27.md": "## À faire\n",
      "journal/brouillon.md": "pas une note du jour",
    });
    const entries = journalEntries(w);
    expect(entries.map(({ text: _, doneTasks: __, focus: ___, ...e }) => e)).toEqual([
      { day: "2026-11-27", open: 0, done: 0, excerpt: "" },
      { day: "2026-11-26", open: 1, done: 1, excerpt: "Bonne journée." },
    ]);
    expect(entries[1]!.doneTasks).toEqual(["b"]);
    expect(filterJournal(entries, "notes", "").map((e) => e.day)).toEqual(["2026-11-26"]);
    expect(filterJournal(entries, "ouvertes", "").map((e) => e.day)).toEqual(["2026-11-26"]);
    expect(filterJournal(entries, "tous", "BONNE journee").map((e) => e.day)).toEqual(["2026-11-26"]);
    expect(filterJournal(entries, "tous", "relire")).toEqual([]);
    expect(journalMonths(entries).map((m) => [m.month, m.entries.length])).toEqual([["2026-11", 2]]);
  });

  it("reads the planning and reports unreadable files instead of failing", async () => {
    const w = await ws({
      "planning/PH-0001.json": itemJson(emptyItem("PH-0001", "2026-12-03", { titre: "Comité", heureDebut: "14:00", heureFin: "16:00" })),
      "planning/PH-0002.json": "{ cassé",
      "planning/categories.json": JSON.stringify([{ id: "x", nom: "X", couleur: "#123456" }]),
    });
    const p = planning(w);
    expect(p.items.map((i) => i.id)).toEqual(["PH-0001"]);
    expect(p.problems).toHaveLength(1);
    expect(p.problems[0]!.path).toBe("planning/PH-0002.json");
    expect(p.categories.map((c) => c.id)).toEqual(["x"]);
    expect(itemWhen(p.items[0]!)).toBe("jeu. 3 déc., 14:00 – 16:00");
  });

  it("lists captures newest first, conflicts with their original, and search entries", async () => {
    const w = await ws({
      "boite/2026-11-27-090000.md": "Ancienne",
      "boite/2026-11-28-143005.md": "Nouvelle idée\ndétail",
      "boite/photos/x.md": "ignorée (sous-dossier)",
      ".conflits/2026-11-28T14-30-05/journal/2026-11-28.md": "autre version",
      "journal/2026-11-28.md": "## Notes\n\nEssai TSRST",
    });
    expect(captures(w).map((c) => [c.title, c.day, c.time])).toEqual([
      ["Nouvelle idée", "2026-11-28", "14:30"],
      ["Ancienne", "2026-11-27", "09:00"],
    ]);
    expect(conflicts(w)).toEqual([{ path: ".conflits/2026-11-28T14-30-05/journal/2026-11-28.md", stamp: "2026-11-28T14-30-05", original: "journal/2026-11-28.md" }]);
    expect(searchEntries(w).map((e) => e.kind)).toEqual(["Journal", "Capture", "Capture"]);
  });
});
