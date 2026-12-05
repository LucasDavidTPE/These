/**
 * Local cache of the workspace, on the device. In the browser it is IndexedDB
 * (`platform/idb.ts`); in tests, memory. The app works entirely from this cache: offline
 * is the normal case, the remote is only a meeting point between devices.
 */
import type { FileRecord } from "./files";

export interface LocalStore {
  loadAll(): Promise<FileRecord[]>;
  put(record: FileRecord): Promise<void>;
  putMany(records: FileRecord[]): Promise<void>;
  remove(path: string): Promise<void>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
  /** Forget everything (disconnecting this device). */
  clear(): Promise<void>;
}

export class MemoryLocalStore implements LocalStore {
  readonly files = new Map<string, FileRecord>();
  readonly meta = new Map<string, unknown>();

  async loadAll() {
    return [...this.files.values()].map((r) => ({ ...r }));
  }
  async put(record: FileRecord) {
    this.files.set(record.path, { ...record });
  }
  async putMany(records: FileRecord[]) {
    for (const r of records) this.files.set(r.path, { ...r });
  }
  async remove(path: string) {
    this.files.delete(path);
  }
  async getMeta<T>(key: string) {
    return this.meta.get(key) as T | undefined;
  }
  async setMeta(key: string, value: unknown) {
    this.meta.set(key, value);
  }
  async clear() {
    this.files.clear();
    this.meta.clear();
  }
}
