import { useState } from "react";
import { dayOf, isDay, isoWeek, mediumDay, mondayOf, shiftDay, weekOf } from "../../core/dates";
import { itemsOnDay, isMilestone, type PlanningItem } from "../../core/planning";
import { categoryOf, planning } from "../../core/views";
import { useToday, useWs } from "../context";
import { Icon } from "../components/Icon";
import { ItemDialog } from "../components/ItemDialog";

const DAY_NAMES = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

/** The week, as an agenda: periods and milestones on top of each day, then appointments. */
export function WeekPage({ start, focus }: { start?: string; focus?: string }) {
  const ws = useWs();
  const today = useToday();
  const monday = mondayOf(start && isDay(start) ? start : today);
  const days = weekOf(monday);
  const { items, categories } = planning(ws);
  // « ?element=PH-0003 » (from the search) opens the item.
  const [open, setOpen] = useState<PlanningItem | { day: string } | null>(() => (focus ? (items.find((i) => i.id === focus) ?? null) : null));

  const color = (i: PlanningItem) => categoryOf(categories, i.categorie)?.couleur ?? "var(--accent)";

  return (
    <div className="page large">
      <header className="page-tete">
        <a className="icone" href={`#/semaine/${shiftDay(monday, -7)}`} aria-label="Semaine précédente">
          <Icon name="gauche" />
        </a>
        <div className="page-titre">
          <h1>Semaine {isoWeek(monday)}</h1>
          <p className="discret">
            {mediumDay(monday)} – {mediumDay(shiftDay(monday, 6))}
          </p>
        </div>
        <a className="icone" href={`#/semaine/${shiftDay(monday, 7)}`} aria-label="Semaine suivante">
          <Icon name="droite" />
        </a>
        {monday !== mondayOf(today) ? (
          <a className="bouton petit" href="#/semaine">
            Cette semaine
          </a>
        ) : null}
        <span className="espace" />
        <button className="bouton principal petit" onClick={() => setOpen({ day: days.includes(today) ? today : monday })}>
          + Ajouter
        </button>
      </header>

      <div className="semaine">
        {days.map((day, n) => {
          const list = itemsOnDay(items, day, categories);
          const allDay = list.filter((i) => !i.heureDebut);
          const timed = list.filter((i) => i.heureDebut);
          const weekend = n >= 5;
          return (
            <section key={day} className={`jour${day === today ? " aujourdhui" : ""}${weekend ? " weekend" : ""}${list.length === 0 ? " vide" : ""}`}>
              <header className="jour-tete">
                <a href={`#/jour/${day}`} title="Ouvrir la note du jour">
                  <span className="jour-nom">{DAY_NAMES[n]}</span> <span className="jour-num">{Number(day.slice(8))}</span>
                </a>
                <button className="icone petit discret" onClick={() => setOpen({ day })} aria-label={`Ajouter le ${mediumDay(day)}`}>
                  <Icon name="plus" size={16} />
                </button>
              </header>
              <div className="jour-corps">
                {allDay.map((i) => (
                  <button key={i.id} className={`puce${isMilestone(i) ? " jalon" : ""}`} style={{ ["--couleur" as string]: color(i) }} onClick={() => setOpen(i)} title={i.titre}>
                    {isMilestone(i) ? "◆ " : ""}
                    {i.titre}
                  </button>
                ))}
                {timed.map((i) => (
                  <button key={i.id} className="rdv" style={{ ["--couleur" as string]: color(i) }} onClick={() => setOpen(i)}>
                    <span className="rdv-heure">
                      {i.heureDebut}–{i.heureFin}
                    </span>
                    <span className="rdv-titre">{i.titre}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <p className="discret petit">
        Les rendez-vous Outlook ne sont pas encore affichés ici : en attendant, « Ajouter à Outlook » sur un élément l'envoie dans ton agenda.
      </p>

      {open ? <ItemDialog item={"id" in open ? open : undefined} day={"day" in open ? open.day : dayOf(new Date())} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
