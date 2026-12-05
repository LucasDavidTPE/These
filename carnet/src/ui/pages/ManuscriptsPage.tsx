import { manuscripts, parseState, statePath, totals } from "../../core/manuscripts";
import { libelleType } from "../../core/word/plan";
import { useWs } from "../context";

export function ManuscriptsPage() {
  const ws = useWs();
  const { docs } = manuscripts(ws);
  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Manuscrits</h1>
          <p className="discret">Thèse, articles, rapports : plan, avancement, versions, document fusionné</p>
        </div>
      </header>
      {docs.length === 0 ? <p className="discret">Aucun document : reprends les plans de l'ancienne appli (Réglages → Reprendre les données).</p> : null}
      <ul className="liste">
        {docs.map(({ projet, m }) => {
          const s = parseState(ws.read(statePath(projet)));
          const t = totals(m, s);
          return (
            <li key={projet}>
              <a className="liste-ligne" href={`#/manuscrits/${projet}`}>
                <span className="liste-titre">
                  {m.titre} <span className="badge">{libelleType(m.type)}</span>
                </span>
                <span className="discret petit">
                  {[
                    `${m.parties.length} partie${m.parties.length > 1 ? "s" : ""}`,
                    s ? `${t.mots.toLocaleString("fr-FR")} mots${t.objectif ? ` sur ${t.objectif.toLocaleString("fr-FR")}` : ""}` : "",
                    s && t.aRediger ? `${t.aRediger} « à rédiger »` : "",
                    s && t.commentaires ? `${t.commentaires} commentaire${t.commentaires > 1 ? "s" : ""}` : "",
                    s ? `analysé le ${s.date.slice(0, 10).split("-").reverse().join("/")}` : "pas encore analysé",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
