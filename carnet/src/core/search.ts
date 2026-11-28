/**
 * Global search: every page describes its content as entries; they are ranked here.
 * Accents and case are ignored, all words must be found, in any order; the title weighs more.
 */
import { normalize } from "./text";

export interface SearchEntry {
  id: string;
  /** « Journal », « Planning », « Capture »… */
  kind: string;
  title: string;
  detail?: string;
  /** Searched but not shown (note body…). */
  words?: string;
  /** Hash route that opens the entry. */
  href: string;
}

const W_TITLE = 100;
const W_DETAIL = 20;
const W_WORDS = 8;

/** Score of one word in a text: start of text or word is better, earlier is better. */
function score(text: string, word: string): number {
  const i = text.indexOf(word);
  if (i < 0) return 0;
  const wordStart = i === 0 || " -'/(".includes(text[i - 1]!);
  return (wordStart ? 2 : 1) * (1 + 1 / (1 + i / 8));
}

export function search(entries: readonly SearchEntry[], query: string, limit = 40): SearchEntry[] {
  const words = normalize(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const scored: { e: SearchEntry; s: number }[] = [];
  for (const e of entries) {
    const t = normalize(e.title);
    const d = normalize(e.detail ?? "");
    const x = normalize(e.words ?? "");
    let total = 0;
    for (const w of words) {
      const s = Math.max(score(t, w) * W_TITLE, score(d, w) * W_DETAIL, score(x, w) * W_WORDS);
      if (s === 0) {
        total = 0;
        break;
      }
      total += s;
    }
    if (total > 0) scored.push({ e, s: total });
  }
  scored.sort((a, b) => b.s - a.s || a.e.title.localeCompare(b.e.title, "fr"));
  return scored.slice(0, limit).map((x) => x.e);
}
