/**
 * What is on the pupitre of this device, shared by the pages that open notes on it (Notes de
 * lecture, a hypothesis…): kept in localStorage, so that it is still there after a trip to the
 * reader or a reload. The demonstration has its own.
 */
import { useSyncExternalStore } from "react";
import { EMPTY_PUPITRE, closeSheet, parsePupitre, pupitreJson, replaceNote, showNote, toggleKept, type Pupitre } from "../../../core/annotations/pupitre";
import { prefs } from "../../../platform/prefs";

const demo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
const KEY = demo ? "carnet.demo.pupitre" : "carnet.pupitre";
const ZOOMS = [1, 1.25, 1.5, 2];

export type Host = "notes" | "hypothese";
const HOSTS: readonly string[] = ["notes", "hypothese"];

interface State {
  p: Pupitre;
  /** The page it is shown on (« notes », « hypothese »), or null: put away, its sheets kept for next time. */
  open: Host | null;
  /** Whole width: the list folded away (PC). */
  wide: boolean;
  zoom: number;
  /** Counts the jumps to a note: its passage flashes again each time. */
  flash: number;
  /** Shown beside the list (PC): the side menu folds to its icons meanwhile. Not kept. */
  docked: boolean;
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
    open: typeof raw.open === "string" && HOSTS.includes(raw.open) ? (raw.open as Host) : null,
    wide: raw.wide === true,
    zoom: ZOOMS.includes(Number(raw.zoom)) ? Number(raw.zoom) : 1,
    flash: 0,
    docked: false,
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
  /** The pupitre says whether it is beside the list (it alone knows the width it has). */
  setDocked(docked: boolean): void {
    if (docked === state.docked) return;
    state = { ...state, docked };
    for (const l of listeners) l();
  },
  /** Opens a note on the pupitre (in the sheet that follows the list). */
  show(key: string, host: Host): void {
    set({ p: showNote(state.p, key), open: host, flash: state.flash + 1 });
  },
  /** Another note in the same sheet (J / K, a highlight clicked in its page). */
  replace(index: number, key: string): void {
    set({ p: replaceNote(state.p, index, key), flash: state.flash + 1 });
  },
  /** Puts these sheets on the pupitre (a confrontation). */
  put(p: Pupitre, host: Host): void {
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
  reopen(host: Host): void {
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
