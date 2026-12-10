import { describe, expect, it } from "vitest";
import {
  addFocusLine,
  addNote,
  addTask,
  focusLines,
  focusMinutes,
  dayOfPath,
  editTask,
  newNote,
  notesSection,
  openTasks,
  previousDay,
  removeLine,
  setNotesSection,
  tasks,
  toggleTask,
} from "./journal";

// A note written by the old app (module Journal 1.9.0).
const OLD = ["# mardi 29 septembre 2026", "", "## À faire", "- [ ] Relire le chapitre 2", "- [x] Envoyer le CR", "", "## Notes", "", "Réunion avec Sergio : OK pour l'essai 3.", ""].join("\n");

describe("journal", () => {
  it("reads the tasks of an old note", () => {
    expect(tasks(OLD)).toEqual([
      { line: 3, done: false, text: "Relire le chapitre 2" },
      { line: 4, done: true, text: "Envoyer le CR" },
    ]);
  });

  it("toggles, edits and removes a task without touching the rest", () => {
    const t = toggleTask(OLD, 3);
    expect(t.split("\n")[3]).toBe("- [x] Relire le chapitre 2");
    expect(toggleTask(t, 3)).toBe(OLD);
    expect(toggleTask(OLD, 0)).toBe(OLD);
    expect(editTask(OLD, 3, "Relire le chapitre 3").split("\n")[3]).toBe("- [ ] Relire le chapitre 3");
    expect(tasks(removeLine(OLD, 4))).toHaveLength(1);
  });

  it("adds a task at the end of « À faire »", () => {
    const t = addTask(OLD, "  Appeler le labo \n ");
    expect(t.split("\n").slice(2, 6)).toEqual(["## À faire", "- [ ] Relire le chapitre 2", "- [x] Envoyer le CR", "- [ ] Appeler le labo"]);
    expect(addTask("# Jour\n", "Tâche")).toBe("# Jour\n\n## À faire\n- [ ] Tâche\n");
    expect(addTask(OLD, "   ")).toBe(OLD);
  });

  it("reads, appends to and rewrites the notes section", () => {
    expect(notesSection(OLD)).toBe("Réunion avec Sergio : OK pour l'essai 3.");
    expect(notesSection(addNote(OLD, "Idée : comparer avec Viscoroute."))).toBe("Réunion avec Sergio : OK pour l'essai 3.\n\nIdée : comparer avec Viscoroute.");
    const rewritten = setNotesSection(OLD, "Tout autre chose.");
    expect(notesSection(rewritten)).toBe("Tout autre chose.");
    expect(tasks(rewritten)).toHaveLength(2);
    expect(notesSection(addNote("# Jour\n", "x"))).toBe("x");
  });

  it("carries unfinished tasks over to a new day", () => {
    const n = newNote("2026-11-28", OLD);
    expect(n.split("\n")[0]).toBe("# samedi 28 novembre 2026");
    expect(openTasks(n).map((t) => t.text)).toEqual(["Relire le chapitre 2"]);
    expect(notesSection(n)).toBe("");
    expect(openTasks(newNote("2026-11-28", null))).toEqual([]);
  });

  it("finds the previous note and the day of a path", () => {
    expect(previousDay(["2026-11-20", "2026-11-27", "2026-11-28", "2026-12-01"], "2026-11-28")).toBe("2026-11-27");
    expect(previousDay(["2026-12-01"], "2026-11-28")).toBeNull();
    expect(dayOfPath("journal/2026-11-28.md")).toBe("2026-11-28");
    expect(dayOfPath("journal/notes.md")).toBeNull();
  });
});

describe("focus sessions in the note", () => {
  it("adds them in « ## Concentration » without touching the tasks or the notes", () => {
    let md = OLD;
    md = addFocusLine(md, { heure: "09:10", minutes: 50, sujet: "Relire le chapitre 2" });
    md = addFocusLine(md, { heure: "14:00", minutes: 25, sujet: "" });
    expect(md).toContain("## Concentration\n- 09:10 · 50 min · Relire le chapitre 2\n- 14:00 · 25 min");
    expect(tasks(md)).toEqual(tasks(OLD));
    expect(notesSection(md)).toBe(notesSection(OLD));
    expect(focusLines(md)).toEqual([
      { heure: "09:10", minutes: 50, sujet: "Relire le chapitre 2" },
      { heure: "14:00", minutes: 25, sujet: "" },
    ]);
    expect(focusMinutes(md)).toBe(75);
    expect(focusLines(OLD)).toEqual([]);
  });

  it("keeps notes typed after the section, and reads lines written by hand", () => {
    const md = "# j\n\n## Concentration\n\n* 08:00 · 90 min · Calage\n- texte libre\n\n## Notes\n\nFin.";
    expect(focusLines(md)).toEqual([{ heure: "08:00", minutes: 90, sujet: "Calage" }]);
    expect(addFocusLine(md, { heure: "10:00", minutes: 50, sujet: "x" })).toContain("- texte libre\n- 10:00 · 50 min · x\n\n## Notes");
  });
});
