import { describe, expect, it } from "vitest";
import { yearInput, yearReview, type YearInput } from "./yearReview";
import type { DayActivity } from "./activity";
import { demoFiles } from "./demo";

const act = (n: number, kind: "tâche" | "note" | "lecture" = "tâche"): DayActivity => ({ count: n, byKind: { [kind]: n } });

describe("year in review", () => {
  const input: YearInput = {
    year: 2026,
    until: "2026-12-10",
    activity: new Map([
      ["2025-12-31", act(9)], // last year: left out
      ["2026-03-02", act(2)], // lundi
      ["2026-03-03", act(1, "note")],
      ["2026-03-04", act(3)],
      ["2026-03-05", act(1)],
      ["2026-03-06", act(1)], // vendredi
      ["2026-03-09", act(2)], // lundi: the weekend does not break the run
      ["2026-03-11", act(1, "lecture")], // mercredi: the 10th breaks it
      ["2026-06-15", act(4)],
      ["2026-12-11", act(5)], // after « until »
    ]),
    focus: new Map([
      [
        "2026-03-02",
        [
          { heure: "09:00", minutes: 50, sujet: "Relire" },
          { heure: "10:00", minutes: 25, sujet: "" },
        ],
      ],
      [
        "2026-06-15",
        [
          { heure: "09:00", minutes: 90, sujet: "Modèle" },
          { heure: "14:00", minutes: 50, sujet: "Relire" },
        ],
      ],
      ["2025-11-02", [{ heure: "09:00", minutes: 500, sujet: "Avant" }]],
    ]),
    readings: [
      { day: "2026-06-01", title: "Martin (2019)" },
      { day: "2026-02-01", title: "Dubois (2021)" },
      { day: "2025-06-01", title: "Vieux (2001)" },
    ],
    annotations: [
      { day: "2026-03-02", title: "Martin (2019)" },
      { day: "2026-03-03", title: "Martin (2019)" },
      { day: "2026-04-03", title: "Dubois (2021)" },
      { day: "2025-04-03", title: "Dubois (2021)" },
    ],
    writing: [
      {
        title: "Thèse",
        points: [
          { date: "2025-12-01", mots: 1000 },
          { date: "2026-05-01", mots: 4000 },
          { date: "2026-11-30", mots: 7000 },
        ],
      },
      {
        title: "Article",
        points: [
          { date: "2026-02-01", mots: 500 },
          { date: "2026-09-01", mots: 3500 },
        ],
      },
      { title: "Ancien", points: [{ date: "2024-01-01", mots: 800 }] },
    ],
    milestones: [
      { day: "2026-05-20", title: "Comité de suivi n° 1" },
      { day: "2027-01-10", title: "Plus tard" },
    ],
  };

  it("counts the year's days, actions and focus time", () => {
    const r = yearReview(input);
    expect(r.activeDays).toBe(8);
    expect(r.actions).toBe(15);
    expect(r.byKind).toEqual({ tâche: 13, note: 1, lecture: 1 });
    expect([r.focusMinutes, r.focusSessions]).toEqual([215, 4]);
    expect(r.topics).toEqual([
      { sujet: "Relire", minutes: 100 },
      { sujet: "Modèle", minutes: 90 },
    ]);
    expect(r.firstDay).toBe("2026-03-02");
  });

  it("finds the best month, the best weekday and the longest run", () => {
    const r = yearReview(input);
    expect(r.months[2]).toBe(7);
    expect(r.bestMonth).toEqual({ month: 2, days: 7 });
    expect(r.weekdays).toEqual([3, 1, 2, 1, 1, 0, 0]);
    expect(r.bestWeekday).toBe(0);
    expect(r.streak).toEqual({ days: 6, from: "2026-03-02", to: "2026-03-09" });
  });

  it("gathers readings, notes, words and milestones of the year", () => {
    const r = yearReview(input);
    expect(r.readings.map((x) => x.title)).toEqual(["Dubois (2021)", "Martin (2019)"]);
    expect(r.annotations).toBe(3);
    expect(r.mostAnnotated).toEqual({ title: "Martin (2019)", count: 2 });
    expect(r.words).toBe(6000 + 3000);
    expect(r.wordsTop).toEqual({ title: "Thèse", words: 6000 });
    expect(r.milestones).toEqual([{ day: "2026-05-20", title: "Comité de suivi n° 1" }]);
  });

  it("is empty for a year without anything", () => {
    const r = yearReview({ ...input, year: 2020, until: "2020-12-31" });
    expect([r.activeDays, r.focusMinutes, r.words, r.readings.length]).toEqual([0, 0, 0, 0]);
    expect([r.bestMonth, r.bestWeekday, r.streak, r.firstDay, r.mostAnnotated, r.wordsTop]).toEqual([null, null, null, null, null, null]);
  });

  it("reads the year from the demonstration files", () => {
    const today = "2026-12-10";
    const files = new Map(demoFiles(today).map((f) => [f.path, f.content]));
    const ws = {
      read: (p: string) => files.get(p) ?? null,
      list: (prefix: string) =>
        [...files].filter(([p]) => p.startsWith(`${prefix}/`)).map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
    };
    const r = yearReview(yearInput(ws, 2026, today));
    expect(r.activeDays).toBeGreaterThan(50);
    expect(r.focusMinutes).toBeGreaterThan(0);
    expect(r.readings.length).toBeGreaterThan(0);
    expect(r.annotations).toBeGreaterThan(0);
    expect(r.streak!.days).toBeGreaterThan(1);
  });
});

describe("year card", () => {
  it("draws the year's figures on one image", async () => {
    const { yearCardSvg, yearFigures, yearReview: review } = await import("./yearReview");
    const r = review({
      year: 2026,
      until: "2026-12-10",
      activity: new Map([["2026-03-02", { count: 2, byKind: { tâche: 2 } }]]),
      focus: new Map([["2026-03-02", [{ heure: "09:00", minutes: 125, sujet: "A & B" }]]]),
      readings: [],
      annotations: [],
      writing: [],
      milestones: [],
    });
    expect(yearFigures(r)).toEqual([
      { value: "1", label: "jour de travail" },
      { value: "2 h", label: "de concentration" },
      { value: "2", label: "tâches cochées" },
    ]);
    const svg = yearCardSvg(r, "@font-face{}");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("Ma thèse en 2026");
    expect(svg).toContain("Meilleur mois : mars (1 jour)");
    expect(svg).toContain("@font-face{}");
    expect(svg.match(/<rect /g)).toHaveLength(14);
  });
});
