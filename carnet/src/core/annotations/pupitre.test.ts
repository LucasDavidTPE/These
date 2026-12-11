import { describe, expect, it } from "vitest";
import { EMPTY_PUPITRE, closeSheet, confrontation, idOfKey, parsePupitre, positionIn, pupitreJson, refOfKey, replaceNote, showNote, stepIn, toggleKept, peekFrame } from "./pupitre";

const A = "BIB-001/a";
const B = "BIB-001/b";
const C = "BIB-002/c";
const D = "BIB-003/d";
const E = "BIB-004/e";

describe("the pupitre", () => {
  it("opens a note in the sheet that follows the list", () => {
    let p = showNote(EMPTY_PUPITRE, A);
    expect(p).toEqual({ sheets: [{ key: A, kept: false }], focus: 0 });
    p = showNote(p, B);
    expect(p).toEqual({ sheets: [{ key: B, kept: false }], focus: 0 });
  });

  it("keeps a sheet to compare: the next note goes beside it", () => {
    let p = toggleKept(showNote(EMPTY_PUPITRE, A), 0);
    p = showNote(p, C);
    expect(p.sheets).toEqual([
      { key: A, kept: true },
      { key: C, kept: false },
    ]);
    expect(p.focus).toBe(1);
    // Already on it: only focused.
    expect(showNote(p, A).focus).toBe(0);
    expect(showNote(p, A).sheets).toEqual(p.sheets);
  });

  it("never holds more than three sheets: with three kept, the last one follows the list again", () => {
    let p = EMPTY_PUPITRE;
    for (const k of [A, C, D]) p = toggleKept(showNote(p, k), p.sheets.length);
    expect(p.sheets.every((s) => s.kept)).toBe(true);
    p = showNote(p, E);
    expect(p.sheets.map((s) => s.key)).toEqual([A, C, E]);
    expect(p.sheets[2]).toEqual({ key: E, kept: false });
    expect(p.focus).toBe(2);
  });

  it("gives a kept sheet back to the list, the one that followed is kept instead", () => {
    let p = toggleKept(showNote(EMPTY_PUPITRE, A), 0);
    p = showNote(p, C);
    p = toggleKept(p, 0);
    expect(p.sheets).toEqual([
      { key: A, kept: false },
      { key: C, kept: true },
    ]);
    expect(showNote(p, D).sheets.map((s) => s.key)).toEqual([D, C]);
  });

  it("replaces the note of one sheet, or focuses the sheet that already shows it", () => {
    let p = toggleKept(showNote(EMPTY_PUPITRE, A), 0);
    p = showNote(p, C);
    expect(replaceNote(p, 0, B).sheets).toEqual([
      { key: B, kept: true },
      { key: C, kept: false },
    ]);
    expect(replaceNote(p, 0, C)).toEqual({ ...p, focus: 1 });
    expect(replaceNote(EMPTY_PUPITRE, 4, A).sheets).toEqual([{ key: A, kept: false }]);
  });

  it("closes a sheet and keeps the focus on the same one", () => {
    let p = toggleKept(showNote(EMPTY_PUPITRE, A), 0);
    p = toggleKept(showNote(p, C), 1);
    p = showNote(p, D);
    expect(closeSheet(p, 0)).toEqual({ sheets: p.sheets.slice(1), focus: 1 });
    expect(closeSheet(p, 2).focus).toBe(1);
    expect(closeSheet(closeSheet(closeSheet(p, 0), 0), 0)).toEqual({ sheets: [], focus: 0 });
  });

  it("sets the first note for against the first note against, from another article if there is one", () => {
    expect(confrontation([A, B], [B, C]).sheets).toEqual([
      { key: A, kept: true },
      { key: C, kept: false },
    ]);
    expect(confrontation([A], [B]).sheets.map((s) => s.key)).toEqual([A, B]);
    expect(confrontation([A], []).sheets).toEqual([{ key: A, kept: false }]);
    expect(confrontation([], [C]).sheets).toEqual([{ key: C, kept: false }]);
    expect(confrontation([], [])).toEqual(EMPTY_PUPITRE);
  });

  it("moves through the list shown", () => {
    const list = [A, B, C];
    expect(stepIn(list, A, 1)).toBe(B);
    expect(stepIn(list, C, 1)).toBeNull();
    expect(stepIn(list, A, -1)).toBeNull();
    expect(stepIn(list, "BIB-009/x", 1)).toBe(A);
    expect(stepIn(list, undefined, -1)).toBe(C);
    expect(stepIn([], A, 1)).toBeNull();
    expect(positionIn(list, B)).toEqual({ at: 2, total: 3 });
    expect(positionIn(list, D)).toBeNull();
  });

  it("is remembered on the device, and read back tolerantly", () => {
    const p = showNote(toggleKept(showNote(EMPTY_PUPITRE, A), 0), C);
    expect(parsePupitre(pupitreJson(p))).toEqual(p);
    expect(parsePupitre(null)).toEqual(EMPTY_PUPITRE);
    expect(parsePupitre("{")).toEqual(EMPTY_PUPITRE);
    // Duplicates, bad keys, two sheets following the list, too many sheets, a focus out of range.
    const odd = JSON.stringify({ sheets: [{ key: A }, { key: A }, { key: "x" }, { key: C }, { key: D, kept: true }, { key: E }], focus: 9 });
    expect(parsePupitre(odd)).toEqual({
      sheets: [
        { key: A, kept: false },
        { key: C, kept: true },
        { key: D, kept: true },
      ],
      focus: 2,
    });
  });

  it("splits a key into reference and note", () => {
    expect(refOfKey("BIB-012/abc/def")).toBe("BIB-012");
    expect(idOfKey("BIB-012/abc")).toBe("abc");
  });
});

