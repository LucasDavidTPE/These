/**
 * Closing the day (« Fermer la journée »), in the evening: each unfinished task gets a fate
 * (tomorrow, later in the inbox, dropped, or done after all), a sentence goes to the notes, and a
 * « ## Fermeture » section keeps a trace of what went where. The next working day starts clean.
 */
import { dateOf, shiftDay } from "./dates";
import { addNote, tasks } from "./journal";

export type Fate = "demain" | "plus-tard" | "abandon" | "fait";

const HEADING = /^##\s+Fermeture\s*$/i;
const LINE = /^\s*[-*]\s+(Reporté|Dans la boîte|Abandonné)\s*:\s*(.+)$/;
const TASK = /^(\s*[-*]\s+)\[( |x|X)\]\s+(.*)$/;
const LABEL: Record<Exclude<Fate, "fait">, string> = { demain: "Reporté", "plus-tard": "Dans la boîte", abandon: "Abandonné" };

/** The next day from Monday to Friday. */
export function nextWorkday(day: string): string {
  let d = shiftDay(day, 1);
  while (dateOf(d).getDay() === 0 || dateOf(d).getDay() === 6) d = shiftDay(d, 1);
  return d;
}

export const isClosed = (md: string): boolean => md.split(/\r?\n/).some((l) => HEADING.test(l.trim()));

export interface Closing {
  reported: string[];
  later: string[];
  dropped: string[];
}

/** What the « ## Fermeture » section says, or null if the day was not closed. */
export function closingOf(md: string): Closing | null {
  const ls = md.replace(/\r\n?/g, "\n").split("\n");
  const start = ls.findIndex((l) => HEADING.test(l.trim()));
  if (start < 0) return null;
  const out: Closing = { reported: [], later: [], dropped: [] };
  for (let i = start + 1; i < ls.length && !/^#{1,2}\s/.test(ls[i]!.trim()); i++) {
    const m = LINE.exec(ls[i]!);
    if (!m) continue;
    (m[1] === "Reporté" ? out.reported : m[1] === "Dans la boîte" ? out.later : out.dropped).push(m[2]!.trim());
  }
  return out;
}

export interface ClosedDay {
  /** Today's note: tasks moved away are removed, « done after all » are checked, the trace added. */
  today: string;
  /** Tasks for the next working day. */
  tomorrow: string[];
  /** Tasks for the inbox. */
  later: string[];
}

/**
 * Applies the fates (by task line; an open task without a fate goes to tomorrow) and the evening
 * sentence. Closing again adds to the same section.
 */
export function closeDay(md: string, fates: Readonly<Record<number, Fate>>, sentence = ""): ClosedDay {
  const ls = md.replace(/\r\n?/g, "\n").split("\n");
  const open = tasks(md).filter((t) => !t.done);
  const moved: { fate: Exclude<Fate, "fait">; text: string }[] = [];
  for (const t of [...open].sort((a, b) => b.line - a.line)) {
    const fate = fates[t.line] ?? "demain";
    if (fate === "fait") {
      const m = TASK.exec(ls[t.line]!);
      if (m) ls[t.line] = `${m[1]}[x] ${m[3]}`;
    } else {
      ls.splice(t.line, 1);
      moved.unshift({ fate, text: t.text });
    }
  }
  let note = ls.join("\n");
  if (sentence.trim()) note = addNote(note, sentence);
  const trace = moved.length ? moved.map((m) => `- ${LABEL[m.fate]} : ${m.text}`) : ["- Rien à reporter."];
  const nl = note.replace(/\r\n?/g, "\n").split("\n");
  const start = nl.findIndex((l) => HEADING.test(l.trim()));
  if (start < 0) {
    note = `${note.trimEnd()}\n\n## Fermeture\n\n${trace.join("\n")}\n`;
  } else {
    let pos = start + 1;
    while (pos < nl.length && !/^#{1,2}\s/.test(nl[pos]!.trim())) pos++;
    while (pos > start + 1 && !nl[pos - 1]!.trim()) pos--;
    nl.splice(pos, 0, ...trace.filter((l) => l !== "- Rien à reporter."));
    note = nl.join("\n");
  }
  return { today: note, tomorrow: moved.filter((m) => m.fate === "demain").map((m) => m.text), later: moved.filter((m) => m.fate === "plus-tard").map((m) => m.text) };
}
