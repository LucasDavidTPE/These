import { Fragment, useState } from "react";
import { dayTitle } from "../../core/dates";
import { journalEntries } from "../../core/views";
import { useWs } from "../context";

const STEP = 60;
const monthOf = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

/** Every day noted, newest first, by month; the oldest shown on demand (three years make a long list). */
export function JournalPage() {
  const ws = useWs();
  const entries = journalEntries(ws);
  const [shown, setShown] = useState(STEP);
  const list = entries.slice(0, shown);
  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Journal</h1>
          <p className="discret">
            {entries.length} jour{entries.length > 1 ? "s" : ""} noté{entries.length > 1 ? "s" : ""}
          </p>
        </div>
      </header>
      {entries.length === 0 ? <p className="discret">Aucune note pour l'instant : la note du jour se crée dès que tu ajoutes une tâche ou une note.</p> : null}
      <ul className="liste">
        {list.map((e, i) => (
          <Fragment key={e.day}>
            {i === 0 || e.day.slice(0, 7) !== list[i - 1]!.day.slice(0, 7) ? (
              <li className="liste-mois" aria-hidden="true">
                {monthOf(e.day)}
              </li>
            ) : null}
            <li>
              <a className="liste-ligne" href={`#/jour/${e.day}`}>
                <span className="liste-titre">{dayTitle(e.day)}</span>
                <span className="discret petit">
                  {e.open ? `${e.open} à faire` : ""}
                  {e.open && e.done ? " · " : ""}
                  {e.done ? `${e.done} fait${e.done > 1 ? "es" : "e"}` : ""}
                </span>
                {e.excerpt ? <span className="liste-detail">{e.excerpt}</span> : null}
              </a>
            </li>
          </Fragment>
        ))}
      </ul>
      {entries.length > shown ? (
        <button className="bouton" onClick={() => setShown((n) => n + STEP * 2)}>
          Jours plus anciens ({entries.length - shown})
        </button>
      ) : null}
    </div>
  );
}
