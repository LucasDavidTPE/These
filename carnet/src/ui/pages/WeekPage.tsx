import { useMemo, useState } from "react";
import { dayOf, daysBetween, isDay, isoWeek, mediumDay, mondayOf, shiftDay, weekOf } from "../../core/dates";
import { deplacer } from "../../core/gantt";
import { AGENDA_PATH, agendaBetween, agendaOn } from "../../core/agenda";
import { itemJson, itemPath, itemsOnDay, isMilestone, type PlanningItem } from "../../core/planning";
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
  const ics = ws.read(AGENDA_PATH);
  const outlook = useMemo(() => (ics ? agendaBetween(ics, monday, shiftDay(monday, 6)) : []), [ics, monday]);
  // « ?element=PH-0003 » (from the search) opens the item.
  const [open, setOpen] = useState<PlanningItem | { day: string } | null>(() => (focus ? (items.find((i) => i.id === focus) ?? null) : null));
  const [target, setTarget] = useState<string | null>(null);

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
        <button
          className="bouton petit"
          onClick={() => {
            document.body.classList.add("imprimer-semaine");
            window.addEventListener("afterprint", () => document.body.classList.remove("imprimer-semaine"), { once: true });
            window.print();
          }}
          title="La semaine sur une page A4 paysage, pour l'afficher ou la compléter à la main"
        >
          Imprimer
        </button>
        <a className="bouton petit" href={`#/bilan/${monday}`}>
          Bilan
        </a>
        <button className="bouton principal petit" onClick={() => setOpen({ day: days.includes(today) ? today : monday })}>
          + Ajouter
        </button>
      </header>

      <div className="semaine">
        {days.map((day, n) => {
          // On the PC: drag an item onto another day to move it (a period keeps its length).
          const drag = (i: PlanningItem) => ({
            draggable: true,
            onDragStart: (e: React.DragEvent) => {
              e.dataTransfer.setData("text/plain", JSON.stringify({ id: i.id, from: day }));
              e.dataTransfer.effectAllowed = "move";
            },
          });
          const drop = {
            onDragOver: (e: React.DragEvent) => {
              e.preventDefault();
              setTarget(day);
            },
            onDragLeave: () => setTarget((t) => (t === day ? null : t)),
            onDrop: (e: React.DragEvent) => {
              e.preventDefault();
              setTarget(null);
              try {
                const { id, from } = JSON.parse(e.dataTransfer.getData("text/plain")) as { id: string; from: string };
                const it = items.find((x) => x.id === id);
                const n = daysBetween(from, day);
                if (it && n) void ws.write(itemPath(id), itemJson(deplacer(it, n, n)));
              } catch {
                // not one of ours
              }
            },
          };
          const list = itemsOnDay(items, day, categories);
          const allDay = list.filter((i) => !i.heureDebut);
          const timed = list.filter((i) => i.heureDebut);
          const ol = agendaOn(outlook, day);
          const weekend = n >= 5;
          return (
            <section
              key={day}
              className={`jour${day === today ? " aujourdhui" : ""}${weekend ? " weekend" : ""}${list.length + ol.length === 0 ? " vide" : ""}${target === day ? " cible" : ""}`}
              {...drop}
            >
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
                  <button key={i.id} className={`puce${isMilestone(i) ? " jalon" : ""}`} style={{ ["--couleur" as string]: color(i) }} onClick={() => setOpen(i)} title={i.titre} {...drag(i)}>
                    {isMilestone(i) ? "◆ " : ""}
                    {i.titre}
                  </button>
                ))}
                {ol
                  .filter((e) => !e.start)
                  .map((e) => (
                    <div key={`${e.uid}-o`} className="puce outlook" title={`Outlook : ${e.title}`}>
                      {e.title}
                    </div>
                  ))}
                {[
                  ...timed.map((i) => ({
                    k: i.heureDebut,
                    el: (
                      <button key={i.id} className="rdv" style={{ ["--couleur" as string]: color(i) }} onClick={() => setOpen(i)} {...drag(i)}>
                        <span className="rdv-heure">
                          {i.heureDebut}–{i.heureFin}
                        </span>
                        <span className="rdv-titre">{i.titre}</span>
                      </button>
                    ),
                  })),
                  ...ol
                    .filter((e) => e.start)
                    .map((e) => ({
                      k: e.start,
                      el: (
                        <div key={`${e.uid}-${e.start}`} className="rdv outlook" title={e.location ? `Outlook : ${e.title} — ${e.location}` : `Outlook : ${e.title}`}>
                          <span className="rdv-heure">
                            {e.start}–{e.end} · Outlook
                          </span>
                          <span className="rdv-titre">{e.title}</span>
                        </div>
                      ),
                    })),
                ]
                  .sort((a, b) => a.k.localeCompare(b.k))
                  .map((x) => x.el)}
              </div>
            </section>
          );
        })}
      </div>
      <p className="discret petit sans-impression">
        {ics ? (
          <>Les rendez-vous marqués « Outlook » viennent de ton agenda (relevé toutes les 2 heures en semaine) ; ils se modifient dans Outlook.</>
        ) : (
          <>
            Pour voir ici ton agenda Outlook : <a href="#/reglages">Réglages → Agenda Outlook</a>. En attendant, « Ajouter à Outlook » sur un élément l'envoie dans ton agenda.
          </>
        )}
      </p>

      {open ? <ItemDialog item={"id" in open ? open : undefined} day={"day" in open ? open.day : dayOf(new Date())} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
