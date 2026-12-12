import { useState } from "react";
import { bibliographies, inWordFile, manualJson, manualPath, setCited, type ManuscriptBibliography } from "../../core/manuscriptBiblio";
import { useWs } from "../context";
import { Dialog } from "./Dialog";

/** « Citée dans : Thèse, Article TSRST 2026 » on a reference, and « Citée dans… » to mark it by hand. */
export function CitedInManuscripts({ id }: { id: string }) {
  const ws = useWs();
  const all = bibliographies(ws);
  const [open, setOpen] = useState(false);
  if (!all.length) return null;
  const citing = all.filter((b) => b.biblio.refs.some((r) => r.id === id));
  const toggle = (b: ManuscriptBibliography, on: boolean) => ws.write(manualPath(b.projet), manualJson(setCited(b.biblio.manual, id, on, inWordFile(b.biblio, id))));
  return (
    <>
      <p className="citee-dans petit">
        <span className="citee-dans-titre">Citée dans :</span>
        {citing.length ? (
          citing.map((b) => (
            <a key={b.projet} className="puce-manuscrit" href={`#/manuscrits/${b.projet}`}>
              {b.titre}
            </a>
          ))
        ) : (
          <span className="discret">aucun de tes manuscrits</span>
        )}
        <button className="lien-texte" onClick={() => setOpen(true)} title="Marquer à la main un manuscrit qui la cite (sans Zotero), ou l'en retirer">
          Citée dans…
        </button>
      </p>
      {open ? (
        <Dialog title="Citée dans…" onClose={() => setOpen(false)}>
          <p className="petit discret">Les citations Zotero du fichier Word sont trouvées seules. Coche un manuscrit qui la cite autrement (à la main, LaTeX…), décoche pour l'en retirer.</p>
          <ul className="citee-choix">
            {all.map((b) => {
              const auto = b.biblio.refs.some((r) => r.id === id && r.auto);
              const removed = b.biblio.removed.includes(id);
              const manual = b.biblio.refs.some((r) => r.id === id && !r.auto);
              const n = b.biblio.refs.find((r) => r.id === id)?.n ?? 0;
              return (
                <li key={b.projet}>
                  <label>
                    <input type="checkbox" checked={auto || manual} onChange={(e) => void toggle(b, e.target.checked)} />
                    <span>
                      {b.titre}
                      <span className="discret petit">
                        {auto ? ` — dans le fichier Word${n > 1 ? `, citée ${n} fois` : ""}` : removed ? " — dans le fichier Word, retirée à la main" : manual ? " — ajoutée à la main" : ""}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </Dialog>
      ) : null}
    </>
  );
}
