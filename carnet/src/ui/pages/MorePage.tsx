import { conflicts, planning } from "../../core/views";
import { useWs } from "../context";
import { Icon } from "../components/Icon";
import { SyncBadge } from "../components/SyncBadge";

/** On the phone: the pages that do not fit in the bottom bar. */
export function MorePage() {
  const ws = useWs();
  const issues = conflicts(ws).length + planning(ws).problems.length;
  const links: [string, string, string, number?][] = [
    ["#/journal", "journal", "Journal"],
    ["#/echeances", "echeances", "Échéances"],
    ["#/recherche", "recherche", "Recherche"],
    ["#/a-regler", "alerte", "À régler", issues],
    ["#/reglages", "reglages", "Réglages"],
  ];
  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Plus</h1>
        </div>
        <span className="espace" />
        <SyncBadge />
      </header>
      <ul className="liste">
        {links.map(([href, icon, label, n]) => (
          <li key={href}>
            <a className="liste-ligne horizontale" href={href}>
              <Icon name={icon} /> <span className="liste-titre">{label}</span>
              {n ? <span className="compteur">{n}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
