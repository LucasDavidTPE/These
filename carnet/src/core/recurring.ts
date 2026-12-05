/**
 * Recurring tasks (« sauvegarder les exports le vendredi »): `journal/recurrentes.json`, a list of
 * { texte, jours } where jours are ISO weekdays (1 = Monday … 7 = Sunday). They are added to the
 * note of a day when it is created, if not already there.
 */
import { stableJson } from "./store/files";

export const RECURRING_PATH = "journal/recurrentes.json";

export interface RecurringTask {
  texte: string;
  /** ISO weekdays, 1 = Monday … 7 = Sunday. */
  jours: number[];
}

export const WEEKDAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."] as const;

export function parseRecurring(text: string | null): RecurringTask[] {
  if (!text) return [];
  try {
    const b = JSON.parse(text) as unknown;
    if (!Array.isArray(b)) return [];
    return b.flatMap((x) => {
      const o = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
      const texte = typeof o.texte === "string" ? o.texte.trim() : "";
      const jours = Array.isArray(o.jours) ? [...new Set(o.jours.filter((j): j is number => Number.isInteger(j) && j >= 1 && j <= 7))].sort((a, b) => a - b) : [];
      return texte && jours.length ? [{ texte, jours }] : [];
    });
  } catch {
    return [];
  }
}

export const recurringJson = (tasks: readonly RecurringTask[]) => stableJson(tasks.map((t) => ({ texte: t.texte, jours: [...t.jours].sort((a, b) => a - b) })));

/** ISO weekday of a day (1 = Monday). */
export const isoWeekday = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};

/** The recurring tasks of that day. */
export const recurringOn = (tasks: readonly RecurringTask[], day: string) => tasks.filter((t) => t.jours.includes(isoWeekday(day))).map((t) => t.texte);

/** « lun., mer., ven. » or « chaque jour » / « en semaine ». */
export function daysLabel(jours: readonly number[]): string {
  const sorted = [...jours].sort((a, b) => a - b);
  const s = sorted.join(",");
  if (s === "1,2,3,4,5,6,7") return "chaque jour";
  if (s === "1,2,3,4,5") return "en semaine";
  return sorted.map((j) => WEEKDAYS[j - 1]).join(" ");
}
