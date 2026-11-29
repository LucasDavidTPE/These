import { describe, expect, it } from "vitest";
import { tasks, notesSection } from "./journal";
import { diffLines, mergeJournal } from "./merge";

const note = (todo: string[], notes: string) => ["# lundi", "", "## À faire", ...todo, "", "## Notes", "", notes, ""].join("\n");

describe("two versions of a file", () => {
  it("line diff", () => {
    expect(diffLines("a\nb\nc", "a\nx\nc\nd")).toEqual([
      { kind: "same", text: "a" },
      { kind: "del", text: "b" },
      { kind: "add", text: "x" },
      { kind: "same", text: "c" },
      { kind: "add", text: "d" },
    ]);
    expect(diffLines("", "")).toEqual([{ kind: "same", text: "" }]);
  });

  it("merges two versions of a day note: all tasks, ticked if ticked anywhere, both texts", () => {
    const kept = note(["- [ ] Relire 2.3", "- [x] Lancer E4", "- [ ] Mail"], "Écrit sur le téléphone.");
    const other = note(["- [x] Relire 2.3", "- [ ] Lancer E4", "- [ ] Figures σ(T)", "- [x] Commander du bitume"], "Écrit sur le PC.");
    const m = mergeJournal(kept, other);
    expect(tasks(m).map((t) => [t.text, t.done])).toEqual([
      ["Relire 2.3", true],
      ["Lancer E4", true],
      ["Mail", false],
      ["Figures σ(T)", false],
      ["Commander du bitume", true],
    ]);
    expect(notesSection(m)).toBe("Écrit sur le téléphone.\n\nÉcrit sur le PC.");
  });

  it("does not repeat a text one version already contains", () => {
    const kept = note([], "Début.");
    const other = note([], "Début.\n\nSuite écrite plus tard.");
    expect(notesSection(mergeJournal(kept, other))).toBe("Début.\n\nSuite écrite plus tard.");
    expect(mergeJournal(other, kept)).toBe(other);
  });
});
