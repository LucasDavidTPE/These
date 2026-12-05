import { useState, type CSSProperties } from "react";
import { tagGraph } from "../../core/annotations/graph";
import type { LibraryNote } from "../../core/annotations/library";

/** The map of the tags (see `tagGraph`): a click on a tag shows its notes; hovering lights its neighbours. */
export function TagMap({ notes, onPick }: { notes: readonly LibraryNote[]; onPick(tag: string): void }) {
  const g = tagGraph(notes, 30);
  const [hover, setHover] = useState<string | null>(null);
  if (g.nodes.length < 2) return <p className="discret">Il faut au moins deux étiquettes sur ces notes pour en faire une carte : ajoute-en avec « Trier ».</p>;
  const at = new Map(g.nodes.map((n) => [n.tag, n]));
  const max = Math.max(...g.nodes.map((n) => n.count));
  const maxW = Math.max(...g.edges.map((e) => e.weight), 1);
  const near = new Set(hover ? g.edges.filter((e) => e.a === hover || e.b === hover).flatMap((e) => [e.a, e.b]) : []);
  return (
    <figure className="carte-etiquettes-cadre">
      <div className="carte-etiquettes-defile">
        <div className={`carte-etiquettes${hover ? " survol" : ""}`}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {g.edges.map((e) => {
              const a = at.get(e.a)!;
              const b = at.get(e.b)!;
              const lit = hover && (e.a === hover || e.b === hover);
              return (
                <line
                  key={`${e.a}-${e.b}`}
                  x1={a.x * 100}
                  y1={a.y * 100}
                  x2={b.x * 100}
                  y2={b.y * 100}
                  className={lit ? "allume" : ""}
                  style={{ "--w": String(0.15 + (0.85 * e.weight) / maxW) } as CSSProperties}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
          {g.nodes.map((n) => (
            <button
              key={n.tag}
              className={`noeud-etiquette${hover === n.tag ? " choisi" : near.has(n.tag) ? " voisin" : ""}`}
              style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%`, "--x": String((n.x - 0.06) / 0.88), "--t": String(0.5 + Math.sqrt(n.count / max)) } as CSSProperties}
              onMouseEnter={() => setHover(n.tag)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(n.tag)}
              onBlur={() => setHover(null)}
              onClick={() => onPick(n.tag)}
              aria-label={`#${n.tag} : ${n.count} note${n.count > 1 ? "s" : ""}, ${n.refs} référence${n.refs > 1 ? "s" : ""}`}
              title={`${n.count} note${n.count > 1 ? "s" : ""} · ${n.refs} référence${n.refs > 1 ? "s" : ""}`}
            >
              #{n.tag} <span className="discret">{n.count}</span>
            </button>
          ))}
        </div>
      </div>
      <figcaption className="discret petit">
        Une étiquette par bulle (taille : nombre de notes). Un trait relie deux étiquettes posées sur les mêmes notes, plus léger quand elles ne se croisent que dans la même référence. Une étiquette à
        l'écart est un thème lu isolément. Un clic montre ses notes.
      </figcaption>
    </figure>
  );
}
