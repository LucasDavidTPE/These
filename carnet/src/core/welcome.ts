/**
 * The welcome at the top of Today: a greeting for the time of day and, in a few words, what the
 * day holds (tasks, meetings, focus time, the next deadline).
 */
import { minutesText } from "./focus";
import { plural } from "./text";

export function greeting(hour: number): string {
  if (hour < 5) return "Bonne nuit";
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

export interface DayGlance {
  /** Open tasks of the day. */
  open: number;
  /** Tasks done today. */
  done: number;
  /** Timed items and Outlook events of the day. */
  meetings: number;
  /** Minutes of focus written in the day's note. */
  focus: number;
  /** The next deadline: its title and how many days away (0: today). */
  next?: { title: string; days: number } | null;
}

export interface GlanceChip {
  kind: "taches" | "reunions" | "concentration" | "echeance";
  text: string;
}

const inDays = (n: number) => (n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} j`);

/** The chips under the date, in reading order; nothing for what is empty. */
export function glance(g: DayGlance): GlanceChip[] {
  const out: GlanceChip[] = [];
  if (g.open || g.done) {
    out.push({ kind: "taches", text: g.open ? `${plural(g.open, "tâche")} à faire${g.done ? ` · ${g.done} faite${g.done > 1 ? "s" : ""}` : ""}` : `tout est fait (${g.done})` });
  }
  if (g.meetings) out.push({ kind: "reunions", text: `${plural(g.meetings, "rendez-vous", "rendez-vous")}` });
  if (g.focus) out.push({ kind: "concentration", text: `${minutesText(g.focus)} de concentration` });
  if (g.next) out.push({ kind: "echeance", text: `${g.next.title} ${inDays(g.next.days)}` });
  return out;
}
