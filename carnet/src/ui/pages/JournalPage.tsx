import { dayTitle } from "../../core/dates";
import { journalEntries } from "../../core/views";
import { useWs } from "../context";

export function JournalPage() {
  const ws = useWs();
  const entries = journalEntries(ws);
  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Journal</h1>
          <p className="discret">{entries.length} jour{entries.length > 1 ? "s" : ""} noté{entries.length > 1 ? "s" : ""}</p>
        </div>
      </header>
      {entries.length === 0 ? <p className="discret">Aucune note pour l'instant : la note du jour se crée dès que tu ajoutes une tâche ou une note.</p> : null}
      <ul className="liste">
        {entries.map((e) => (
          <li key={e.day}>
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
        ))}
      </ul>
    </div>
  );
}
