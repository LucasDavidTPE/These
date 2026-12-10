import { describe, expect, it } from "vitest";
import { GitHubRemote, parseRepo } from "./github";
import { AuthError, OfflineError, RemoteMovedError } from "./remote";

interface Call {
  method: string;
  url: string;
  body: unknown;
  headers: Record<string, string>;
}

/** Minimal fake of the GitHub REST API: routes "METHOD /path" to a status and a body. */
function fakeApi(routes: Record<string, (body: unknown) => [number, unknown]>) {
  const calls: Call[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const path = url.replace("https://api.github.com/repos/lucas/donnees", "");
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body, headers: init?.headers as Record<string, string> });
    const route = routes[`${method} ${path}`];
    if (!route) return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    const [status, data] = route(body);
    return new Response(data === null ? null : JSON.stringify(data), { status });
  };
  return { calls, fetchFn };
}

const cfg = { owner: "lucas", repo: "donnees", branch: "main", token: "jeton" };
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

describe("GitHubRemote", () => {
  it("lists the files of the branch head", async () => {
    const api = fakeApi({
      "GET /git/ref/heads/main": () => [200, { object: { sha: "c1" } }],
      "GET /git/commits/c1": () => [200, { tree: { sha: "t1" } }],
      "GET /git/trees/t1?recursive=1": () => [
        200,
        {
          truncated: false,
          tree: [
            { path: "journal", type: "tree", sha: "d" },
            { path: "journal/2026-11-28.md", type: "blob", sha: "b1" },
          ],
        },
      ],
    });
    const snap = await new GitHubRemote(cfg, api.fetchFn).snapshot();
    expect(snap.head).toBe("c1");
    expect([...snap.files]).toEqual([["journal/2026-11-28.md", "b1"]]);
    expect(api.calls[0]!.headers.Authorization).toBe("Bearer jeton");
  });

  it("treats an empty repository as empty", async () => {
    const api = fakeApi({ "GET /git/ref/heads/main": () => [409, { message: "Git Repository is empty." }] });
    const snap = await new GitHubRemote(cfg, api.fetchFn).snapshot();
    expect(snap).toEqual({ head: "", files: new Map() });
  });

  it("decodes text blobs as UTF-8", async () => {
    const api = fakeApi({ "GET /git/blobs/b1": () => [200, { encoding: "base64", content: b64("Thèse — été\n").replace(/(.{8})/g, "$1\n") }] });
    expect(await new GitHubRemote(cfg, api.fetchFn).readBlob("b1", "utf-8")).toBe("Thèse — été\n");
  });

  it("commits a batch: inline text, deletions, then a fast-forward of the branch", async () => {
    const api = fakeApi({
      "GET /git/commits/c1": () => [200, { tree: { sha: "t1" } }],
      "POST /git/blobs": () => [201, { sha: "blob-photo" }],
      "POST /git/trees": () => [201, { sha: "t2" }],
      "POST /git/commits": () => [201, { sha: "c2" }],
      "PATCH /git/refs/heads/main": () => [200, {}],
    });
    const head = await new GitHubRemote(cfg, api.fetchFn).commit(
      "c1",
      [
        { path: "journal/2026-11-28.md", content: "# Jour\n", encoding: "utf-8" },
        { path: "boite/photo.jpg", content: "AAEC", encoding: "base64" },
        { path: "boite/vieux.md", delete: true },
      ],
      "Carnet : test",
    );
    expect(head).toBe("c2");
    const tree = api.calls.find((c) => c.url.endsWith("/git/trees"))!.body as { base_tree: string; tree: unknown[] };
    expect(tree.base_tree).toBe("t1");
    expect(tree.tree).toEqual([
      { path: "journal/2026-11-28.md", mode: "100644", type: "blob", content: "# Jour\n" },
      { path: "boite/photo.jpg", mode: "100644", type: "blob", sha: "blob-photo" },
      { path: "boite/vieux.md", mode: "100644", type: "blob", sha: null },
    ]);
    const commit = api.calls.find((c) => c.url.endsWith("/git/commits") && c.method === "POST")!.body;
    expect(commit).toEqual({ message: "Carnet : test", tree: "t2", parents: ["c1"] });
    expect(api.calls.at(-1)!.body).toEqual({ sha: "c2", force: false });
  });

  it("reports a moved branch so that the caller pulls and retries", async () => {
    const api = fakeApi({
      "GET /git/commits/c1": () => [200, { tree: { sha: "t1" } }],
      "POST /git/trees": () => [201, { sha: "t2" }],
      "POST /git/commits": () => [201, { sha: "c2" }],
      "PATCH /git/refs/heads/main": () => [422, { message: "Update is not a fast forward" }],
    });
    await expect(new GitHubRemote(cfg, api.fetchFn).commit("c1", [{ path: "a.md", content: "x", encoding: "utf-8" }], "m")).rejects.toBeInstanceOf(RemoteMovedError);
  });

  it("creates the first commit of an empty repository", async () => {
    const api = fakeApi({
      "PUT /contents/.carnet.json": () => [201, { commit: { sha: "c0" } }],
      "GET /git/commits/c0": () => [200, { tree: { sha: "t0" } }],
      "POST /git/trees": () => [201, { sha: "t1" }],
      "POST /git/commits": () => [201, { sha: "c1" }],
      "PATCH /git/refs/heads/main": () => [200, {}],
    });
    const head = await new GitHubRemote(cfg, api.fetchFn).commit("", [{ path: "a.md", content: "x", encoding: "utf-8" }], "m");
    expect(head).toBe("c1");
    expect((api.calls.find((c) => c.url.endsWith("/git/commits") && c.method === "POST")!.body as { parents: string[] }).parents).toEqual(["c0"]);
  });

  it("uses the default branch when none is given, and checks write access", async () => {
    const api = fakeApi({ "GET ": () => [200, { default_branch: "principal", permissions: { push: true }, private: true, full_name: "lucas/donnees" }] });
    const r = new GitHubRemote({ ...cfg, branch: "" }, api.fetchFn);
    expect(await r.info()).toEqual({ defaultBranch: "principal", canPush: true, isPrivate: true, fullName: "lucas/donnees" });
  });

  it("explains refused tokens and missing network in French", async () => {
    const refused = fakeApi({ "GET /git/ref/heads/main": () => [401, { message: "Bad credentials" }] });
    await expect(new GitHubRemote(cfg, refused.fetchFn).snapshot()).rejects.toBeInstanceOf(AuthError);
    const offline = new GitHubRemote(cfg, async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(offline.snapshot()).rejects.toBeInstanceOf(OfflineError);
  });

  it("understands « owner/repo » and GitHub addresses", () => {
    expect(parseRepo("LucasDavidTPE/these-carnet")).toEqual({ owner: "LucasDavidTPE", repo: "these-carnet" });
    expect(parseRepo(" https://github.com/LucasDavidTPE/these-carnet.git ")).toEqual({ owner: "LucasDavidTPE", repo: "these-carnet" });
    expect(parseRepo("these-carnet")).toBeNull();
  });
});

describe("GitHubRemote history", () => {
  it("versions of a file, newest first", async () => {
    const api = fakeApi({
      "GET /commits?sha=main&path=journal%2F2026-11-28.md&per_page=30": () => [
        200,
        [
          { sha: "c3", commit: { message: "Carnet : journal (PC)", author: { date: "2026-11-28T18:00:00Z" } } },
          { sha: "c1", commit: { message: "Carnet : journal (téléphone)", author: { date: "2026-11-28T08:00:00Z" } } },
        ],
      ],
    });
    expect(await new GitHubRemote(cfg, api.fetchFn).fileHistory("journal/2026-11-28.md")).toEqual([
      { commit: "c3", date: "2026-11-28T18:00:00Z", message: "Carnet : journal (PC)" },
      { commit: "c1", date: "2026-11-28T08:00:00Z", message: "Carnet : journal (téléphone)" },
    ]);
  });

  it("content at a version (null where the file did not exist)", async () => {
    const api = fakeApi({
      "GET /contents/journal/2026-11-28.md?ref=c1": () => [200, { sha: "b1", content: `${b64("# Note — été\n").slice(0, 8)}\n${b64("# Note — été\n").slice(8)}` }],
      "GET /contents/bibliotheque/paragraphes/a%20b.md?ref=c0": () => [404, { message: "Not Found" }],
    });
    const gh = new GitHubRemote(cfg, api.fetchFn);
    expect(await gh.readAt("journal/2026-11-28.md", "c1", "utf-8")).toBe("# Note — été\n");
    expect(await gh.readAt("bibliotheque/paragraphes/a b.md", "c0", "utf-8")).toBeNull();
  });

  it("files deleted by the recent commits, with the commit before", async () => {
    const api = fakeApi({
      "GET /commits?sha=main&per_page=30": () => [200, [{ sha: "c3" }, { sha: "c2" }, { sha: "c1" }]],
      "GET /commits/c3": () => [
        200,
        {
          sha: "c3",
          parents: [{ sha: "c2" }],
          commit: { message: "Carnet : suppression", author: { date: "2026-11-28T18:00:00Z" } },
          files: [
            { filename: "capture/a.md", status: "removed" },
            { filename: "journal/x.md", status: "modified" },
          ],
        },
      ],
      "GET /commits/c2": () => [200, { sha: "c2", parents: [{ sha: "c1" }], commit: { message: "m", author: { date: "2026-11-27T18:00:00Z" } }, files: [] }],
      "GET /commits/c1": () => [200, { sha: "c1", parents: [], commit: { message: "first", author: { date: "2026-11-26T18:00:00Z" } }, files: [{ filename: "z.md", status: "removed" }] }],
    });
    expect(await new GitHubRemote(cfg, api.fetchFn).recentRemovals()).toEqual([{ path: "capture/a.md", commit: "c3", parent: "c2", date: "2026-11-28T18:00:00Z", message: "Carnet : suppression" }]);
  });
});
