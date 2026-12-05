/**
 * Activity day by day, from the files only: tasks done (once, the first day they are seen
 * done, as in the weekly review), journal notes, readings finished, state-of-the-art paragraphs,
 * test notes, figures and manuscript versions. Drawn as a year calendar on the dashboard.
 */
import { campaignFigures, campaignNotes, campaigns } from "./campaigns";
import { isDay, mondayOf, shiftDay } from "./dates";
import { journalPath, notesSection, tasks } from "./journal";
import { manuscripts, partVersions } from "./manuscripts";
import { journalDays, library, paragraphs, type Reader } from "./views";

export type ActivityKind = "tâche" | "note" | "lecture" | "paragraphe" | "essai" | "figure" | "version";

export interface DayActivity {
  count: number;
  byKind: Partial<Record<ActivityKind, number>>;
}

export function activityByDay(ws: Reader): Map<string, DayActivity> {
  const out = new Map<string, DayActivity>();
  const add = (day: string, kind: ActivityKind) => {
    if (!isDay(day)) return;
    const a = out.get(day) ?? { count: 0, byKind: {} };
    a.count++;
    a.byKind[kind] = (a.byKind[kind] ?? 0) + 1;
    out.set(day, a);
  };
  const seenDone = new Set<string>();
  for (const day of [...journalDays(ws)].sort()) {
    const md = ws.read(journalPath(day)) ?? "";
    for (const t of tasks(md)) {
      if (t.done && !seenDone.has(t.text)) {
        seenDone.add(t.text);
        add(day, "tâche");
      }
    }
    if (notesSection(md)) add(day, "note");
  }
  for (const r of library(ws).refs) if (r.statut === "Lu") add(r.dateLecture, "lecture");
  for (const p of paragraphs(ws)) add(p.date, "paragraphe");
  for (const c of campaigns(ws).campaigns) {
    for (const n of campaignNotes(ws, c.slug)) add(n.date, "essai");
    for (const f of campaignFigures(ws, c.slug)) add((f.info?.date ?? "").slice(0, 10), "figure");
  }
  for (const { projet, m } of manuscripts(ws).docs) for (const part of m.parties) for (const v of partVersions(ws, projet, part.id)) add(v.date.slice(0, 10), "version");
  return out;
}

const isWeekend = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
};

export interface ActivitySummary {
  /** Days with something done in the last 30 days (today included). */
  activeDays30: number;
  /** Working days in a row with something done, up to today (or yesterday if nothing yet today); weekends without activity do not break it. */
  streak: number;
  total: number;
}

export function summarize(activity: ReadonlyMap<string, DayActivity>, today: string): ActivitySummary {
  let active = 0;
  for (let i = 0; i < 30; i++) if (activity.get(shiftDay(today, -i))?.count) active++;
  let streak = 0;
  let day = activity.get(today)?.count ? today : shiftDay(today, -1);
  for (let guard = 0; guard < 4000; guard++, day = shiftDay(day, -1)) {
    if (activity.get(day)?.count) streak++;
    else if (!isWeekend(day)) break;
  }
  let total = 0;
  for (const a of activity.values()) total += a.count;
  return { activeDays30: active, streak, total };
}

/** Level 0 to 4 of a day, by quartiles of the active days of the period (so a busy month does not flatten the rest). */
export function levels(counts: readonly number[]): (n: number) => 0 | 1 | 2 | 3 | 4 {
  const s = counts.filter((c) => c > 0).sort((a, b) => a - b);
  if (!s.length) return () => 0;
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : n <= q1 ? 1 : n <= q2 ? 2 : n <= q3 ? 3 : 4);
}

/** The weeks shown: `weeks` columns of Monday-to-Sunday days, the last one containing today. */
export function calendarWeeks(today: string, weeks = 53): string[][] {
  const lastMonday = mondayOf(today);
  return Array.from({ length: weeks }, (_, w) => {
    const monday = shiftDay(lastMonday, -7 * (weeks - 1 - w));
    return Array.from({ length: 7 }, (_, d) => shiftDay(monday, d));
  });
}
