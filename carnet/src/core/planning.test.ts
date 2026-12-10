import { describe, expect, it } from "vitest";
import { readingSession, deadlines, weekBars, isPeriod, emptyItem, idOfPath, itemJson, itemsOnDay, nextId, parseCategories, parseItem, validate, DEFAULT_CATEGORIES } from "./planning";
import type { PlanningItem } from "./planning";

// An item written by the old app (planning/PH-0003.json).
const OLD = `{
  "id": "PH-0003",
  "titre": "Comité de suivi",
  "categorie": "reunion",
  "debut": "2026-12-03",
  "fin": "2026-12-03",
  "actif": true,
  "avancement": 0,
  "notes": "Salle B12",
  "parent": "",
  "heureDebut": "14:00",
  "heureFin": "16:00",
  "lien": null
}
`;

describe("planning", () => {
  it("reads an old item and writes it back identically", () => {
    const item = parseItem("PH-0003", OLD);
    expect(item.titre).toBe("Comité de suivi");
    expect(item.heureDebut).toBe("14:00");
    expect(itemJson(item)).toBe(OLD);
  });

  it("is lenient with partial or inconsistent items", () => {
    const i = parseItem("PH-0001", JSON.stringify({ titre: "Rendu", debut: "2027-03-01", fin: "", heureDebut: "10:00", heureFin: "09:00" }));
    expect(i).toMatchObject({ fin: "", actif: true, heureDebut: "", heureFin: "", lien: null });
    expect(() => parseItem("PH-0002", JSON.stringify({ debut: "2027-03-01" }))).toThrow(/titre/);
    expect(() => parseItem("PH-0002", "[]")).toThrow(/objet/);
  });

  it("numbers new items after the highest one", () => {
    expect(nextId(["PH-0001", "PH-0012", "autre"])).toBe("PH-0013");
    expect(nextId([])).toBe("PH-0001");
    expect(idOfPath("planning/PH-0012.json")).toBe("PH-0012");
    expect(idOfPath("planning/categories.json")).toBeNull();
  });

  it("lists the items of a day: all-day first, then by time, hiding disabled ones", () => {
    const items = [
      emptyItem("PH-0001", "2026-12-03", { titre: "Comité", heureDebut: "14:00", heureFin: "16:00" }),
      emptyItem("PH-0002", "2026-12-01", { titre: "Campagne TSRST", fin: "2026-12-20", categorie: "essais" }),
      emptyItem("PH-0003", "2026-12-03", { titre: "Café", heureDebut: "09:00", heureFin: "09:30" }),
      emptyItem("PH-0004", "2026-12-03", { titre: "Masqué", actif: false }),
      emptyItem("PH-0005", "2026-12-03", { titre: "Rendu", fin: "" }),
    ];
    expect(itemsOnDay(items, "2026-12-03").map((i) => i.titre)).toEqual(["Campagne TSRST", "Rendu", "Café", "Comité"]);
    const cats = DEFAULT_CATEGORIES.map((c) => (c.id === "essais" ? { ...c, active: false } : c));
    expect(itemsOnDay(items, "2026-12-03", cats).map((i) => i.titre)).not.toContain("Campagne TSRST");
  });

  it("lists upcoming deadlines: milestones and ends of periods", () => {
    const items = [
      emptyItem("PH-0001", "2026-12-15", { titre: "Rendu article", fin: "" }),
      emptyItem("PH-0002", "2026-11-01", { titre: "Campagne", fin: "2026-12-05" }),
      emptyItem("PH-0003", "2026-11-20", { titre: "Passé", fin: "" }),
      emptyItem("PH-0004", "2026-12-01", { titre: "Réunion", heureDebut: "10:00", heureFin: "11:00" }),
      emptyItem("PH-0005", "2027-06-01", { titre: "Trop loin", fin: "" }),
    ];
    expect(deadlines(items, "2026-11-28").map((d) => [d.item.titre, d.day, d.kind])).toEqual([
      ["Campagne", "2026-12-05", "fin"],
      ["Rendu article", "2026-12-15", "jalon"],
    ]);
  });

  it("validates before saving", () => {
    expect(validate(emptyItem("PH-0001", "2026-12-01"))).toMatch(/titre/);
    expect(validate(emptyItem("PH-0001", "2026-12-01", { titre: "x", fin: "2026-11-01" }))).toMatch(/avant/);
    expect(validate(emptyItem("PH-0001", "2026-12-01", { titre: "x", heureDebut: "10:00", heureFin: "09:00" }))).toMatch(/heure/);
    expect(validate(emptyItem("PH-0001", "2026-12-01", { titre: "x", fin: "2026-12-02", heureDebut: "09:00", heureFin: "10:00" }))).toMatch(/seul jour/);
    expect(validate(emptyItem("PH-0001", "2026-12-01", { titre: "x" }))).toBeNull();
  });

  it("falls back to the default categories", () => {
    expect(parseCategories(null)).toBe(DEFAULT_CATEGORIES);
    expect(parseCategories("pas du json")).toBe(DEFAULT_CATEGORIES);
    expect(parseCategories(JSON.stringify([{ id: "a", nom: "A", couleur: "rouge" }]))).toEqual([{ id: "a", nom: "A", couleur: "#777777", active: true }]);
  });

  it("places a reading session at the next quarter hour, or tomorrow morning", () => {
    expect(readingSession(new Date(2026, 10, 27, 10, 7), 3)).toEqual({ debut: "2026-11-27", fin: "2026-11-27", heureDebut: "10:15", heureFin: "13:15" });
    expect(readingSession(new Date(2026, 10, 26, 17, 50), 3)).toEqual({ debut: "2026-11-27", fin: "2026-11-27", heureDebut: "09:00", heureFin: "12:00" });
    expect(readingSession(new Date(2026, 10, 27, 6, 0), 0.1).heureDebut).toBe("09:00");
    expect(readingSession(new Date(2026, 10, 27, 6, 0), 0.1).heureFin).toBe("09:30");
    expect(readingSession(new Date(2026, 10, 27, 9, 0), 10).heureFin).toBe("13:00");
    // Friday evening, Saturday: Monday 9:00.
    expect(readingSession(new Date(2026, 10, 27, 20, 0), 1).debut).toBe("2026-11-30");
    expect(readingSession(new Date(2026, 10, 28, 11, 0), 1)).toMatchObject({ debut: "2026-11-30", heureDebut: "09:00" });
  });
});

