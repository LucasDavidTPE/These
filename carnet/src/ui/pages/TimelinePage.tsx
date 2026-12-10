import { useState } from "react";
import { isBlock } from "../../core/timeblocks";
import { avancement, barresDuPlanning, deplacer, ganttSvg, grouper, type Zoom } from "../../core/gantt";
import { itemJson, itemPath, type PlanningItem } from "../../core/planning";
import { mediumDay } from "../../core/dates";
import { planning } from "../../core/views";
import { downloadText } from "../../platform/download";
import { useToday, useWs } from "../context";
import { Gantt } from "../components/Gantt";
import { ItemDialog } from "../components/ItemDialog";

const ZOOMS: [Zoom, string][] = [
  ["semaine", "Semaines"],
  ["mois", "Mois"],
  ["trimestre", "Trimestres"],
  ["these", "Thèse"],
];

const phone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 700px)").matches;
const touch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/** The whole thesis on one timeline (the old app's Gantt): phases, tasks and milestones. */
export function TimelinePage() {
  const ws = useWs();
  const today = useToday();
  const { items, categories } = planning(ws);
  const [zoom, setZoom] = useState<Zoom>(() => (phone() ? "trimestre" : "these"));
  const [open, setOpen] = useState<PlanningItem | "new" | null>(null);
  const [canDrag] = useState(() => !touch());
  // Time blocks (a task, a focus session at an hour) belong to the week, not to the thesis timeline.
  const bars = barresDuPlanning(items.filter((i) => !isBlock(i)));
  const groups = grouper(bars, categories);
  const a = avancement(bars, today);
  const byId = new Map(items.map((i) => [i.id, i]));

  const move = (id: string, dDebut: number, dFin: number) => {
    const it = byId.get(id);
    if (it) void ws.write(itemPath(id), itemJson(deplacer(it, dDebut, dFin)));
  };
  const exportSvg = () => downloadText(`planning-${today}.svg`, "image/svg+xml", ganttSvg(grouper(bars, categories), today, { titre: `Planning de thèse — ${mediumDay(today)}` }));

  return (
    <div className="page large">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Frise</h1>
          <p className="discret">Toute la thèse : phases, tâches et jalons</p>
        </div>
        <span className="espace" />
        <button className="bouton petit" onClick={exportSvg} disabled={!bars.length} title="Pour un comité de suivi ou le manuscrit">
          Télécharger (SVG)
        </button>
        <button className="bouton principal petit" onClick={() => setOpen("new")}>
          + Élément
        </button>
      </header>

      {a ? (
        <section className="frise-avancement" aria-label="Avancement">
          <div className="frise-jauge" role="progressbar" aria-label="Part du planning écoulée" aria-valuenow={Math.round(a.part * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${a.part * 100}%` }} />
          </div>
          <p className="petit discret">
            {Math.round(a.part * 100)} % du planning écoulé · {a.joursRestants.toLocaleString("fr-FR")} jours jusqu'au {mediumDay(a.fin)}
            {a.prochainJalon ? (
              <>
                {" "}
                · prochain jalon : <strong>{a.prochainJalon.titre}</strong> {a.prochainJalon.dans === 0 ? "aujourd'hui" : `dans ${a.prochainJalon.dans} jour${a.prochainJalon.dans > 1 ? "s" : ""}`}
              </>
            ) : null}
          </p>
        </section>
      ) : null}

      <div className="frise-outils">
        <div className="segments" role="radiogroup" aria-label="Échelle">
          {ZOOMS.map(([z, label]) => (
            <button key={z} role="radio" aria-checked={zoom === z} className={zoom === z ? "actif" : ""} onClick={() => setZoom(z)}>
              {label}
            </button>
          ))}
        </div>
        {canDrag && bars.length ? <span className="petit discret">Glisser une barre pour la déplacer, son bord droit pour l'allonger.</span> : null}
      </div>

      {groups.length ? (
        <Gantt
          groupes={groups}
          aujourdhui={today}
          zoom={zoom}
          libelles={phone() ? 130 : 240}
          onChoisir={(b) => {
            const it = byId.get(b.id);
            if (it) setOpen(it);
          }}
          onDeplacer={canDrag ? (b, d, f) => move(b.id, d, f) : undefined}
        />
      ) : (
        <p className="discret">Rien au planning. Ajoute les grandes phases de la thèse (bibliographie, essais, rédaction…) et les jalons (comités de suivi, congrès).</p>
      )}
      {open ? <ItemDialog item={open === "new" ? undefined : open} day={today} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
