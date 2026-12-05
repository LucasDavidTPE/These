/**
 * Meeting minutes (the notes of a planning item): the actions written in them — « - [ ] … »,
 * « → … », « -> … », « TODO … », « Action : … » — go to the tasks of a day, once.
 */
import { shortDay } from "./dates";
import { addTask, newNote, tasks } from "./journal";

const ACTION = /^\s*(?:[-*]\s+\[ \]\s+|→\s*|->\s*|todo\s*:?\s+|action\s*:\s*)(.+?)\s*$/i;

export function minutesActions(notes: string): string[] {
  const out: string[] = [];
  for (const line of notes.replace(/\r\n?/g, "\n").split("\n")) {
    const m = ACTION.exec(line);
    if (m && m[1]!.trim()) out.push(m[1]!.trim());
  }
  return [...new Set(out)];
}

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** The day's note with the actions added as tasks (« … — réunion du 12 mars »), those already there skipped. */
export function addActions(md: string | null, day: string, actions: readonly string[], meetingDay: string): { md: string; added: number } {
  let note = md ?? newNote(day, null);
  const suffix = ` — réunion du ${shortDay(meetingDay)}`;
  let added = 0;
  for (const a of actions) {
    const present = tasks(note).some((t) => key(t.text) === key(a) || key(t.text) === key(a + suffix));
    if (present) continue;
    note = addTask(note, a + suffix);
    added++;
  }
  return { md: note, added };
}
