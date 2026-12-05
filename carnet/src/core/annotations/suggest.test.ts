import { describe, expect, it } from "vitest";
import type { LibraryNote } from "./library";
import { keywords, suggestTags } from "./suggest";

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
});
