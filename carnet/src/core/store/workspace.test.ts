import { describe, expect, it } from "vitest";
import { FakeRemote } from "./fake-remote";
import { gitBlobSha } from "./files";
import { MemoryLocalStore } from "./local";
import { OfflineError, type Remote } from "./remote";
import { CONFLICTS_DIR, Workspace } from "./workspace";

const NOW = new Date(2026, 10, 28, 14, 30, 5).getTime();

async function device(remote: Remote | null, local = new MemoryLocalStore()) {
  const ws = await Workspace.open(local, { now: () => NOW, autoSyncDelay: null, device: "test" });
  if (remote) await ws.attach(remote, "lucas/donnees@main");
  return { ws, local };
}

describe("gitBlobSha", () => {
  it("matches git hash-object", async () => {
    // printf 'hello\n' | git hash-object --stdin
    expect(await gitBlobSha("hello\n", "utf-8")).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
    // Empty blob, well known.
    expect(await gitBlobSha("", "utf-8")).toBe("e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
    // UTF-8 bytes, not characters: printf 'é' | git hash-object --stdin
    expect(await gitBlobSha("é", "utf-8")).toBe("4b04fff51468d8ab5201ab02b725dc477bc7cb45");
    expect(await gitBlobSha("w6k=", "base64")).toBe("4b04fff51468d8ab5201ab02b725dc477bc7cb45");
  });
});

describe("Workspace (local)", () => {
  it("writes, reads, lists and persists", async () => {
    const { ws, local } = await device(null);
    await ws.write("journal/2026-11-28.md", "# Jour\n");
    await ws.write("planning/PH-0001.json", "{}\n");
    expect(ws.read("journal/2026-11-28.md")).toBe("# Jour\n");
    expect(ws.list("journal").map((r) => r.path)).toEqual(["journal/2026-11-28.md"]);
    expect(ws.pending()).toBe(2);
    const again = await Workspace.open(local);
    expect(again.read("planning/PH-0001.json")).toBe("{}\n");
  });

  it("ignores a write that changes nothing and refuses paths escaping the workspace", async () => {
    const { ws } = await device(null);
    await ws.write("a.md", "x");
    const v = ws.version;
    await ws.write("a.md", "x");
    expect(ws.version).toBe(v);
    await expect(ws.write("../a.md", "x")).rejects.toThrow(/invalide/);
  });

  it("forgets a never-sent file on removal", async () => {
    const { ws, local } = await device(null);
    await ws.write("boite/a.md", "x");
    await ws.remove("boite/a.md");
    expect(ws.read("boite/a.md")).toBeNull();
    expect(local.files.size).toBe(0);
  });
});

describe("Workspace (sync)", () => {
  it("sends local changes in one commit, then has nothing pending", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("journal/2026-11-28.md", "a");
    await ws.write("planning/PH-0001.json", "{}");
    await ws.sync();
    expect(ws.state.kind).toBe("idle");
    expect(remote.commits).toHaveLength(1);
    expect(remote.content("journal/2026-11-28.md")).toBe("a");
    expect(ws.pending()).toBe(0);
    await ws.sync();
    expect(remote.commits).toHaveLength(1);
  });

  it("costs a single request when nothing changed", async () => {
    const remote = new FakeRemote();
    await remote.apply([{ path: "a.md", content: "1", encoding: "utf-8" }]);
    const { ws } = await device(remote);
    await ws.sync();
    const reads = remote.blobReads;
    await ws.sync();
    expect(remote.blobReads).toBe(reads);
  });

  it("brings another device's changes, including deletions", async () => {
    const remote = new FakeRemote();
    const a = await device(remote);
    const b = await device(remote);
    await a.ws.write("journal/2026-11-28.md", "de A");
    await a.ws.write("boite/x.md", "capture");
    await a.ws.sync();
    await b.ws.sync();
    expect(b.ws.read("journal/2026-11-28.md")).toBe("de A");

    await a.ws.remove("boite/x.md");
    await a.ws.write("journal/2026-11-28.md", "de A, modifié");
    await a.ws.sync();
    await b.ws.sync();
    expect(b.ws.read("boite/x.md")).toBeNull();
    expect(b.ws.read("journal/2026-11-28.md")).toBe("de A, modifié");
    expect(b.ws.pending()).toBe(0);
  });

  it("downloads only the files that changed", async () => {
    const remote = new FakeRemote();
    await remote.apply([
      { path: "a.md", content: "1", encoding: "utf-8" },
      { path: "b.md", content: "2", encoding: "utf-8" },
    ]);
    const { ws } = await device(remote);
    await ws.sync();
    expect(remote.blobReads).toBe(2);
    await remote.apply([{ path: "b.md", content: "3", encoding: "utf-8" }]);
    await ws.sync();
    expect(remote.blobReads).toBe(3);
    expect(ws.read("b.md")).toBe("3");
  });

  it("keeps both versions when a file changed on both devices", async () => {
    const remote = new FakeRemote();
    const a = await device(remote);
    const b = await device(remote);
    await a.ws.write("journal/2026-11-28.md", "base");
    await a.ws.sync();
    await b.ws.sync();

    await a.ws.write("journal/2026-11-28.md", "version A");
    await a.ws.sync();
    await b.ws.write("journal/2026-11-28.md", "version B");
    await b.ws.sync();

    expect(b.ws.state.kind).toBe("idle");
    expect(remote.content("journal/2026-11-28.md")).toBe("version B");
    const copies = b.ws.list(CONFLICTS_DIR);
    expect(copies).toHaveLength(1);
    expect(copies[0]!.path).toBe(`${CONFLICTS_DIR}/2026-11-28T14-30-05/journal/2026-11-28.md`);
    expect(copies[0]!.content).toBe("version A");
    await a.ws.sync();
    expect(a.ws.read("journal/2026-11-28.md")).toBe("version B");
    expect(a.ws.list(CONFLICTS_DIR)).toHaveLength(1);
  });

  it("merges without a conflict copy the files it knows how to merge", async () => {
    const remote = new FakeRemote();
    const merge = (path: string, ours: string, theirs: string) => (path.startsWith("notes/") ? [...new Set([...theirs.split("\n"), ...ours.split("\n")])].sort().join("\n") : null);
    const open = async () => {
      const ws = await Workspace.open(new MemoryLocalStore(), { now: () => NOW, autoSyncDelay: null, device: "test", merge });
      await ws.attach(remote, "lucas/donnees@main");
      return ws;
    };
    const a = await open();
    const b = await open();
    await a.write("notes/x.txt", "base");
    await a.sync();
    await b.sync();
    await a.write("notes/x.txt", "base\nde A");
    await a.sync();
    await b.write("notes/x.txt", "base\nde B");
    await b.sync();
    expect(b.list(CONFLICTS_DIR)).toHaveLength(0);
    expect(remote.content("notes/x.txt")).toBe("base\nde A\nde B");
    await a.sync();
    expect(a.read("notes/x.txt")).toBe("base\nde A\nde B");
    expect(a.pending() + b.pending()).toBe(0);
  });

  it("does not create a conflict copy when both devices wrote the same thing", async () => {
    const remote = new FakeRemote();
    const a = await device(remote);
    const b = await device(remote);
    await a.ws.write("x.md", "pareil");
    await b.ws.write("x.md", "pareil");
    await a.ws.sync();
    await b.ws.sync();
    expect(b.ws.list(CONFLICTS_DIR)).toHaveLength(0);
    expect(b.ws.pending()).toBe(0);
  });

  it("retries when another device pushed between pull and push", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("a.md", "mien");
    remote.beforeCommit = () => remote.apply([{ path: "b.md", content: "autre appareil", encoding: "utf-8" }]);
    await ws.sync();
    expect(ws.state.kind).toBe("idle");
    expect(remote.content("a.md")).toBe("mien");
    expect(ws.read("b.md")).toBe("autre appareil");
  });

  it("a modification on one device wins over a deletion on the other", async () => {
    const remote = new FakeRemote();
    const a = await device(remote);
    const b = await device(remote);
    await a.ws.write("p.json", "v1");
    await a.ws.sync();
    await b.ws.sync();
    await b.ws.remove("p.json");
    await a.ws.write("p.json", "v2");
    await a.ws.sync();
    await b.ws.sync();
    expect(b.ws.read("p.json")).toBe("v2");
    expect(remote.content("p.json")).toBe("v2");
  });

  it("keeps a file edited here that another device deleted", async () => {
    const remote = new FakeRemote();
    const a = await device(remote);
    const b = await device(remote);
    await a.ws.write("p.json", "v1");
    await a.ws.sync();
    await b.ws.sync();
    await a.ws.remove("p.json");
    await a.ws.sync();
    await b.ws.write("p.json", "v2");
    await b.ws.sync();
    expect(remote.content("p.json")).toBe("v2");
  });

  it("keeps a change made during the push pending", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("a.md", "1");
    remote.beforeCommit = async () => {
      await ws.write("a.md", "2");
    };
    await ws.sync();
    expect(remote.content("a.md")).toBe("1");
    expect(ws.pending()).toBe(1);
    await ws.sync();
    expect(remote.content("a.md")).toBe("2");
    expect(ws.pending()).toBe(0);
  });

  it("splits a large import into several commits", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.writeMany(Array.from({ length: 650 }, (_, i) => ({ path: `bibliotheque/references/BIB-${i}.json`, content: `{"n":${i}}` })));
    await ws.sync();
    expect(remote.commits.map((c) => c.paths.length)).toEqual([300, 300, 50]);
    expect(ws.pending()).toBe(0);
  });

  it("sends everything again when attached to another repository", async () => {
    const first = new FakeRemote();
    const local = new MemoryLocalStore();
    const { ws } = await device(first, local);
    await ws.write("a.md", "1");
    await ws.sync();
    const second = new FakeRemote();
    await ws.attach(second, "lucas/autre@main");
    expect(ws.pending()).toBe(1);
    await ws.sync();
    expect(second.content("a.md")).toBe("1");
  });

  it("reports offline without losing anything", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("a.md", "1");
    remote.snapshot = async () => {
      throw new OfflineError();
    };
    await ws.sync();
    expect(ws.state.kind).toBe("offline");
    expect(ws.pending()).toBe(1);
  });

  it("concurrent sync calls share one run", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("a.md", "1");
    await Promise.all([ws.sync(), ws.sync(), ws.sync()]);
    expect(remote.commits).toHaveLength(1);
  });

  it("does not download photos during a sync, only when shown, then keeps them", async () => {
    const remote = new FakeRemote();
    await remote.apply([
      { path: "journal/a.md", content: "texte", encoding: "utf-8" },
      { path: "bibliotheque/photos/BIB-001/p1.jpg", content: "AAEC", encoding: "base64" },
    ]);
    const local = new MemoryLocalStore();
    const { ws } = await device(remote, local);
    await ws.sync();
    expect(remote.blobReads).toBe(1);
    expect(ws.isLazy("bibliotheque/photos/BIB-001/p1.jpg")).toBe(true);
    expect(ws.exists("bibliotheque/photos/BIB-001/p1.jpg")).toBe(true);
    const [x, y] = await Promise.all([ws.readBinary("bibliotheque/photos/BIB-001/p1.jpg"), ws.readBinary("bibliotheque/photos/BIB-001/p1.jpg")]);
    expect(x).toBe("AAEC");
    expect(y).toBe("AAEC");
    expect(remote.blobReads).toBe(2);
    expect(ws.isLazy("bibliotheque/photos/BIB-001/p1.jpg")).toBe(false);
    // Kept on the device: no new download after a restart.
    const again = await Workspace.open(local, { autoSyncDelay: null });
    expect(await again.readBinary("bibliotheque/photos/BIB-001/p1.jpg")).toBe("AAEC");
    expect(ws.pending()).toBe(0);
  });

  it("sends a photo taken here and moves a lazy photo by downloading it first", async () => {
    const remote = new FakeRemote();
    const a = await device(remote);
    await a.ws.write("bibliotheque/photos/BIB-001/p1.jpg", "AAEC");
    await a.ws.sync();
    expect(remote.content("bibliotheque/photos/BIB-001/p1.jpg")).toBe("AAEC");
    const b = await device(remote);
    await b.ws.sync();
    await b.ws.move("bibliotheque/photos/BIB-001/p1.jpg", "bibliotheque/photos/BIB-002/p1.jpg");
    await b.ws.sync();
    expect(remote.content("bibliotheque/photos/BIB-002/p1.jpg")).toBe("AAEC");
    expect(remote.content("bibliotheque/photos/BIB-001/p1.jpg")).toBeUndefined();
  });
});

