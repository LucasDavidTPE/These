import { describe, expect, it } from "vitest";
import { closeDay, closingOf, isClosed, nextWorkday } from "./closing";
import { tasks } from "./journal";

const NOTE = [
  "# jeudi 10 décembre 2026",
  "",
  "## À faire",
  "- [x] Lancer l'essai E4",
  "- [ ] Relire la section 2.3",
  "- [ ] Répondre au mail",
  "- [ ] Ranger le bureau",
  "- [ ] Calibrer le capteur",
  "",
  "## Notes",
  "",
  "Essai lancé.",
  "",
].join("\n");

describe("closing the day", () => {
  it("finds the next working day", () => {
    expect(nextWorkday("2026-12-10")).toBe("2026-12-11"); // jeudi → vendredi
    expect(nextWorkday("2026-12-11")).toBe("2026-12-14"); // vendredi → lundi
    expect(nextWorkday("2026-12-12")).toBe("2026-12-14"); // samedi → lundi
  });

  it("applies each fate and keeps a trace", () => {
    const lines = Object.fromEntries(tasks(NOTE).map((t) => [t.text, t.line]));
    const r = closeDay(NOTE, { [lines["Répondre au mail"]!]: "fait", [lines["Ranger le bureau"]!]: "abandon", [lines["Calibrer le capteur"]!]: "plus-tard" }, "Bonne journée, E4 tient.");
    expect(r.tomorrow).toEqual(["Relire la section 2.3"]);
    expect(r.later).toEqual(["Calibrer le capteur"]);
    expect(tasks(r.today).map((t) => `${t.done ? "x" : " "} ${t.text}`)).toEqual(["x Lancer l'essai E4", "x Répondre au mail"]);
    expect(r.today).toContain("Essai lancé.\n\nBonne journée, E4 tient.");
    expect(isClosed(r.today)).toBe(true);
    expect(closingOf(r.today)).toEqual({ reported: ["Relire la section 2.3"], later: ["Calibrer le capteur"], dropped: ["Ranger le bureau"] });
    expect(r.today.trimEnd().endsWith("- Dans la boîte : Calibrer le capteur")).toBe(true);
  });

  it("sends undecided tasks to tomorrow, and says so when nothing is left", () => {
    const r = closeDay(NOTE, {});
    expect(r.tomorrow).toEqual(["Relire la section 2.3", "Répondre au mail", "Ranger le bureau", "Calibrer le capteur"]);
    const done = closeDay("# x\n\n## À faire\n- [x] Fini\n", {});
    expect(done.tomorrow).toEqual([]);
    expect(done.today).toContain("## Fermeture\n\n- Rien à reporter.");
    expect(closingOf(done.today)).toEqual({ reported: [], later: [], dropped: [] });
    expect(closingOf("# x\n")).toBeNull();
  });

  it("adds to the same section when closing again", () => {
    const first = closeDay(NOTE, {});
    const again = closeDay(first.today.replace("## Notes", "## À faire\n- [ ] Une dernière chose\n\n## Notes"), {});
    expect(again.tomorrow).toEqual(["Une dernière chose"]);
    expect(again.today.match(/## Fermeture/g)).toHaveLength(1);
    expect(closingOf(again.today)!.reported).toEqual(["Relire la section 2.3", "Répondre au mail", "Ranger le bureau", "Calibrer le capteur", "Une dernière chose"]);
  });
});
