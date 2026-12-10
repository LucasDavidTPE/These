import { describe, expect, it } from "vitest";
import { AGENDA_WORKFLOW, agendaBetween, agendaOn } from "./agenda";

// Shaped like a calendar published by Outlook on the web (abridged).
const ICS = [
  "BEGIN:VCALENDAR",
  "METHOD:PUBLISH",
  "PRODID:Microsoft Exchange Server 2010",
  "VERSION:2.0",
  "BEGIN:VTIMEZONE",
  "TZID:Romance Standard Time",
  "BEGIN:STANDARD",
  "DTSTART:16010101T030000",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10",
  "END:STANDARD",
  "END:VTIMEZONE",
  // Weekly lab meeting, Mondays and Wednesdays, one Wednesday cancelled, one Monday moved.
  "BEGIN:VEVENT",
  "UID:labo-1",
  "SUMMARY;LANGUAGE=fr-FR:Réunion d'équipe\\, salle B12",
  "DTSTART;TZID=Romance Standard Time:20261102T093000",
  "DTEND;TZID=Romance Standard Time:20261102T103000",
  "RRULE:FREQ=WEEKLY;UNTIL=20261231T083000Z;INTERVAL=1;BYDAY=MO,WE;WKST=MO",
  "EXDATE;TZID=Romance Standard Time:20261125T093000",
  "LOCATION:Salle B12",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:labo-1",
  "RECURRENCE-ID;TZID=Romance Standard Time:20261130T093000",
  "SUMMARY:Réunion d'équipe (décalée)",
  "DTSTART;TZID=Romance Standard Time:20261130T140000",
  "DTEND;TZID=Romance Standard Time:20261130T150000",
  "END:VEVENT",
  // Conference, three days, all day (DTEND exclusive).
  "BEGIN:VEVENT",
  "UID:congres",
  "SUMMARY:Congrès ISAP — très long titre qui est replié sur plusieurs lignes dans le fic",
  " hier publié",
  "DTSTART;VALUE=DATE:20261201",
  "DTEND;VALUE=DATE:20261204",
  "END:VEVENT",
  // An event written in UTC.
  "BEGIN:VEVENT",
  "UID:visio",
  "SUMMARY:Visio STAC",
  "DTSTART:20261127T130000Z",
  "DTEND:20261127T140000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:annule",
  "SUMMARY:Annulé",
  "STATUS:CANCELLED",
  "DTSTART;TZID=Romance Standard Time:20261127T080000",
  "DTEND;TZID=Romance Standard Time:20261127T090000",
  "END:VEVENT",
  // Monthly progress meeting, every 2 months, 3 times.
  "BEGIN:VEVENT",
  "UID:comite",
  "SUMMARY:Point d'avancement",
  "DTSTART;TZID=Romance Standard Time:20261015T100000",
  "DTEND;TZID=Romance Standard Time:20261015T110000",
  "RRULE:FREQ=MONTHLY;INTERVAL=2;COUNT=3",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("agenda (Outlook)", () => {
  it("expands weekly meetings, skips cancelled ones, applies moved occurrences", () => {
    const e = agendaBetween(ICS, "2026-11-23", "2026-11-30").filter((x) => x.uid === "labo-1");
    expect(e.map((x) => [x.day, x.start, x.end, x.title])).toEqual([
      ["2026-11-23", "09:30", "10:30", "Réunion d'équipe, salle B12"],
      ["2026-11-30", "14:00", "15:00", "Réunion d'équipe (décalée)"],
    ]);
    expect(e[0]!.location).toBe("Salle B12");
  });

  it("stops at UNTIL and counts COUNT", () => {
    const dec = agendaBetween(ICS, "2026-12-28", "2027-01-10")
      .filter((x) => x.uid === "labo-1")
      .map((x) => x.day);
    expect(dec).toEqual(["2026-12-28", "2026-12-30"]);
    const comite = agendaBetween(ICS, "2026-01-01", "2027-12-31")
      .filter((x) => x.uid === "comite")
      .map((x) => x.day);
    expect(comite).toEqual(["2026-10-15", "2026-12-15", "2027-02-15"]);
  });

  it("reads all-day multi-day events, folded lines, UTC times; drops cancelled events", () => {
    const e = agendaBetween(ICS, "2026-11-27", "2026-12-02");
    const congres = e.find((x) => x.uid === "congres")!;
    expect(congres).toMatchObject({ day: "2026-12-01", lastDay: "2026-12-03", start: "" });
    expect(congres.title).toBe("Congrès ISAP — très long titre qui est replié sur plusieurs lignes dans le fichier publié");
    const visio = e.find((x) => x.uid === "visio")!;
    const local = new Date(Date.UTC(2026, 10, 27, 13, 0));
    expect(visio.start).toBe(`${String(local.getHours()).padStart(2, "0")}:00`);
    expect(e.some((x) => x.uid === "annule")).toBe(false);
    expect(agendaOn(e, "2026-12-02").map((x) => x.uid)).toEqual(["congres", "labo-1"]); // a Wednesday: the weekly meeting too
  });

  it("gives a workflow that keeps the repository light", () => {
    expect(AGENDA_WORKFLOW).toContain("secrets.OUTLOOK_ICS");
    expect(AGENDA_WORKFLOW).toContain("sed -e 's/\\r$//' -e '/^DTSTAMP/d'");
    expect(AGENDA_WORKFLOW).toContain("git diff --cached --quiet ||");
  });
});
