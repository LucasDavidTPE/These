/**
 * Planning: periods, tasks and milestones, one JSON file per item in `planning/`
 * (`PH-0001.json`), categories in `planning/categories.json`. Same format as the old app
 * (SPEC §10), so existing items are read as they are and stay readable by it.
 */
import { daysBetween, isDay, shiftDay } from "./dates";
import { stableJson } from "./store/files";

export const PLANNING_DIR = "planning";
export const CATEGORIES_PATH = `${PLANNING_DIR}/categories.json`;
/** Deleted items are moved here, never erased (as in the old app). */
export const DELETED_DIR = `${PLANNING_DIR}/.supprimes`;
const ID = /^PH-(\d{4,})$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface LinkedObject {
  module: string;
  id: string;
}

export interface PlanningItem {
  id: string;
  titre: string;
  categorie: string;
  /** YYYY-MM-DD. */
  debut: string;
  /** YYYY-MM-DD; empty for a milestone. */
  fin: string;
  /** Disabled: hidden everywhere without being deleted. */
  actif: boolean;
  /** 0 to 100. */
  avancement: number;
  notes: string;
  parent: string;
  /** "HH:MM": one-day timed item; empty = all day. */
  heureDebut: string;
  heureFin: string;
  lien: LinkedObject | null;
}

export interface Category {
  id: string;
  nom: string;
  couleur: string;
  active: boolean;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "biblio", nom: "Bibliographie", couleur: "#2f5f8a", active: true },
  { id: "essais", nom: "Campagne d'essais", couleur: "#b0602c", active: true },
  { id: "modelisation", nom: "Modélisation", couleur: "#6b4fa0", active: true },
  { id: "redaction", nom: "Rédaction", couleur: "#2e7d4f", active: true },
  { id: "reunion", nom: "Réunion / comité de suivi", couleur: "#8a5a00", active: true },
  { id: "congres", nom: "Congrès", couleur: "#a8326e", active: true },
  { id: "formation", nom: "Formation", couleur: "#4f7a8a", active: true },
  { id: "enseignement", nom: "Enseignement", couleur: "#7a7a2e", active: true },
  { id: "conges", nom: "Congés", couleur: "#888888", active: true },
];

export const itemPath = (id: string) => `${PLANNING_DIR}/${id}.json`;
export const deletedPath = (id: string) => `${DELETED_DIR}/${id}.json`;

/** The item id of a planning path (`planning/PH-0012.json`), or null. */
export function idOfPath(path: string): string | null {
  const m = /^planning\/(PH-\d{4,})\.json$/.exec(path);
  return m ? m[1]! : null;
}

function times(b: Record<string, unknown>, debut: string, fin: string) {
  const hd = typeof b.heureDebut === "string" && TIME.test(b.heureDebut) ? b.heureDebut : "";
  const hf = typeof b.heureFin === "string" && TIME.test(b.heureFin) ? b.heureFin : "";
  if (!hd || !hf || hf <= hd || fin !== debut) return { heureDebut: "", heureFin: "" };
  return { heureDebut: hd, heureFin: hf };
}

function readLink(v: unknown): LinkedObject | null {
  if (typeof v !== "object" || v === null) return null;
  const l = v as Record<string, unknown>;
  return typeof l.module === "string" && typeof l.id === "string" && l.module && l.id ? { module: l.module, id: l.id } : null;
}

