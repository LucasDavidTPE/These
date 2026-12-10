import { describe, expect, it } from "vitest";
import { tasks } from "./journal";
import { addActions, minutesActions } from "./minutes";

describe("meeting minutes", () => {
  it("finds the actions however they are written", () => {
    const notes = [
      "Point sur les essais E3 et E4.",
      "- [ ] Refaire E4 à −15 °C",
      "→ Envoyer les courbes au partenaire",
      "-> Lire Dubois 2021",
      "TODO: commander des éprouvettes",
      "Action : réserver l'enceinte",
      "- [x] déjà fait",
      "→ Envoyer les courbes au partenaire",
    ].join("\n");
    expect(minutesActions(notes)).toEqual(["Refaire E4 à −15 °C", "Envoyer les courbes au partenaire", "Lire Dubois 2021", "commander des éprouvettes", "réserver l'enceinte"]);
    expect(minutesActions("Rien à faire.")).toEqual([]);
  });

  it("adds them to the day's tasks once, with the meeting's date", () => {
    const first = addActions(null, "2026-11-30", ["Refaire E4", "Lire Dubois 2021"], "2026-11-27");
    expect(first.added).toBe(2);
    expect(tasks(first.md).map((t) => t.text)).toEqual(expect.arrayContaining([expect.stringMatching(/^Refaire E4 — réunion du /), expect.stringMatching(/^Lire Dubois 2021 — réunion du /)]));
    const again = addActions(first.md, "2026-11-30", ["Refaire E4", "Nouvelle action"], "2026-11-27");
    expect(again.added).toBe(1);
    expect(tasks(again.md)).toHaveLength(tasks(first.md).length + 1);
  });
});
