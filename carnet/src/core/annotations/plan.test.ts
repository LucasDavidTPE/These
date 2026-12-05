import { describe, expect, it } from "vitest";
import type { Reference } from "../library";
import type { LibraryNote } from "./library";
import {
  addSection,
  readingFor,
  sectionsOfReference,
  planFromTags,
  planFromText,
  keyOfNote,
  moveNote,
  moveNoteTo,
  moveSection,
  numbering,
  parsePlan,
  placeNote,
  placements,
  planBlocks,
  planJson,
  planMarkdown,
  removeSection,
  unplaceNote,
  updateSection,
  type Plan,
} from "./plan";

const ref = { id: "BIB-001", cle: "Bernard2017", auteurs: "Bernard, A.; Moreau, B.", annee: 2017, titre: "A unified model" } as Reference;
const note = (id: string, quote: string, note = "", kind: "surlignage" | "zone" = "surlignage"): LibraryNote => ({
  refId: "BIB-001",
  ref,
  a: { id, kind, page: 4, color: "jaune", quote, note, tags: [], boxes: [], created: "", modified: "" },
});

/** 1 Matériaux (1.1 Essais, 1.2 Modèles), 2 Structure. */
function sample(): Plan {
  let p: Plan = { titre: "Chapitre 1", sections: [] };
  p = addSection(p, "Matériaux", 1).plan;
  p = addSection(p, "Essais", 2).plan;
  p = addSection(p, "Modèles", 2).plan;
  p = addSection(p, "Structure", 1).plan;
  return p;
}
const titles = (p: Plan) => p.sections.map((s) => `${numbering(p).get(s.id)} ${s.titre}`);

