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
    // Notes on the demo PDF: six on Thursday, one on Friday; those on Martin et al. are older.
    expect(r.readingNotes.map((x) => [x.label, x.count, x.commented.length])).toEqual([["Bernard & Moreau (2017)", 7, 4]]);
    expect(r.campaignNotes.map((n) => n.title)).toEqual(["Capteur de température"]);
    expect(r.figures.map((f) => f.title).sort()).toEqual(["Températures de rupture, E3 et E4", "σ(T), essais 3 et 4"]);
    expect(r.writing[0]).toMatchObject({ document: "Thèse (démonstration)", words: 6080, goal: 22000 });
    expect(r.meetings.map((m) => m.title)).toContain("Point avec le directeur");
    expect(r.next.map((n) => n.title)).toContain("Rendu du résumé de congrès");
    expect(isEmpty(r)).toBe(false);
    // Focus sessions of Thursday and Friday, by topic.
    expect(r.focus).toMatchObject({ sessions: 5, minutes: 225, days: 2 });
    expect(r.focus.topics[0]).toEqual({ sujet: "Relire la section 2.3", minutes: 150 });
  });

  it("writes Markdown ready for an email, and names the file of the week", async () => {
    const ws = await demo();
    const md = reviewMarkdown(weekReview(ws, mondayOf(TODAY)));
    expect(md.startsWith("# Point de la semaine 48 (23 nov. 2026 – 29 nov. 2026)")).toBe(true);
    for (const h of ["## Travail fait", "## Lectures", "## Essais", "## Rédaction", "## Semaine prochaine"]) expect(md).toContain(h);
    expect(md).toMatch(/- Thèse \(démonstration\) : 6\s080 mots sur 22\s000/); // French thousands separator
    expect(md).not.toMatch(/\n{3,}/);
    expect(md).toContain(
      "- 7 passages annotés : Bernard & Moreau (2017) (7)\n  - « The strain amplitude was kept below fifty microstrains » — Même limite que dans nos essais E3–E4 : à citer dans le protocole. (Bernard & Moreau (2017), p. 1)",
    );
    expect(md).toContain("## Temps de concentration\n\n- 3 h 45 en 5 sessions, sur 2 jours\n  - Relire la section 2.3 : 2 h 30");
    expect(reviewPath("2026-11-23")).toBe("bilans/2026-S48.md");
  });

  it("says so when nothing happened", async () => {
    const ws = await Workspace.open(new MemoryLocalStore(), { autoSyncDelay: null });
    const r = weekReview(ws, shiftDay(mondayOf(TODAY), -70));
    expect(isEmpty(r)).toBe(true);
    expect(reviewMarkdown(r)).toContain("Rien de noté cette semaine.");
  });
});

describe("weekly review: trials", () => {
  it("lists the trials started in the week, excluded ones marked", () => {
    const files: Record<string, string> = {
      "campagnes/serie-b/campagne.json": JSON.stringify({ titre: "Série B" }),
      "campagnes/serie-b/essais/E1/essai.json": JSON.stringify({ debut: "2026-11-24 08:30:00", etat: "rupture à −22 °C" }),
      "campagnes/serie-b/essais/E2/essai.json": JSON.stringify({ debut: "2026-11-25 09:00:00", validite: "ecarte" }),
      "campagnes/serie-b/essais/E0/essai.json": JSON.stringify({ debut: "2026-11-10 09:00:00" }),
    };
    const ws = {
      read: (p: string) => files[p] ?? null,
      list: (prefix: string) =>
        Object.entries(files)
          .filter(([p]) => p.startsWith(`${prefix}/`))
          .map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
    };
    const r = weekReview(ws, "2026-11-23");
    expect(r.trials.map((t) => t.name)).toEqual(["E1", "E2"]);
    const md = reviewMarkdown(r);
    expect(md).toContain("- Essai E1 (Série B) : rupture à −22 °C");
    expect(md).toContain("- Essai E2 (Série B) — écarté");
  });
});
