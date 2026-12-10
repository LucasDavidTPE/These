import { useLayoutEffect, useMemo, useRef } from "react";
import { activityByDay, calendarWeeks, levels, summarize, type ActivityKind, type DayActivity } from "../../core/activity";
import { mediumDay } from "../../core/dates";
import { go } from "../router";
import { useToday, useWs } from "../context";

const CELL = 11;
const STEP = 13;
const LEFT = 26;
const TOP = 16;
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const NAMES: Record<ActivityKind, [string, string]> = {
  tâche: ["tâche faite", "tâches faites"],
  note: ["note du journal", "notes du journal"],
  lecture: ["lecture finie", "lectures finies"],
  paragraphe: ["paragraphe d'état de l'art", "paragraphes d'état de l'art"],
  essai: ["note d'essai", "notes d'essai"],
  figure: ["figure", "figures"],
  version: ["version de manuscrit", "versions de manuscrit"],
};

function describe(day: string, a: DayActivity | undefined): string {
  if (!a?.count) return `${mediumDay(day)} : rien de noté`;
  const parts = (Object.entries(a.byKind) as [ActivityKind, number][]).map(([k, n]) => `${n} ${NAMES[k][n > 1 ? 1 : 0]}`);
  return `${mediumDay(day)} : ${parts.join(", ")}`;
}

/** A year of work, day by day (darker = more done); a click opens the day. */
export function ActivityCalendar() {
  const ws = useWs();
  const today = useToday();
  const activity = activityByDay(ws);
  const weeks = useMemo(() => calendarWeeks(today), [today]);
  const level = levels(weeks.flat().map((d) => activity.get(d)?.count ?? 0));
  const s = summarize(activity, today);
  const box = useRef<HTMLDivElement>(null);
  // On a narrow screen, show the recent weeks first.
  useLayoutEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth;
  }, []);
  const width = LEFT + weeks.length * STEP;
  const height = TOP + 7 * STEP;

  return (
    <div className="activite">
      <div className="activite-defile" ref={box} tabIndex={0} role="region" aria-label="Calendrier d'activité : défiler dans l'année">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ minWidth: width, maxWidth: width * 1.6 }}
          role="img"
          aria-label={`Activité de l'année : ${s.activeDays30} jours actifs sur les 30 derniers, ${s.total} choses faites en tout`}
        >
          {weeks.map((w, i) => {
            // A label on the week of the 1st of each month; January shows the year.
            const first = w.find((d) => d.endsWith("-01"));
            if (!first || first > today) return null;
            const m = Number(first.slice(5, 7));
            return (
              <text key={`m${i}`} x={LEFT + i * STEP} y={10}>
                {m === 1 ? first.slice(0, 4) : MONTHS[m - 1]}
              </text>
            );
          })}
          {["lun.", "mer.", "ven."].map((d, k) => (
            <text key={d} x={0} y={TOP + k * 2 * STEP + 9}>
              {d}
            </text>
          ))}
          {weeks.map((w, i) =>
            w.map((day, j) => {
              if (day > today) return null;
              const a = activity.get(day);
              return (
                <rect key={day} className={`case-jour n${level(a?.count ?? 0)}`} x={LEFT + i * STEP} y={TOP + j * STEP} width={CELL} height={CELL} rx={2} onClick={() => go(`#/jour/${day}`)}>
                  <title>{describe(day, a)}</title>
                </rect>
              );
            }),
          )}
        </svg>
      </div>
      <div className="activite-pied">
        <span>
          <strong>{s.activeDays30}</strong> jours actifs sur les 30 derniers · série : <strong>{s.streak}</strong> jour{s.streak > 1 ? "s" : ""} ouvré{s.streak > 1 ? "s" : ""} d'affilée
        </span>
        <span className="activite-legende" aria-hidden="true">
          moins
          <svg width={5 * STEP} height={CELL}>
            {[0, 1, 2, 3, 4].map((n) => (
              <rect key={n} className={`n${n}`} x={n * STEP} y={0} width={CELL} height={CELL} rx={2} />
            ))}
          </svg>
          plus
        </span>
      </div>
    </div>
  );
}
