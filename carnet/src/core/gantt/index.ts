/** The old app's Gantt (gantt.ts, svg.ts, ported as is) applied to the Carnet's planning items. */
import type { PlanningItem } from "../planning";
import { barresDepuis, iso, jour, type Barre } from "./gantt";

export * from "./gantt";
export { ganttSvg } from "./svg";

export const barresDuPlanning = (items: readonly PlanningItem[]): Barre[] => barresDepuis(items.map((i) => ({ id: i.id, valeur: i })));

/**
 * A bar dragged on the Gantt (old app, PlanningPage `onDeplacer`): the start moves by `dDebut`
 * days, the end by `dFin` (never before the start); a timed item stays on one day; a milestone has
 * no end.
 */
export function deplacer(item: PlanningItem, dDebut: number, dFin: number): PlanningItem {
  const debut = iso(jour(item.debut) + dDebut);
  const fin = item.heureDebut ? debut : item.fin ? iso(Math.max(jour(debut), jour(item.fin) + dFin)) : "";
  return { ...item, debut, fin };
}
