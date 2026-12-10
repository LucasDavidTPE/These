/**
 * Where the notations are used: every formula, acronym and term of the notes (journal, state of
 * the art, reading notes and cards, logbooks, captures, writing plan, meeting notes), counted and
 * placed. From it: the notations to define (used, not in the lexicon), the acronyms seen often,
 * the notations never used.
 */
import { ANNOTATIONS_DIR, parseAnnotations } from "./annotations/model";
import { PLAN_PATH, parsePlan } from "./annotations/plan";
import { campaignNotes, campaigns } from "./campaigns";
import { mediumDay } from "./dates";
import { journalPath } from "./journal";
import { citation } from "./library";
import { findSymbol, ignoredKeys, isAcronym, keysOf, lexicon, lexiconIndex, splitWords, type Notation } from "./lexicon";
import { parseMarkdown, type Inline } from "./markdown";
import { memo } from "./memo";
import { compareSymbols, symbolKey, symbolsIn } from "./tex";
import { captures, journalDays, library, paragraphs, planning, type Reader } from "./views";

export interface Place {
  label: string;
  href: string;
  /** The sentence around (Markdown, formulas between dollars). */
  context: string;
}

export interface Usage {
  key: string;
  /** How it is written the first time (TeX for a notation). */
  tex: string;
  kind: "symbole" | "mot";
  count: number;
  places: Place[];
}

export interface Source {
  label: string;
  href: string;
  text: string;
}

/** Every text where notations may be written. */
export function textSources(ws: Reader): Source[] {
  const out: Source[] = [];
  for (const day of journalDays(ws)) out.push({ label: `Note du ${mediumDay(day)}`, href: `#/jour/${day}`, text: ws.read(journalPath(day)) ?? "" });
  const lib = library(ws);
  for (const p of paragraphs(ws)) out.push({ label: `État de l'art · ${p.theme || "sans thème"}`, href: "#/etat-de-l-art", text: p.text });
  const analysis = ws.read("bibliotheque/analyse/analyse-croisee.md");
  if (analysis) out.push({ label: "Analyse croisée", href: "#/etat-de-l-art", text: analysis });
  for (const r of lib.refs) {
    const text = [r.commentaire, r.contribution, ...Object.values(r.fiche)].filter((t) => t.trim()).join("\n\n");
    if (text) out.push({ label: `Fiche · ${citation(r) || r.id}`, href: `#/lectures/${r.id}`, text });
  }
  for (const f of ws.list(ANNOTATIONS_DIR)) {
    const m = /\/(BIB-\d+)\.json$/.exec(f.path);
    if (!m) continue;
    const r = lib.byId.get(m[1]!);
    for (const a of parseAnnotations(m[1]!, f.content).annotations) if (a.note.trim()) out.push({ label: `Note de lecture · ${r ? citation(r) || r.cle : m[1]}, p. ${a.page}`, href: `#/lire/${m[1]}?note=${a.id}`, text: a.note });
  }
  for (const c of campaigns(ws).campaigns) for (const n of campaignNotes(ws, c.slug)) out.push({ label: `Carnet de bord · ${c.titre}`, href: `#/campagnes/${c.slug}`, text: n.text });
  for (const c of captures(ws)) out.push({ label: "Boîte", href: "#/boite", text: c.content });
  const plan = ws.read(PLAN_PATH);
  if (plan) {
    try {
      for (const s of parsePlan(plan).sections) if (s.texte.trim()) out.push({ label: `Plan · ${s.titre}`, href: "#/plan", text: s.texte });
    } catch {
      // A plan that cannot be read is reported by its own page.
    }
  }
  for (const i of planning(ws).items) if (i.notes.trim()) out.push({ label: i.titre, href: `#/semaine/${i.debut}?element=${i.id}`, text: i.notes });
  return out;
}

const plainOf = (p: Inline) => (p.type === "math" ? `$${p.tex}$` : p.type === "code" ? `\`${p.text}\`` : p.type === "cite" ? p.raw : p.text);

/** About 90 characters on each side of part `k` (and `from`…`to` inside it), never cutting a formula. */
function around(parts: readonly Inline[], k: number, from = 0, to?: number): string {
  const all = plainOf(parts[k]!);
  const mid = parts[k]!.type === "math" ? all : all.slice(from, to);
  let left = parts[k]!.type === "math" ? "" : all.slice(0, from);
  let right = parts[k]!.type === "math" ? "" : all.slice(to ?? all.length);
  for (let i = k - 1; i >= 0 && left.length < 90; i--) {
    const t = plainOf(parts[i]!);
    if (parts[i]!.type === "math" && left.length + t.length > 90) break;
    left = t + left;
  }
  for (let i = k + 1; i < parts.length && right.length < 90; i++) {
    const t = plainOf(parts[i]!);
    if (parts[i]!.type === "math" && right.length + t.length > 90) break;
    right += t;
  }
  const cutLeft = left.length > 90 && !/\$/.test(left.slice(0, left.length - 90));
  const cutRight = right.length > 90 && !/\$/.test(right.slice(90));
  if (cutLeft) left = "…" + left.slice(left.length - 90).replace(/^\S*\s/, "");
  if (cutRight) right = right.slice(0, 90).replace(/\s\S*$/, "") + "…";
  return `${left}${mid}${right}`.replace(/\s+/g, " ").trim();
}

/** The lines of inline parts of a Markdown text, formula blocks as one part. */
function lines(text: string): Inline[][] {
  const out: Inline[][] = [];
  for (const b of parseMarkdown(text)) {
    if (b.type === "math") out.push([{ type: "math", tex: b.tex, display: true }]);
    else if (b.type === "list") out.push(...b.items);
    else out.push(b.content);
  }
  return out;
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
      for (const parts of lines(src.text)) {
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
