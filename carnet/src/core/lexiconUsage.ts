/**
 * Where the notations are used: every formula, acronym and term of the notes (journal, state of
 * the art, reading notes and cards, logbooks, captures, writing plan, meeting notes), counted and
 * placed. From it: the notations to define (used, not in the lexicon), the acronyms seen often,
 * the notations never used.
 */
import { findSymbol, ignoredKeys, isAcronym, keysOf, lexicon, lexiconIndex, splitWords, type Notation } from "./lexicon";
import { memo } from "./memo";
import { around, sourceLines, textSources, type Place, type Source } from "./sources";
import type { Reader } from "./views";
import { compareSymbols, symbolKey, symbolsIn } from "./tex";

export type { Place };


export interface Usage {
  key: string;
  /** How it is written the first time (TeX for a notation). */
  tex: string;
  kind: "symbole" | "mot";
  count: number;
  places: Place[];
}

export interface LexiconUsage {
  byKey: Map<string, Usage>;
  /** Notations used and not in the lexicon (nor set aside), most used first. */
  toDefine: Usage[];
  /** Acronyms seen twice or more and not in the lexicon (nor set aside). */
  acronyms: Usage[];
}

export function lexiconUsage(ws: Reader): LexiconUsage {
  return memo(ws, "lexiconUsage", () => {
    const list = lexicon(ws);
    const ix = lexiconIndex(list);
    const byKey = new Map<string, Usage>();
    const seenAcronyms = new Map<string, Usage>();
    const add = (map: Map<string, Usage>, key: string, tex: string, kind: Usage["kind"], src: Source, context: string) => {
      let u = map.get(key);
      if (!u) map.set(key, (u = { key, tex, kind, count: 0, places: [] }));
      u.count++;
      if (!u.places.some((p) => p.href === src.href && p.label === src.label)) u.places.push({ label: src.label, href: src.href, context });
    };
    for (const src of textSources(ws)) {
      for (const parts of sourceLines(src.text)) {
        parts.forEach((p, k) => {
          if (p.type === "math") {
            for (const s of symbolsIn(p.tex)) {
              // A notation of the lexicon counts under its own key (|E^*| under E^* when only E^* is defined).
              const n = findSymbol(ix, s);
              add(byKey, n ? keysOf(n)[0]! : symbolKey(s), s, "symbole", src, around(parts, k));
            }
          } else if (p.type === "text") {
            let at = 0;
            for (const w of splitWords(p.text, ix)) {
              if (w.notation) add(byKey, keysOf(w.notation)[0]!, w.text, "mot", src, around(parts, k, at, at + w.text.length));
              else
                for (const m of w.text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu))
                  if (isAcronym(m[0]) && !/^(?:BIB|PH|PIS|LEX|DEM)-\d+$/.test(m[0])) add(seenAcronyms, `w:${m[0]}`, m[0], "mot", src, around(parts, k, at + m.index, at + m.index + m[0].length));
              at += w.text.length;
            }
          }
        });
      }
    }
    const ignored = ignoredKeys(ws);
    const order = (a: Usage, b: Usage) => b.count - a.count || b.places.length - a.places.length || compareSymbols(a.tex, b.tex);
    const toDefine = [...byKey.values()].filter((u) => u.kind === "symbole" && !ix.byKey.has(u.key) && !ignored.has(u.key)).sort(order);
    const acronyms = [...seenAcronyms.values()].filter((u) => u.count >= 2 && !ix.byKey.has(u.key) && !ignored.has(u.key)).sort(order);
    return { byKey, toDefine, acronyms };
  });
}

/** How often a notation of the lexicon is used (all its keys). */
export function usageOf(u: LexiconUsage, n: Notation): { count: number; places: Place[] } {
  const keys = keysOf(n);
  const all = keys.map((k) => u.byKey.get(k)).filter((x): x is Usage => !!x);
  const places: Place[] = [];
  for (const x of all) for (const p of x.places) if (!places.some((q) => q.href === p.href && q.label === p.label)) places.push(p);
  return { count: all.reduce((s, x) => s + x.count, 0), places };
}
