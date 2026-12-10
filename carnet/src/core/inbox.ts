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
  const line =
    content
      .split(/\r?\n/)
      .map((l) => l.replace(/^#+\s*|^[-*]\s+(\[[ xX]\]\s+)?/, "").trim())
      .find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line || "(vide)";
}

/**
 * What another app shared with the Carnet (Android: « Partager » → Carnet), or the « Capturer »
 * shortcut of the icon: the text to put in the capture, or null. `titre`, `texte`, `lien` come
 * from the manifest's share target; `capturer` from the shortcut.
 */
export function sharedCapture(params: { get(name: string): string | null }): string | null {
  const t = (k: string) => (params.get(k) ?? "").trim();
  const title = t("titre");
  const text = t("texte");
  const link = t("lien") || (/^https?:\/\/\S+$/.test(text) ? "" : (/https?:\/\/\S+/.exec(text)?.[0] ?? ""));
  if (!title && !text && !link) return params.get("capturer") !== null ? "" : null;
  const parts = [title, text.includes(link) ? "" : link, text].filter(Boolean);
  return [...new Set(parts)].join("\n");
}

/** A capture that looks like a reference (a link, a DOI): what to pre-fill the new reference with. */
export function referenceFromCapture(text: string): { titre: string; url: string; doi: string } | null {
  const doi = /\b(10\.\d{4,9}\/[^\s"<>]+?)[.,;)]?(?=\s|$)/.exec(text)?.[1] ?? "";
  const url = /https?:\/\/\S+/.exec(text)?.[0]?.replace(/[.,;)]+$/, "") ?? "";
  if (!doi && !url) return null;
  const titre =
    text
      .split("\n")
      .map((l) =>
        l
          .replace(/https?:\/\/\S+/g, "")
          .replace(/\bdoi:\s*\S+/gi, "")
          .trim(),
      )
      .find((l) => l.length > 3) ?? "";
  return { titre, url: doi && url.includes(doi) ? "" : url, doi };
}
