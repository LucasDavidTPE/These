/**
 * The workspace: every file of the user, in memory, backed by the local cache, synchronised
 * with the remote when there is one.
 *
 * Synchronisation (pull, then push):
 * - pull: one request when nothing changed; otherwise only the changed files are downloaded;
 * - push: all pending changes in one commit; if another device pushed in between, pull again
 *   and retry;
 * - a file changed on both sides keeps this device's version, and the other version is saved
 *   under `.conflits/<date>/<path>`: nothing is ever lost.
 */
import { cleanPath, encodingFor, gitBlobSha, type Encoding, type FileRecord } from "./files";
import type { LocalStore } from "./local";
import { AuthError, OfflineError, RemoteMovedError, hasHistory, type Change, type Remote, type RemoteHistory } from "./remote";

export const CONFLICTS_DIR = ".conflits";

export type SyncState = { kind: "local" } | { kind: "idle" } | { kind: "syncing" } | { kind: "offline"; message: string } | { kind: "error"; message: string; auth: boolean };

export interface WorkspaceOptions {
  /** Shown in commit messages (« depuis PC bureau »). */
  device?: string;
  now?: () => number;
  /** Delay before syncing after a local change (ms); null: never automatically (tests). */
  autoSyncDelay?: number | null;
  /**
   * Files changed on both sides that can be merged without asking (reading notes: the union of
   * both). Returns the merged content, or null to keep both versions (conflict copy).
   */
  merge?: (path: string, ours: string, theirs: string) => string | null;
}

const META_HEAD = "head";
const META_REMOTE_KEY = "remoteKey";
const META_LAST_SYNC = "lastSync";
/** Files per commit: keeps each request reasonable during a large import. */
const COMMIT_BATCH = 300;
const FETCH_PARALLEL = 6;
const MAX_ATTEMPTS = 4;

export interface WriteEntry {
  path: string;
  content: string;
  encoding?: Encoding;
}

export class Workspace {
  private readonly files = new Map<string, FileRecord>();
  private readonly listeners = new Set<() => void>();
  private remote: Remote | null = null;
  private head = "";
  private running: Promise<void> | null = null;
  private rerun = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly now: () => number;

  /** Incremented on every change: snapshot key for React. */
  version = 0;
  state: SyncState = { kind: "local" };
  lastSync: number | null = null;