describe("undoing a deletion not sent yet", () => {
  it("brings the file back as it was, with nothing to send", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("journal/2026-11-28.md", "# Jour\n");
    await ws.sync();
    await ws.remove("journal/2026-11-28.md");
    expect(ws.exists("journal/2026-11-28.md")).toBe(false);
    expect(await ws.unremove("journal/2026-11-28.md")).toBe(true);
    expect(ws.read("journal/2026-11-28.md")).toBe("# Jour\n");
    expect(ws.pending()).toBe(0);
    expect(await ws.unremove("journal/2026-11-28.md")).toBe(false);
  });

  it("a change made before the deletion is sent after the undo", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("journal/2026-11-28.md", "# Jour\n");
    await ws.sync();
    await ws.write("journal/2026-11-28.md", "# Jour modifié\n");
    await ws.remove("journal/2026-11-28.md");
    await ws.unremove("journal/2026-11-28.md");
    await ws.sync();
    expect(remote.content("journal/2026-11-28.md")).toBe("# Jour modifié\n");
  });

  it("put back while the deletion is being sent: sent again", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("journal/2026-11-28.md", "# Jour\n");
    await ws.sync();
    await ws.remove("journal/2026-11-28.md");
    remote.beforeCommit = async () => {
      await ws.unremove("journal/2026-11-28.md");
    };
    await ws.sync();
    expect(remote.content("journal/2026-11-28.md")).toBeUndefined();
    expect(ws.pending()).toBe(1);
    await ws.sync();
    expect(remote.content("journal/2026-11-28.md")).toBe("# Jour\n");
  });

  it("reads a blob of the repository by its SHA, null without one", async () => {
    const remote = new FakeRemote();
    const { ws } = await device(remote);
    await ws.write("a.md", "x\n");
    await ws.sync();
    expect(await ws.readRemoteBlob(remote.tree.get("a.md")!.sha, "utf-8")).toBe("x\n");
    await ws.attach(null);
    expect(await ws.readRemoteBlob("abc", "utf-8")).toBeNull();
  });
});
