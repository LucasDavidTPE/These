/**
 * The passages not found in the text of their PDF, as the checks of this device left them
 * (`core/annotations/unfound.ts`): in localStorage, never synced (the PDFs are on this device only).
 * The demonstration has its own.
 */
import { parseUnfound, unfoundJson, type LeftAsIs, type UnfoundRecord, type UnfoundRecords } from "../core/annotations/unfound";
import { prefs } from "./prefs";

const demo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
const KEY = demo ? "carnet.demo.introuvables" : "carnet.introuvables";

export interface UnfoundState {
  records: UnfoundRecords;
  left: LeftAsIs;
}

let state: UnfoundState = parseUnfound(prefs.get(KEY));
const listeners = new Set<() => void>();

function set(next: UnfoundState): void {
  state = next;
  prefs.set(KEY, unfoundJson(state.records, state.left));
  for (const l of listeners) l();
}

export const unfoundStore = {
  get: (): UnfoundState => state,
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** What the last check of a reference's PDF found missing. */
  save(ref: string, record: UnfoundRecord): void {
    set({ ...state, records: { ...state.records, [ref]: record } });
  },
  /** « Laisser tel quel »: this quote of this note is no longer listed. */
  leave(ref: string, id: string, quoteHash: string): void {
    set({ ...state, left: { ...state.left, [ref]: { ...state.left[ref], [id]: quoteHash } } });
  },
  /** The PDF forgotten on this device: nothing to say about it any more. */
  forget(ref: string): void {
    const records = { ...state.records };
    delete records[ref];
    set({ ...state, records });
  },
};
