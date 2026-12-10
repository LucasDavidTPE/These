import { describe, expect, it } from "vitest";
import { glance, greeting } from "./welcome";

describe("welcome", () => {
  it("greets for the time of day", () => {
    expect(greeting(3)).toBe("Bonne nuit");
    expect(greeting(8)).toBe("Bonjour");
    expect(greeting(14)).toBe("Bon après-midi");
    expect(greeting(20)).toBe("Bonsoir");
  });

  it("sums up the day in chips, leaving out what is empty", () => {
    expect(glance({ open: 0, done: 0, meetings: 0, focus: 0, next: null })).toEqual([]);
    expect(glance({ open: 3, done: 1, meetings: 2, focus: 75, next: { title: "Comité de suivi", days: 12 } }).map((c) => c.text)).toEqual([
      "3 tâches à faire · 1 faite",
      "2 rendez-vous",
      "1 h 15 de concentration",
      "Comité de suivi dans 12 j",
    ]);
    expect(glance({ open: 0, done: 4, meetings: 1, focus: 0, next: { title: "Rendu", days: 1 } }).map((c) => c.text)).toEqual(["tout est fait (4)", "1 rendez-vous", "Rendu demain"]);
    expect(glance({ open: 1, done: 0, meetings: 0, focus: 0, next: { title: "Rendu", days: 0 } }).map((c) => c.text)).toEqual(["1 tâche à faire", "Rendu aujourd'hui"]);
  });
});
