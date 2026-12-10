/**
 * Focus timer (« Concentration », Pomodoro style): sessions of focus, short breaks, and a long
 * break every few sessions. The state keeps the time when the phase ends (not a count of ticks),
 * so a tab put to sleep or a phone screen turned off finds the right time when it wakes up.
 *
 * The running timer stays on the device (localStorage, by `src/ui/focus.ts`): it is personal to the
 * screen in front of you. Each focus session finished is written, as one line, in the note of the
 * day (« ## Concentration », see `journal.ts`), so the history is the same on every device.
 */

export type Phase = "focus" | "pause" | "longue";

export interface FocusSettings {
  /** Minutes. */
  focus: number;
  pause: number;
  longue: number;
  /** Focus sessions before the long break. */
  cycle: number;
  /** The next phase starts by itself when one ends. */
  enchainer: boolean;
  /** A short sound when a phase ends. */
  son: boolean;
}

export const DEFAULT_FOCUS: FocusSettings = { focus: 25, pause: 5, longue: 15, cycle: 4, enchainer: false, son: true };

export const PRESETS: readonly { nom: string; titre: string; reglages: Pick<FocusSettings, "focus" | "pause" | "longue" | "cycle"> }[] = [
  { nom: "25 / 5", titre: "Classique : 25 min, pause de 5, grande pause de 15 toutes les 4 sessions", reglages: { focus: 25, pause: 5, longue: 15, cycle: 4 } },
  { nom: "50 / 10", titre: "Long : 50 min, pause de 10, grande pause de 20 toutes les 3 sessions", reglages: { focus: 50, pause: 10, longue: 20, cycle: 3 } },
  { nom: "90 / 20", titre: "Travail profond : 90 min, pause de 20, grande pause de 30 toutes les 2 sessions", reglages: { focus: 90, pause: 20, longue: 30, cycle: 2 } },
];

export const PHASE_LABEL: Record<Phase, string> = { focus: "Concentration", pause: "Pause", longue: "Grande pause" };

export interface FocusState {
  phase: Phase;
  /** End of the phase (ms since 1970) while it runs; null when paused or not started. */
  fin: number | null;
  /** Time left (ms) while paused or not started. */
  reste: number;
  /** The phase has been started (so changing the settings keeps the time already spent). */
  entame: boolean;
  /** Focus sessions finished in the current cycle (0 to cycle − 1). */
  faites: number;
  /** Day (yyyy-mm-dd) of the counts below. */
  jour: string;
  /** Focus sessions finished that day, and their minutes. */
  sessions: number;
  minutes: number;
  /** What the session is about (a task of the day, or anything typed); may be empty. */
  sujet: string;
}

/** A focus session finished: written in the note of its day. */
export interface FocusDone {
  /** End (ms since 1970). */
  fin: number;
  minutes: number;
  sujet: string;
}

const MIN = 60_000;
const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo ? Math.min(hi, n) : dflt;
};

export const duration = (phase: Phase, s: FocusSettings): number => s[phase] * MIN;

/** Settings read from storage: anything missing or wrong takes the default value. */
export function parseSettings(text: string | null): FocusSettings {
  let o: Record<string, unknown> = {};
  try {
    const v: unknown = text ? JSON.parse(text) : {};
    if (v && typeof v === "object") o = v as Record<string, unknown>;
  } catch {
    // default settings
  }
  const d = DEFAULT_FOCUS;
  return {
    focus: clampInt(o.focus, 1, 240, d.focus),
    pause: clampInt(o.pause, 1, 120, d.pause),
    longue: clampInt(o.longue, 1, 180, d.longue),
    cycle: clampInt(o.cycle, 1, 12, d.cycle),
    enchainer: typeof o.enchainer === "boolean" ? o.enchainer : d.enchainer,
    son: typeof o.son === "boolean" ? o.son : d.son,
  };
}

export const idle = (s: FocusSettings, jour: string): FocusState => ({ phase: "focus", fin: null, reste: duration("focus", s), entame: false, faites: 0, jour, sessions: 0, minutes: 0, sujet: "" });

/** State read from storage; a broken or missing one gives a fresh timer. */
export function parseState(text: string | null, s: FocusSettings, jour: string): FocusState {
  try {
    const o = JSON.parse(text ?? "") as Partial<FocusState>;
    const phase: Phase = o.phase === "pause" || o.phase === "longue" ? o.phase : "focus";
    const max = duration(phase, s);
    const st: FocusState = {
      phase,
      fin: typeof o.fin === "number" && Number.isFinite(o.fin) ? o.fin : null,
      reste: typeof o.reste === "number" && o.reste >= 0 ? Math.min(o.reste, max) : max,
      entame: o.entame === true,
      faites: clampInt(o.faites, 0, s.cycle - 1, 0),
      jour: typeof o.jour === "string" ? o.jour : jour,
      sessions: clampInt(o.sessions, 0, 1000, 0),
      minutes: clampInt(o.minutes, 0, 100_000, 0),
      sujet: typeof o.sujet === "string" ? o.sujet.slice(0, 120) : "",
    };
    return newDay(st, jour);
  } catch {
    return idle(s, jour);
  }
}

