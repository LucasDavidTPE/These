/**
 * Tags to suggest for a note, so that tagging takes one tap and the same tag is reused rather
 * than retyped differently: the tags whose words are in the passage or the remark, the tags of the
 * notes that share words with it (even across languages: an English passage on « modulus » gets the
 * « module complexe » of the earlier notes on the modulus), and those used just before on the same PDF.
 */
import { normalize } from "../text";
import type { LibraryNote } from "./library";
import type { Annotation } from "./model";

const STOP = new Set(
  (
    "this that with from have been were which their there these those they them than then into over under also only such more most other some each between while where when what will would could should about after before being does very same both "
    + "dans pour avec sans sont mais plus moins comme cette ces leur leurs nous vous elle elles être avoir fait faire entre tout tous toute toutes aussi encore alors donc ainsi selon même très peut sous vers chez depuis pendant avant après"
  ).split(" "),
);

/** The significant words of a text, cut to their first six letters (« modulus » and « modules » meet). */
export function keywords(s: string): Set<string> {
  const out = new Set<string>();
  for (const w of normalize(s).split(/[^a-z0-9]+/)) if (w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w)) out.add(w.slice(0, 6));
  return out;
}

export function suggestTags(a: Pick<Annotation, "id" | "quote" | "note" | "tags" | "page">, refId: string, notes: readonly LibraryNote[], max = 3): string[] {
  const words = keywords(`${a.quote} ${a.note}`);
  const score = new Map<string, number>();
  const add = (t: string, n: number) => !a.tags.includes(t) && score.set(t, (score.get(t) ?? 0) + n);
  const known = new Set(notes.flatMap((n) => n.a.tags));
  // The tag is written in the passage or the remark.
  for (const t of known) {
    const tw = [...keywords(t)];
    if (tw.length && tw.every((w) => words.has(w))) add(t, 3);
  }
  // A word found in few notes says more than a word found everywhere.
  const kw = notes.map((n) => keywords(`${n.a.quote} ${n.a.note}`));
  const df = new Map<string, number>();
  for (const k of kw) for (const w of k) if (words.has(w)) df.set(w, (df.get(w) ?? 0) + 1);
  notes.forEach((n, i) => {
    if (n.a.id === a.id || !n.a.tags.length) return;
    // Shares words with a tagged note.
    let shared = 0;
    for (const w of kw[i]!) if (words.has(w)) shared += 1 / df.get(w)!;
    if (shared) for (const t of n.a.tags) add(t, Math.min(2, shared));
    // Continuity: the tags of the notes on the same PDF, the nearest pages first.
    if (n.refId === refId) for (const t of n.a.tags) add(t, Math.abs(n.a.page - a.page) <= 1 ? 0.6 : 0.3);
  });
  return [...score]
    .filter(([, s]) => s >= 1)
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "fr"))
    .slice(0, max)
    .map(([t]) => t);
}

/**
 * The tags offered when sorting notes one by one (keys 1 to 9): those suggested for this note, then
 * the most used ones. The note's own tags are left out of the counts, so the choices stay in place
 * while it is being tagged.
 */
export function triageChoices(a: Pick<Annotation, "id" | "quote" | "note" | "page">, refId: string, notes: readonly LibraryNote[], max = 9): string[] {
  const others = notes.filter((n) => !(n.refId === refId && n.a.id === a.id));
  const out = suggestTags({ ...a, tags: [] }, refId, others, max);
  const counts = new Map<string, number>();
  for (const n of others) for (const t of n.a.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (const [t] of [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "fr"))) {
    if (out.length >= max) break;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}