describe("the preview of a passage", () => {
  it("shows the passage with its column and the lines around it", () => {
    // One line in the left column of a two-column article.
    const [x0, y0, x1, y1] = peekFrame([[0.08, 0.5, 0.38, 0.015]]);
    expect(x0).toBeLessThanOrEqual(0.08 - 0.03);
    expect(x1).toBeGreaterThanOrEqual(0.46);
    expect(x1 - x0).toBeCloseTo(0.46, 3);
    expect(y1 - y0).toBeCloseTo(0.14, 3);
    expect(y0).toBeLessThan(0.5);
    expect(y1).toBeGreaterThan(0.515);
  });
  it("stays inside the page, at its edges too", () => {
    const top = peekFrame([[0.02, 0.005, 0.2, 0.012]]);
    expect(top[0]).toBe(0);
    expect(top[1]).toBe(0);
    expect(top[3]).toBeCloseTo(0.14, 3);
    const bottom = peekFrame([[0.6, 0.98, 0.39, 0.015]]);
    expect(bottom[2]).toBe(1);
    expect(bottom[3]).toBe(1);
    expect(bottom[3] - bottom[1]).toBeCloseTo(0.14, 3);
  });
  it("shows the beginning of a long passage, and the whole width of a wide one", () => {
    const boxes = Array.from({ length: 40 }, (_, i) => [0.1, 0.1 + i * 0.02, 0.8, 0.015] as const);
    const f = peekFrame(boxes);
    expect(f[1]).toBeCloseTo(0.07, 3);
    expect(f[3] - f[1]).toBeCloseTo(0.42, 3);
    expect(f[0]).toBeCloseTo(0.065, 3);
    expect(f[2]).toBeCloseTo(0.935, 3);
    expect(peekFrame([])).toEqual([0, 0, 1, 0.28]);
  });
  it("takes the whole column of the passage when it is known, at most a readable width around it", () => {
    // A column of a two-column article: all of it.
    const two = peekFrame([[0.3, 0.5, 0.1, 0.015]], [0.08, 0.47]);
    expect(two[0]).toBeCloseTo(0.045, 3);
    expect(two[2]).toBeCloseTo(0.505, 3);
    // A full-width column: 62 % of the page around the passage, inside the column.
    const one = peekFrame([[0.3, 0.5, 0.2, 0.015]], [0.1, 0.9]);
    expect(one[2] - one[0]).toBeCloseTo(0.62, 3);
    expect(one[0]).toBeCloseTo(0.09, 3);
    const start = peekFrame([[0.1, 0.5, 0.2, 0.015]], [0.1, 0.9]);
    expect(start[0]).toBeCloseTo(0.065, 3);
    // A passage wider than that: all of it.
    const wide = peekFrame([[0.1, 0.5, 0.8, 0.015]], [0.1, 0.9]);
    expect(wide[0]).toBeCloseTo(0.065, 3);
    expect(wide[2]).toBeCloseTo(0.935, 3);
  });
});