/** Reads an item file; throws a readable error if it cannot be used. */
export function parseItem(id: string, text: string): PlanningItem {
  const b: unknown = JSON.parse(text);
  if (typeof b !== "object" || b === null || Array.isArray(b)) throw new Error("Le fichier ne contient pas un objet JSON.");
  const r = b as Record<string, unknown>;
  if (typeof r.titre !== "string") throw new Error("Champ « titre » manquant.");
  if (typeof r.debut !== "string" || !isDay(r.debut)) throw new Error("Date de début invalide.");
  const fin = typeof r.fin === "string" && isDay(r.fin) && r.fin >= r.debut ? r.fin : "";
  return {
    id,
    titre: r.titre,
    categorie: typeof r.categorie === "string" ? r.categorie : "",
    debut: r.debut,
    fin,
    actif: r.actif !== false,
    avancement: typeof r.avancement === "number" ? Math.max(0, Math.min(100, r.avancement)) : 0,
    notes: typeof r.notes === "string" ? r.notes : "",
    parent: typeof r.parent === "string" ? r.parent : "",
    ...times(r, r.debut, fin),
    lien: readLink(r.lien),
  };
}

/** File content, id first then fields, as the old app writes it. */
export function itemJson(item: PlanningItem): string {
  const { id, ...rest } = item;
  return stableJson({ id, ...rest });
}

export function parseCategories(text: string | null): Category[] {
  if (!text) return DEFAULT_CATEGORIES;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return DEFAULT_CATEGORIES;
  }
  if (!Array.isArray(raw)) return DEFAULT_CATEGORIES;
  const out = raw
    .filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null && typeof c.id === "string" && typeof c.nom === "string")
    .map((c) => ({
      id: c.id as string,
      nom: c.nom as string,
      couleur: typeof c.couleur === "string" && /^#[0-9a-fA-F]{6}$/.test(c.couleur) ? c.couleur : "#777777",
      active: c.active !== false,
    }));
  return out.length ? out : DEFAULT_CATEGORIES;
}

/** max(existing) + 1, four digits at least: `PH-0013`. */
export function nextId(ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) {
    const m = ID.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `PH-${String(max + 1).padStart(4, "0")}`;
}

export function emptyItem(id: string, debut: string, m: Partial<PlanningItem> = {}): PlanningItem {
  return { id, titre: "", categorie: "", debut, fin: debut, actif: true, avancement: 0, notes: "", parent: "", heureDebut: "", heureFin: "", lien: null, ...m };
}

export const isMilestone = (i: Pick<PlanningItem, "fin">) => i.fin === "";
export const isTimed = (i: Pick<PlanningItem, "heureDebut">) => i.heureDebut !== "";
export const lastDay = (i: Pick<PlanningItem, "debut" | "fin">) => i.fin || i.debut;

/** Active items covering a day: all-day first (longest first), then by start time. */
export function itemsOnDay(items: readonly PlanningItem[], day: string, categories: readonly Category[] = []): PlanningItem[] {
  const hidden = new Set(categories.filter((c) => !c.active).map((c) => c.id));
  return items
    .filter((i) => i.actif && !hidden.has(i.categorie) && i.debut <= day && day <= lastDay(i))
    .sort((a, b) => {
      if (isTimed(a) !== isTimed(b)) return isTimed(a) ? 1 : -1;
      if (isTimed(a)) return a.heureDebut.localeCompare(b.heureDebut) || a.titre.localeCompare(b.titre, "fr");
      return daysBetween(b.debut, lastDay(b)) - daysBetween(a.debut, lastDay(a)) || a.titre.localeCompare(b.titre, "fr");
    });
}

/** A period of several days, outside timed items and milestones. */
export const isPeriod = (i: PlanningItem) => !isTimed(i) && !isMilestone(i) && lastDay(i) > i.debut;

/** A period drawn across the days of a week: columns `from`..`to` (0 = Monday), on row `lane`. */
export interface WeekBar {
  item: PlanningItem;
  from: number;
  to: number;
  /** Started before this week / goes on after it. */
  before: boolean;
  after: boolean;
  lane: number;
}

/**
 * The periods of a week, as bars packed on as few rows as possible: the longest first, so the
 * big periods stay on top from one week to the next.
 */
