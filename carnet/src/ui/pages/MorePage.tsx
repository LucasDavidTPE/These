import { captures, issueCount } from "../../core/views";
import { useWs } from "../context";
import { Icon } from "../components/Icon";
import { SyncBadge } from "../components/SyncBadge";

/** On the phone: the pages that do not fit in the bottom bar. */
export function MorePage() {
  const ws = useWs();
  const links: [string, string, string, number?][] = [
    ["#/boite", "boite", "Boîte", captures(ws).length],
    ["#/echeances", "echeances", "Échéances"],
    ["#/frise", "frise", "Frise de la thèse"],
    ["#/journal", "journal", "Journal"],
    ["#/bilan", "tache", "Bilan de la semaine"],
    ["#/etat-de-l-art", "note", "État de l'art"],
    ["#/manuscrits", "manuscrit", "Manuscrits"],
    ["#/campagnes", "essai", "Campagnes"],
    ["#/tableau", "tableau", "Tableau de bord"],
    ["#/rapport", "note", "Rapport d'avancement"],
    ["#/concentration", "minuteur", "Concentration"],
    ["#/recherche", "recherche", "Recherche"],
    ["#/a-regler", "alerte", "À régler", issueCount(ws)],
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
