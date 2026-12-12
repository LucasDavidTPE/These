import { captures, issueCount } from "../../core/views";
import { useWs } from "../context";
import { Icon } from "../components/Icon";
import { SyncBadge } from "../components/SyncBadge";
import type { Tone } from "../App";

/** On the phone: the pages that do not fit in the bottom bar. */
export function MorePage() {
  const ws = useWs();
  // Grouped as in the PC menu: time, reading and writing, steering.
  const groups: [string, [string, string, string, Tone, number?][]][] = [
    [
      "Le temps",
      [
        ["#/echeances", "echeances", "Échéances", "temps"],
        ["#/frise", "frise", "Frise de la thèse", "temps"],
        ["#/journal", "journal", "Journal", "temps"],
        ["#/bilan", "tache", "Bilan de la semaine", "temps"],
        ["#/concentration", "minuteur", "Concentration", "temps"],
        ["#/soir", "lune", "Fermer la journée", "temps"],
      ],
    ],
    [
      "Le travail",
      [
        ["#/questions", "boussole", "Questions de recherche", "pilotage"],
        ["#/etat-de-l-art", "note", "État de l'art", "lecture"],
        ["#/manuscrits", "manuscrit", "Manuscrits", "ecriture"],
        ["#/lexique", "sigma", "Lexique et notations", "ecriture"],
        ["#/campagnes", "essai", "Campagnes", "essais"],
        ["#/python", "code", "Python", "essais"],
      ],
    ],
    [
      "Le suivi",
      [
        ["#/boite", "boite", "Boîte", "pilotage", captures(ws).length],
        ["#/tableau", "tableau", "Tableau de bord", "pilotage"],
        ["#/rapport", "note", "Rapport d'avancement", "pilotage"],
        ["#/annee", "tableau", "Ta thèse cette année", "pilotage"],
        ["#/recherche", "recherche", "Recherche", "pilotage"],
        ["#/a-regler", "alerte", "À régler", "pilotage", issueCount(ws)],
        ["#/reglages", "reglages", "Réglages", "pilotage"],
      ],
    ],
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
      {groups.map(([title, links]) => (
        <section key={title} className="plus-groupe">
          <h2 className="plus-titre">{title}</h2>
          <ul className="liste carte plus-liste">
            {links.map(([href, icon, label, tone, n]) => (
              <li key={href}>
                <a className="liste-ligne horizontale" href={href}>
                  <span className="tuile-icone" data-ton={tone}>
                    <Icon name={icon} size={18} />
                  </span>
                  <span className="liste-titre">{label}</span>
                  {n ? <span className="compteur">{n}</span> : null}
                  <Icon name="droite" size={16} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
