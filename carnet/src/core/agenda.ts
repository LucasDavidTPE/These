/**
 * Outlook calendar, read-only: the published calendar (.ics) copied into the repository by a
 * small scheduled task (`agenda/outlook.ics`), then shown next to the planning in Today and Week.
 *
 * Times: an event with a time zone (TZID, Outlook writes « Romance Standard Time ») is read as
 * wall-clock time, which is right as long as the calendar and the device are in the same time
 * zone (France). UTC times (« …Z ») are converted to the device's local time.
 * Recurrences: DAILY, WEEKLY (BYDAY), MONTHLY (same day of month) and YEARLY, with INTERVAL,
 * COUNT, UNTIL and EXDATE; a modified occurrence (RECURRENCE-ID) replaces the generated one.
 */
import { dayOf, shiftDay } from "./dates";

export const AGENDA_PATH = "agenda/outlook.ics";

export interface AgendaEvent {
  uid: string;
  title: string;
  location: string;
  /** YYYY-MM-DD. */
  day: string;
  /** "HH:MM", empty for all-day. */
  start: string;
  end: string;
  /** Last day for multi-day all-day events (inclusive). */
  lastDay: string;
}

interface Stamp {
  day: string;
  time: string; // "" for a date
}

interface RawEvent {
  uid: string;
  title: string;
  location: string;
  start: Stamp;
  end: Stamp | null;
  rrule: Record<string, string> | null;
  exdates: Set<string>;
  recurrenceId: string | null;
  cancelled: boolean;
}

/** Unfolds continuation lines (RFC 5545 §3.1). */
function lines(ics: string): string[] {
  return ics
    .replace(/\r\n[ \t]/g, "")
    .replace(/\n[ \t]/g, "")
    .split(/\r?\n/);
}

function unescape(v: string): string {
  return v.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
}

/** « DTSTART;TZID=Romance Standard Time:20261203T140000 » → name, params, value. */
function splitLine(l: string): { name: string; params: Record<string, string>; value: string } | null {
  const colon = l.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  if (colon < 0) return null;
  const [name, ...ps] = l.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of ps) {
    const i = p.indexOf("=");
    if (i > 0) params[p.slice(0, i).toUpperCase()] = p.slice(i + 1).replace(/^"|"$/g, "");
  }
  return { name: name!.toUpperCase(), params, value: l.slice(colon + 1) };
}

function parseStamp(value: string, params: Record<string, string>): Stamp | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  if (!m[4] || params.VALUE === "DATE") return { day: `${m[1]}-${m[2]}-${m[3]}`, time: "" };
  if (m[7]) {
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
    return { day: dayOf(d), time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
  }
  return { day: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}

function parseEvents(ics: string): RawEvent[] {
  const out: RawEvent[] = [];
  let cur: RawEvent | null = null;
  for (const l of lines(ics)) {
    if (l === "BEGIN:VEVENT") {
      cur = { uid: "", title: "", location: "", start: { day: "", time: "" }, end: null, rrule: null, exdates: new Set(), recurrenceId: null, cancelled: false };
      continue;
    }
    if (l === "END:VEVENT") {
      if (cur?.start.day) out.push(cur);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const x = splitLine(l);
    if (!x) continue;
    switch (x.name) {
      case "UID":
        cur.uid = x.value;
        break;
      case "SUMMARY":
        cur.title = unescape(x.value);
        break;
      case "LOCATION":
        cur.location = unescape(x.value);
        break;
      case "DTSTART":
        cur.start = parseStamp(x.value, x.params) ?? cur.start;
        break;
      case "DTEND":
        cur.end = parseStamp(x.value, x.params);
        break;
      case "RRULE":
        cur.rrule = Object.fromEntries(
          x.value.split(";").map((kv) => {
            const i = kv.indexOf("=");
            return [kv.slice(0, i).toUpperCase(), kv.slice(i + 1)];
          }),
        );
        break;
      case "EXDATE":
        for (const v of x.value.split(",")) {
          const s = parseStamp(v, x.params);
          if (s) cur.exdates.add(s.day);
        }
        break;
      case "RECURRENCE-ID": {
        const s = parseStamp(x.value, x.params);
        cur.recurrenceId = s?.day ?? null;
        break;
      }
      case "STATUS":
        cur.cancelled = x.value.toUpperCase() === "CANCELLED";
        break;
    }
  }
  return out;
}

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const weekdayOf = (day: string) => new Date(`${day}T12:00:00`).getDay();

function addMonths(day: string, n: number): string | null {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1 + n, d, 12);
  return date.getDate() === d ? dayOf(date) : null; // 31st of a 30-day month: skipped, as Outlook does
}

/** Days on which a recurring event occurs, between `from` and `to` (inclusive). */
function occurrences(e: RawEvent, from: string, to: string): string[] {
  if (!e.rrule) return e.start.day <= to && (e.end?.day ?? e.start.day) >= from ? [e.start.day] : [];
  const r = e.rrule;
  const interval = Math.max(1, Number(r.INTERVAL ?? 1) || 1);
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const until = r.UNTIL ? (parseStamp(r.UNTIL, {})?.day ?? "9999-12-31") : "9999-12-31";
  const out: string[] = [];
  let n = 0;
  const emit = (day: string) => {
    n++;
    if (day >= from && day <= to && !e.exdates.has(day)) out.push(day);
  };
  const freq = (r.FREQ ?? "").toUpperCase();
  if (freq === "WEEKLY") {
    const days = (r.BYDAY ? r.BYDAY.split(",").map((d) => WEEKDAYS.indexOf(d.slice(-2).toUpperCase())) : [weekdayOf(e.start.day)]).filter((d) => d >= 0).sort();
    // Weeks start on Monday (WKST=MO, Outlook's default for France).
    const mondayShift = (weekdayOf(e.start.day) + 6) % 7;
    for (let week = shiftDay(e.start.day, -mondayShift); week <= to && week <= until && n < count; week = shiftDay(week, 7 * interval)) {
      for (const wd of [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))) {
        const day = shiftDay(week, (wd + 6) % 7);
        if (day < e.start.day || day > until || n >= count) continue;
        emit(day);
      }
    }
    return out;
  }
  for (let i = 0; n < count; i++) {
    let day: string | null;
    if (freq === "DAILY") day = shiftDay(e.start.day, i * interval);
    else if (freq === "MONTHLY") day = addMonths(e.start.day, i * interval);
    else if (freq === "YEARLY") day = addMonths(e.start.day, 12 * i * interval);
    else return e.start.day >= from && e.start.day <= to ? [e.start.day] : [];
    if (day === null) continue;
    if (day > until || day > to) break;
    emit(day);
    if (i > 5000) break;
  }
  return out;
}

