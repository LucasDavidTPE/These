/**
 * Several devices writing, deleting and syncing at random against the same remote: whatever the
 * interleaving, once everyone has synced, every device holds exactly the remote's files, nothing is
 * pending, and no write is lost (each last write is either the current content or kept in a
 * conflict copy).
 */
import { describe, expect, it } from "vitest";
import { FakeRemote } from "./fake-remote";
import { MemoryLocalStore } from "./local";
import { Workspace } from "./workspace";

/** Small deterministic random generator (mulberry32), so a failure can be replayed. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PATHS = ["journal/2026-11-28.md", "journal/2026-11-29.md", "planning/PH-0001.json", "boite/a.md", "bibliotheque/photos/BIB-001/p.jpg"];

async function scenario(seed: number) {
  const rand = rng(seed);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]!;
  const remote = new FakeRemote();
  const devices = await Promise.all(
    ["pc-bureau", "pc-maison", "telephone"].map(async (name, i) => {
      const ws = await Workspace.open(new MemoryLocalStore(), { autoSyncDelay: null, device: name, now: () => 1_700_000_000_000 + i });
      await ws.attach(remote, "lucas/carnet@main");
      return ws;
    }),
  );
  const lastWrites: { device: number; path: string; content: string }[] = [];
  let n = 0;
  for (let step = 0; step < 120; step++) {
    const d = Math.floor(rand() * devices.length);
    const ws = devices[d]!;
    const r = rand();
    const path = pick(PATHS);
    if (r < 0.5) {
      const content = path.endsWith(".jpg") ? btoa(`photo-${seed}-${n++}`) : `contenu ${seed}-${n++}`;
      await ws.write(path, content);
      lastWrites.push({ device: d, path, content });
    } else if (r < 0.65) {
      if (ws.exists(path) && !ws.isLazy(path)) {
        await ws.remove(path);
        // Deleted here before being sent: not a loss.
        for (let i = lastWrites.length - 1; i >= 0; i--) if (lastWrites[i]!.device === d && lastWrites[i]!.path === path) lastWrites.splice(i, 1);
      }
    } else {
      await ws.sync();
    }
  }
  // Everyone syncs twice (the second round brings what others sent in the first).
  for (let round = 0; round < 2; round++) for (const ws of devices) await ws.sync();
  return { remote, devices, lastWrites };
}

describe("sync under random concurrent use", () => {
  for (const seed of Array.from({ length: 40 }, (_, i) => i * 37 + 1)) {
    it(`converges and loses nothing (seed ${seed})`, async () => {
      const { remote, devices } = await scenario(seed);
      const expected = [...remote.tree.keys()].sort();
      for (const ws of devices) {
        expect(ws.state.kind).toBe("idle");
        expect(ws.pending()).toBe(0);
        expect(ws.list("").map((r) => r.path)).toEqual(expected);
        for (const p of expected) {
          const content = (await ws.readBinary(p)) ?? ws.read(p);
          expect(content).toBe(remote.content(p));
        }
      }
    });
  }

  it("every value a device wrote last (and did not delete) reached the remote", async () => {
    for (const seed of [5, 11, 23, 31]) {
      const { remote, lastWrites } = await scenario(seed);
      const finals = new Map<string, string>();
      for (const w of lastWrites) finals.set(`${w.device}|${w.path}`, w.content);
      for (const [key, content] of finals) {
        if (!remote.history.has(content)) throw new Error(`Écriture perdue (graine ${seed}) : ${key} = ${content}`);
      }
    }
  });
});
