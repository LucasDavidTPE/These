/**
 * Export to Outlook (or any calendar): an .ics file that the calendar opens and adds.
 * Times are "floating" (no time zone): the calendar reads them in its own local time, which is
 * what we want for a thesis in France, and what Outlook and iOS handle without a VTIMEZONE.
 */
import { shiftDay } from "./dates";

export interface CalendarEvent {
  uid: string;
  title: string;
  /** YYYY-MM-DD. */
  start: string;
  /** Last day, inclusive (YYYY-MM-DD); same as start for one day. */
  end: string;
  /** "HH:MM" or empty for all-day. */
  startTime?: string;
  endTime?: string;
  description?: string;
}

function escape(s: string): string {
  return s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
}

/** Lines of at most 75 octets, continuation lines starting with a space (RFC 5545 §3.1). */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  for (const ch of line) {
    const limit = parts.length ? 74 : 75;
    if (enc.encode(cur + ch).length > limit) {
      parts.push(cur);
      cur = ch;
    } else cur += ch;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const compactDay = (d: string) => d.replace(/-/g, "");
const compactTime = (t: string) => `${t.replace(":", "")}00`;

function utcStamp(now: Date): string {
  return now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export function toIcs(events: readonly CalendarEvent[], now: Date): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Carnet de these//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${utcStamp(now)}`);
    if (e.startTime && e.endTime) {
      lines.push(`DTSTART:${compactDay(e.start)}T${compactTime(e.startTime)}`, `DTEND:${compactDay(e.start)}T${compactTime(e.endTime)}`);
    } else {
      // All-day: DTEND is the day after the last day (exclusive).
      lines.push(`DTSTART;VALUE=DATE:${compactDay(e.start)}`, `DTEND;VALUE=DATE:${compactDay(shiftDay(e.end || e.start, 1))}`);
    }
    lines.push(`SUMMARY:${escape(e.title)}`);
    if (e.description?.trim()) lines.push(`DESCRIPTION:${escape(e.description.trim())}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export type OutlookAccount = "ecole" | "perso";

/**
 * Link that opens a new event in Outlook on the web, already filled in: one click on « Save »,
 * no file to download and import. « ecole » = Microsoft 365 (school account), « perso » =
 * outlook.com. Times are sent in UTC so Outlook shows them in the user's own time zone.
 */
export function outlookComposeLink(e: CalendarEvent, account: OutlookAccount = "ecole"): string {
  const host = account === "perso" ? "https://outlook.live.com" : "https://outlook.office.com";
  const allDay = !(e.startTime && e.endTime);
  const utc = (day: string, time: string) => {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number];
    const [h, min] = time.split(":").map(Number) as [number, number];
    return new Date(y, m - 1, d, h, min).toISOString().replace(/\.\d{3}Z$/, "Z");
  };
  const q = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: e.title,
    startdt: allDay ? e.start : utc(e.start, e.startTime!),
    enddt: allDay ? shiftDay(e.end || e.start, 1) : utc(e.start, e.endTime!),
    allday: allDay ? "true" : "false",
  });
  if (e.description?.trim()) q.set("body", e.description.trim());
  return `${host}/calendar/0/action/compose?${q.toString()}`;
}
