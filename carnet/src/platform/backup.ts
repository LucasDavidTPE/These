/**
 * Backup: every file of the carnet in one .zip, same paths as in the repository, readable
 * without the app. Photos not yet on this device are downloaded first (online), or listed as
 * missing. The zip code is loaded only when asked.
 */
import { base64ToBytes, utf8Bytes } from "../core/store/files";
import type { Workspace } from "../core/store/workspace";

export async function backupZip(ws: Workspace, onProgress?: (text: string) => void): Promise<{ blob: Blob; files: number; missing: string[] }> {
  const { zipSync } = await import("fflate");
  const entries: Record<string, Uint8Array> = {};
  const missing: string[] = [];
  const all = ws.list("");
  let i = 0;
  for (const r of all) {
    i++;
    if (r.encoding === "utf-8") {
      entries[r.path] = utf8Bytes(r.content);
      continue;
    }
    onProgress?.(`Photos : ${i}/${all.length}…`);
    try {
      const b64 = await ws.readBinary(r.path);
      if (b64 === null) missing.push(r.path);
      else entries[r.path] = base64ToBytes(b64);
    } catch {
      missing.push(r.path);
    }
  }
  const bytes = zipSync(entries, { level: 6 });
  return { blob: new Blob([bytes as unknown as ArrayBuffer], { type: "application/zip" }), files: Object.keys(entries).length, missing };
}