describe("weekBars", () => {
  const week = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
  const p = (id: string, debut: string, fin: string, m: Partial<PlanningItem> = {}) => emptyItem(id, debut, { titre: id, fin, ...m });

  it("keeps only the periods of several days that cross the week", () => {
    const items = [
      p("PH-0001", "2026-12-01", "2026-12-18"),
      p("PH-0002", "2026-12-09", ""), // milestone
      p("PH-0003", "2026-12-09", "2026-12-09"), // one day
      p("PH-0004", "2026-12-09", "2026-12-10", { heureDebut: "09:00", heureFin: "10:00" }),
      p("PH-0005", "2026-12-14", "2026-12-20"), // next week
      p("PH-0006", "2026-12-08", "2026-12-09", { actif: false }),
    ];
    expect(weekBars(items, week).map((b) => b.item.id)).toEqual(["PH-0001"]);
    expect(isPeriod(items[0]!)).toBe(true);
    expect(isPeriod(items[2]!)).toBe(false);
  });

  it("clips to the week and says when a period goes on", () => {
    const [bar] = weekBars([p("PH-0001", "2026-12-01", "2026-12-09")], week);
    expect(bar).toMatchObject({ from: 0, to: 2, before: true, after: false, lane: 0 });
    const [end] = weekBars([p("PH-0001", "2026-12-12", "2026-12-30")], week);
    expect(end).toMatchObject({ from: 5, to: 6, before: false, after: true });
  });

  it("packs the bars on as few rows as possible", () => {
    const items = [p("A", "2026-12-07", "2026-12-08"), p("B", "2026-12-09", "2026-12-11"), p("C", "2026-12-08", "2026-12-12"), p("D", "2026-12-01", "2026-12-31")];
    const lanes = Object.fromEntries(weekBars(items, week).map((b) => [b.item.id, b.lane]));
    expect(lanes).toEqual({ D: 0, A: 1, C: 2, B: 1 });
  });

  it("hides the periods of a hidden category", () => {
    const cats = [{ id: "essais", nom: "Essais", couleur: "#000", active: false }];
    expect(weekBars([p("PH-0001", "2026-12-08", "2026-12-09", { categorie: "essais" })], week, cats)).toEqual([]);
  });
});

