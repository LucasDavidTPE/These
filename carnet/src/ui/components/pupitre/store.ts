/**
 * What is on the pupitre of this device: one desk for the whole Carnet, opened from a page (Notes de
 * lecture, the plan, the state of the art, a reference, a hypothesis, a link to a passage…) and
 * shown on that page. Kept in localStorage, so that it is still there after a trip to the reader or
 * a reload. The demonstration has its own.
 */
import { useEffect, useSyncExternalStore } from "react";
import { EMPTY_PUPITRE, closeSheet, parsePupitre, pupitreJson, replaceNote, showNote, toggleKept, type Pupitre } from "../../../core/annotations/pupitre";
import { prefs } from "../../../platform/prefs";
import { parseHash } from "../../router";

const demo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
const KEY = demo ? "carnet.demo.pupitre" : "carnet.pupitre";
const ZOOMS = [1, 1.25, 1.5, 2];

/** The page the pupitre is shown on: the first part of its address (« notes », « plan »…), « accueil » for Today. */
export type Host = string;
const HOST = /^[a-z][a-z-]{0,30}$/;
/** Names of 0.75: the hypothesis page was « hypothese ». */
const RENAMED: Record<string, Host> = { hypothese: "questions" };

export const hostOf = (page: string): Host => page || "accueil";
/** The page shown now. */
export const hereHost = (): Host => hostOf(typeof window === "undefined" ? "" : parseHash(window.location.hash).page);

/** The list a page offers to the pupitre: J / K move through it; `dock`: beside the page on a wide screen. */
export interface PupitreList {
  host: Host;
  sequence: readonly string[];
  label: string;
  dock: boolean;
}

interface State {
  p: Pupitre;
  /** The page it is shown on, or null: put away, its sheets kept for next time. */
  open: Host | null;
  /** Whole width: the page folded away (PC). */
  wide: boolean;
  zoom: number;
  /** Counts the jumps to a note: its passage flashes again each time. */
  flash: number;
  /** What the page shown offers (not kept). */
  list: PupitreList | null;
}

const read = (): State => {
  const raw = (() => {
    try {
      return JSON.parse(prefs.get(KEY) ?? "{}") as { open?: unknown; wide?: unknown; zoom?: unknown };
    } catch {
      return {};
    }
  })();
  return {
    p: parsePupitre(prefs.get(KEY)),
    open: typeof raw.open === "string" && HOST.test(raw.open) ? (RENAMED[raw.open] ?? raw.open) : null,
    wide: raw.wide === true,
    zoom: ZOOMS.includes(Number(raw.zoom)) ? Number(raw.zoom) : 1,
    flash: 0,
    list: null,
  };
};

let state: State = read();
const listeners = new Set<() => void>();

function set(patch: Partial<State>): void {
  state = { ...state, ...patch };
  if (!state.p.sheets.length) state = { ...state, open: null, wide: false };
  prefs.set(KEY, JSON.stringify({ ...JSON.parse(pupitreJson(state.p)), open: state.open, wide: state.wide, zoom: state.zoom }));
  for (const l of listeners) l();
}

export function usePupitre(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const pupitre = {
  /** A page says what it offers (from `usePupitreList`). */
  setList(list: PupitreList | null): void {
    state = { ...state, list };
    for (const l of listeners) l();
  },
  /** Opens a note on the pupitre (in the sheet that follows the list), on the page shown. */
  show(key: string, host: Host = hereHost()): void {
    set({ p: showNote(state.p, key), open: host, flash: state.flash + 1 });
  },
  /** Another note in the same sheet (J / K, a highlight clicked in its page). */
  replace(index: number, key: string): void {
    set({ p: replaceNote(state.p, index, key), flash: state.flash + 1 });
  },
  /** Puts these sheets on the pupitre (a confrontation). */
  put(p: Pupitre, host: Host = hereHost()): void {
    if (p.sheets.length) set({ p, open: host, flash: state.flash + 1 });
  },
  focus(index: number): void {
    if (state.p.sheets[index] && index !== state.p.focus) set({ p: { ...state.p, focus: index } });
  },
  toggleKept(index: number): void {
    set({ p: toggleKept(state.p, index) });
  },
  close(index: number): void {
    set({ p: closeSheet(state.p, index) });
  },
  clear(): void {
    set({ p: EMPTY_PUPITRE });
  },
  hide(): void {
    set({ open: null, wide: false });
  },
  reopen(host: Host = hereHost()): void {
    if (state.p.sheets.length) set({ open: host });
  },
  toggleWide(): void {
    set({ wide: !state.wide });
  },
  zoom(delta: number): void {
    const i = ZOOMS.indexOf(state.zoom);
    const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + delta))]!;
    if (next !== state.zoom) set({ zoom: next });
  },
  canZoom: (delta: number) => (delta > 0 ? state.zoom < ZOOMS[ZOOMS.length - 1]! : state.zoom > ZOOMS[0]!),
};

/**
 * A page offers its notes to the pupitre while it is shown: J / K go through `sequence`, and the
 * pupitre stands beside the page on a wide screen when `dock` (over it otherwise).
 */
export function usePupitreList(host: Host, sequence: readonly string[], label: string, dock = true): void {
  const keys = sequence.join("\n");
  useEffect(() => {
    pupitre.setList({ host, sequence: keys ? keys.split("\n") : [], label, dock });
    return () => {
      if (state.list?.host === host) pupitre.setList(null);
    };
  }, [host, keys, label, dock]);
}
