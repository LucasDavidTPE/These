/**
 * Journal: one note per day (`journal/YYYY-MM-DD.md`), Markdown with tasks `- [ ] …`.
 * Same format as the old app (module Journal 1.9.0), so old notes are read as they are.
 * A new day's note carries over the unfinished tasks of the latest previous note.
 */
import { dayTitle, isDay } from "./dates";

export const JOURNAL_DIR = "journal";
const TASK = /^(\s*[-*]\s+)\[( |x|X)\]\s+(.*)$/;
const TODO_HEADING = /^##\s+À faire\s*$/i;
const NOTES_HEADING = /^##\s+Notes\s*$/i;
const FOCUS_HEADING = /^##\s+Concentration\s*$/i;
const FOCUS_LINE = /^\s*[-*]\s+(\d{2}:\d{2})\s+·\s+(\d+)\s*min(?:\s+·\s+(.*))?$/;

export const journalPath = (day: string) => `${JOURNAL_DIR}/${day}.md`;

/** The day of a journal path, or null. */
export function dayOfPath(path: string): string | null {
  const m = /^journal\/(\d{4}-\d{2}-\d{2})\.md$/.exec(path);
  return m && isDay(m[1]!) ? m[1]! : null;
}

export interface Task {
  /** Line number in the note (0 = first). */
  line: number;
  done: boolean;
  text: string;
}

function lines(md: string): string[] {
  return md.replace(/\r\n?/g, "\n").split("\n");
}

export function tasks(md: string): Task[] {
  const out: Task[] = [];
  lines(md).forEach((l, line) => {
    const m = TASK.exec(l);
    if (m) out.push({ line, done: m[2] !== " ", text: m[3]!.trim() });
  });
  return out;
}

export const openTasks = (md: string) => tasks(md).filter((t) => !t.done);

/** Checks or unchecks the task on that line; the rest of the note is untouched. */
export function toggleTask(md: string, line: number): string {
  const ls = lines(md);
  const m = TASK.exec(ls[line] ?? "");
  if (!m) return md;
  ls[line] = `${m[1]}[${m[2] === " " ? "x" : " "}] ${m[3]}`;
  return ls.join("\n");
}

export function removeLine(md: string, line: number): string {
  const ls = lines(md);
  if (line < 0 || line >= ls.length) return md;
  ls.splice(line, 1);
  return ls.join("\n");
}

export function editTask(md: string, line: number, text: string): string {
  const ls = lines(md);
  const m = TASK.exec(ls[line] ?? "");
  const t = text.trim();
  if (!m || !t) return md;
  ls[line] = `${m[1]}[${m[2]}] ${t}`;
  return ls.join("\n");
}

/** End of the section that starts at `heading` (next heading of level 1 or 2, or end). */
function sectionEnd(ls: string[], heading: number): number {
  let end = heading + 1;
  while (end < ls.length && !/^#{1,2}\s/.test(ls[end]!.trim())) end++;
  return end;
}

/** Inserts a line at the end of a section (before its trailing blank lines). */
function appendToSection(md: string, heading: RegExp, title: string, line: string): string {
  const ls = lines(md);
  const start = ls.findIndex((l) => heading.test(l.trim()));
  if (start < 0) return `${md.trimEnd()}\n\n${title}\n${line}\n`;
  let pos = sectionEnd(ls, start);
  while (pos > start + 1 && !ls[pos - 1]!.trim()) pos--;
  ls.splice(pos, 0, line);
  return ls.join("\n");
}

/** Adds a task at the end of « ## À faire » (created if needed). */
export function addTask(md: string, text: string): string {
  const t = text.trim().replace(/\s*\n\s*/g, " ");
  if (!t) return md;
  return appendToSection(md, TODO_HEADING, "## À faire", `- [ ] ${t}`);
}

/** Adds a paragraph at the end of « ## Notes » (created if needed). */
export function addNote(md: string, text: string): string {
  const t = text.trim();
  if (!t) return md;
  const ls = lines(md);
  const start = ls.findIndex((l) => NOTES_HEADING.test(l.trim()));
  if (start < 0) return `${md.trimEnd()}\n\n## Notes\n\n${t}\n`;
  let pos = sectionEnd(ls, start);
  while (pos > start + 1 && !ls[pos - 1]!.trim()) pos--;
  ls.splice(pos, 0, "", t);
  return ls.join("\n");
}

/** Text of the « ## Notes » section (what is not a task list), for display. */
export function notesSection(md: string): string {
  const ls = lines(md);
  const start = ls.findIndex((l) => NOTES_HEADING.test(l.trim()));
  if (start < 0) return "";
  return ls
    .slice(start + 1, sectionEnd(ls, start))
    .join("\n")
    .trim();
}

/** Replaces the « ## Notes » section (created if needed). */
export function setNotesSection(md: string, text: string): string {
  const ls = lines(md);
  const start = ls.findIndex((l) => NOTES_HEADING.test(l.trim()));
  const body = text.trim() ? ["", text.trim(), ""] : [""];
  if (start < 0) return `${md.trimEnd()}\n\n## Notes\n${body.join("\n")}`;
  const end = sectionEnd(ls, start);
  ls.splice(start + 1, end - start - 1, ...body);
  return ls.join("\n");
}

/** Note of a new day, with the unfinished tasks of the previous note. */
export function newNote(day: string, previous: string | null): string {
  const carried = previous ? openTasks(previous) : [];
  return [`# ${dayTitle(day)}`, "", "## À faire", ...carried.map((t) => `- [ ] ${t.text}`), "", "## Notes", "", ""].join("\n");
}

/** The latest day strictly before `day` among existing notes. */
export function previousDay(days: readonly string[], day: string): string | null {
  let best: string | null = null;
  for (const d of days) if (d < day && (best === null || d > best)) best = d;
  return best;
}

/** A focus session, as written in « ## Concentration »: `- 14:05 · 50 min · Rédaction chapitre 2`. */
export interface FocusLine {
  /** Start, « HH:MM ». */
  heure: string;
  minutes: number;
  sujet: string;
}

/** Adds a focus session at the end of « ## Concentration » (created at the end of the note if needed). */
export function addFocusLine(md: string, f: FocusLine): string {
  const sujet = f.sujet.replace(/\s+/g, " ").trim();
  return appendToSection(md, FOCUS_HEADING, "## Concentration", `- ${f.heure} · ${Math.max(1, Math.round(f.minutes))} min${sujet ? ` · ${sujet}` : ""}`);
}

/** The focus sessions of a note, in the order written. */
export function focusLines(md: string): FocusLine[] {
  const ls = lines(md);
  const start = ls.findIndex((l) => FOCUS_HEADING.test(l.trim()));
  if (start < 0) return [];
  const out: FocusLine[] = [];
  for (const l of ls.slice(start + 1, sectionEnd(ls, start))) {
    const m = FOCUS_LINE.exec(l);
    if (m) out.push({ heure: m[1]!, minutes: Number(m[2]), sujet: (m[3] ?? "").trim() });
  }
  return out;
}

export const focusMinutes = (md: string): number => focusLines(md).reduce((n, f) => n + f.minutes, 0);
