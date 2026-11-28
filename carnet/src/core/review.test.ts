import { describe, expect, it } from "vitest";
import { mondayOf, shiftDay } from "./dates";
import { demoFiles } from "./demo";
import { isEmpty, reviewMarkdown, reviewPath, weekReview } from "./review";
import { MemoryLocalStore } from "./store/local";
import { Workspace } from "./store/workspace";

const TODAY = "2026-11-28"; // a Saturday: the demo week runs from Monday 23

async function demo() {
  const ws = await Workspace.open(new MemoryLocalStore(), { autoSyncDelay: null });
  await ws.writeMany(demoFiles(TODAY));
  return ws;
}

describe("weekly review", () => {
  it("gathers the week of the demo: tasks, readings, campaign notes, figures, writing, next week", async () => {
    const ws = await demo();
    const r = weekReview(ws, mondayOf(TODAY));
    expect(r.week).toBe(48);
    expect(r.tasksDone.map((t) => t.text)).toEqual(["Lancer l'essai E4 (−10 °C)", "Sauvegarder les exports de la machine", "Répondre au mail du partenaire"]);
    expect(r.tasksOpen).toEqual(["Relire la section 2.3", "Préparer les figures σ(T) pour la réunion"]);
    expect(r.readings.map((x) => x.label)).toEqual(["Bernard & Moreau (2017)"]);
    expect(r.paragraphs).toHaveLength(1);
    expect(r.campaignNotes.map((n) => n.title)).toEqual(["Capteur de température"]);
    expect(r.figures.map((f) => f.title)).toEqual(["σ(T), essais 3 et 4"]);
    expect(r.writing[0]).toMatchObject({ document: "Thèse (démonstration)", words: 6080, goal: 22000 });
    expect(r.meetings.map((m) => m.title)).toContain("Point avec le directeur");
    expect(r.next.map((n) => n.title)).toContain("Rendu du résumé de congrès");
    expect(isEmpty(r)).toBe(false);
  });

  it("writes Markdown ready for an email, and names the file of the week", async () => {
    const ws = await demo();
    const md = reviewMarkdown(weekReview(ws, mondayOf(TODAY)));
    expect(md.startsWith("# Point de la semaine 48 (23 nov. 2026 – 29 nov. 2026)")).toBe(true);
    for (const h of ["## Travail fait", "## Lectures", "## Essais", "## Rédaction", "## Semaine prochaine"]) expect(md).toContain(h);
    expect(md).toMatch(/- Thèse \(démonstration\) : 6\s080 mots sur 22\s000/); // French thousands separator
    expect(md).not.toMatch(/\n{3,}/);
    expect(reviewPath("2026-11-23")).toBe("bilans/2026-S48.md");
  });

  it("says so when nothing happened", async () => {
    const ws = await Workspace.open(new MemoryLocalStore(), { autoSyncDelay: null });
    const r = weekReview(ws, shiftDay(mondayOf(TODAY), -70));
    expect(isEmpty(r)).toBe(true);
    expect(reviewMarkdown(r)).toContain("Rien de noté cette semaine.");
  });
});
