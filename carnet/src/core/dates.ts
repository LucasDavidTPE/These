/** Days as "YYYY-MM-DD" strings, in local time: simple to store, sort and compare. */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isDay = (s: string) => DAY.test(s);

export function dayOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Noon of the day: immune to daylight-saving shifts. */
export function dateOf(day: string): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

export function shiftDay(day: string, n: number): string {
  const d = dateOf(day);
  d.setDate(d.getDate() + n);
  return dayOf(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86_400_000);
}

/** « samedi 28 novembre 2026 ». */
export function dayTitle(day: string): string {
  // « jeudi 1er octobre 2026 », as it is written in French.
  return dateOf(day)
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/^(\S+) 1 /, "$1 1er ");
}

/** « sam. 28 nov. ». */
export function shortDay(day: string): string {
  return dateOf(day).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
}

/** « 28 nov. 2026 ». */
export function mediumDay(day: string): string {
  return dateOf(day).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

export function mondayOf(day: string): string {
  const wd = (dateOf(day).getDay() + 6) % 7; // 0 = Monday
  return shiftDay(day, -wd);
}

export function weekOf(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
}

/** ISO 8601 week number. */
export function isoWeek(day: string): number {
  const d = dateOf(day);
  const thursday = new Date(d);
  thursday.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const firstThursday = new Date(thursday.getFullYear(), 0, 4, 12);
  firstThursday.setDate(firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7));
  return 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
}

/** « dans 3 jours », « demain », « aujourd'hui », « il y a 2 jours ». */
export function relativeDay(day: string, today: string): string {
  const n = daysBetween(today, day);
  if (n === 0) return "aujourd'hui";
  if (n === 1) return "demain";
  if (n === -1) return "hier";
  return n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`;
}