  private constructor(
    private readonly local: LocalStore,
    private readonly options: WorkspaceOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  static async open(local: LocalStore, options: WorkspaceOptions = {}): Promise<Workspace> {
    const ws = new Workspace(local, options);
    for (const r of await local.loadAll()) ws.files.set(r.path, r);
    ws.head = (await local.getMeta<string>(META_HEAD)) ?? "";
    ws.lastSync = (await local.getMeta<number>(META_LAST_SYNC)) ?? null;
    return ws;
  }

  // ---- Reading -------------------------------------------------------------------------

  /** Content of a live file, or null. */
  read(path: string): string | null {
    const r = this.files.get(path);
    return r && !r.deleted ? r.content : null;
  }

  record(path: string): FileRecord | undefined {
    const r = this.files.get(path);
    return r && !r.deleted ? r : undefined;
  }

  exists(path: string): boolean {
    return this.read(path) !== null;
  }

  /** Binary file not downloaded yet (see `readBinary`). */
  isLazy(path: string): boolean {
    return this.record(path)?.lazy === true;
  }

  private readonly downloads = new Map<string, Promise<string | null>>();

  /**
   * Content of a binary file, downloaded on first use and then kept on the device. Null if the
   * file does not exist or cannot be downloaded now (no remote); throws `OfflineError` offline.
   */
  readBinary(path: string): Promise<string | null> {
    const r = this.record(path);
    if (!r) return Promise.resolve(null);
    if (!r.lazy) return Promise.resolve(r.content);
    if (!this.remote || r.base === null) return Promise.resolve(null);
    const pending = this.downloads.get(path);
    if (pending) return pending;
    const base = r.base;
    const job = this.remote
      .readBlob(base, r.encoding)
      .then(async (content) => {
        const cur = this.files.get(path);
        if (cur?.lazy && cur.base === base) {
          const n: FileRecord = { ...cur, content, lazy: false };
          this.files.set(path, n);
          this.changed(false);
          await this.local.put(n);
        }
        return content;
      })
      .finally(() => this.downloads.delete(path));
    this.downloads.set(path, job);
    return job;
  }

  /** Live files under a folder (`prefix` without trailing slash), sorted by path. */
  list(prefix: string): FileRecord[] {
    const p = prefix ? `${prefix.replace(/\/+$/, "")}/` : "";
    return [...this.files.values()].filter((r) => !r.deleted && r.path.startsWith(p)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  /** Changes waiting to be sent. */
  pending(): number {
    let n = 0;
    for (const r of this.files.values()) if (r.dirty) n++;
    return n;
  }

  get connected(): boolean {
    return this.remote !== null;
  }

  // ---- Writing -------------------------------------------------------------------------

  async write(path: string, content: string, encoding?: Encoding): Promise<void> {
    await this.writeMany([{ path, content, encoding }]);
  }

  async writeMany(entries: WriteEntry[]): Promise<void> {
    const changed: FileRecord[] = [];
    for (const e of entries) {
      const path = cleanPath(e.path);
      const encoding = e.encoding ?? encodingFor(path);
      const old = this.files.get(path);
      if (old && !old.deleted && old.content === e.content && old.encoding === encoding) continue;
      const rec: FileRecord = {
        path,
        content: e.content,
        encoding,
        base: old?.base ?? null,
        dirty: true,
        deleted: false,
        rev: (old?.rev ?? 0) + 1,
        mtime: this.now(),
      };
      this.files.set(path, rec);
      changed.push(rec);
    }
    if (!changed.length) return;
    // Show the change at once, then persist it.
    this.changed(true);
    await this.local.putMany(changed);
  }

  async remove(path: string): Promise<void> {
    const old = this.files.get(path);
    if (!old || old.deleted) return;
    if (old.base === null) {
      // Never sent: simply forget it.
      this.files.delete(path);
      await this.local.remove(path);
    } else {
      // The content stays until the deletion is sent: `unremove` can undo it, offline too.
      const rec: FileRecord = { ...old, deleted: true, dirty: true, rev: old.rev + 1, mtime: this.now() };
      this.files.set(path, rec);
      this.changed(true);
      await this.local.put(rec);
      return;
    }
    this.changed(true);
  }

  /**
   * Undoes a deletion not sent yet: the file comes back as it was. False when there is nothing to
   * undo here (never deleted, or the deletion already sent: then it is in the remote's history).
   */
  async unremove(path: string): Promise<boolean> {
    const old = this.files.get(path);
    if (!old?.deleted) return false;
    // Not dirty if it is the remote's version again (nothing to send); sent otherwise.
    const same = old.lazy || (old.base !== null && (await gitBlobSha(old.content, old.encoding)) === old.base);
    const cur = this.files.get(path);
    if (!cur?.deleted || cur.rev !== old.rev) return false;
    const rec: FileRecord = { ...cur, deleted: false, dirty: !same, rev: cur.rev + 1, mtime: this.now() };
    this.files.set(path, rec);
    this.changed(true);
    await this.local.put(rec);
    return true;
  }

  /** A blob of the remote by its SHA (a deleted file, from its last known version); null without a remote. */
  async readRemoteBlob(sha: string, encoding: Encoding): Promise<string | null> {
    return this.remote ? this.remote.readBlob(sha, encoding) : null;
  }

  /** Moves a file (kept in the history of the remote under its old name). */
  async move(from: string, to: string): Promise<void> {
    const r = this.record(from);
    if (!r) return;
    const content = r.lazy ? await this.readBinary(from) : r.content;
    if (content === null) throw new Error(`Impossible de déplacer ${from} : fichier pas encore téléchargé.`);
    await this.write(to, content, r.encoding);
    await this.remove(from);
  }

  /** The remote's history (versions of a file, deleted files), when there is a remote that keeps one. */
  history(): RemoteHistory | null {
    return hasHistory(this.remote) ? this.remote : null;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(local: boolean) {
    this.version++;
    for (const l of this.listeners) l();
    if (local) this.scheduleSync();
  }

  private setState(state: SyncState) {
    this.state = state;
    this.changed(false);
  }

  // ---- Remote --------------------------------------------------------------------------

  /**
   * Attaches (or detaches) the remote. `key` identifies the repository: when it changes, every
   * local file is considered new, so that it is sent to the new repository.
   */
  async attach(remote: Remote | null, key = ""): Promise<void> {
    this.remote = remote;
    if (!remote) {
      this.setState({ kind: "local" });
      return;
    }
    const previous = (await this.local.getMeta<string>(META_REMOTE_KEY)) ?? "";
    if (previous !== key) {
      const reset: FileRecord[] = [];
      for (const r of [...this.files.values()]) {
        // Deleted here, or never downloaded (its content stays in the previous repository).
        if (r.deleted || r.lazy) {
          this.files.delete(r.path);
          await this.local.remove(r.path);
          continue;
        }
        const n = { ...r, base: null, dirty: true };
        this.files.set(r.path, n);
        reset.push(n);
      }
      await this.local.putMany(reset);
      this.head = "";
      await this.local.setMeta(META_HEAD, "");
      await this.local.setMeta(META_REMOTE_KEY, key);
    }
    this.setState({ kind: "idle" });
  }

  private scheduleSync() {
    const delay = this.options.autoSyncDelay ?? null;
    if (!this.remote || delay === null) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.sync();
    }, delay);
  }

  /** Pull then push. Concurrent calls share the running sync (and run once more after it). */
  sync(): Promise<void> {
    if (!this.remote) return Promise.resolve();
    if (this.running) {
      this.rerun = true;
      return this.running;
    }
    this.running = this.runSync(this.remote).finally(() => {
      this.running = null;
      if (this.rerun) {
        this.rerun = false;
        void this.sync();
      }
    });
    return this.running;
  }

  private async runSync(remote: Remote): Promise<void> {
    this.setState({ kind: "syncing" });
    try {
      for (let attempt = 1; ; attempt++) {
        await this.pull(remote);
        try {
          await this.push(remote);
          break;
        } catch (e) {
          if (e instanceof RemoteMovedError && attempt < MAX_ATTEMPTS) continue;
          throw e;
        }
      }
      this.lastSync = this.now();
      await this.local.setMeta(META_LAST_SYNC, this.lastSync);
      this.setState({ kind: "idle" });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (e instanceof OfflineError) this.setState({ kind: "offline", message });
      else this.setState({ kind: "error", message, auth: e instanceof AuthError });
    }
  }

  private conflictPath(path: string): string {
    const d = new Date(this.now());
    const p = (n: number) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
    return `${CONFLICTS_DIR}/${stamp}/${path}`;
  }

  private async pull(remote: Remote): Promise<void> {
    const snap = await remote.snapshot();
    if (snap.head && snap.head === this.head) return;

    const wanted: { path: string; sha: string }[] = [];
    for (const [path, sha] of snap.files) {
      if (this.files.get(path)?.base !== sha) wanted.push({ path, sha });
    }
    // Text: downloaded now. Binary: only if changed here too (to keep both versions).
    const toFetch = wanted.filter((w) => encodingFor(w.path) === "utf-8" || this.files.get(w.path)?.dirty);
    const fetched = new Map<string, string>();
    for (let i = 0; i < toFetch.length; i += FETCH_PARALLEL) {
      const slice = toFetch.slice(i, i + FETCH_PARALLEL);
      const contents = await Promise.all(slice.map((w) => remote.readBlob(w.sha, encodingFor(w.path))));
      slice.forEach((w, j) => fetched.set(w.path, contents[j]!));
    }

    const updates: FileRecord[] = [];
    const removals: string[] = [];
    for (const { path, sha } of wanted) {
      const encoding = encodingFor(path);
      const rec = this.files.get(path);
      const content = fetched.get(path);
      if (content === undefined) {
        // Binary, unchanged here: known, downloaded when shown.
        if (!rec?.dirty) updates.push({ path, content: "", encoding, base: sha, dirty: false, deleted: false, rev: (rec?.rev ?? 0) + 1, mtime: this.now(), lazy: true });
        else updates.push({ ...rec, base: sha }); // changed here meanwhile: ours will be sent
        continue;
      }
      const clean: FileRecord = { path, content, encoding, base: sha, dirty: false, deleted: false, rev: (rec?.rev ?? 0) + 1, mtime: this.now() };
      if (!rec || !rec.dirty || rec.deleted) {
        // New, unchanged here, or deleted here but modified there (the modification wins).
        updates.push(clean);
        continue;
      }
      const same = (await gitBlobSha(rec.content, rec.encoding)) === sha;
      const cur = this.files.get(path) ?? rec; // may have changed during the await
      if (same && cur.rev === rec.rev) {
        updates.push({ ...cur, base: sha, dirty: false });
        continue;
      }
      const merged = !same && encoding === "utf-8" && !cur.deleted ? (this.options.merge?.(path, cur.content, content) ?? null) : null;
      if (merged !== null) {
        // Changed on both sides, merged: the union is sent (no conflict copy).
        updates.push(merged === content ? clean : { ...cur, content: merged, base: sha, dirty: true, rev: cur.rev + 1, mtime: this.now() });
        continue;
      }
      if (!same) {
        // Changed on both sides: keep ours, save theirs next to it.
        updates.push({ path: this.conflictPath(path), content, encoding, base: null, dirty: true, deleted: false, rev: 1, mtime: this.now() });
      }
      updates.push({ ...cur, base: sha });
    }
    for (const r of this.files.values()) {
      if (r.base === null || snap.files.has(r.path)) continue;
      // Deleted on the remote.
      if (!r.dirty || r.deleted) removals.push(r.path);
      else updates.push({ ...r, base: null });
    }

    for (const u of updates) this.files.set(u.path, u);
    for (const p of removals) this.files.delete(p);
    await this.local.putMany(updates);
    for (const p of removals) await this.local.remove(p);
    this.head = snap.head;
    await this.local.setMeta(META_HEAD, this.head);
    if (updates.length || removals.length) this.changed(false);
  }

  private commitMessage(changes: Change[]): string {
    const names = changes.slice(0, 3).map((c) => c.path);
    const more = changes.length > 3 ? `, … (${changes.length} fichiers)` : "";
    const from = this.options.device ? ` — ${this.options.device}` : "";
    return `Carnet : ${names.join(", ")}${more}${from}`;
  }

  private async push(remote: Remote): Promise<void> {
    const sent: { change: Change; rev: number }[] = [];
    for (const r of this.files.values()) {
      if (!r.dirty || r.lazy) continue;
      if (r.deleted && r.base === null) {
        this.files.delete(r.path);
        await this.local.remove(r.path);
        continue;
      }
      sent.push({ change: r.deleted ? { path: r.path, delete: true } : { path: r.path, content: r.content, encoding: r.encoding }, rev: r.rev });
    }
    for (let i = 0; i < sent.length; i += COMMIT_BATCH) {
      const batch = sent.slice(i, i + COMMIT_BATCH);
      const changes = batch.map((b) => b.change);
      this.head = await remote.commit(this.head, changes, this.commitMessage(changes));
      await this.local.setMeta(META_HEAD, this.head);

      const updates: FileRecord[] = [];
      for (const { change, rev } of batch) {
        const cur = this.files.get(change.path);
        if (!cur) continue;
        if (change.delete) {
          if (cur.rev === rev) {
            this.files.delete(change.path);
            await this.local.remove(change.path);
          } else updates.push({ ...cur, base: null, dirty: !cur.lazy }); // written again (or put back) meanwhile: send it
          continue;
        }
        const sha = await gitBlobSha(change.content, change.encoding);
        updates.push({ ...cur, base: sha, dirty: cur.rev !== rev });
      }
      for (const u of updates) this.files.set(u.path, u);
      await this.local.putMany(updates);
      this.changed(false);
    }
  }

  /** Forget the remote and every local file (disconnecting this device). */
  async reset(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.files.clear();
    this.head = "";
    this.remote = null;
    this.lastSync = null;
    await this.local.clear();
    this.setState({ kind: "local" });
  }
}
