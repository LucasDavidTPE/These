/**
 * Quick captures: an idea, a reference, a thing to do, noted in a few seconds (on the phone,
 * typed or dictated). One Markdown file per capture in `boite/`, sorted out later.
 */
import { isDay } from "./dates";

export const INBOX_DIR = "boite";

const PATH = /^boite\/(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})(\d{2})(?:-\d+)?\.md$/;

/** `boite/2026-11-28-143005.md`; a suffix is added if the name is taken. */
export function capturePath(now: Date, taken: (path: string) => boolean): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const base = `${INBOX_DIR}/${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  if (!taken(`${base}.md`)) return `${base}.md`;
  for (let i = 2; ; i++) if (!taken(`${base}-${i}.md`)) return `${base}-${i}.md`;
}

/** Day and time of a capture from its path: { day: "2026-11-28", time: "14:30" }. */
export function captureMoment(path: string): { day: string; time: string } | null {
  const m = PATH.exec(path);
  if (!m || !isDay(m[1]!)) return null;
  return { day: m[1]!, time: `${m[2]}:${m[3]}` };
}

/** First non-empty line, without Markdown markers, at most `max` characters. */
export function captureTitle(content: string, max = 80): string {
  const line = content.split(/\r?\n/).map((l) => l.replace(/^#+\s*|^[-*]\s+(\[[ xX]\]\s+)?/, "").trim()).find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line || "(vide)";
}
