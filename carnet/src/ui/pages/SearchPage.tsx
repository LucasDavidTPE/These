import { useState } from "react";
import { search } from "../../core/search";
import { excerpt } from "../../core/text";
import { searchEntries } from "../../core/views";
import { useWs } from "../context";
import { PdfTextSearch } from "../components/PdfTextSearch";

export function SearchPage({ initial = "" }: { initial?: string }) {
  const ws = useWs();
  const [q, setQ] = useState(initial);
  const [kind, setKind] = useState<string | null>(null);
  const all = q.trim() ? search(searchEntries(ws), q, 400) : [];
  const kinds = [...all.reduce((m, r) => m.set(r.kind, (m.get(r.kind) ?? 0) + 1), new Map<string, number>())];
  const results = (kind && kinds.some(([k]) => k === kind) ? all.filter((r) => r.kind === kind) : all).slice(0, 60);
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
      {kinds.length > 1 ? (
        <div className="axes" role="group" aria-label="Genre">
          <button className={kind === null ? "puce-filtre actif" : "puce-filtre"} aria-pressed={kind === null} onClick={() => setKind(null)}>
            Tout <span className="discret">{all.length}</span>
          </button>
          {kinds.map(([k, n]) => (
            <button key={k} className={kind === k ? "puce-filtre actif" : "puce-filtre"} aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>
              {k} <span className="discret">{n}</span>
            </button>
          ))}
        </div>
      ) : null}
      {q.trim() && results.length === 0 ? <p className="discret">Rien trouvé dans le carnet.</p> : null}
      <PdfTextSearch q={q} />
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
