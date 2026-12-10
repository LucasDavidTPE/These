/**
 * Files of the workspace. Everything the user writes is a small file (Markdown or JSON) at a
 * relative path, e.g. `journal/2026-11-28.md` or `planning/PH-0012.json`. The same paths live
 * in the private GitHub repository, so the data stays readable without the app.
 */

export type Encoding = "utf-8" | "base64";

export interface FileRecord {
  /** Relative path, `/` separated, no leading slash. */
  path: string;
  /** UTF-8 text, or base64 for binary files (photos). */
  content: string;
  encoding: Encoding;
  /** Blob SHA on the remote at the last sync; null if the file was never sent. */
  base: string | null;
  /** Modified on this device since the last sync. */
  dirty: boolean;
  /** Deleted on this device, deletion not yet sent. */
  deleted: boolean;
  /** Local revision, incremented on each local change (guards against edits during a push). */
  rev: number;
  /** Last local change (ms since epoch). */
  mtime: number;
  /**
   * Binary file known from the remote but not downloaded yet (`content` is empty): photos are
   * only fetched when shown, so a sync never downloads megabytes nobody looks at.
   */
  lazy?: boolean;
}

const TEXT_EXTENSIONS = new Set(["md", "json", "txt", "csv", "tsv", "svg", "py", "toml", "bib", "ris", "ics", "tex", "yml", "yaml", "html", "css", "js", "ts"]);

export function extension(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function encodingFor(path: string): Encoding {
  return TEXT_EXTENSIONS.has(extension(path)) ? "utf-8" : "base64";
}

/** Normalised relative path; throws on anything that could escape the workspace. */
export function cleanPath(path: string): string {
  const parts = path
    .replace(/\\/g, "/")
    .split("/")
    .filter((p) => p !== "" && p !== ".");
  if (!parts.length || parts.some((p) => p === "..")) throw new Error(`Chemin invalide : ${path}`);
  return parts.join("/");
}

export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

export function contentBytes(content: string, encoding: Encoding): Uint8Array {
  return encoding === "utf-8" ? utf8Bytes(content) : base64ToBytes(content);
}

/**
 * Git blob SHA-1 of a content: lets us tell whether the local and remote versions are
 * identical without downloading anything.
 */
export async function gitBlobSha(content: string, encoding: Encoding): Promise<string> {
  const body = contentBytes(content, encoding);
  const header = utf8Bytes(`blob ${body.length}\0`);
  const all = new Uint8Array(header.length + body.length);
  all.set(header);
  all.set(body, header.length);
  const digest = await crypto.subtle.digest("SHA-1", all);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Pretty JSON as written by the old app: 2-space indent, trailing newline. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, null, 2) + "\n";
}
