import { useState } from "react";
import { newsSince } from "../../core/news";
import { markSeen, seenVersion } from "../../platform/news";

/** After an update: what is new since the last version seen on this device, until « Vu ». */
export function WhatsNew() {
  const [items, setItems] = useState(() => {
    const seen = seenVersion();
    // First use: nothing to announce, remember this version.
    if (seen === null) markSeen(__APP_VERSION__);
    return newsSince(seen, __APP_VERSION__);
  });
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const done = () => {
    markSeen(__APP_VERSION__);
    setItems([]);
  };
  return (
    <section className="carte nouveautes" aria-label="Quoi de neuf">
      <div className="carte-tete">
        <h2>Quoi de neuf dans le Carnet</h2>
        <button className="bouton petit" onClick={done}>
          Vu
        </button>
      </div>
      <ul>
        {(all ? items : items.slice(0, 5)).map((n) => (
          <li key={n.version}>
            <strong>{n.title}</strong> — {n.detail}{" "}
            {n.href ? (
              <a href={n.href} className="petit">
                Essayer
              </a>
            ) : null}
          </li>
        ))}
      </ul>
      {!all && items.length > 5 ? (
        <button className="lien-texte petit" onClick={() => setAll(true)}>
          Voir les {items.length - 5} autres
        </button>
      ) : null}
    </section>
  );
}
