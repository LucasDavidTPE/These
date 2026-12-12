import { describe, expect, it } from "vitest";
import { demoFiles } from "../demo";
import { linkPreview, resolveLink, suggestLinks } from "../links";
import { libraryNotes, type LibraryNote } from "./library";
import {
  columnsOf,
  comparisonPath,
  comparisons,
  comparisonsWith,
  firstOfEach,
  newInTheme,
  nextComparisonId,
  notesOf,
  notesTagged,
  parseComparison,
  patchComparison,
  suggestedTitle,
} from "./comparisons";
import type { Annotation } from "./model";

const reader = (files: Map<string, string>) => ({
  read: (p: string) => files.get(p) ?? null,
  list: (prefix: string) =>
    [...files].filter(([p]) => p.startsWith(`${prefix}/`)).map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
});

const note = (refId: string, id: string, page: number, top: number, tags: string[] = [], annee = 2019): LibraryNote => ({
  refId,
  ref: { id: refId, annee, auteurs: refId === "BIB-001" ? "Bernard, C.; Moreau, L." : "Martin, A.", titre: refId } as unknown as LibraryNote["ref"],
  a: { id, kind: "surlignage", page, color: "jaune", quote: id, note: "", tags, boxes: [[0.1, top, 0.5, 0.02]], created: "2026-12-01T10:00:00Z", modified: "" } as Annotation,
});

describe("comparisons kept in the repository", () => {
  it("reads a comparison tolerantly and keeps unknown fields when writing", () => {
    const text = JSON.stringify({ titre: "Échelle", notes: ["BIB-001/a", "x", "BIB-001/a", "BIB-002/b"], theme: { etiquette: "échelle" }, autre: 1 });
    const c = parseComparison("CMP-001", text);
    expect(c.notes).toEqual(["BIB-001/a", "BIB-002/b"]);
    expect(c.theme).toEqual({ etiquette: "échelle" });
    const out = JSON.parse(patchComparison("CMP-001", text, { retenu: "Vu." })) as Record<string, unknown>;
    expect(out).toMatchObject({ id: "CMP-001", titre: "Échelle", retenu: "Vu.", autre: 1 });
    expect(parseComparison("CMP-002", "{}")).toMatchObject({ titre: "", notes: [], theme: {}, retenu: "" });
  });
  it("numbers the next one", () => {
    expect(nextComparisonId([])).toBe("CMP-001");
    expect(nextComparisonId(["CMP-002", "CMP-010", "HYP-020"])).toBe("CMP-011");
  });
  it("lists them, the last changed first, and finds those holding a passage or a reference", () => {
    const files = new Map([
      [comparisonPath("CMP-001"), JSON.stringify({ titre: "A", notes: ["BIB-001/a"], modifiee: "2026-12-01" })],
      [comparisonPath("CMP-002"), JSON.stringify({ titre: "B", notes: ["BIB-002/b"], modifiee: "2026-12-05" })],
      [comparisonPath("CMP-003"), "{ broken"],
    ]);
    const ws = reader(files);
    expect(comparisons(ws).map((c) => c.id)).toEqual(["CMP-002", "CMP-001"]);
    expect(comparisonsWith(ws, "BIB-001").map((c) => c.id)).toEqual(["CMP-001"]);
    expect(comparisonsWith(ws, "BIB-002/b").map((c) => c.id)).toEqual(["CMP-002"]);
    expect(comparisonsWith(ws, "BIB-002/c")).toEqual([]);
  });
  it("suggests a name from the theme and the authors", () => {
    expect(suggestedTitle("protocole", ["Bernard, C.; Moreau, L.", "Martin, A.", "Martin, B."])).toBe("protocole : Bernard / Martin");
    expect(suggestedTitle("", ["A", "B", "C", "D"])).toBe("A / B / C…");
  });
});

describe("one column per article", () => {
  const list = [note("BIB-002", "m2", 7, 0.1, ["Protocole"], 2019), note("BIB-001", "b2", 2, 0.5, ["protocole"], 2017), note("BIB-001", "b1", 2, 0.2, ["#protocole"], 2017), note("BIB-002", "m1", 3, 0.1, ["échelle"], 2019)];
  it("groups by article, the articles by year, the passages by page then from the top", () => {
    const cols = columnsOf(list, (n) => n.refId);
    expect(cols.map((c) => c.refId)).toEqual(["BIB-001", "BIB-002"]);
    expect(cols[0]!.notes.map((n) => n.a.id)).toEqual(["b1", "b2"]);
    expect(cols[1]!.notes.map((n) => n.a.id)).toEqual(["m1", "m2"]);
    expect(firstOfEach(cols)).toEqual(["BIB-001/b1", "BIB-002/m1"]);
  });
  it("takes the passages of a tag, whatever its case, accents or #", () => {
    expect(notesTagged(list, "PROTOCOLE").map((n) => n.a.id)).toEqual(["m2", "b2", "b1"]);
    expect(notesTagged(list, "echelle").map((n) => n.a.id)).toEqual(["m1"]);
  });
  it("keeps the order of a comparison, and tells the passages of its theme added since", () => {
    expect(notesOf(list, ["BIB-002/m2", "BIB-009/x", "BIB-001/b1"]).map((n) => n.a.id)).toEqual(["m2", "b1"]);
    expect(newInTheme({ notes: ["BIB-001/b1"] }, notesTagged(list, "protocole")).map((n) => n.a.id)).toEqual(["m2", "b2"]);
  });
});

describe("the demonstration comparison", () => {
  const ws = reader(new Map(demoFiles("2026-12-10").map((f) => [f.path, f.content])));
  it("is a link target with its articles, and its theme has a passage added since", () => {
    const t = resolveLink(ws, "CMP-001");
    expect(t?.kind).toBe("comparaison");
    expect(t?.href).toBe("#/confronter?comparaison=CMP-001");
    expect(t?.detail).toContain("2 passages");
    expect(linkPreview(ws, t!)).toContain("Bernard limite");
    expect(suggestLinks(ws, "protocole", "2026-12-10").some((x) => x.key === "CMP-001")).toBe(true);
    const c = comparisons(ws)[0]!;
    expect(newInTheme(c, notesTagged(libraryNotes(ws), "protocole")).map((n) => n.a.id)).toEqual(["demo0006"]);
  });
});
