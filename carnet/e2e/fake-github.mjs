/**
 * A fake GitHub repository behind `page.route("https://api.github.com/**")`: the endpoints the
 * Carnet uses (branch, commits, trees, blobs, history), with real commit semantics, so that the
 * connected mode can be tested in a browser without the network.
 */
import { createHash } from "node:crypto";

/** The real git blob id, as the Carnet computes it (so that « same content » is recognised). */
const blobSha = (s) => {
  const bytes = Buffer.from(s, "utf8");
  return createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes])).digest("hex");
};
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const unb64 = (s) => Buffer.from(s, "base64").toString("utf8");
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, "0");
};

export class FakeGitHub {
  constructor(owner = "lucas", repo = "donnees") {
    this.base = `https://api.github.com/repos/${owner}/${repo}`;
    this.commits = []; // { sha, parent, message, date, files: Map }
    this.trees = new Map(); // sha → Map
    this.blobs = new Map(); // sha → content
    this.n = 0;
  }

  get head() {
    return this.commits.at(-1) ?? null;
  }

  /** A commit made by « another device »: path → content, or null to delete. */
  push(changes, message = "Carnet : envoi", date = new Date().toISOString()) {
    const files = new Map(this.head?.files ?? []);
    for (const [p, c] of Object.entries(changes)) {
      if (c === null) files.delete(p);
      else files.set(p, c);
    }
    return this.addCommit(files, message, date);
  }

  addCommit(files, message, date = new Date().toISOString()) {
    const sha = `c${++this.n}${hash(message + this.n)}`;
    for (const c of files.values()) this.blobs.set(blobSha(c), c);
    this.trees.set(`t${sha}`, files);
    this.commits.push({ sha, parent: this.head?.sha ?? null, message, date, files });
    return sha;
  }

  content(path) {
    return this.head?.files.get(path);
  }

  byCommit(sha) {
    return this.commits.find((c) => c.sha === sha);
  }

  /** Playwright route handler. `down`: the network is cut (every request fails). */
  async handle(route) {
    if (this.down) return route.abort("internetdisconnected");
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(new URL(this.base).pathname, "");
    const method = req.method();
    const body = req.postData() ? JSON.parse(req.postData()) : undefined;
    const [status, data] = this.answer(method, path, url.searchParams, body);
    await route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: data === null ? "" : JSON.stringify(data) });
  }

  answer(method, path, q, body) {
    if (method === "GET" && path === "") return [200, { default_branch: "main", permissions: { push: true }, private: true, full_name: "lucas/donnees" }];
    if (method === "GET" && path === "/git/ref/heads/main") return this.head ? [200, { object: { sha: this.head.sha } }] : [409, { message: "Git Repository is empty." }];
    let m;
    if (method === "GET" && (m = /^\/git\/commits\/(\w+)$/.exec(path))) return this.byCommit(m[1]) ? [200, { tree: { sha: `t${m[1]}` } }] : [404, { message: "Not Found" }];
    if (method === "GET" && (m = /^\/git\/trees\/(\w+)$/.exec(path))) {
      const files = this.trees.get(m[1]);
      return files ? [200, { truncated: false, tree: [...files].map(([p, c]) => ({ path: p, type: "blob", sha: blobSha(c) })) }] : [404, { message: "Not Found" }];
    }
    if (method === "GET" && (m = /^\/git\/blobs\/(\w+)$/.exec(path))) return this.blobs.has(m[1]) ? [200, { content: b64(this.blobs.get(m[1])), encoding: "base64" }] : [404, { message: "Not Found" }];
    if (method === "POST" && path === "/git/blobs") {
      const c = unb64(body.content);
      this.blobs.set(blobSha(c), c);
      return [201, { sha: blobSha(c) }];
    }
    if (method === "POST" && path === "/git/trees") {
      const files = new Map(this.trees.get(body.base_tree) ?? []);
      for (const e of body.tree) {
        if (e.sha === null) files.delete(e.path);
        else {
          const c = e.content ?? this.blobs.get(e.sha);
          this.blobs.set(blobSha(c), c);
          files.set(e.path, c);
        }
      }
      const sha = `t${hash(JSON.stringify([...files]))}${++this.n}`;
      this.trees.set(sha, files);
      return [201, { sha }];
    }
    if (method === "POST" && path === "/git/commits") {
      const sha = `c${++this.n}${hash(body.message)}`;
      this.pending = { sha, parent: body.parents[0], message: body.message, date: new Date().toISOString(), files: this.trees.get(body.tree) };
      this.trees.set(`t${sha}`, this.pending.files);
      return [201, { sha }];
    }
    if (method === "PATCH" && path === "/git/refs/heads/main") {
      if (!this.pending || this.pending.sha !== body.sha || this.pending.parent !== this.head?.sha) return [422, { message: "Update is not a fast forward" }];
      this.commits.push(this.pending);
      this.pending = null;
      return [200, {}];
    }
    // History.
    if (method === "GET" && path === "/commits") {
      const limit = Number(q.get("per_page") ?? 30);
      const file = q.get("path");
      const list = [...this.commits].reverse().filter((c) => {
        if (!file) return true;
        const before = c.parent ? this.byCommit(c.parent)?.files.get(file) : undefined;
        return before !== c.files.get(file);
      });
      return [200, list.slice(0, limit).map((c) => ({ sha: c.sha, commit: { message: c.message, author: { date: c.date } } }))];
    }
    if (method === "GET" && (m = /^\/commits\/(\w+)$/.exec(path))) {
      const c = this.byCommit(m[1]);
      if (!c) return [404, { message: "Not Found" }];
      const before = c.parent ? this.byCommit(c.parent).files : new Map();
      const files = [...new Set([...before.keys(), ...c.files.keys()])]
        .filter((p) => before.get(p) !== c.files.get(p))
        .map((p) => ({ filename: p, status: !c.files.has(p) ? "removed" : before.has(p) ? "modified" : "added" }));
      return [200, { sha: c.sha, parents: c.parent ? [{ sha: c.parent }] : [], commit: { message: c.message, author: { date: c.date } }, files }];
    }
    if (method === "GET" && (m = /^\/contents\/(.+)$/.exec(path))) {
      const c = this.byCommit(q.get("ref"));
      const p = decodeURIComponent(m[1]);
      const content = c?.files.get(p);
      return content === undefined ? [404, { message: "Not Found" }] : [200, { sha: blobSha(content), content: b64(content) }];
    }
    return [404, { message: `Not Found (${method} ${path})` }];
  }
}
