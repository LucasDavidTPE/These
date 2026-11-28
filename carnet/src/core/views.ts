/**
 * What the pages show, computed from the workspace. Pure functions of the files: the pages stay
 * thin, and all of this is tested under Node.
 */
import { dayTitle, mediumDay, shortDay } from "./dates";
import { INBOX_DIR, captureMoment, captureTitle } from "./inbox";
import { JOURNAL_DIR, dayOfPath, journalPath, newNote, notesSection, openTasks, previousDay } from "./journal";
import { CATEGORIES_PATH, PLANNING_DIR, idOfPath, parseCategories, parseItem, type Category, type PlanningItem } from "./planning";
import type { SearchEntry } from "./search";
import type { FileRecord } from "./store/files";
import { CONFLICTS_DIR } from "./store/workspace";

/** The part of the workspace the views need (lets tests use a plain map). */
export interface Reader {
  read(path: string): string | null;
  list(prefix: string): FileRecord[];
}

// ---- Journal -----------------------------------------------------------------------------

export function journalDays(ws: Reader): string[] {
  return ws
    .list(JOURNAL_DIR)
    .map((r) => dayOfPath(r.path))
    .filter((d): d is string => d !== null)
    .sort();
}

export interface DayNote {
  content: string;
  /** False: nothing written that day yet (the note is created at the first change). */
  exists: boolean;
}

/**
 * The note of a day. If it does not exist yet: for today, a new note carrying the unfinished
 * tasks of the latest note; for another day, an empty note.
 */
export function noteFor(ws: Reader, day: string, today: string): DayNote {
  const content = ws.read(journalPath(day));
  if (content !== null) return { content, exists: true };
  if (day !== today) return { content: newNote(day, null), exists: false };
  const prev = previousDay(journalDays(ws), day);
  return { content: newNote(day, prev ? ws.read(journalPath(prev)) : null), exists: false };
}

export interface JournalEntry {
  day: string;
  open: number;
  done: number;
  excerpt: string;
}

export function journalEntries(ws: Reader): JournalEntry[] {
  return journalDays(ws)
    .reverse()
    .map((day) => {
      const md = ws.read(journalPath(day)) ?? "";
      const open = openTasks(md).length;
      const all = md.split("\n").filter((l) => /^\s*[-*]\s+\[[ xX]\]/.test(l)).length;
      return { day, open, done: all - open, excerpt: notesSection(md).replace(/\s+/g, " ").slice(0, 140) };
    });
}

// ---- Planning ----------------------------------------------------------------------------

export interface FileProblem {
  path: string;
  message: string;
}

export interface Planning {
  items: PlanningItem[];
  categories: Category[];
  problems: FileProblem[];
}

export function planning(ws: Reader): Planning {
  const items: PlanningItem[] = [];
  const problems: FileProblem[] = [];
  for (const r of ws.list(PLANNING_DIR)) {
    const id = idOfPath(r.path);
    if (!id) continue;
    try {
      items.push(parseItem(id, r.content));
    } catch (e) {
      problems.push({ path: r.path, message: e instanceof SyntaxError ? `JSON invalide : ${e.message}` : e instanceof Error ? e.message : String(e) });
    }
  }
  return { items, categories: parseCategories(ws.read(CATEGORIES_PATH)), problems };
}

export function categoryOf(categories: readonly Category[], id: string): Category | undefined {
  return categories.find((c) => c.id === id);
}

/** « 3 déc., 14:00 – 16:00 », « 1 déc. 2026 → 20 déc. 2026 », « ◆ 15 déc. 2026 ». */
export function itemWhen(i: PlanningItem): string {
  if (!i.fin) return `◆ ${mediumDay(i.debut)}`;
  if (i.heureDebut) return `${shortDay(i.debut)}, ${i.heureDebut} – ${i.heureFin}`;
  if (i.fin === i.debut) return mediumDay(i.debut);
  return `${mediumDay(i.debut)} → ${mediumDay(i.fin)}`;
}

// ---- Inbox -------------------------------------------------------------------------------

export interface Capture {
  path: string;
  content: string;
  title: string;
  day: string | null;
  time: string | null;
}

/** Captures, newest first. */
export function captures(ws: Reader): Capture[] {
  return ws
    .list(INBOX_DIR)
    .filter((r) => r.path.endsWith(".md") && r.path.split("/").length === 2)
    .map((r) => {
      const m = captureMoment(r.path);
      return { path: r.path, content: r.content, title: captureTitle(r.content), day: m?.day ?? null, time: m?.time ?? null };
    })
    .sort((a, b) => (a.path < b.path ? 1 : -1));
}

// ---- Problems ----------------------------------------------------------------------------

export interface ConflictCopy {
  path: string;
  /** The file it is a copy of. */
  original: string;
  /** "2026-11-28T14-30-05". */
  stamp: string;
}

export function conflicts(ws: Reader): ConflictCopy[] {
  return ws.list(CONFLICTS_DIR).map((r) => {
    const rest = r.path.slice(CONFLICTS_DIR.length + 1);
    const i = rest.indexOf("/");
    return { path: r.path, stamp: rest.slice(0, i), original: rest.slice(i + 1) };
  });
}

// ---- Search ------------------------------------------------------------------------------

export function searchEntries(ws: Reader): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const day of journalDays(ws)) {
    const md = ws.read(journalPath(day)) ?? "";
    out.push({ id: `j:${day}`, kind: "Journal", title: dayTitle(day), words: md, href: `#/jour/${day}` });
  }
  const { items } = planning(ws);
  for (const i of items) {
    out.push({ id: `p:${i.id}`, kind: i.fin ? "Planning" : "Échéance", title: i.titre, detail: itemWhen(i), words: i.notes, href: `#/semaine/${i.debut}?element=${i.id}` });
  }
  for (const c of captures(ws)) {
    out.push({ id: `c:${c.path}`, kind: "Capture", title: c.title, detail: c.day ? mediumDay(c.day) : undefined, words: c.content, href: "#/boite" });
  }
  return out;
}