export function weekBars(items: readonly PlanningItem[], days: readonly string[], categories: readonly Category[] = []): WeekBar[] {
  const first = days[0];
  const last = days[days.length - 1];
  if (first === undefined || last === undefined) return [];
  const hidden = new Set(categories.filter((c) => !c.active).map((c) => c.id));
  const bars = items
    .filter((i) => i.actif && !hidden.has(i.categorie) && isPeriod(i) && i.debut <= last && lastDay(i) >= first)
    .map((item) => ({
      item,
      from: Math.max(0, daysBetween(first, item.debut)),
      to: Math.min(days.length - 1, daysBetween(first, lastDay(item))),
      before: item.debut < first,
      after: lastDay(item) > last,
      lane: 0,
    }))
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from) || daysBetween(b.item.debut, lastDay(b.item)) - daysBetween(a.item.debut, lastDay(a.item)) || a.item.titre.localeCompare(b.item.titre, "fr"));
  const ends: number[] = [];
  for (const bar of bars) {
    let lane = ends.findIndex((end) => end < bar.from);
    if (lane < 0) lane = ends.length;
    ends[lane] = bar.to;
    bar.lane = lane;
  }
  return bars;
}

export interface Deadline {
  item: PlanningItem;
  /** The date that matters: the milestone, or the end of a period. */
  day: string;
  kind: "jalon" | "fin";
}

/**
 * What is coming: milestones, and the end of multi-day periods, from today to `horizon` days
 * ahead. Timed items (meetings) are not deadlines.
 */
export function deadlines(items: readonly PlanningItem[], today: string, horizon = 60): Deadline[] {
  const limit = shiftDay(today, horizon);
  const out: Deadline[] = [];
  for (const i of items) {
    if (!i.actif || isTimed(i)) continue;
    if (isMilestone(i)) {
      if (i.debut >= today && i.debut <= limit) out.push({ item: i, day: i.debut, kind: "jalon" });
    } else if (i.fin !== i.debut && i.fin >= today && i.fin <= limit) {
      out.push({ item: i, day: i.fin, kind: "fin" });
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.item.titre.localeCompare(b.item.titre, "fr"));
}

/** Checks an item before saving; returns a message for the user, or null. */
export function validate(i: PlanningItem): string | null {
  if (!i.titre.trim()) return "Donnez un titre.";
  if (!isDay(i.debut)) return "Date de début invalide.";
  if (i.fin && !isDay(i.fin)) return "Date de fin invalide.";
  if (i.fin && i.fin < i.debut) return "La fin est avant le début.";
  if (i.heureDebut || i.heureFin) {
    if (!TIME.test(i.heureDebut) || !TIME.test(i.heureFin)) return "Heures au format HH:MM.";
    if (i.heureFin <= i.heureDebut) return "L'heure de fin est avant l'heure de début.";
    if (i.fin !== i.debut) return "Un élément avec des heures tient sur un seul jour.";
  }
  return null;
}

/**
 * A reading session for a reference (as the old app's « À lire » column did): next quarter hour
 * from `now` (or 9:00 if after 18:00, on the next day), lasting the estimated reading time between
 * 30 minutes and 4 hours; never on a weekend (next Monday, 9:00).
 */
export function readingSession(now: Date, hours: number): Pick<PlanningItem, "debut" | "fin" | "heureDebut" | "heureFin"> {
  const d = new Date(now);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  const minutes = Math.round(Math.min(4, Math.max(0.5, hours || 1)) * 4) * 15;
  if (d.getHours() * 60 + d.getMinutes() + minutes > 19 * 60 || d.getHours() < 8) {
    if (d.getHours() >= 8) d.setDate(d.getDate() + 1);
    d.setHours(9, 0);
  }
  // Not on a weekend: the next Monday morning.
  if (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + (d.getDay() === 6 ? 2 : 1));
    d.setHours(9, 0);
  }
  const end = new Date(d.getTime() + minutes * 60_000);
  const hm = (x: Date) => `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { debut: day, fin: day, heureDebut: hm(d), heureFin: hm(end) };
}
