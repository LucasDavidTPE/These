/**
 * « Ta thèse en 2026 »: the year told from the files, as a few cards to scroll through
 * (days worked, focus time, readings, notes, words, trials, the best month, the longest run…).
 */
import { activityByDay, type ActivityKind, type DayActivity } from "./activity";
import { dateOf, isDay, shiftDay } from "./dates";
import { focusLines, journalPath, type FocusLine } from "./journal";
import { libraryNotes } from "./annotations/library";
import { manuscripts, parseProgress, progressPath } from "./manuscripts";
import { isMilestone } from "./planning";
import { journalDays, library, planning, type Reader } from "./views";

export const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

export interface YearInput {
  year: number;
  /** Up to this day (the year is not over yet, or it is). */
  until: string;
  activity: ReadonlyMap<string, DayActivity>;
  focus: ReadonlyMap<string, readonly FocusLine[]>;
  readings: readonly { day: string; title: string }[];
  annotations: readonly { day: string; title: string }[];
  /** Word counts of each manuscript over time. */
  writing: readonly { title: string; points: readonly { date: string; mots: number }[] }[];
  milestones: readonly { day: string; title: string }[];
}

export interface YearReview {
  year: number;
  activeDays: number;
  actions: number;
  byKind: Partial<Record<ActivityKind, number>>;
  focusMinutes: number;
  focusSessions: number;
  topics: { sujet: string; minutes: number }[];
  readings: { day: string; title: string }[];
  annotations: number;
  mostAnnotated: { title: string; count: number } | null;
  /** Words gained in the year, all manuscripts together, and the one that grew most. */
  words: number;
  wordsTop: { title: string; words: number } | null;
  /** Active days per month (12 values). */
  months: number[];
  bestMonth: { month: number; days: number } | null;
  /** Active days per weekday (Monday first). */
  weekdays: number[];
  bestWeekday: number | null;
  /** The longest run of working days with something done (weekends do not break it). */
  streak: { days: number; from: string; to: string } | null;
  firstDay: string | null;
  milestones: { day: string; title: string }[];
}

const inYear = (day: string, year: number, until: string) => isDay(day) && day.startsWith(`${year}-`) && day <= until;
const weekend = (day: string) => [0, 6].includes(dateOf(day).getDay());

