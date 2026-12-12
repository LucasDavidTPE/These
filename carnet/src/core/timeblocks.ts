/**
 * Time blocks: planning the week hour by hour. A block is a timed planning item (old format,
 * readable by the old app) marked `lien: { module: "bloc", id: "tache" | "concentration" }`, so
 * the Frise leaves it out. Tasks to place come from the notes of the week's days.
 */
import { emptyItem, type PlanningItem } from "./planning";
import { addTask, openTasks, removeLine } from "./journal";

export type BlockKind = "tache" | "concentration";
export const BLOCK_MODULE = "bloc";

export const isBlock = (i: Pick<PlanningItem, "lien">): boolean => i.lien?.module === BLOCK_MODULE;
export const blockKind = (i: Pick<PlanningItem, "lien">): BlockKind | null => (isBlock(i) ? (i.lien!.id === "concentration" ? "concentration" : "tache") : null);

export function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function toTime(min: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Rounds to the nearest `step` minutes. */
export const snap = (min: number, step = 15): number => Math.round(min / step) * step;

/**
 * A block of `minutes` from `start` on `day`; it ends at 23:59 at the latest. Its title is the
 * task (or « Concentration — task » for a focus block).
 */
export function blockItem(id: string, day: string, start: string, minutes: number, title: string, kind: BlockKind): PlanningItem {
  const s = Math.min(toMin(start), 23 * 60 + 45);
  const e = Math.min(s + Math.max(15, minutes), 23 * 60 + 59);
  const t = title.trim();
  return emptyItem(id, day, {
    titre: kind === "concentration" ? (t ? `Concentration — ${t}` : "Concentration") : t || "Bloc",
    heureDebut: toTime(s),
    heureFin: toTime(e),
    lien: { module: BLOCK_MODULE, id: kind },
  });
}

/**
 * An appointment of `minutes` from `start` on `day` (a plain timed planning item, like one made in
 * the planning: not a block), in a category (« reunion » by default), with its place in its notes.
 */
export function appointmentItem(id: string, day: string, start: string, minutes: number, title: string, categorie = "reunion", lieu = ""): PlanningItem {
  const s = Math.min(toMin(start), 23 * 60 + 45);
  const e = Math.min(s + Math.max(15, minutes), 23 * 60 + 59);
  const place = lieu.trim();
  return emptyItem(id, day, { titre: title.trim() || "Rendez-vous", categorie, heureDebut: toTime(s), heureFin: toTime(e), notes: place ? `Lieu : ${place}` : "" });
}

/** The time range swept by a drag on a day, snapped to 15 minutes: 15 minutes at least, in the day. */
export function sweptRange(fromMin: number, toMinute: number): { start: number; minutes: number } {
  const a = Math.max(0, Math.min(fromMin, toMinute));
  const b = Math.min(24 * 60 - 1, Math.max(fromMin, toMinute));
  const start = Math.floor(a / 15) * 15;
  const end = Math.max(start + 15, Math.ceil(b / 15) * 15);
  return { start, minutes: end - start };
}

/** The same block moved to another day and start, same length. */
export function moveBlock(i: PlanningItem, day: string, start: string): PlanningItem {
  const len = toMin(i.heureFin) - toMin(i.heureDebut);
  const s = Math.min(toMin(start), 24 * 60 - 1 - len);
  return { ...i, debut: day, fin: day, heureDebut: toTime(s), heureFin: toTime(s + len) };
}

/** The same block with a new end (15 minutes at least). */
export function resizeBlock(i: PlanningItem, end: string): PlanningItem {
  const e = Math.max(toMin(i.heureDebut) + 15, Math.min(toMin(end), 23 * 60 + 59));
  return { ...i, heureFin: toTime(e) };
}

export interface Placed<T> {
  item: T;
  /** Column among overlapping events, and how many columns that group has. */
  lane: number;
  lanes: number;
}

/** Side by side layout of a day's events (start and end in minutes), as calendars do. */
export function layoutDay<T>(events: readonly { item: T; start: number; end: number }[]): Placed<T>[] {
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Placed<T>[] = [];
  let group: { p: Placed<T>; end: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...group.map((g) => g.p.lane + 1));
    for (const g of group) g.p.lanes = lanes;
    group = [];
  };
  for (const ev of sorted) {
    if (ev.start >= groupEnd) {
      flush();
      groupEnd = -1;
    }
    const used = new Set(group.filter((g) => g.end > ev.start).map((g) => g.p.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    const p: Placed<T> = { item: ev.item, lane, lanes: 1 };
    group.push({ p, end: ev.end });
    out.push(p);
    groupEnd = Math.max(groupEnd, ev.end);
  }
  flush();
  return out;
}

/** The hours shown: 8:00 to 19:00, widened to the events of the week. */
export function hourRange(events: readonly { start: number; end: number }[], from = 8, to = 19): { from: number; to: number } {
  let a = from;
  let b = to;
  for (const e of events) {
    a = Math.min(a, Math.floor(e.start / 60));
    b = Math.max(b, Math.ceil(e.end / 60));
  }
  return { from: Math.max(0, a), to: Math.min(24, b) };
}

export interface TaskToPlace {
  /** The day whose note holds the task. */
  day: string;
  line: number;
  text: string;
}

/**
 * Open tasks of the week's notes from `today` on (today's note as it would be created, if it
 * does not exist yet), without those already blocked on some day of the week.
 */
export function tasksToPlace(notes: Readonly<Record<string, string>>, days: readonly string[], today: string, blocks: readonly PlanningItem[]): TaskToPlace[] {
  const blocked = new Set(blocks.filter(isBlock).map((b) => b.titre.replace(/^Concentration — /, "").toLowerCase()));
  const seen = new Set<string>();
  const out: TaskToPlace[] = [];
  for (const day of days) {
    if (day < today) continue;
    const md = notes[day];
    if (!md) continue;
    for (const t of openTasks(md)) {
      const k = t.text.toLowerCase();
      if (blocked.has(k) || seen.has(k)) continue;
      seen.add(k);
      out.push({ day, line: t.line, text: t.text });
    }
  }
  return out;
}

/** Moves a task from one day's note to another's (end of « À faire »). */
export function moveTask(from: string, line: number, to: string): { from: string; to: string } {
  const t = openTasks(from).find((x) => x.line === line);
  if (!t) return { from, to };
  return { from: removeLine(from, line), to: addTask(to, t.text) };
}
