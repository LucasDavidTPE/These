/** In-memory remote with the semantics of a Git branch: used by the tests. */
import { gitBlobSha, type Encoding } from "./files";
import { RemoteMovedError, type Change, type Remote, type RemoteSnapshot } from "./remote";

export class FakeRemote implements Remote {
  head = "";
  /** path → { sha, content } */
  readonly tree = new Map<string, { sha: string; content: string }>();
  private readonly blobs = new Map<string, string>();
  private n = 0;
  commits: { message: string; paths: string[] }[] = [];
  snapshots = 0;
  blobReads = 0;
  /** Every content ever committed (to check that no write was lost). */
  readonly history = new Set<string>();
  /** Called before a commit is applied: lets a test simulate another device pushing first. */
  beforeCommit: (() => Promise<void>) | null = null;

  async snapshot(): Promise<RemoteSnapshot> {
    this.snapshots++;
    return { head: this.head, files: new Map([...this.tree].map(([p, v]) => [p, v.sha])) };
  }

  async readBlob(sha: string, _encoding: Encoding): Promise<string> {
    this.blobReads++;
    const c = this.blobs.get(sha);
    if (c === undefined) throw new Error(`blob inconnu ${sha}`);
    return c;
  }

  async commit(base: string, changes: Change[], message: string): Promise<string> {
    if (this.beforeCommit) {
      const f = this.beforeCommit;
      this.beforeCommit = null;
      await f();
    }
    if (base !== this.head) throw new RemoteMovedError();
    await this.apply(changes);
    this.commits.push({ message, paths: changes.map((c) => c.path) });
    return this.head;
  }

  /** Another device's push. */
  async apply(changes: Change[]): Promise<void> {
    for (const c of changes) {
      if (c.delete) {
        this.tree.delete(c.path);
        continue;
      }
      const sha = await gitBlobSha(c.content, c.encoding);
      this.blobs.set(sha, c.content);
      this.history.add(c.content);
      this.tree.set(c.path, { sha, content: c.content });
    }
    this.head = `c${++this.n}`;
  }

  content(path: string): string | undefined {
    return this.tree.get(path)?.content;
  }
}
