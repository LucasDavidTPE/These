import { useState } from "react";
import { relativeDay, shortDay } from "../../core/dates";
import { deadlines, type PlanningItem } from "../../core/planning";
import { categoryOf, itemWhen, planning } from "../../core/views";
import { useToday, useWs } from "../context";
import { ItemDialog } from "../components/ItemDialog";

/** What is coming (milestones, ends of periods), and the whole planning as a list. */
export function DeadlinesPage() {
  const ws = useWs();
  const today = useToday();
  const { items, categories } = planning(ws);
  const coming = deadlines(items, today, 365);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<PlanningItem | null>(null);
  const sorted = [...items].sort((a, b) => a.debut.localeCompare(b.debut) || a.titre.localeCompare(b.titre, "fr"));

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Échéances</h1>
          <p className="discret">Les douze prochains mois</p>
        </div>
      </header>
      {coming.length === 0 ? <p className="discret">Aucune échéance à venir. Ajoute-en une depuis la Semaine (type « Échéance »).</p> : null}
      <ul className="liste">
        {coming.map((d) => (
          <li key={d.item.id + d.kind}>
            <button className="liste-ligne" onClick={() => setOpen(d.item)} style={{ ["--couleur" as string]: categoryOf(categories, d.item.categorie)?.couleur ?? "var(--accent)" }}>
              <span className="liste-titre">
                <span className="pastille" aria-hidden /> {d.kind === "fin" ? "Fin : " : "◆ "}
                {d.item.titre}
              </span>
              <span className="discret petit">
                {shortDay(d.day)} · {relativeDay(d.day, today)}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <label className="case">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Voir tout le planning ({items.length} éléments)
      </label>
      {all ? (
        <ul className="liste">
          {sorted.map((i) => (
            <li key={i.id} className={i.actif ? undefined : "inactif"}>
              <button className="liste-ligne" onClick={() => setOpen(i)} style={{ ["--couleur" as string]: categoryOf(categories, i.categorie)?.couleur ?? "var(--accent)" }}>
                <span className="liste-titre">
                  <span className="pastille" aria-hidden /> {i.titre}
                </span>
                <span className="discret petit">
                  {itemWhen(i)}
                  {i.actif ? "" : " · masqué"}
                  {i.fin && i.fin !== i.debut && i.avancement ? ` · ${i.avancement} %` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {open ? <ItemDialog item={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
