import { useState } from "react";
import { search } from "../../core/search";
import { excerpt } from "../../core/text";
import { searchEntries } from "../../core/views";
import { useWs } from "../context";

export function SearchPage({ initial = "" }: { initial?: string }) {
  const ws = useWs();
  const [q, setQ] = useState(initial);
  const results = q.trim() ? search(searchEntries(ws), q) : [];
  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Recherche</h1>
        </div>
      </header>
      <input
        className="recherche"
        type="search"
        autoFocus
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          history.replaceState(null, "", `#/recherche?q=${encodeURIComponent(e.target.value)}`);
        }}
        placeholder="Journal, planning, captures… (accents et majuscules ignorés)"
        aria-label="Rechercher"
      />
      {q.trim() && results.length === 0 ? <p className="discret">Rien trouvé.</p> : null}
      <ul className="liste">
        {results.map((r) => (
          <li key={r.id}>
            <a className="liste-ligne" href={r.href}>
              <span className="liste-titre">
                <span className="genre">{r.kind}</span> {r.title}
              </span>
              {r.detail ? <span className="discret petit">{r.detail}</span> : null}
              {r.words ? <span className="liste-detail">{excerpt(r.words, q)}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
