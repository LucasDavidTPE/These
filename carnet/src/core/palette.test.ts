import { describe, expect, it } from "vitest";
import { PAGES, paletteResults, typedDay } from "./palette";

const entries = [
  { id: "r:1", kind: "Référence", title: "Olard & Di Benedetto (2003)", detail: "General 2S2P1D model", href: "#/lectures/BIB-001" },
  { id: "k:1", kind: "Campagne", title: "Série A — TSRST", href: "#/campagnes/serie-a" },
];

describe("command palette", () => {
  it("lists the pages when nothing is typed", () => {
    expect(paletteResults(entries, "  ", "2026-11-29").map((e) => e.title)).toEqual(PAGES.slice(0, 12).map((p) => p.title));
  });

  it("finds pages by name or by a word about them, and the search's entries", () => {
    expect(paletteResults(entries, "frise", "2026-11-29")[0]!.href).toBe("#/frise");
    expect(paletteResults(entries, "gantt", "2026-11-29")[0]!.href).toBe("#/frise");
    expect(paletteResults(entries, "aide python", "2026-11-29")[0]!.href).toBe("#/python/aide");
    expect(paletteResults(entries, "python", "2026-11-29")[0]!.href).toBe("#/python");
    expect(paletteResults(entries, "olard", "2026-11-29")[0]!.href).toBe("#/lectures/BIB-001");
    expect(paletteResults(entries, "tsrst", "2026-11-29")[0]!.kind).toBe("Campagne");
    expect(paletteResults(entries, "reglage", "2026-11-29")[0]!.href).toBe("#/reglages");
  });

  it("goes to a typed day and its week", () => {
    expect(typedDay("3/12", "2026-11-29")).toBe("2026-12-03");
    expect(typedDay("03.12.27", "2026-11-29")).toBe("2027-12-03");
    expect(typedDay("31/02", "2026-11-29")).toBeNull();
    expect(typedDay("12", "2026-11-29")).toBeNull();
    expect(paletteResults(entries, "3/12", "2026-11-29").map((e) => e.href)).toEqual(["#/jour/2026-12-03", "#/semaine/2026-11-30"]);
  });
});
