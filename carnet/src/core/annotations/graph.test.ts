import { describe, expect, it } from "vitest";
import { tagGraph } from "./graph";
import type { LibraryNote } from "./library";

const note = (id: string, refId: string, tags: string[]): LibraryNote => ({
  refId,
  ref: null,
  a: { id, kind: "surlignage", page: 1, color: "jaune", quote: "", note: "", tags, boxes: [], created: "", modified: "" },
});

const notes = [
  note("1", "R1", ["module", "calage"]),
  note("2", "R1", ["module", "calage"]),
  note("3", "R2", ["module"]),
  note("4", "R2", ["fatigue"]),
  note("5", "R3", ["piste"]),
  note("6", "R3", ["piste", "échelle"]),
];
const dist = (g: ReturnType<typeof tagGraph>, a: string, b: string) => {
  const p = g.nodes.find((n) => n.tag === a)!;
  const q = g.nodes.find((n) => n.tag === b)!;
  return Math.hypot(p.x - q.x, p.y - q.y);
};

describe("map of the tags", () => {
  it("counts notes and references, weighs the pairs", () => {
    const g = tagGraph(notes);
    expect(g.nodes.map((n) => [n.tag, n.count, n.refs])).toEqual([
      ["module", 3, 2],
      ["calage", 2, 1],
      ["piste", 2, 1],
      ["échelle", 1, 1],
      ["fatigue", 1, 1],
    ]);
    const w = (a: string, b: string) => g.edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))?.weight;
    expect(w("module", "calage")).toBe(2.3);
    expect(w("module", "fatigue")).toBe(0.3);
    expect(w("piste", "échelle")).toBe(1.3);
    expect(w("calage", "piste")).toBeUndefined();
    expect(tagGraph(notes, 2).nodes.map((n) => n.tag)).toEqual(["module", "calage"]);
  });

  it("the same map every time, inside the frame, tags used together closer", () => {
    const g = tagGraph(notes);
    expect(tagGraph(notes)).toEqual(g);
    for (const n of g.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0.06);
      expect(n.x).toBeLessThanOrEqual(0.94);
      expect(n.y).toBeGreaterThanOrEqual(0.06);
      expect(n.y).toBeLessThanOrEqual(0.94);
    }
    expect(dist(g, "module", "calage")).toBeLessThan(dist(g, "module", "piste"));
    expect(dist(g, "piste", "échelle")).toBeLessThan(dist(g, "calage", "échelle"));
    expect(tagGraph([note("1", "R", ["seul"])]).nodes[0]).toMatchObject({ x: 0.5, y: 0.5 });
    // Many tags on the same notes: their labels do not cover each other.
    const many = tagGraph(Array.from({ length: 12 }, (_, i) => note(String(i), "R", ["alpha", "beta", "gamma", "delta", "epsilon", "zeta"].slice(0, 2 + (i % 5)))));
    for (const a of many.nodes) for (const b of many.nodes) if (a !== b) expect(Math.abs(a.x - b.x) * 1000 > 60 || Math.abs(a.y - b.y) * 625 > 20).toBe(true);
    expect(tagGraph([])).toEqual({ nodes: [], edges: [] });
  });
});