/** Events between `from` and `to` (inclusive), sorted by day then time. */
export function agendaBetween(ics: string, from: string, to: string): AgendaEvent[] {
  const raw = parseEvents(ics);
  const overrides = new Map<string, RawEvent>();
  for (const e of raw) if (e.recurrenceId) overrides.set(`${e.uid}|${e.recurrenceId}`, e);
  const out: AgendaEvent[] = [];
  const push = (e: RawEvent, day: string) => {
    if (e.cancelled) return;
    const allDay = !e.start.time;
    // All-day DTEND is exclusive.
    const span = e.end && allDay ? Math.max(0, Math.round((new Date(`${e.end.day}T12:00:00`).getTime() - new Date(`${e.start.day}T12:00:00`).getTime()) / 86_400_000) - 1) : 0;
    out.push({ uid: e.uid, title: e.title || "(sans titre)", location: e.location, day, start: e.start.time, end: allDay ? "" : (e.end?.time ?? ""), lastDay: shiftDay(day, span) });
  };
  for (const e of raw) {
    if (e.recurrenceId) continue;
    for (const day of occurrences(e, shiftDay(from, -31), to)) {
      const o = overrides.get(`${e.uid}|${day}`);
      if (o) {
        if (o.start.day >= from && o.start.day <= to) push(o, o.start.day);
        continue;
      }
      push(e, day);
    }
  }
  // Overrides moved into the range from an occurrence outside it.
  for (const o of overrides.values()) {
    if (o.start.day >= from && o.start.day <= to && !out.some((x) => x.uid === o.uid && x.day === o.start.day)) push(o, o.start.day);
  }
  return out
    .filter((x) => x.lastDay >= from && x.day <= to)
    .sort((a, b) => a.day.localeCompare(b.day) || (a.start ? 1 : 0) - (b.start ? 1 : 0) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title, "fr"));
}

/** Events covering a day (multi-day all-day events included). */
export function agendaOn(events: readonly AgendaEvent[], day: string): AgendaEvent[] {
  return events.filter((e) => e.day <= day && day <= e.lastDay);
}

/** The scheduled task to put in the data repository (GitHub Actions). */
export const AGENDA_WORKFLOW = `name: agenda

# Recopie l'agenda Outlook publié (lien .ics, secret OUTLOOK_ICS) dans agenda/outlook.ics,
# pour que le Carnet l'affiche. Toutes les 2 heures en journée, en semaine ; « Run workflow »
# pour une relève tout de suite.
on:
  schedule:
    - cron: "17 5-19/2 * * 1-5"
  workflow_dispatch:

permissions:
  contents: write

jobs:
  releve:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - name: Relever l'agenda
        env:
          ICS: \${{ secrets.OUTLOOK_ICS }}
        run: |
          test -n "$ICS" || { echo "::error::Secret OUTLOOK_ICS absent"; exit 1; }
          mkdir -p agenda
          curl -fsSL --max-time 60 "$ICS" -o /tmp/agenda.ics
          grep -q "BEGIN:VCALENDAR" /tmp/agenda.ics || { echo "::error::Ce lien ne renvoie pas un calendrier"; exit 1; }
          # Fins de ligne Unix, sans l'horodatage de chaque relève : un commit seulement si l'agenda a changé.
          sed -e 's/\\r$//' -e '/^DTSTAMP/d' /tmp/agenda.ics > agenda/outlook.ics
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add agenda/outlook.ics
          git diff --cached --quiet || { git commit -q -m "Agenda Outlook" && git push -q; }
`;
