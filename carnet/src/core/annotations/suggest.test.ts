import { describe, expect, it } from "vitest";
import type { LibraryNote } from "./library";
import { keywords, suggestTags, triageChoices } from "./suggest";

const note = (id: string, quote: string, tags: string[], refId = "BIB-001", page = 1, text = ""): LibraryNote => ({
  refId,
  ref: null,
  a: { id, kind: "surlignage", page, color: "jaune", quote, note: text, tags, boxes: [], created: "", modified: "" },
});

describe("tags to suggest", () => {
  it("keywords: accents, case, short and common words left out, cut to six letters", () => {
    expect([...keywords("The complex Modulus of these Matériaux, 2 fois")]).toEqual(["comple", "modulu", "materi", "fois"]);
  });

  it("a tag written in the passage, tags of notes sharing words, tags used nearby on the same PDF", () => {
    const notes = [
      note("a", "The complex modulus was measured at 15 degrees", ["module complexe"], "BIB-002"),
      note("b", "Fatigue tests on beams", ["fatigue"], "BIB-003"),
      note("c", "Some words here", ["calage"], "BIB-001", 2),
      note("d", "Other unrelated words", ["piste"], "BIB-001", 9),
    ];
    const a = { id: "new", quote: "The modulus drops with temperature, as in fatigue", note: "", tags: [], page: 2 };
    expect(suggestTags(a, "BIB-001", notes)).toEqual(["fatigue", "module complexe"]);
    // Already on the note: not suggested again; the nearest page counts more than a far one.
    expect(suggestTags({ ...a, quote: "nothing in common", tags: ["fatigue"] }, "BIB-001", notes)).toEqual([]);
    expect(suggestTags({ ...a, quote: "nothing in common" }, "BIB-001", [...notes, note("e", "x", ["calage"], "BIB-001", 3)])).toEqual(["calage"]);
  });

  it("sorting one by one: the suggested tags first, then the most used, stable while the note is tagged", () => {
    const notes = [
      note("a", "Fatigue tests on beams", ["fatigue"], "BIB-002"),
      note("b", "Other words", ["piste", "calage"], "BIB-003"),
      note("c", "More words", ["piste"], "BIB-003"),
      note("n", "Fatigue of the bituminous layer", [], "BIB-001"),
    ];
    const n = notes[3]!.a;
    expect(triageChoices(n, "BIB-001", notes)).toEqual(["fatigue", "piste", "calage"]);
    // Tagging the note does not move the choices.
    const tagged = [...notes.slice(0, 3), note("n", "Fatigue of the bituminous layer", ["calage", "piste"], "BIB-001")];
    expect(triageChoices(n, "BIB-001", tagged)).toEqual(["fatigue", "piste", "calage"]);
    expect(triageChoices(n, "BIB-001", notes, 2)).toEqual(["fatigue", "piste"]);
  });
});
