/**
 * The remote: a meeting point between devices (the private GitHub repository). Only three
 * operations: list what is there (path → blob SHA), read a blob, and commit a batch of
 * changes on top of a known head.
 */
import type { Encoding } from "./files";

export interface RemoteSnapshot {
  /** Commit SHA of the branch head; "" for an empty repository. */
  head: string;
  /** Path → blob SHA. */
  files: Map<string, string>;
}

export type Change =
  | { path: string; delete: true }
  | { path: string; delete?: false; content: string; encoding: Encoding };

export interface Remote {
  snapshot(): Promise<RemoteSnapshot>;
  readBlob(sha: string, encoding: Encoding): Promise<string>;
  /**
   * Commits `changes` on top of `base` and moves the branch. Throws `RemoteMovedError` if the
   * branch is no longer at `base` (another device pushed in between). Returns the new head.
   */
  commit(base: string, changes: Change[], message: string): Promise<string>;
}

/** Another device pushed first: pull, then push again. */
export class RemoteMovedError extends Error {
  constructor() {
    super("Le dépôt a changé entre-temps.");
    this.name = "RemoteMovedError";
  }
}

/** Token missing, expired, or without write access. */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/** No network, or the service is unreachable. Not an error for the user: we retry later. */
export class OfflineError extends Error {
  constructor(message = "Pas de connexion.") {
    super(message);
    this.name = "OfflineError";
  }
}

export class RemoteError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "RemoteError";
  }
}

/** A version of a file: the commit that wrote (or deleted) it. */
export interface FileVersion {
  commit: string;
  /** ISO date-time of the commit. */
  date: string;
  message: string;
}

export interface RemovedFile {
  path: string;
  /** The commit that deleted it, and the one before (where its last content is). */
  commit: string;
  parent: string;
  date: string;
  message: string;
}

/**
 * Optional: the history kept by the remote (nothing is ever erased without a trace).
 * Read only, on the user's request.
 */
export interface RemoteHistory {
  /** Commits that changed `path`, newest first. */
  fileHistory(path: string, limit?: number): Promise<FileVersion[]>;
  /** Content of `path` at `commit`, or null if it did not exist there. */
  readAt(path: string, commit: string, encoding: Encoding): Promise<string | null>;
  /** Files deleted by the last `commits` commits, newest first. */
  recentRemovals(commits?: number): Promise<RemovedFile[]>;
}

export const hasHistory = (r: unknown): r is RemoteHistory => typeof r === "object" && r !== null && "fileHistory" in r && "readAt" in r && "recentRemovals" in r;
