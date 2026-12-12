import { describe, expect, it } from "vitest";
import { ANCHOR_VERSION } from "./anchors";
import type { Annotation, AnnotationDoc } from "./model";
import { boxesHash, distinctivePart, parseUnfound, quoteHash, reanchor, unfoundJson, unfoundLabel, unfoundNotes, unfoundRecord } from "./unfound";

const note = (id: string, quote: string, extra: Partial<Annotation> = {}): Annotation => ({ id, kind: "surlignage", page: 2, color: "jaune", quote, note: "", tags: [], boxes: [], created: "t", modified: "t", ...extra });
const doc = (...annotations: Annotation[]): AnnotationDoc => ({ reference: "BIB-001", pdf: null, annotations });

describe("the passages not found, kept on the device", () => {
  const a = note("a", "The modulus drops at high temperature");
  const b = note("b", "Another passage that is nowhere");
  const record = unfoundRecord(
    [
      { id: "a", reason: { kind: "absente" } },
      { id: "b", reason: { kind: "proche", page: 3, score: 0.72, boxes: [[0.1, 0.2, 0.5, 0.02]], words: "Another passage, somewhere" } },
      { id: "gone", reason: { kind: "absente" } },
    ],
    doc(a, b),
    "fp1",
    "2026-12-12T10:00:00Z",
  );

  it("one record per reference: the PDF checked, the version, each note with its quote and place", () => {
    expect(Object.keys(record.items)).toEqual(["a", "b"]);
    expect(record).toMatchObject({ fp: "fp1", v: ANCHOR_VERSION });
    expect(record.items.a).toEqual({ q: quoteHash(a.quote), b: boxesHash(a), reason: { kind: "absente" } });
    const back = parseUnfound(unfoundJson({ "BIB-001": record }, { "BIB-001": { b: "x" } }));
    expect(back.records["BIB-001"]).toEqual(record);
    expect(back.left).toEqual({ "BIB-001": { b: "x" } });
    expect(parseUnfound("not json")).toEqual({ records: {}, left: {} });
    expect(parseUnfound(JSON.stringify({ records: { x: { fp: 1 } } }))).toEqual({ records: {}, left: {} });
  });

  it("listed while unchanged; not once the quote or the place changed, nor when left as it is", () => {
    const notes = [a, b].map((x) => ({ refId: "BIB-001", a: x }));
    const all = unfoundNotes(notes, { "BIB-001": record }, {});
    expect([...all.keys()]).toEqual(["BIB-001/a", "BIB-001/b"]);
    expect(all.get("BIB-001/b")?.reason.kind).toBe("proche");
    // The quote replaced by the PDF's words, the note placed by hand, left as it is.
    const edited = [{ refId: "BIB-001", a: { ...a, quote: "The modulus drops a lot" } }, { refId: "BIB-001", a: { ...b, page: 3, boxes: [[0.1, 0.2, 0.5, 0.02]] as Annotation["boxes"] } }];
    expect(unfoundNotes(edited, { "BIB-001": record }, {}).size).toBe(0);
    expect([...unfoundNotes(notes, { "BIB-001": record }, { "BIB-001": { a: quoteHash(a.quote) } }).keys()]).toEqual(["BIB-001/b"]);
    // Left as it was, then its quote changed: listed again.
    expect(unfoundNotes([{ refId: "BIB-001", a }], { "BIB-001": { ...record, items: { a: { ...record.items.a!, q: quoteHash("x") } } } }, { "BIB-001": { a: quoteHash(a.quote) } }).size).toBe(0);
    // An older check: its reasons may be wrong now.
    expect(unfoundNotes(notes, { "BIB-001": { ...record, v: ANCHOR_VERSION - 1 } }, {}).size).toBe(0);
    expect(unfoundLabel(1)).toBe("1 passage introuvable");
    expect(unfoundLabel(9)).toBe("9 passages introuvables");
  });
});

describe("fixing one", () => {
  it("looks for three long words side by side, without punctuation or figures", () => {
    expect(distinctivePart("The modulus, measured at 15 °C, decreases strongly with temperature.")).toBe("strongly with temperature");
    expect(distinctivePart("Fatigue lives … much shorter")).toBe("Fatigue lives");
    expect(distinctivePart("E0")).toBe("E0");
  });

  it("puts the note at its new place, taking the PDF's words or keeping its quote", () => {
    const d = doc(note("a", "old quote", { page: 9 }), note("z", "other", { page: 1 }));
    const moved = reanchor(d, "a", { page: 1, boxes: [[0.1, 0.5, 0.3, 0.02]] }, "the words of  the PDF", "now");
    expect(moved.annotations.map((x) => [x.id, x.page, x.quote, x.modified])).toEqual([
      ["z", 1, "other", "t"],
      ["a", 1, "the words of the PDF", "now"],
    ]);
    expect(reanchor(d, "a", { page: 2, boxes: [] }, null, "now").annotations.find((x) => x.id === "a")!.quote).toBe("old quote");
  });
});
