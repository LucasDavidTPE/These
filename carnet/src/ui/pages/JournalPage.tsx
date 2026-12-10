import { useState } from "react";
import { mediumDay } from "../../core/dates";
import { plural } from "../../core/text";
import { minutesText } from "../../core/focus";
import { filterJournal, journalEntries, journalMonths, type JournalFilter } from "../../core/views";
import { useToday, useWs } from "../context";

const STEP = 60;
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", timeZone: "UTC" });
const FILTERS: { id: JournalFilter; label: string }[] = [
  { id: "tous", label: "Tous" },
  { id: "notes", label: "Avec notes" },
  { id: "ouvertes", label: "Tâches ouvertes" },
];

/** Every day noted, newest first, one compact line per day and grouped by month; filtered on demand. */
export function JournalPage() {
  const ws = useWs();
  const today = useToday();
  const entries = journalEntries(ws);
  const [filter, setFilter] = useState<JournalFilter>("tous");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(STEP);
  const found = filterJournal(entries, filter, query);
  const months = journalMonths(found.slice(0, shown));
  const allMonths = journalMonths(found);
  const first = entries[entries.length - 1];

  const jump = (month: string) => {
    const at = found.findIndex((e) => e.day.startsWith(month));
    if (at < 0) return;
    // The month and the one after it are shown, then scrolled to.
    setShown((n) => Math.max(n, at + STEP));
    requestAnimationFrame(() => document.getElementById(`mois-${month}`)?.scrollIntoView({ block: "start" }));
  };

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Journal</h1>
          <p className="discret">
            {plural(entries.length, "jour noté", "jours notés")}
            {first ? ` depuis le ${mediumDay(first.day)}` : ""}
          </p>
        </div>
        <span className="espace" />
        <a className="bouton petit" href="#/jour">
          Note du jour
        </a>
      </header>

      {entries.length === 0 ? (
        <p className="discret">Aucune note pour l'instant : la note du jour se crée dès que tu ajoutes une tâche ou une note.</p>
      ) : (
        <div className="ligne-outils journal-outils">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(STEP);
            }}
            placeholder="Filtrer : un mot, un essai, un nom…"
            aria-label="Filtrer le journal"
          />
          <div className="segments" role="group" aria-label="Jours à montrer">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                className={filter === f.id ? "actif" : ""}
                aria-pressed={filter === f.id}
                onClick={() => {
                  setFilter(f.id);
                  setShown(STEP);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
          {allMonths.length > 2 ? (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) jump(e.target.value);
              }}
              aria-label="Aller au mois"
            >
              <option value="">Aller au mois…</option>
              {allMonths.map((m) => (
                <option key={m.month} value={m.month}>
                  {monthName(m.month)} ({m.entries.length})
                </option>
              ))}
            </select>
          ) : null}
        </div>
      )}

      {entries.length > 0 && found.length === 0 ? <p className="discret">Aucun jour ne correspond.</p> : null}
      {query || filter !== "tous" ? (
        found.length ? (
          <p className="discret petit journal-compte">
            {plural(found.length, "jour")} sur {entries.length}
          </p>
        ) : null
      ) : null}

      {months.map((m) => (
        <section key={m.month} className="journal-mois" id={`mois-${m.month}`}>
          <h2>
            {monthName(m.month)} <span className="discret">· {plural(m.entries.length, "jour")}</span>
          </h2>
          <ul className="journal-liste">
            {m.entries.map((e) => (
              <li key={e.day}>
                <a className={`journal-ligne${e.day === today ? " aujourdhui" : ""}`} href={`#/jour/${e.day}`}>
                  <span className="journal-date">
                    <span className="journal-num">{Number(e.day.slice(8)) === 1 ? "1er" : Number(e.day.slice(8))}</span>
                    <span className="journal-sem">{weekday(e.day)}</span>
                  </span>
                  <span className={`journal-texte${e.excerpt ? "" : " discret"}`}>{e.excerpt || (e.doneTasks.length ? `✓ ${e.doneTasks.join(" · ✓ ")}` : e.open ? "Rien de coché" : "Note vide")}</span>
                  {e.open + e.done + e.focus ? (
                    <span className="journal-taches">
                      {e.focus ? <span title="Temps de concentration">⏱ {minutesText(e.focus)}</span> : null}
                      {e.done ? <span>{plural(e.done, "faite")}</span> : null}
                      {e.open ? <span className={e.day < today ? "en-attente" : ""}>{e.open} à faire</span> : null}
                    </span>
                  ) : null}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {found.length > shown ? (
        <button className="bouton" onClick={() => setShown((n) => n + STEP * 2)}>
          Jours plus anciens ({found.length - shown})
        </button>
      ) : null}
    </div>
  );
}
