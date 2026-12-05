import { describe, expect, it } from "vitest";
import { memo } from "./memo";
import { planning } from "./views";
import { MemoryLocalStore } from "./store/local";
import { Workspace } from "./store/workspace";

describe("memo", () => {
  it("keeps a result until the version changes", () => {
    const ws = { version: 1 };
    let n = 0;
    const f = () => ++n;
    expect(memo(ws, "k", f)).toBe(1);
    expect(memo(ws, "k", f)).toBe(1);
    ws.version = 2;
    expect(memo(ws, "k", f)).toBe(2);
  });

  it("computes every time without a version", () => {
    let n = 0;
    const ws = {};
    memo(ws, "k", () => ++n);
    memo(ws, "k", () => ++n);
    expect(n).toBe(2);
  });

  it("sees a write in the workspace views", async () => {
    const ws = await Workspace.open(new MemoryLocalStore());
    const before = planning(ws);
    expect(planning(ws)).toBe(before);
    await ws.write("planning/PH-0001.json", JSON.stringify({ id: "PH-0001", titre: "Essai", debut: "2026-12-01", fin: "2026-12-02" }));
    const after = planning(ws);
    expect(after).not.toBe(before);
    expect(after.items.map((i) => i.titre)).toEqual(["Essai"]);
  });
});