export function yearReview(x: YearInput): YearReview {
  const days = [...x.activity.entries()].filter(([d, a]) => inYear(d, x.year, x.until) && a.count > 0).sort(([a], [b]) => a.localeCompare(b));
  const byKind: Partial<Record<ActivityKind, number>> = {};
  const months = Array<number>(12).fill(0);
  const weekdays = Array<number>(7).fill(0);
  let actions = 0;
  for (const [d, a] of days) {
    actions += a.count;
    for (const [k, n] of Object.entries(a.byKind) as [ActivityKind, number][]) byKind[k] = (byKind[k] ?? 0) + n;
    months[Number(d.slice(5, 7)) - 1]!++;
    weekdays[(dateOf(d).getDay() + 6) % 7]!++;
  }

  // Longest run of working days with something done (a weekend without activity is skipped).
  const active = new Set(days.map(([d]) => d));
  let streak: YearReview["streak"] = null;
  const last = x.until < `${x.year}-12-31` ? x.until : `${x.year}-12-31`;
  let run = 0;
  let from = "";
  for (let day = `${x.year}-01-01`; day <= last; day = shiftDay(day, 1)) {
    if (active.has(day)) {
      if (!run) from = day;
      run++;
      if (!streak || run > streak.days) streak = { days: run, from, to: day };
    } else if (!weekend(day)) run = 0;
  }

  let focusMinutes = 0;
  let focusSessions = 0;
  const topicMin = new Map<string, number>();
  for (const [d, lines] of x.focus) {
    if (!inYear(d, x.year, x.until)) continue;
    for (const l of lines) {
      focusMinutes += l.minutes;
      focusSessions++;
      if (l.sujet) topicMin.set(l.sujet, (topicMin.get(l.sujet) ?? 0) + l.minutes);
    }
  }
  const topics = [...topicMin]
    .map(([sujet, minutes]) => ({ sujet, minutes }))
    .sort((a, b) => b.minutes - a.minutes || a.sujet.localeCompare(b.sujet, "fr"))
    .slice(0, 3);

  const notes = x.annotations.filter((a) => inYear(a.day, x.year, x.until));
  const perRef = new Map<string, number>();
  for (const a of notes) perRef.set(a.title, (perRef.get(a.title) ?? 0) + 1);
  const [topRef] = [...perRef].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));

  let words = 0;
  let wordsTop: YearReview["wordsTop"] = null;
  for (const w of x.writing) {
    const pts = [...w.points].filter((p) => isDay(p.date) && p.date <= x.until).sort((a, b) => a.date.localeCompare(b.date));
    const before = pts.filter((p) => p.date < `${x.year}-01-01`).at(-1);
    const within = pts.filter((p) => p.date.startsWith(`${x.year}-`));
    const end = within.at(-1);
    if (!end) continue;
    const gain = Math.max(0, end.mots - (before ? before.mots : (within[0]?.mots ?? 0)));
    words += gain;
    if (gain && (!wordsTop || gain > wordsTop.words)) wordsTop = { title: w.title, words: gain };
  }

  const best = months.reduce<YearReview["bestMonth"]>((b, n, m) => (n > 0 && (!b || n > b.days) ? { month: m, days: n } : b), null);
  const bestWd = weekdays.reduce<number | null>((b, n, k) => (n > 0 && (b === null || n > weekdays[b]!) ? k : b), null);
  return {
    year: x.year,
    activeDays: days.length,
    actions,
    byKind,
    focusMinutes,
    focusSessions,
    topics,
    readings: x.readings.filter((r) => inYear(r.day, x.year, x.until)).sort((a, b) => a.day.localeCompare(b.day)),
    annotations: notes.length,
    mostAnnotated: topRef ? { title: topRef[0], count: topRef[1] } : null,
    words,
    wordsTop,
    months,
    bestMonth: best,
    weekdays,
    bestWeekday: bestWd,
    streak,
    firstDay: days[0]?.[0] ?? null,
    milestones: x.milestones.filter((m) => inYear(m.day, x.year, x.until)).sort((a, b) => a.day.localeCompare(b.day)),
  };
}