/** One line, not too long: it goes in the note of the day. */
export const cleanTopic = (t: string): string => t.replace(/\s+/g, " ").trim().slice(0, 120);

/** Another day: the counts of the day start again (the timer itself goes on). */
export const newDay = (st: FocusState, jour: string): FocusState => (st.jour === jour ? st : { ...st, jour, sessions: 0, minutes: 0 });

export const running = (st: FocusState): boolean => st.fin !== null;

export const remaining = (st: FocusState, now: number): number => (st.fin !== null ? Math.max(0, st.fin - now) : st.reste);

/** Share of the phase already done (0 to 1), for the ring. */
export const progress = (st: FocusState, s: FocusSettings, now: number): number => {
  const d = duration(st.phase, s);
  return d ? Math.min(1, Math.max(0, 1 - remaining(st, now) / d)) : 0;
};

export const start = (st: FocusState, now: number): FocusState => (st.fin !== null ? st : { ...st, fin: now + st.reste, entame: true });

export const pause = (st: FocusState, now: number): FocusState => (st.fin === null ? st : { ...st, fin: null, reste: Math.max(0, st.fin - now) });

/** Phase after `phase`, given the focus sessions done in the cycle (after counting the one that ends). */
function nextPhase(phase: Phase, faites: number): Phase {
  if (phase !== "focus") return "focus";
  return faites === 0 ? "longue" : "pause";
}

/** Goes to the next phase: not started, or started at `at` when the settings chain the phases. */
function enter(st: FocusState, phase: Phase, s: FocusSettings, at: number | null): FocusState {
  const d = duration(phase, s);
  return { ...st, phase, fin: at === null ? null : at + d, reste: d, entame: at !== null };
}

/**
 * Called every second (and when the page wakes up): ends the phase when its time is over.
 * `ended` is the phase that just ended, to ring and notify; null otherwise. A focus session that
 * ends counts for the day. When the phases chain, the next one starts at the end of the last one,
 * so a laptop opened again an hour later finds the right phase (several may have ended).
 */
export function tick(st0: FocusState, s: FocusSettings, now: number, jour: string): { state: FocusState; ended: Phase | null; done: FocusDone[] } {
  let st = newDay(st0, jour);
  let ended: Phase | null = null;
  const done: FocusDone[] = [];
  for (let guard = 0; st.fin !== null && now >= st.fin && guard < 50; guard++) {
    ended = st.phase;
    const at = st.fin;
    if (st.phase === "focus") {
      st = { ...st, sessions: st.sessions + 1, minutes: st.minutes + s.focus, faites: (st.faites + 1) % s.cycle };
      done.push({ fin: at, minutes: s.focus, sujet: cleanTopic(st.sujet) });
    }
    st = enter(st, nextPhase(ended, st.faites), s, s.enchainer ? at : null);
  }
  return { state: st, ended, done };
}

/** The session's topic, changed at any time (the next sessions keep it); cleaned when written. */
export const setTopic = (st: FocusState, sujet: string): FocusState => ({ ...st, sujet: sujet.replace(/\n/g, " ").slice(0, 120) });

/** « Passer » : to the next phase now, without counting a focus session not finished. */
export function skip(st: FocusState, s: FocusSettings, now: number): FocusState {
  const at = s.enchainer && st.fin !== null ? now : null;
  if (st.phase !== "focus") return enter(st, "focus", s, at);
  // The last session of a cycle, skipped, still leads to the long break, and the cycle starts again.
  return (st.faites + 1) % s.cycle === 0 ? { ...enter(st, "longue", s, at), faites: 0 } : enter(st, "pause", s, at);
}

/** A phase chosen by hand (e.g. a break now), not started; nothing is counted. */
export const choosePhase = (st: FocusState, phase: Phase, s: FocusSettings): FocusState => (st.phase === phase && !st.entame ? st : enter(st, phase, s, null));

/** « Recommencer » : back to a focus session not started; the counts of the day stay. */
export const reset = (st: FocusState, s: FocusSettings): FocusState => ({ ...enter(st, "focus", s, null), faites: 0 });

/** New settings: a phase not started takes its new length; a started one keeps its end. */
export function withSettings(st: FocusState, s: FocusSettings): FocusState {
  const faites = Math.min(st.faites, s.cycle - 1);
  if (st.entame) return { ...st, faites, reste: Math.min(st.reste, duration(st.phase, s)) };
  return { ...st, faites, reste: duration(st.phase, s) };
}

/** 1 500 000 ms → « 25:00 » ; an hour and more → « 1:30:00 ». Rounded up: « 0:01 » until the end. */
export function clock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${String(m).padStart(2, "0")}:${sec}`;
}

/** 75 → « 1 h 15 » ; 40 → « 40 min ». */
export function minutesText(n: number): string {
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** The message shown when a phase ends. */
export function endMessage(ended: Phase, next: FocusState): { title: string; body: string } {
  if (ended === "focus") return { title: "Session terminée", body: next.phase === "longue" ? "Place à la grande pause." : "Place à une courte pause." };
  return { title: "Fin de la pause", body: next.fin !== null ? "La session de concentration a repris." : "Prêt pour la session suivante ?" };
}
