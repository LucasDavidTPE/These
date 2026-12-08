/**
 * The focus timer of this device: one store for the whole app (the page, the menu, the phone's top
 * bar), saved in localStorage after each change, shared with the other tabs of the Carnet.
 */
import { useSyncExternalStore } from "react";
import { dayOf } from "../core/dates";
import { PHASE_LABEL, clock, endMessage, parseSettings, parseState, remaining, running, tick, withSettings, type FocusSettings, type FocusState } from "../core/focus";
import { chime, notify } from "../platform/alert";
import { prefs } from "../platform/prefs";

const K_STATE = "carnet.concentration";
const K_SETTINGS = "carnet.concentration.reglages";
const K_SIGNAL = "carnet.concentration.signal";

const today = () => dayOf(new Date());
const baseTitle = typeof document !== "undefined" ? document.title : "Carnet";

export interface FocusSnapshot {
  settings: FocusSettings;
  state: FocusState;
  now: number;
}

let settings = parseSettings(prefs.get(K_SETTINGS));
let state = parseState(prefs.get(K_STATE), settings, today());
let snapshot: FocusSnapshot = { settings, state, now: Date.now() };
const listeners = new Set<() => void>();
let timer: number | undefined;

function title() {
  document.title = running(state) ? `${clock(remaining(state, snapshot.now))} · ${PHASE_LABEL[state.phase]} — ${baseTitle}` : baseTitle;
}

function emit() {
  snapshot = { settings, state, now: Date.now() };
  title();
  for (const l of listeners) l();
}

function schedule() {
  if (running(state) && timer === undefined) timer = window.setInterval(beat, 500);
  else if (!running(state) && timer !== undefined) {
    window.clearInterval(timer);
    timer = undefined;
  }
}

/** Ends the phase when its time is over; rings once, even with the Carnet open in two tabs. */
function beat() {
  const before = state;
  const r = tick(state, settings, Date.now(), today());
  if (r.state !== before) {
    state = r.state;
    prefs.set(K_STATE, JSON.stringify(state));
  }
  if (r.ended && before.fin !== null && prefs.get(K_SIGNAL) !== String(before.fin)) {
    prefs.set(K_SIGNAL, String(before.fin));
    if (settings.son) chime(r.ended !== "focus");
    const m = endMessage(r.ended, state);
    notify(m.title, m.body);
  }
  schedule();
  emit();
}

function reload() {
  settings = parseSettings(prefs.get(K_SETTINGS));
  state = parseState(prefs.get(K_STATE), settings, today());
  schedule();
  emit();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === K_STATE || e.key === K_SETTINGS) reload();
  });
  // Back from sleep, or a phone screen turned on again: the time is put right at once.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") beat();
  });
  window.addEventListener("focus", beat);
  schedule();
  title();
}

/** Changes the timer: `f` gets the state, the settings and the time now. */
export function focusAct(f: (st: FocusState, s: FocusSettings, now: number) => FocusState): void {
  state = f(tick(state, settings, Date.now(), today()).state, settings, Date.now());
  prefs.set(K_STATE, JSON.stringify(state));
  schedule();
  emit();
}

export function setFocusSettings(change: Partial<FocusSettings>): void {
  settings = parseSettings(JSON.stringify({ ...settings, ...change }));
  prefs.set(K_SETTINGS, JSON.stringify(settings));
  state = withSettings(state, settings);
  prefs.set(K_STATE, JSON.stringify(state));
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useFocus = (): FocusSnapshot => useSyncExternalStore(subscribe, () => snapshot);