/** Gathers the year from the files. */
export function yearInput(ws: Reader, year: number, until: string): YearInput {
  const focus = new Map<string, FocusLine[]>();
  for (const d of journalDays(ws)) {
    if (!d.startsWith(`${year}-`)) continue;
    const lines = focusLines(ws.read(journalPath(d)) ?? "");
    if (lines.length) focus.set(d, lines);
  }
  const lib = library(ws);
  const short = (r: { auteurs: string; annee: number | null; titre: string }) => {
    const first = r.auteurs.split(/[;,]/)[0]?.trim();
    return first ? `${first}${r.annee ? ` (${r.annee})` : ""}` : r.titre;
  };
  return {
    year,
    until,
    activity: activityByDay(ws),
    focus,
    readings: lib.refs.filter((r) => r.statut === "Lu" && r.dateLecture).map((r) => ({ day: r.dateLecture.slice(0, 10), title: short(r) })),
    annotations: libraryNotes(ws).map((n) => ({ day: n.a.created.slice(0, 10), title: n.ref ? short(n.ref) : n.refId })),
    writing: manuscripts(ws).docs.map(({ projet, m }) => ({ title: m.titre, points: parseProgress(ws.read(progressPath(projet))) })),
    milestones: planning(ws)
      .items.filter((i) => i.actif && isMilestone(i))
      .map((i) => ({ day: i.debut, title: i.titre })),
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fr = (n: number) => n.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");

/** The figures worth a card: only what the year has. */
export function yearFigures(r: YearReview): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [{ value: fr(r.activeDays), label: r.activeDays > 1 ? "jours de travail" : "jour de travail" }];
  if (r.focusMinutes) out.push({ value: `${fr(Math.round(r.focusMinutes / 60))} h`, label: "de concentration" });
  if (r.readings.length) out.push({ value: fr(r.readings.length), label: r.readings.length > 1 ? "articles lus" : "article lu" });
  if (r.annotations) out.push({ value: fr(r.annotations), label: r.annotations > 1 ? "passages annotés" : "passage annoté" });
  if (r.words) out.push({ value: fr(r.words), label: "mots écrits" });
  const trials = (r.byKind.essai ?? 0) + (r.byKind.figure ?? 0);
  if (trials) out.push({ value: fr(trials), label: "notes d'essai et figures" });
  if ((r.byKind.tâche ?? 0) && out.length < 6) out.push({ value: fr(r.byKind.tâche ?? 0), label: "tâches cochées" });
  return out.slice(0, 6);
}

/**
 * The year on one image (1080 × 1350, portrait, for a phone or a message): title, up to six
 * figures, the months as bars, the best month and the longest run. `fontCss` embeds the fonts.
 */
export function yearCardSvg(r: YearReview, fontCss = ""): string {
  const W = 1080;
  const H = 1350;
  const figs = yearFigures(r);
  const cell = (k: number) => {
    const f = figs[k]!;
    const x = 90 + (k % 2) * 470;
    const y = 400 + Math.floor(k / 2) * 190;
    return `<text x="${x}" y="${y}" class="n">${esc(f.value)}</text><text x="${x}" y="${y + 52}" class="l">${esc(f.label)}</text>`;
  };
  const max = Math.max(1, ...r.months);
  const bars = r.months
    .map((n, m) => {
      const h = Math.round((n / max) * 120);
      const x = 90 + m * 75;
      const best = r.bestMonth?.month === m;
      return `<rect x="${x}" y="${1160 - h}" width="52" height="${Math.max(h, 4)}" rx="10" fill="${best ? "#f3a383" : "rgba(244,237,225,0.28)"}"/><text x="${x + 26}" y="1200" class="m">${MONTHS[m]!.slice(0, 1).toUpperCase()}</text>`;
    })
    .join("");
  const lines: string[] = [];
  if (r.bestMonth) lines.push(`Meilleur mois : ${MONTHS[r.bestMonth.month]} (${r.bestMonth.days} jour${r.bestMonth.days > 1 ? "s" : ""})`);
  if (r.streak && r.streak.days > 1) lines.push(`Plus longue série : ${r.streak.days} jours de travail d'affilée`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<style>${fontCss}text{font-family:Manrope,system-ui,sans-serif;fill:#f4ede1}.t{font-family:Fraunces,Georgia,serif;font-size:92px;font-weight:560}.s{font-size:30px;font-weight:700;fill:#f3b49a;letter-spacing:4px}.n{font-family:Fraunces,Georgia,serif;font-size:96px;font-weight:520;fill:#fffaf1}.l{font-size:30px;fill:#d9e3dc}.m{font-size:22px;text-anchor:middle;fill:#cfd9d2}.p{font-size:30px;fill:#f4ede1}.f{font-size:24px;fill:#a9bdb2}</style>`,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#24493e"/><stop offset="1" stop-color="#14271f"/></linearGradient><radialGradient id="r" cx="1" cy="0" r="0.9"><stop offset="0" stop-color="#f3a383" stop-opacity="0.35"/><stop offset="1" stop-color="#f3a383" stop-opacity="0"/></radialGradient></defs>`,
    `<rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#r)"/>`,
    `<text x="90" y="150" class="s">CARNET DE THÈSE</text>`,
    `<text x="90" y="260" class="t">Ma thèse en ${r.year}</text>`,
    ...figs.map((_, k) => cell(k)),
    ...lines.map((l, k) => `<text x="90" y="${910 + k * 44}" class="p">${esc(l)}</text>`),
    bars,
    `<text x="90" y="1290" class="f">Tiré de mon carnet, jour après jour</text>`,
    `</svg>`,
  ].join("");
}
