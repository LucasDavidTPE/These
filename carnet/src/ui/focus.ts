/**
 * The focus timer of this device: one store for the whole app (the page, the menu, the phone's top
 * bar), saved in localStorage after each change, shared with the other tabs of the Carnet.
 */
import { useSyncExternalStore } from "react";
import { dayOf } from "../core/dates";
import { PHASE_LABEL, clock, endMessage, parseSettings, parseState, remaining, running, tick, withSettings, type FocusDone, type FocusSettings, type FocusState } from "../core/focus";
import { chime, notify } from "../platform/alert";
import { prefs } from "../platform/prefs";

const K_STATE = "carnet.concentration";
const K_SETTINGS = "carnet.concentration.reglages";
const K_SIGNAL = "carnet.concentration.signal";
/** Sessions finished, waiting to be written in the note of their day (by `FocusRecorder`). */
const K_DONE = "carnet.concentration.a-ecrire";

const today = () => dayOf(new Date());
const baseTitle = typeof document !== "undefined" ? document.title : "Carnet";

export interface FocusSnapshot {
  settings: FocusSettings;
  state: FocusState;
  now: number;
  pending: FocusDone[];
}

function readDone(): FocusDone[] {
  try {
    const v: unknown = JSON.parse(prefs.get(K_DONE) ?? "[]");
    return Array.isArray(v) ? v.filter((d): d is FocusDone => d && typeof d.fin === "number" && typeof d.minutes === "number" && typeof d.sujet === "string") : [];
  } catch {
    return [];
  }
}

/** Kept until written: a session ended while the Carnet was closed is written when it opens again. */
function queue(done: FocusDone[]) {
  if (!done.length) return;
  const q = readDone();
  for (const d of done) if (!q.some((x) => x.fin === d.fin)) q.push(d);
  prefs.set(K_DONE, JSON.stringify(q));
}

/** Written in the journal: out of the queue. */
export function doneWritten(fins: readonly number[]): void {
  prefs.set(K_DONE, JSON.stringify(readDone().filter((d) => !fins.includes(d.fin))));
  emit();
}

let settings = parseSettings(prefs.get(K_SETTINGS));
let state = parseState(prefs.get(K_STATE), settings, today());
let snapshot: FocusSnapshot = { settings, state, now: Date.now(), pending: readDone() };
const listeners = new Set<() => void>();
let timer: number | undefined;

function title() {
  document.title = running(state) ? `${clock(remaining(state, snapshot.now))} · ${PHASE_LABEL[state.phase]} — ${baseTitle}` : baseTitle;
}

function emit() {
  const pending = readDone();
  // Same sessions waiting: the same array, so the recorder does not start again every second.
  snapshot = { settings, state, now: Date.now(), pending: JSON.stringify(pending) === JSON.stringify(snapshot.pending) ? snapshot.pending : pending };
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
  queue(r.done);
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
    if (e.key === K_STATE || e.key === K_SETTINGS || e.key === K_DONE) reload();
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
  const r = tick(state, settings, Date.now(), today());
  queue(r.done);
  state = f(r.state, settings, Date.now());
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