describe("writing plan", () => {
  it("reads what it writes, and survives a damaged file", () => {
    const p = placeNote(sample(), "s2", "BIB-001/a");
    expect(parsePlan(planJson(p))).toEqual(p);
    expect(parsePlan("{")).toEqual({ titre: "", sections: [] });
    expect(parsePlan('{"sections":[{"titre":"x","niveau":7,"notes":["BIB-001/a","BIB-001/a",3,"bad"]},{"id":"s1"}]}').sections).toEqual([
      { id: "s1", titre: "x", niveau: 1, notes: ["BIB-001/a"], texte: "" },
      { id: "s2", titre: "", niveau: 1, notes: [], texte: "" },
    ]);
  });

  it("numbers the sections, adds after a section and its subsections", () => {
    expect(titles(sample())).toEqual(["1 Matériaux", "1.1 Essais", "1.2 Modèles", "2 Structure"]);
    const { plan, id } = addSection(sample(), "Bilan", 1, "s1");
    expect(id).toBe("s5");
    expect(titles(plan)).toEqual(["1 Matériaux", "1.1 Essais", "1.2 Modèles", "2 Bilan", "3 Structure"]);
    expect(titles(updateSection(sample(), "s3", { niveau: 3 }))).toEqual(["1 Matériaux", "1.1 Essais", "1.1.1 Modèles", "2 Structure"]);
    expect(titles(removeSection(sample(), "s1"))).toEqual(["1.1 Essais", "1.2 Modèles", "1 Structure"]);
  });

  it("moves a section with its subsections, never out of its parent", () => {
    expect(titles(moveSection(sample(), "s4", -1))).toEqual(["1 Structure", "2 Matériaux", "2.1 Essais", "2.2 Modèles"]);
    expect(titles(moveSection(sample(), "s1", 1))).toEqual(["1 Structure", "2 Matériaux", "2.1 Essais", "2.2 Modèles"]);
    expect(titles(moveSection(sample(), "s3", -1))).toEqual(["1 Matériaux", "1.1 Modèles", "1.2 Essais", "2 Structure"]);
    expect(moveSection(sample(), "s2", -1)).toEqual(sample());
    expect(moveSection(sample(), "s3", 1)).toEqual(sample());
  });

  it("places, orders and moves notes", () => {
    let p = placeNote(placeNote(placeNote(sample(), "s2", "BIB-001/a"), "s2", "BIB-001/b"), "s2", "BIB-001/a");
    expect(p.sections[1]!.notes).toEqual(["BIB-001/a", "BIB-001/b"]);
    p = moveNote(p, "s2", "BIB-001/b", -1);
    expect(p.sections[1]!.notes).toEqual(["BIB-001/b", "BIB-001/a"]);
    expect(moveNote(p, "s2", "BIB-001/b", -1)).toEqual(p);
    p = placeNote(moveNoteTo(p, "BIB-001/a", "s2", "s4"), "s3", "BIB-001/b");
    expect([...placements(p)]).toEqual([
      ["BIB-001/b", ["s2", "s3"]],
      ["BIB-001/a", ["s4"]],
    ]);
    expect(unplaceNote(p, "s3", "BIB-001/b").sections[2]!.notes).toEqual([]);
  });

  it("exports the skeleton of the text: quotes with their citation, remarks, references", () => {
    const notes = [note("a", "The model fits", "Bon pour 2.3"), note("b", "", "La courbe", "zone")];
    const byKey = new Map(notes.map((n) => [keyOfNote(n), n]));
    let p = updateSection(sample(), "s2", { texte: "Ce que disent les essais." });
    p = placeNote(placeNote(placeNote(p, "s2", "BIB-001/a"), "s2", "BIB-001/b"), "s2", "BIB-001/gone");
    const md = planMarkdown(p, byKey);
    expect(md).toContain(
      "## 1 Matériaux\n\n### 1.1 Essais\n\nCe que disent les essais.\n\n> « The model fits » (Bernard & Moreau, 2017, p. 4)\n>\n> → Bon pour 2.3\n\n> [Figure : Bernard & Moreau, 2017, p. 4]",
    );
    expect(md).not.toContain("gone");
    const blocks = planBlocks(p, byKey, "Brouillon", (r) => [{ text: r.titre }]);
    expect(blocks.map((b) => `${b.kind}:${b.runs.map((r) => r.text).join("")}`)).toEqual([
      "title:Chapitre 1",
      "note:Brouillon",
      "h1:1 Matériaux",
      "h2:1.1 Essais",
      "p:Ce que disent les essais.",
      "li:« The model fits » (Bernard & Moreau, 2017, p. 4)",
      "note:→ Bon pour 2.3",
      "li:[Figure : Bernard & Moreau, 2017, p. 4]",
      "note:→ La courbe",
      "h2:1.2 Modèles",
      "h1:2 Structure",
      "h1:Références",
      "ref:A unified model",
    ]);
    expect(blocks[5]!.runs[0]!.italic).toBe(true);
  });

  it("a drop before another note", () => {
    let p = placeNote(placeNote(placeNote(sample(), "s1", "R/a"), "s1", "R/b"), "s1", "R/c");
    p = placeNote(p, "s1", "R/c", "R/a");
    expect(p.sections[0]!.notes).toEqual(["R/c", "R/a", "R/b"]);
    expect(placeNote(p, "s1", "R/d", "R/b").sections[0]!.notes).toEqual(["R/c", "R/a", "R/d", "R/b"]);
    expect(placeNote(p, "s1", "R/a", "R/zz").sections[0]!.notes).toEqual(["R/c", "R/a", "R/b"]);
  });

  it("a plan pasted from Word or Markdown, numbered, titled or indented", () => {
    expect(titles(planFromText("1. Matériaux\n1.1 Essais\n\n1.2) Modèles\n2 Structure"))).toEqual(titles(sample()));
    expect(titles(planFromText("# Matériaux\n## Essais\n## Modèles\n# Structure"))).toEqual(titles(sample()));
    expect(titles(planFromText("- Matériaux\n  - Essais\n\t- Modèles\n- Structure"))).toEqual(titles(sample()));
    expect(planFromText("A. Intro\n2.1.4.2 Deep\nA propos").sections.map((s) => [s.titre, s.niveau])).toEqual([
      ["Intro", 1],
      ["Deep", 3],
      ["A propos", 1],
    ]);
  });

  it("a first plan from the tags, the notes already in place", () => {
    const a = { ...note("a", "x"), a: { ...note("a", "x").a, tags: ["calage", "module"] } };
    const b = { ...note("b", "y"), a: { ...note("b", "y").a, tags: ["module"] } };
    const p = planFromTags([a, b], ["module", "calage"]);
    expect(p.sections.map((s) => [s.titre, s.notes])).toEqual([
      ["Module", ["BIB-001/a", "BIB-001/b"]],
      ["Calage", ["BIB-001/a"]],
    ]);
  });

  it("what to read for a section: unread references sharing its words, the rare ones first", () => {
    const r = (id: string, titre: string, contribution = "", statut = "À lire") => ({ ...ref, id, titre, contribution, statut }) as Reference;
    const refs = [
      r("BIB-002", "Restrained cooling at low temperature", "Température de rupture des enrobés"),
      r("BIB-003", "Fatigue of bituminous mixtures", "Essais de fatigue sur enrobés"),
      r("BIB-004", "Low temperature cracking", "Fissuration à basse température", "Lu"),
      r("BIB-005", "Specimen size in fatigue tests", "Taille des éprouvettes"),
      r("BIB-001", "A unified model", "fatigue specimen tests"),
    ];
    const n = note("a", "Fatigue tests on small specimens", "", "surlignage");
    const byKey = new Map([[keyOfNote(n), n]]);
    const s = { id: "s1", titre: "Essais de fatigue", niveau: 1 as const, texte: "", notes: [keyOfNote(n)] };
    // Read, already quoted (BIB-001) or with one word in common: left out.
    expect(readingFor(s, byKey, refs).map((x) => x.id)).toEqual(["BIB-005", "BIB-003"]);
    expect(readingFor({ ...s, notes: [], titre: "Rien" }, byKey, refs)).toEqual([]);
  });

  it("where the notes of a reference are in the plan", () => {
    const p = placeNote(placeNote(placeNote(sample(), "s2", "BIB-001/a"), "s2", "BIB-001/b"), "s4", "BIB-001/a");
    expect(sectionsOfReference(placeNote(p, "s3", "BIB-0011/x"), "BIB-001")).toEqual([
      { id: "s2", number: "1.1", titre: "Essais", n: 2 },
      { id: "s4", number: "2", titre: "Structure", n: 1 },
    ]);
  });
});
