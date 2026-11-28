/**
 * Remote = a private GitHub repository, through the REST API (CORS-enabled, so it works from
 * the browser, phone included). Reading costs one request when nothing changed (the branch
 * head); a sync sends all pending changes in a single commit (Git Data API).
 */
import { bytesToBase64, utf8Bytes, type Encoding } from "./files";
import { AuthError, OfflineError, RemoteError, RemoteMovedError, type Change, type Remote, type RemoteSnapshot } from "./remote";

export interface GitHubConfig {
  owner: string;
  repo: string;
  /** Empty: the repository's default branch. */
  branch: string;
  token: string;
}

export interface RepoInfo {
  defaultBranch: string;
  canPush: boolean;
  isPrivate: boolean;
  fullName: string;
}

/** « owner/repo », or a GitHub address of the repository. */
export function parseRepo(s: string): { owner: string; repo: string } | null {
  const m = /^(?:https?:\/\/github\.com\/)?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(s.trim());
  return m ? { owner: m[1]!, repo: m[2]! } : null;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const API = "https://api.github.com";
/** Above this, a text file is sent as a separate blob rather than inline in the tree. */
const INLINE_MAX = 512 * 1024;

export class GitHubRemote implements Remote {
  private branch: string;
  private readonly fetchFn: FetchLike;

  constructor(
    private readonly config: GitHubConfig,
    fetchFn?: FetchLike,
  ) {
    this.branch = config.branch;
    this.fetchFn = fetchFn ?? ((i, init) => fetch(i, init));
  }

  private url(path: string) {
    return `${API}/repos/${encodeURIComponent(this.config.owner)}/${encodeURIComponent(this.config.repo)}${path}`;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
    let res: Response;
    try {
      res = await this.fetchFn(this.url(path), {
        method,
        cache: "no-store",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${this.config.token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new OfflineError();
    }
    let data: unknown = null;
    const text = await res.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: res.status, data: data as T };
  }

  private fail(status: number, data: unknown, context: string): never {
    const message = typeof data === "object" && data && "message" in data ? String((data as { message: unknown }).message) : "";
    if (status === 401) throw new AuthError("Jeton refusé par GitHub (expiré ou révoqué). Créez-en un nouveau dans les réglages.");
    if (status === 403 && /rate limit/i.test(message)) throw new RemoteError("Trop de requêtes vers GitHub : nouvel essai dans quelques minutes.", status);
    if (status === 403) throw new AuthError("Ce jeton n'a pas le droit d'écrire dans le dépôt (permission « Contents : Read and write »).");
    if (status === 404) throw new AuthError("Dépôt introuvable, ou jeton sans accès à ce dépôt.");
    if (status >= 500) throw new OfflineError(`GitHub ne répond pas (${status}).`);
    throw new RemoteError(`${context} : ${message || `erreur ${status}`}`, status);
  }

  /** Checks the repository and the token; fixes the branch if none was given. */
  async info(): Promise<RepoInfo> {
    const { status, data } = await this.call<{ default_branch: string; permissions?: { push?: boolean }; private: boolean; full_name: string }>("GET", "");
    if (status !== 200) this.fail(status, data, "Lecture du dépôt");
    if (!this.branch) this.branch = data.default_branch;
    return { defaultBranch: data.default_branch, canPush: !!data.permissions?.push, isPrivate: data.private, fullName: data.full_name };
  }

  private async ensureBranch() {
    if (!this.branch) await this.info();
  }

  private async headSha(): Promise<string> {
    await this.ensureBranch();
    const { status, data } = await this.call<{ object: { sha: string } }>("GET", `/git/ref/heads/${encodeURIComponent(this.branch)}`);
    if (status === 409) return ""; // empty repository
    if (status === 404) {
      // Empty repository (no branch at all) or wrong branch name.
      const info = await this.info();
      if (info.defaultBranch === this.branch) return "";
      throw new RemoteError(`La branche « ${this.branch} » n'existe pas dans le dépôt.`, 404);
    }
    if (status !== 200) this.fail(status, data, "Lecture de la branche");
    return data.object.sha;
  }

  async snapshot(): Promise<RemoteSnapshot> {
    const head = await this.headSha();
    const files = new Map<string, string>();
    if (!head) return { head, files };
    const commit = await this.call<{ tree: { sha: string } }>("GET", `/git/commits/${head}`);
    if (commit.status !== 200) this.fail(commit.status, commit.data, "Lecture du commit");
    const tree = await this.call<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>("GET", `/git/trees/${commit.data.tree.sha}?recursive=1`);
    if (tree.status !== 200) this.fail(tree.status, tree.data, "Lecture des fichiers");
    for (const e of tree.data.tree) if (e.type === "blob") files.set(e.path, e.sha);
    return { head, files };
  }

  async readBlob(sha: string, encoding: Encoding): Promise<string> {
    const { status, data } = await this.call<{ content: string; encoding: string }>("GET", `/git/blobs/${sha}`);
    if (status !== 200) this.fail(status, data, "Lecture d'un fichier");
    const b64 = data.content.replace(/\s+/g, "");
    if (encoding === "base64") return b64;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /** First commit of an empty repository (the Git Data API refuses empty repositories). */
  private async bootstrap(): Promise<string> {
    const marker = JSON.stringify({ carnet: 1, cree: new Date().toISOString() }, null, 2) + "\n";
    const { status, data } = await this.call<{ commit: { sha: string } }>("PUT", "/contents/.carnet.json", {
      message: "Carnet : premier enregistrement",
      content: bytesToBase64(utf8Bytes(marker)),
    });
    if (status !== 201 && status !== 200) this.fail(status, data, "Initialisation du dépôt");
    return data.commit.sha;
  }

  async commit(base: string, changes: Change[], message: string): Promise<string> {
    await this.ensureBranch();
    if (!base) base = await this.bootstrap();
    if (!changes.length) return base;

    const baseCommit = await this.call<{ tree: { sha: string } }>("GET", `/git/commits/${base}`);
    if (baseCommit.status !== 200) this.fail(baseCommit.status, baseCommit.data, "Lecture du commit");

    const entries: Record<string, unknown>[] = [];
    for (const c of changes) {
      if (c.delete) {
        entries.push({ path: c.path, mode: "100644", type: "blob", sha: null });
      } else if (c.encoding === "utf-8" && c.content.length <= INLINE_MAX) {
        entries.push({ path: c.path, mode: "100644", type: "blob", content: c.content });
      } else {
        const content = c.encoding === "utf-8" ? bytesToBase64(utf8Bytes(c.content)) : c.content;
        const blob = await this.call<{ sha: string }>("POST", "/git/blobs", { content, encoding: "base64" });
        if (blob.status !== 201) this.fail(blob.status, blob.data, "Envoi d'un fichier");
        entries.push({ path: c.path, mode: "100644", type: "blob", sha: blob.data.sha });
      }
    }

    const tree = await this.call<{ sha: string }>("POST", "/git/trees", { base_tree: baseCommit.data.tree.sha, tree: entries });
    // 422 here: a file we delete was already deleted by another device. Pull and retry.
    if (tree.status === 422) throw new RemoteMovedError();
    if (tree.status !== 201) this.fail(tree.status, tree.data, "Préparation de l'envoi");

    const commit = await this.call<{ sha: string }>("POST", "/git/commits", { message, tree: tree.data.sha, parents: [base] });
    if (commit.status !== 201) this.fail(commit.status, commit.data, "Création du commit");

    const ref = await this.call<unknown>("PATCH", `/git/refs/heads/${encodeURIComponent(this.branch)}`, { sha: commit.data.sha, force: false });
    if (ref.status === 422 || ref.status === 409) throw new RemoteMovedError();
    if (ref.status !== 200) this.fail(ref.status, ref.data, "Mise à jour de la branche");
    return commit.data.sha;
  }
}
