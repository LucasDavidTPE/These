/**
 * Weekly review: what was done during a week (tasks, readings, state-of-the-art paragraphs,
 * test campaigns, figures, manuscript versions and feedback), and what is coming. Computed from
 * the files only; the Markdown version is ready to paste in an email to the supervisor, and can be
 * kept in the repository (`bilans/2026-S48.md`).
 */
import { libraryNotes } from "./annotations/library";
import { campaignFigures, campaignNotes, campaigns, trials } from "./campaigns";
import { isoWeek, mediumDay, shiftDay, weekOf } from "./dates";
import { focusLines, journalPath, notesSection, tasks } from "./journal";
import { minutesText } from "./focus";
import { citation } from "./library";
import { MANUSCRIPTS_DIR, manuscripts, parseState, partVersions, statePath, totals } from "./manuscripts";
import { deadlines, isMilestone, itemsOnDay } from "./planning";
import { followUp } from "./requests";
import { researchActivity } from "./research";
import { library, paragraphs, planning, requests, type Reader } from "./views";

export const REVIEWS_DIR = "bilans";
export const reviewPath = (monday: string) => `${REVIEWS_DIR}/${monday.slice(0, 4)}-S${String(isoWeek(monday)).padStart(2, "0")}.md`;

export interface WeekReview {
  monday: string;
  sunday: string;
  week: number;
  tasksDone: { day: string; text: string }[];
  tasksOpen: string[];
  notes: { day: string; text: string }[];
  readings: { id: string; label: string; title: string }[];
  /** Notes taken on the PDFs this week, per reference, with the commented ones. */
  readingNotes: { id: string; label: string; count: number; commented: { quote: string; note: string; page: number }[] }[];
  paragraphs: { theme: string; text: string; source: string }[];
  campaignNotes: { campaign: string; title: string; day: string; text: string }[];
  figures: { campaign: string; title: string; day: string }[];
  trials: { campaign: string; name: string; day: string; state: string; excluded: boolean }[];
  versions: { document: string; part: string; note: string; day: string }[];
  feedback: { document: string; from: string; part: string; remarks: number; day: string }[];
  writing: { document: string; words: number; goal: number; analysed: string }[];
  meetings: { day: string; title: string; time: string }[];
  requestsSent: { document: string; to: string; followUp: string }[];
  next: { day: string; title: string }[];
  /** Focus sessions of the week (« ## Concentration » of the notes), and the time per topic. */
  focus: { sessions: number; minutes: number; days: number; topics: { sujet: string; minutes: number }[] };
  /** Hypotheses whose state changed, or that got pieces, this week. */
  hypotheses: { number: string; enonce: string; changes: { statut: string; note: string }[]; added: { pour: number; contre: number; neutre: number } }[];
}

const inWeek = (day: string, monday: string, sunday: string) => !!day && day >= monday && day <= sunday;

/** Received feedback, read without the Word code (only what the review needs). */
function feedbackRecords(ws: Reader, projet: string): { de: string; recu: string; partie: string | null; remarques: number }[] {
  return ws
    .list(`${MANUSCRIPTS_DIR}/${projet}/retours`)
    .filter((r) => r.path.endsWith("/retour.json"))
    .flatMap((r) => {
      try {
        const b = JSON.parse(r.content) as { de?: unknown; recu?: unknown; partie?: unknown; remarques?: unknown };
        return [{ de: String(b.de ?? ""), recu: String(b.recu ?? ""), partie: typeof b.partie === "string" ? b.partie : null, remarques: Array.isArray(b.remarques) ? b.remarques.length : 0 }];
      } catch {
        return [];
      }
    });
}

