import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOCUS,
  choosePhase,
  clock,
  endMessage,
  idle,
  minutesText,
  parseSettings,
  parseState,
  pause,
  progress,
  remaining,
  reset,
  setTopic,
  running,
  skip,
  start,
  tick,
  withSettings,
  type FocusSettings,
} from "./focus";

const MIN = 60_000;
const S: FocusSettings = { ...DEFAULT_FOCUS, focus: 25, pause: 5, longue: 15, cycle: 2 };
const DAY = "2026-12-08";

describe("focus timer", () => {
  it("starts, pauses and resumes from the time left", () => {
    let st = idle(S, DAY);
    expect(remaining(st, 0)).toBe(25 * MIN);
    st = start(st, 1000);
    expect(running(st)).toBe(true);
    expect(remaining(st, 1000 + 10 * MIN)).toBe(15 * MIN);
    st = pause(st, 1000 + 10 * MIN);
    expect(running(st)).toBe(false);
    expect(remaining(st, 1000 + 60 * MIN)).toBe(15 * MIN);
    st = start(st, 2_000_000);
    expect(st.fin).toBe(2_000_000 + 15 * MIN);
    expect(progress(st, S, 2_000_000)).toBeCloseTo(0.4);
  });

  it("a focus session that ends counts for the day; the long break comes after the cycle", () => {
    let st = start(idle(S, DAY), 0);
    expect(tick(st, S, 25 * MIN - 1, DAY).ended).toBeNull();
    let r = tick(st, S, 25 * MIN, DAY);
    expect(r.ended).toBe("focus");
    st = r.state;
    expect(st).toMatchObject({ phase: "pause", fin: null, entame: false, sessions: 1, minutes: 25, faites: 1 });
    expect(remaining(st, 0)).toBe(5 * MIN);
    // pause, then the second session: long break
    r = tick(start(st, 0), S, 5 * MIN, DAY);
    expect(r.ended).toBe("pause");
    expect(r.state.phase).toBe("focus");
    r = tick(start(r.state, 0), S, 25 * MIN, DAY);
    expect(r.state).toMatchObject({ phase: "longue", sessions: 2, minutes: 50, faites: 0 });
    expect(endMessage("focus", r.state).body).toMatch(/grande pause/);
  });

  it("chained phases start at the end of the previous one, even after a long sleep", () => {
    const chain = { ...S, enchainer: true };
    const r = tick(start(idle(chain, DAY), 0), chain, 31 * MIN, DAY);
    // focus 0–25, pause 25–30, focus from 30
    expect(r.state).toMatchObject({ phase: "focus", fin: 55 * MIN, sessions: 1, entame: true });
    expect(r.ended).toBe("pause");
    expect(endMessage("pause", r.state).body).toMatch(/repris/);
  });

  it("skipping does not count the session; the last one of the cycle still leads to the long break", () => {
    let st = skip(start(idle(S, DAY), 0), S, 10 * MIN);
    expect(st).toMatchObject({ phase: "pause", sessions: 0, fin: null, faites: 0 });
    st = skip(st, S, 0);
    expect(st.phase).toBe("focus");
    st = { ...st, faites: 1 };
    st = skip(st, S, 0);
    expect(st).toMatchObject({ phase: "longue", faites: 0 });
    expect(skip(start(st, 0), { ...S, enchainer: true }, 3 * MIN).fin).toBe(28 * MIN);
  });

  it("a phase chosen by hand is not started and counts nothing", () => {
    const st = choosePhase(start(idle(S, DAY), 0), "longue", S);
    expect(st).toMatchObject({ phase: "longue", fin: null, entame: false, sessions: 0 });
    expect(remaining(st, 0)).toBe(15 * MIN);
  });

  it("reset keeps the counts of the day; a new day starts them again", () => {
    const st = { ...start(idle(S, DAY), 0), sessions: 3, minutes: 75, faites: 1 };
    expect(reset(st, S)).toMatchObject({ phase: "focus", fin: null, faites: 0, sessions: 3, entame: false });
    expect(tick(st, S, 1, "2026-12-09").state).toMatchObject({ jour: "2026-12-09", sessions: 0, minutes: 0, fin: st.fin });
  });

  it("new settings: a phase not started takes the new length, a started one keeps its end", () => {
    const long = { ...S, focus: 50, cycle: 1 };
    expect(remaining(withSettings(idle(S, DAY), long), 0)).toBe(50 * MIN);
    const started = start(idle(S, DAY), 0);
    expect(withSettings(started, long).fin).toBe(25 * MIN);
    expect(withSettings({ ...idle(S, DAY), faites: 1 }, long).faites).toBe(0);
  });

  it("stored settings and state: wrong values give the defaults, never an error", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_FOCUS);
    expect(parseSettings("{oops")).toEqual(DEFAULT_FOCUS);
    expect(parseSettings('{"focus":0,"pause":"7","cycle":99,"son":false}')).toMatchObject({ focus: 25, pause: 7, cycle: 12, son: false });
    expect(parseState("nope", S, DAY)).toEqual(idle(S, DAY));
    const saved = JSON.stringify({ ...start(idle(S, DAY), 5), sessions: 2, jour: "2026-12-07" });
    expect(parseState(saved, S, DAY)).toMatchObject({ fin: 5 + 25 * MIN, sessions: 0, jour: DAY });
    expect(parseState(JSON.stringify({ phase: "pause", reste: 99 * MIN }), S, DAY).reste).toBe(5 * MIN);
  });

  it("clock and minutes", () => {
    expect(clock(25 * MIN)).toBe("25:00");
    expect(clock(1)).toBe("00:01");
    expect(clock(0)).toBe("00:00");
    expect(clock(90 * MIN)).toBe("1:30:00");
    expect(minutesText(40)).toBe("40 min");
    expect(minutesText(75)).toBe("1 h 15");
    expect(minutesText(120)).toBe("2 h");
  });
});

describe("focus sessions finished", () => {
  it("are given with their end, length and topic, also when several ended while asleep", () => {
    const chain = { ...S, enchainer: true };
    let st = setTopic(idle(chain, DAY), "  Rédaction   chapitre 2 ");
    st = start(st, 0);
    const r = tick(st, chain, 25 * MIN + 5 * MIN + 25 * MIN + 1, DAY);
    expect(r.done).toEqual([
      { fin: 25 * MIN, minutes: 25, sujet: "Rédaction chapitre 2" },
      { fin: 55 * MIN, minutes: 25, sujet: "Rédaction chapitre 2" },
    ]);
    expect(tick(start(idle(S, DAY), 0), S, 10 * MIN, DAY).done).toEqual([]);
    expect(parseState(JSON.stringify(st), S, DAY).sujet).toBe("  Rédaction   chapitre 2 ");
  });
});
