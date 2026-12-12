import { useState } from "react";
import { isDay, mediumDay, mondayOf, shiftDay } from "../../core/dates";
import { isEmpty, reviewMarkdown, reviewPath, weekReview } from "../../core/review";
import { useToday, useWs } from "../context";
import { Icon } from "../components/Icon";
import { Markdown } from "../components/Markdown";
import { DeleteButton } from "../components/Deletion";

/** The week in review: what was done, ready to send to the supervisor or keep in the carnet. */
export function ReviewPage({ start }: { start?: string }) {
  const ws = useWs();
  const today = useToday();
  const monday = mondayOf(start && isDay(start) ? start : today);
  const r = weekReview(ws, monday);
  const md = reviewMarkdown(r);
  const path = reviewPath(monday);
  const kept = ws.read(path);
  const [copied, setCopied] = useState(false);
  const subject = `Point de la semaine ${r.week}`;
  const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(md.split("\n").slice(2).join("\n"))}`;

  return (
    <div className="page">
      <header className="page-tete">
        <a className="icone" href={`#/bilan/${shiftDay(monday, -7)}`} aria-label="Semaine précédente">
          <Icon name="gauche" />
        </a>
        <div className="page-titre">
          <h1>Bilan de la semaine {r.week}</h1>
          <p className="discret">
            {mediumDay(monday)} – {mediumDay(r.sunday)}
          </p>
        </div>
        <a className="icone" href={`#/bilan/${shiftDay(monday, 7)}`} aria-label="Semaine suivante">
          <Icon name="droite" />
        </a>
      </header>

      <section className="carte">
        <div className="actions gauche">
          <button
            className="bouton principal"
            onClick={() =>
              void navigator.clipboard.writeText(md).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
          >
            {copied ? "Copié ✓" : "Copier le texte"}
          </button>
          <a className="bouton" href={mailto}>
            Écrire un mail
          </a>
          <button className="bouton" onClick={() => window.print()}>
            Imprimer
          </button>
          <button className="bouton" onClick={() => void ws.write(path, md)} disabled={kept === md}>
            {kept === null ? "Garder dans le carnet" : kept === md ? "Gardé ✓" : "Mettre à jour la copie gardée"}
          </button>
        </div>
        <p className="discret petit sans-impression">
          Calculé depuis ton journal, tes lectures, tes campagnes et tes manuscrits. Le texte se colle tel quel dans un mail à ton directeur ; « Garder » le range dans <code>{path}</code>.
        </p>
      </section>

      {isEmpty(r) ? <p className="discret">Rien de noté cette semaine pour l'instant : coche tes tâches, passe tes lectures en « Lu », écris dans le carnet de bord.</p> : null}
      <section className="carte bilan">
        <Markdown text={md.split("\n").slice(2).join("\n")} />
      </section>
      {kept !== null ? <DeleteButton bottom small target={{ kind: "bilan", key: path }} label="Supprimer la copie gardée…" reopen={`#/bilan/${monday}`} /> : null}
    </div>
  );
}
