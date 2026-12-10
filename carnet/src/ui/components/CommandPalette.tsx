import { useMemo, useState } from "react";
import { paletteResults } from "../../core/palette";
import { searchEntries } from "../../core/views";
import { go } from "../router";
import { useToday, useWs } from "../context";
import { Icon } from "./Icon";

/** Ctrl+K: type, arrows, Enter. Esc or a click outside closes. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const ws = useWs();
  const today = useToday();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const entries = searchEntries(ws);
  const results = useMemo(() => paletteResults(entries, q, today), [entries, q, today]);
  const open = (i: number) => {
    const r = results[i];
    if (!r) return;
    onClose();
    go(r.href);
  };
  return (
    <div className="voile palette-voile" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="Aller à">
        <div className="palette-champ">
          <Icon name="recherche" size={18} />
          <input
            autoFocus
            value={q}
            placeholder="Aller à… une page, une référence, une campagne, une date (12/03)"
            aria-label="Aller à"
            aria-controls="palette-liste"
            aria-activedescendant={results[sel] ? `palette-${sel}` : undefined}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(results.length - 1, s + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(0, s - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                open(sel);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
          />
          <kbd>Échap</kbd>
        </div>
        <ul className="palette-liste" id="palette-liste" role="listbox">
          {results.map((r, i) => (
            <li
              key={r.id}
              id={`palette-${i}`}
              role="option"
              aria-selected={i === sel}
              className={i === sel ? "actif" : undefined}
              onMouseEnter={() => setSel(i)}
              onMouseDown={(e) => (e.preventDefault(), open(i))}
            >
              <span className="palette-titre">{r.title}</span>
              {r.detail ? <span className="palette-detail">{r.detail}</span> : null}
              <span className="palette-genre">{r.kind}</span>
            </li>
          ))}
          {q.trim() && !results.length ? <li className="palette-vide">Rien trouvé.</li> : null}
        </ul>
      </div>
    </div>
  );
}