export function weekReview(ws: Reader, monday: string): WeekReview {
  const days = weekOf(monday);
  const sunday = days[6]!;
  const r: WeekReview = {
    monday,
    sunday,
    week: isoWeek(monday),
    tasksDone: [],
    tasksOpen: [],
    notes: [],
    readings: [],
    readingNotes: [],
    paragraphs: [],
    campaignNotes: [],
    figures: [],
    trials: [],
    versions: [],
    feedback: [],
    writing: [],
    hypotheses: [],
    meetings: [],
    requestsSent: [],
    next: [],
    focus: { sessions: 0, minutes: 0, days: 0, topics: [] },
  };
  const topics = new Map<string, number>();

  // Journal: a task counts once, on the first day it is seen done (notes carry tasks over).
  const seenDone = new Set<string>();
  let lastNote: string | null = null;
  for (const day of days) {
    const md = ws.read(journalPath(day));
    if (md === null) continue;
    lastNote = md;
    for (const t of tasks(md)) {
      if (t.done && !seenDone.has(t.text)) {
        seenDone.add(t.text);
        r.tasksDone.push({ day, text: t.text });
      }
    }
    const n = notesSection(md);
    if (n) r.notes.push({ day, text: n });
    const f = focusLines(md);
    if (f.length) r.focus.days++;
    for (const x of f) {
      r.focus.sessions++;
      r.focus.minutes += x.minutes;
      topics.set(x.sujet, (topics.get(x.sujet) ?? 0) + x.minutes);
    }
  }
  r.focus.topics = [...topics].map(([sujet, minutes]) => ({ sujet, minutes })).sort((a, b) => b.minutes - a.minutes || a.sujet.localeCompare(b.sujet, "fr"));
  if (lastNote)
    r.tasksOpen = tasks(lastNote)
      .filter((t) => !t.done)
      .map((t) => t.text);

  const lib = library(ws);
  for (const ref of lib.refs) {
    if (ref.statut === "Lu" && inWeek(ref.dateLecture, monday, sunday)) r.readings.push({ id: ref.id, label: citation(ref) || ref.cle, title: ref.titre });
  }
  const notesByRef = new Map<string, WeekReview["readingNotes"][number]>();
  for (const n of libraryNotes(ws)) {
    if (!inWeek(n.a.created.slice(0, 10), monday, sunday)) continue;
    const e = notesByRef.get(n.refId) ?? { id: n.refId, label: n.ref ? citation(n.ref) || n.ref.cle : n.refId, count: 0, commented: [] };
    e.count++;
    if (n.a.note) e.commented.push({ quote: n.a.quote, note: n.a.note, page: n.a.page });
    notesByRef.set(n.refId, e);
  }
  r.readingNotes = [...notesByRef.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
  for (const p of paragraphs(ws)) {
    if (!inWeek(p.date, monday, sunday)) continue;
    const ref = lib.byId.get(p.reference);
    r.paragraphs.push({ theme: p.theme, text: p.text, source: ref ? citation(ref) || ref.titre : "" });
  }

  for (const c of campaigns(ws).campaigns) {
    for (const n of campaignNotes(ws, c.slug)) if (inWeek(n.date, monday, sunday)) r.campaignNotes.push({ campaign: c.titre, title: n.titre, day: n.date, text: n.text });
    for (const t of trials(ws, c.slug)) {
      const day = t.debut.slice(0, 10);
      if (inWeek(day, monday, sunday)) r.trials.push({ campaign: c.titre, name: t.nom, day, state: t.etat, excluded: t.validite === "ecarte" });
    }
    for (const f of campaignFigures(ws, c.slug)) {
      const day = f.info?.date.slice(0, 10) ?? "";
      if (inWeek(day, monday, sunday)) r.figures.push({ campaign: c.titre, title: f.info?.titre || f.name, day });
    }
  }

  for (const { projet, m } of manuscripts(ws).docs) {
    for (const p of m.parties) {
      for (const v of partVersions(ws, projet, p.id)) {
        const day = v.date.slice(0, 10);
        if (inWeek(day, monday, sunday)) r.versions.push({ document: m.titre, part: p.nom, note: v.note, day });
      }
    }
    for (const f of feedbackRecords(ws, projet)) {
      if (inWeek(f.recu, monday, sunday))
        r.feedback.push({ document: m.titre, from: f.de, part: m.parties.find((p) => p.id === f.partie)?.nom ?? "tout le document", remarks: f.remarques, day: f.recu });
    }
    const st = parseState(ws.read(statePath(projet)));
    if (st) {
      const t = totals(m, st);
      r.writing.push({ document: m.titre, words: t.mots, goal: t.objectif, analysed: st.date.slice(0, 10) });
    }
  }

  const { items, categories } = planning(ws);
  for (const day of days) {
    for (const i of itemsOnDay(items, day, categories)) {
      if (i.heureDebut) r.meetings.push({ day, title: i.titre, time: i.heureDebut });
    }
  }
  const nextMonday = shiftDay(monday, 7);
  for (const d of deadlines(items, nextMonday, 13)) r.next.push({ day: d.day, title: `${d.kind === "fin" ? "Fin : " : ""}${d.item.titre}` });
  for (const day of weekOf(nextMonday)) {
    for (const i of itemsOnDay(items, day, categories)) if (i.heureDebut && !isMilestone(i)) r.next.push({ day, title: `${i.heureDebut} ${i.titre}` });
  }
  r.next.sort((a, b) => a.day.localeCompare(b.day));

  for (const d of requests(ws)) {
    if (inWeek(d.dateEnvoi, monday, sunday)) r.requestsSent.push({ document: d.document, to: d.interlocuteur, followUp: followUp(d, lib.params) });
  }
  for (const x of researchActivity(ws, monday, sunday)) {
    const added = { pour: 0, contre: 0, neutre: 0 };
    for (const p of x.added) added[p.sens]++;
    r.hypotheses.push({ number: x.number, enonce: x.h.enonce, changes: x.changes.map((c) => ({ statut: c.statut, note: c.note })), added });
  }
  return r;
}

export function isEmpty(r: WeekReview): boolean {
  return !(
    r.focus.sessions ||
    r.tasksDone.length ||
    r.notes.length ||
    r.readings.length ||
    r.readingNotes.length ||
    r.paragraphs.length ||
    r.campaignNotes.length ||
    r.trials.length ||
    r.figures.length ||
    r.versions.length ||
    r.feedback.length ||
    r.requestsSent.length ||
    r.hypotheses.length
  );
}

const short = (s: string, n = 160) => {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length > n ? `${flat.slice(0, n - 1)}…` : flat;
};

function readingNotesLines(list: WeekReview["readingNotes"]): string[] {
  if (!list.length) return [];
  const total = list.reduce((n, x) => n + x.count, 0);
  const out = [`- ${total} passage${total > 1 ? "s" : ""} annoté${total > 1 ? "s" : ""} : ${list.map((x) => `${x.label} (${x.count})`).join(", ")}`];
  const commented = list.flatMap((x) => x.commented.map((c) => ({ ...c, label: x.label })));
  for (const c of commented.slice(0, 6)) out.push(`  - ${c.quote ? `« ${short(c.quote, 90)} » — ` : ""}${short(c.note, 140)} (${c.label}, p. ${c.page})`);
  if (commented.length > 6) out.push(`  - … et ${commented.length - 6} autre${commented.length - 6 > 1 ? "s" : ""} remarque${commented.length - 6 > 1 ? "s" : ""}`);
  return out;
}

/** The review as Markdown, in French, ready for an email or the repository. */
export function reviewMarkdown(r: WeekReview): string {
  const L: string[] = [`# Point de la semaine ${r.week} (${mediumDay(r.monday)} – ${mediumDay(r.sunday)})`, ""];
  const section = (title: string, lines: string[]) => {
    if (!lines.length) return;
    L.push(`## ${title}`, "", ...lines, "");
  };
  section(
    "Travail fait",
    r.tasksDone.map((t) => `- ${t.text}`),
  );
  if (r.focus.sessions) {
    const named = r.focus.topics.filter((t) => t.sujet);
    section("Temps de concentration", [
      `- ${minutesText(r.focus.minutes)} en ${r.focus.sessions} session${r.focus.sessions > 1 ? "s" : ""}, sur ${r.focus.days} jour${r.focus.days > 1 ? "s" : ""}`,
      ...named.slice(0, 8).map((t) => `  - ${t.sujet} : ${minutesText(t.minutes)}`),
    ]);
  }
  section("Lectures", [
    ...r.readings.map((x) => `- ${x.label} — *${x.title}*`),
    ...readingNotesLines(r.readingNotes),
    ...(r.paragraphs.length ? [`- ${r.paragraphs.length} paragraphe${r.paragraphs.length > 1 ? "s" : ""} pour l'état de l'art (${[...new Set(r.paragraphs.map((p) => p.theme))].join(", ")})`] : []),
  ]);
  section("Essais", [
    ...r.trials.map((t) => `- Essai ${t.name} (${t.campaign})${t.state ? ` : ${t.state}` : ""}${t.excluded ? " — écarté" : ""}`),
    ...r.campaignNotes.map((n) => `- ${n.campaign} — ${n.title} : ${short(n.text)}`),
    ...r.figures.map((f) => `- Figure : ${f.title} (${f.campaign})`),
  ]);
  section(
    "Questions de recherche",
    r.hypotheses.map((h) => {
      const pieces = [h.added.pour && `${h.added.pour} pour`, h.added.contre && `${h.added.contre} contre`, h.added.neutre && `${h.added.neutre} à voir`].filter(Boolean).join(", ");
      const states = h.changes.map((c) => `passée à « ${c.statut} »${c.note ? ` (${c.note})` : ""}`).join(", puis ");
      return `- ${h.number} — ${short(h.enonce, 110)} : ${[states, pieces && `pièces ajoutées : ${pieces}`].filter(Boolean).join(" ; ")}`;
    }),
  );
  section("Rédaction", [
    ...r.writing.map((w) => `- ${w.document} : ${w.words.toLocaleString("fr-FR")} mots${w.goal ? ` sur ${w.goal.toLocaleString("fr-FR")}` : ""}`),
    ...r.versions.map((v) => `- Version de « ${v.part} »${v.note ? ` : ${v.note}` : ""}`),
    ...r.feedback.map((f) => `- Retour de ${f.from || "relecteur"} sur « ${f.part} » : ${f.remarks} remarque${f.remarks > 1 ? "s" : ""}`),
  ]);
  section(
    "Demandes de documents",
    r.requestsSent.map((d) => `- ${d.document}${d.to ? ` (à ${d.to})` : ""}, relance prévue le ${mediumDay(d.followUp)}`),
  );
  section(
    "Notes",
    r.notes.map((n) => `- ${mediumDay(n.day)} : ${short(n.text, 240)}`),
  );
  section("Semaine prochaine", [...r.next.map((n) => `- ${mediumDay(n.day)} : ${n.title}`), ...r.tasksOpen.map((t) => `- À faire : ${t}`)]);
  if (isEmpty(r) && !r.next.length) L.push("Rien de noté cette semaine.", "");
  return L.join("\n").replace(/\n{3,}/g, "\n\n");
}
