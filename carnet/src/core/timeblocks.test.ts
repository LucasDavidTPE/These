import { describe, expect, it } from "vitest";
import { appointmentItem, blockItem, sweptRange, blockKind, hourRange, isBlock, layoutDay, moveBlock, moveTask, resizeBlock, snap, tasksToPlace, toMin, toTime } from "./timeblocks";
import { emptyItem } from "./planning";
import { tasks } from "./journal";

describe("time blocks", () => {
  it("converts and snaps times", () => {
    expect(toMin("09:30")).toBe(570);
    expect(toTime(570)).toBe("09:30");
    expect(toTime(-5)).toBe("00:00");
    expect(toTime(5000)).toBe("23:59");
    expect(snap(577)).toBe(570);
    expect(snap(583)).toBe(585);
  });

  it("makes blocks of tasks and focus sessions, marked for the Frise to leave out", () => {
    const b = blockItem("PH-0042", "2026-12-14", "09:00", 60, "Relire la section 2.3", "tache");
    expect(b).toMatchObject({ id: "PH-0042", titre: "Relire la section 2.3", debut: "2026-12-14", fin: "2026-12-14", heureDebut: "09:00", heureFin: "10:00", lien: { module: "bloc", id: "tache" } });
    expect(isBlock(b)).toBe(true);
    expect(blockKind(b)).toBe("tache");
    const f = blockItem("PH-0043", "2026-12-14", "23:50", 50, "Relire", "concentration");
    expect(f.titre).toBe("Concentration — Relire");
    expect([f.heureDebut, f.heureFin]).toEqual(["23:45", "23:59"]);
    expect(blockKind(f)).toBe("concentration");
    expect(isBlock(emptyItem("PH-0001", "2026-12-14"))).toBe(false);
  });

  it("moves and resizes a block", () => {
    const b = blockItem("PH-0042", "2026-12-14", "09:00", 90, "Relire", "tache");
    expect(moveBlock(b, "2026-12-15", "14:15")).toMatchObject({ debut: "2026-12-15", fin: "2026-12-15", heureDebut: "14:15", heureFin: "15:45" });
    expect(moveBlock(b, "2026-12-15", "23:30")).toMatchObject({ heureDebut: "22:29", heureFin: "23:59" });
    expect(resizeBlock(b, "12:00").heureFin).toBe("12:00");
    expect(resizeBlock(b, "08:00").heureFin).toBe("09:15");
  });

  it("lays out overlapping events side by side", () => {
    const r = layoutDay([
      { item: "a", start: 540, end: 600 },
      { item: "b", start: 570, end: 660 },
      { item: "c", start: 600, end: 630 },
      { item: "d", start: 700, end: 760 },
    ]);
    const by = Object.fromEntries(r.map((p) => [p.item, `${p.lane}/${p.lanes}`]));
    expect(by).toEqual({ a: "0/2", b: "1/2", c: "0/2", d: "0/1" });
  });

  it("widens the hours to the events", () => {
    expect(hourRange([])).toEqual({ from: 8, to: 19 });
    expect(
      hourRange([
        { start: 450, end: 500 },
        { start: 1200, end: 1290 },
      ]),
    ).toEqual({ from: 7, to: 22 });
  });

  it("lists the tasks to place, without those already blocked", () => {
    const notes = {
      "2026-12-13": "## À faire\n- [ ] Hier\n",
      "2026-12-14": "## À faire\n- [ ] Relire la section 2.3\n- [x] Fait\n- [ ] Répondre au mail\n",
      "2026-12-15": "## À faire\n- [ ] Relire la section 2.3\n- [ ] Calibrer\n",
    };
    const blocks = [blockItem("PH-0001", "2026-12-15", "09:00", 60, "Répondre au mail", "concentration")];
    expect(tasksToPlace(notes, Object.keys(notes), "2026-12-14", blocks).map((t) => `${t.day} ${t.text}`)).toEqual(["2026-12-14 Relire la section 2.3", "2026-12-15 Calibrer"]);
  });

  it("moves a task from one note to another", () => {
    const from = "## À faire\n- [ ] A\n- [ ] B\n";
    const line = tasks(from).find((t) => t.text === "B")!.line;
    const r = moveTask(from, line, "## À faire\n- [ ] C\n");
    expect(tasks(r.from).map((t) => t.text)).toEqual(["A"]);
    expect(tasks(r.to).map((t) => t.text)).toEqual(["C", "B"]);
    expect(moveTask(from, 99, "x")).toEqual({ from, to: "x" });
  });

  it("makes an appointment: a timed item, not a block, with its place", () => {
    const a = appointmentItem("PH-0009", "2026-12-14", "10:00", 90, "  Réunion avec le directeur ", "reunion", " Bureau 214 ");
    expect(a).toMatchObject({ id: "PH-0009", debut: "2026-12-14", fin: "2026-12-14", heureDebut: "10:00", heureFin: "11:30", titre: "Réunion avec le directeur", categorie: "reunion", notes: "Lieu : Bureau 214", lien: null });
    expect(isBlock(a)).toBe(false);
    expect(appointmentItem("PH-1", "2026-12-14", "23:50", 60, "").titre).toBe("Rendez-vous");
    expect(appointmentItem("PH-1", "2026-12-14", "23:50", 60, "x").heureFin).toBe("23:59");
    expect(appointmentItem("PH-1", "2026-12-14", "09:00", 5, "x").heureFin).toBe("09:15");
  });

  it("turns a drag on a day into a range snapped to 15 minutes, either direction", () => {
    expect(sweptRange(9 * 60 + 7, 10 * 60 + 20)).toEqual({ start: 9 * 60, minutes: 90 });
    expect(sweptRange(10 * 60 + 20, 9 * 60 + 7)).toEqual({ start: 9 * 60, minutes: 90 });
    expect(sweptRange(600, 600)).toEqual({ start: 600, minutes: 15 });
    expect(sweptRange(-30, 20)).toEqual({ start: 0, minutes: 30 });
  });
});
