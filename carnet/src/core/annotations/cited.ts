/**
 * The reading notes a piece of writing rests on — a paragraph of the state of the art, a part of
 * the plan — to open them on the pupitre beside the text: the passages it links (`[[BIB-001/id]]`)
 * or quotes, then the other notes of the references it cites.
 */
import { normalize } from "../text";
import type { LibraryNote } from "./library";

export interface CitedNotes {
  /** The passages linked or quoted in the text, in the order of the text (`BIB-001/<id>`). */
  quoted: string[];
  /** The references cited (`[@BIB-…]`, `[[BIB-…]]`, a passage link, its own reference), in order. */
  refs: string[];
  /** For the pupitre: the quoted passages first, then the other notes of the cited references. */
  sequence: string[];
}

/** A quote is recognised by its first words: enough to be sure, short enough to survive a cut. */
const QUOTE_HEAD = 60;
const QUOTE_MIN = 12;

/** Letters and digits only: punctuation, quotation marks and accents aside. */
const flat = (s: string) => normalize(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const keyOf = (n: Pick<LibraryNote, "refId" | "a">) => `${n.refId}/${n.a.id}`;

export function citedNotes(text: string, ownRef: string, notes: readonly LibraryNote[]): CitedNotes {
  const refs: string[] = [];
  const addRef = (id: string) => {
    if (/^BIB-\d{3,}$/.test(id) && !refs.includes(id)) refs.push(id);
  };
  const at = new Map<string, number>();
  const byKey = new Map(notes.map((n) => [keyOf(n), n]));
  // In the order of the text: citations, links to a reference, links to a passage.
  for (const m of text.matchAll(/\[@([^\]]+)\]|\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]/g)) {
    if (m[1] !== undefined) for (const id of m[1].matchAll(/@?(BIB-\d{3,})/g)) addRef(id[1]!);
    else {
      const target = m[2]!.trim();
      const passage = /^(BIB-\d{3,})\/(\S+)$/.exec(target);
      if (passage && byKey.has(target)) {
        addRef(passage[1]!);
        // Where it is in the text, counted as the quotes are (on the text without its marks).
        if (!at.has(target)) at.set(target, flat(text.slice(0, m.index)).length);
      } else addRef(target);
    }
  }
  if (ownRef) addRef(ownRef);
  // The passages quoted in the text, of the references it cites.
  const hay = flat(text);
  const cited = new Set(refs);
  for (const n of notes) {
    if (!cited.has(n.refId) || !n.a.quote) continue;
    const q = flat(n.a.quote).slice(0, QUOTE_HEAD);
    if (q.length < QUOTE_MIN) continue;
    const i = hay.indexOf(q);
    if (i >= 0 && !at.has(keyOf(n))) at.set(keyOf(n), i + 0.5);
  }
  const quoted = [...at].sort((x, y) => x[1] - y[1]).map(([k]) => k);
  const others = notes
    .filter((n) => cited.has(n.refId) && !at.has(keyOf(n)))
    .sort((x, y) => refs.indexOf(x.refId) - refs.indexOf(y.refId) || x.a.page - y.a.page || (x.a.boxes[0]?.[1] ?? 0) - (y.a.boxes[0]?.[1] ?? 0))
    .map(keyOf);
  return { quoted, refs, sequence: [...quoted, ...others] };
}
