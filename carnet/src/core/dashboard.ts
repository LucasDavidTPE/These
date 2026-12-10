/**
 * Thesis dashboard: where everything stands, at a glance. The reading part reproduces the old
 * workbook's dashboard (sheet « Tableau de bord », ported from the old app's calculs.ts):
 * reading rate, late readings, this month's load against the monthly capacity, the plan month by
 * month, and the next action.
 */
import { citation, currentMonth, hasPdf, monthLabel, rank, readingHours, state, type LibraryParameters, type Reference } from "./library";
import { isUrgent, requestAlert, type DocRequest } from "./requests";
import { plural } from "./text";

export interface MonthLine {
  numero: number;
  label: string;
  total: number;
  read: number;
  left: number;
  plannedHours: number;
  hoursLeft: number;
  load: number;
  status: "Terminé" | "En retard" | "En cours" | "À venir";
}

export interface ReadingDashboard {
  total: number;
  read: number;
  /** References that count for the rate (all but discarded ones). */
  counted: number;
  inProgress: number;
  rate: number;
  late: number;
  thisMonth: number;
  currentMonth: number;
  currentLabel: string;
  hoursLeftThisMonth: number;
  hoursLate: number;
  capacity: number;
  overloaded: boolean;
  months: MonthLine[];
  nextAction: string;
  /** Where to do it. */
  nextHref: string | null;
}

const FREE_PDF = (r: Reference) => r.accesDocument === "PDF libre" || r.accesDocument === "PDF libre (dépôt)";

export function readingDashboard(allRefs: readonly Reference[], requests: readonly DocRequest[], p: LibraryParameters, today: string): ReadingDashboard {
  const mc = currentMonth(today, p);
  const refs = allRefs.filter((r) => r.cle);
  const n = (f: (r: Reference) => boolean) => refs.filter(f).length;
  const hours = (f: (r: Reference) => boolean) => refs.filter(f).reduce((s, r) => s + readingHours(r, p), 0);
  const finished = (r: Reference) => r.statut === "Lu" || r.statut === "Écarté";
  const total = refs.length;
  const discarded = n((r) => r.statut === "Écarté");
  const read = n((r) => r.statut === "Lu");
  const freeToDownload = n((r) => FREE_PDF(r) && !hasPdf(r));
  const toSend = requests.filter((d) => isUrgent(requestAlert(d, p, today))).length;
  const hoursLeftThisMonth = hours((r) => (r.mois ?? 0) === mc && !finished(r));
  const hoursLate = hours((r) => state(r, mc) === "EN RETARD");

  const months: MonthLine[] = Array.from({ length: p.nbMois }, (_, i) => {
    const m = i + 1;
    const of = (r: Reference) => r.mois === m;
    const t = n(of);
    const l = n((r) => of(r) && r.statut === "Lu");
    const left = t - l - n((r) => of(r) && r.statut === "Écarté");
    const planned = hours(of);
    return {
      numero: m,
      label: monthLabel(m, p),
      total: t,
      read: l,
      left,
      plannedHours: planned,
      hoursLeft: planned - hours((r) => of(r) && finished(r)),
      load: p.capaciteHeures ? planned / p.capaciteHeures : 0,
      status: left === 0 ? "Terminé" : m < mc ? "En retard" : m === mc ? "En cours" : "À venir",
    };
  });

  const best = rank(refs, p, today).find((x) => x.score > 0);
  return {
    total,
    read,
    counted: total - discarded,
    inProgress: n((r) => r.statut === "En cours"),
    rate: total - discarded > 0 ? read / (total - discarded) : 0,
    late: n((r) => state(r, mc) === "EN RETARD"),
    thisMonth: n((r) => state(r, mc) === "Ce mois-ci"),
    currentMonth: mc,
    currentLabel: mc > p.nbMois ? "Plan terminé" : `${mc} — ${monthLabel(mc, p)}`,
    hoursLeftThisMonth,
    hoursLate,
    capacity: p.capaciteHeures,
    overloaded: hoursLeftThisMonth + hoursLate > p.capaciteHeures,
    months,
    nextAction:
      toSend > 0
        ? `Envoyer ou relancer ${plural(toSend, "demande")} de document`
        : freeToDownload > 0
          ? `Télécharger ${plural(freeToDownload, "PDF libre", "PDF libres")}`
          : best
            ? `Lire ${citation(best.ref)}`
            : "Rien en attente",
    nextHref: toSend > 0 ? "#/demandes" : freeToDownload > 0 ? "#/lectures?etagere=toutes" : best ? `#/lectures/${best.ref.id}` : null,
  };
}
