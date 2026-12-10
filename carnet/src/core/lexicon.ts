/**
 * Lexicon of the thesis: notations (E^*, φ, T_ref…), acronyms (2S2P1D, TSRST) and terms, one file
 * each in `lexique/LEX-001.json`. Grouped and ordered as a nomenclature (Latin, Greek, subscripts,
 * acronyms, terms), matched in the notes (a formula's notations, an acronym in a sentence), and
 * written as the list of notations of the manuscript (Word, Markdown).
 */
import { memo } from "./memo";
import { stableJson } from "./store/files";
import { compareSymbols, symbolFamily, symbolKey, symbolsIn, texPlain } from "./tex";

export const LEXICON_DIR = "lexique";
export const IGNORED_PATH = `${LEXICON_DIR}/ignores.json`;

export type Kind = "latin" | "grec" | "indice" | "sigle" | "terme";
export const KINDS: readonly { id: Kind; label: string; one: string }[] = [
  { id: "latin", label: "Symboles latins", one: "Symbole latin" },
  { id: "grec", label: "Symboles grecs", one: "Symbole grec" },
  { id: "indice", label: "Indices et exposants", one: "Indice ou exposant" },
  { id: "sigle", label: "Sigles et abréviations", one: "Sigle" },
  { id: "terme", label: "Termes", one: "Terme" },
];

export interface Notation {
  id: string;
  /** TeX for a notation (`E^*`), the word for an acronym or a term. */
  symbole: string;
  nom: string;
  /** Markdown, formulas allowed. */
  definition: string;
  /** TeX or plain (MPa, °C, s^{-1}); empty when dimensionless. */
  unite: string;
  /** Empty: worked out from the symbol. */
  genre: Kind | "";
  references: string[];
  /** Other ways of writing the same notation (`\phi` for `\varphi`). */
  variantes: string[];
}

interface FileReader {
  read(path: string): string | null;
  list(prefix: string): { path: string; content: string }[];
}

const txt = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.map(txt).filter(Boolean) : []);
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const isKind = (v: string): v is Kind => KINDS.some((k) => k.id === v);

export const notationPath = (id: string) => `${LEXICON_DIR}/${id}.json`;

export function parseNotation(id: string, text: string): Notation {
  const b = obj(JSON.parse(text));
  const genre = txt(b.genre);
  return {
    id,
    symbole: txt(b.symbole),
    nom: txt(b.nom),
    definition: txt(b.definition),
    unite: txt(b.unite),
    genre: isKind(genre) ? genre : "",
    references: strs(b.references),
    variantes: strs(b.variantes),
  };
}

/** Writes the fields given, keeps the others (a later version may add some). */
export function patchNotation(text: string | null, patch: Partial<Omit<Notation, "id">>): string {
  const raw: Record<string, unknown> = text ? { ...obj(JSON.parse(text)) } : {};
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) raw[k] = v;
  return stableJson(raw);
}

export function nextNotationId(ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) {
    const m = /^LEX-(\d{3,})$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `LEX-${String(max + 1).padStart(3, "0")}`;
}

/** 2S2P1D, TSRST, WLF: capitals and digits, two capitals at least. */
export function isAcronym(word: string): boolean {
  return /^[\p{Lu}\p{N}][\p{Lu}\p{N}-]*$/u.test(word) && (word.match(/\p{Lu}/gu)?.length ?? 0) >= 2 && !/-$/.test(word) && !/^[IVXLCDM]+$/.test(word);
}

/** Plain words (no TeX): an acronym or a term rather than a notation. */
const isWords = (s: string) => !/[\\^_{}$|]/.test(s);

export function kindOf(n: Pick<Notation, "symbole" | "genre">): Kind {
  if (n.genre) return n.genre;
  const s = n.symbole.trim();
  if (isWords(s) && isAcronym(s)) return "sigle";
  if (isWords(s) && (/\s/.test(s) || /^\p{L}[\p{Ll}\p{M}'’-]{2,}$/u.test(s))) return "terme";
  return symbolFamily(s);
}

export const isSymbol = (k: Kind) => k === "latin" || k === "grec" || k === "indice";

/** The keys a notation answers to in the notes. */
export function keysOf(n: Notation): string[] {
  const k = kindOf(n);
  if (k === "sigle") return [`w:${n.symbole.trim()}`];
  if (k === "terme") return [`w:${n.symbole.trim().toLowerCase()}`];
  return [...new Set([n.symbole, ...n.variantes].filter((s) => s.trim()).map(symbolKey))];
}

/** All notations, in the order of a nomenclature. */
export function lexicon(ws: FileReader): Notation[] {
  return memo(ws, "lexicon", () => {
    const out: Notation[] = [];
    for (const f of ws.list(LEXICON_DIR)) {
      const m = /\/(LEX-\d+)\.json$/.exec(f.path);
      if (!m) continue;
      try {
        out.push(parseNotation(m[1]!, f.content));
      } catch {
        // An unreadable file stays in the repository, untouched.
      }
    }
    return sortNotations(out);
  });
}

export function sortNotations(list: readonly Notation[]): Notation[] {
  const rank = (n: Notation) => KINDS.findIndex((k) => k.id === kindOf(n));
  return [...list].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r) return r;
    if (isSymbol(kindOf(a))) return compareSymbols(a.symbole, b.symbole);
    return a.symbole.localeCompare(b.symbole, "fr", { sensitivity: "base" });
  });
}

/** Keys set aside (`i` the imaginary unit, `PDF`…): no longer proposed. */
export function ignoredKeys(ws: FileReader): Set<string> {
  const text = ws.read(IGNORED_PATH);
  if (!text) return new Set();
  try {
    return new Set(strs(obj(JSON.parse(text)).ignores));
  } catch {
    return new Set();
  }
}

export const ignoredJson = (keys: Iterable<string>) => stableJson({ ignores: [...new Set(keys)].sort() });

// ---- Matching in the notes ---------------------------------------------------------------

export interface LexiconIndex {
  /** Symbol key or `w:word` → notation. */
  byKey: Map<string, Notation>;
  /** Acronyms and terms found in a sentence (longest first), or null when there are none. */
  words: RegExp | null;
}

const indexes = new WeakMap<readonly Notation[], LexiconIndex>();

export function lexiconIndex(list: readonly Notation[]): LexiconIndex {
  let ix = indexes.get(list);
  if (ix) return ix;
  const byKey = new Map<string, Notation>();
  for (const n of list) for (const k of keysOf(n)) if (!byKey.has(k)) byKey.set(k, n);
  const words = list
    .filter((n) => !isSymbol(kindOf(n)) && n.symbole.trim())
    .map((n) => n.symbole.trim())
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"));
  ix = { byKey, words: words.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join("|")})(?![\\p{L}\\p{N}])`, "giu") : null };
  indexes.set(list, ix);
  return ix;
}

/** The notation behind a symbol of a formula; `|E^*|` falls back on `E^*`. */
export function findSymbol(ix: LexiconIndex, tex: string): Notation | undefined {
  const key = symbolKey(tex);
  return ix.byKey.get(key) ?? (/^\|.+\|$/.test(key) ? ix.byKey.get(symbolKey(key.slice(1, -1))) : undefined);
}

/** The notations of a formula that the lexicon defines. */
export function formulaNotations(ix: LexiconIndex, tex: string): Notation[] {
  if (!ix.byKey.size) return [];
  const out: Notation[] = [];
  for (const s of symbolsIn(tex)) {
    const n = findSymbol(ix, s);
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

/** A sentence cut around the acronyms and terms of the lexicon. */
export function splitWords(text: string, ix: LexiconIndex): { text: string; notation?: Notation }[] {
  if (!ix.words) return [{ text }];
  const out: { text: string; notation?: Notation }[] = [];
  let last = 0;
  for (const m of text.matchAll(ix.words)) {
    const n = ix.byKey.get(`w:${m[0]}`) ?? ix.byKey.get(`w:${m[0].toLowerCase()}`);
    // Acronyms are matched as written (« pdf » is not « PDF »).
    if (!n || (kindOf(n) === "sigle" && n.symbole.trim() !== m[0])) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], notation: n });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.length ? out : [{ text }];
}

/** One line for a tooltip: « E* — module complexe [MPa] ». */
export function describe(n: Notation): string {
  const k = kindOf(n);
  const head = isSymbol(k) ? texPlain(n.symbole) : n.symbole;
  const unit = n.unite.trim() ? ` [${texPlain(n.unite)}]` : "";
  return `${head} — ${n.nom || "sans nom"}${unit}`;
}

/** Notations written twice (same symbol, or a variant of another). */
export function duplicates(list: readonly Notation[]): Notation[][] {
  const by = new Map<string, Notation[]>();
  for (const n of list) for (const k of keysOf(n)) by.set(k, [...(by.get(k) ?? []), n]);
  const seen = new Set<string>();
  const out: Notation[][] = [];
  for (const group of by.values()) {
    const ids = [...new Set(group.map((n) => n.id))].sort().join(",");
    if (group.length > 1 && !seen.has(ids)) {
      seen.add(ids);
      out.push([...new Map(group.map((n) => [n.id, n])).values()]);
    }
  }
  return out;
}

/** The groups that have notations, in nomenclature order. */
export function lexiconGroups(list: readonly Notation[]): { kind: (typeof KINDS)[number]; notations: Notation[] }[] {
  const sorted = sortNotations(list);
  return KINDS.map((kind) => ({ kind, notations: sorted.filter((n) => kindOf(n) === kind.id) })).filter((g) => g.notations.length);
}

// ---- Reading a formula of the notes ------------------------------------------------------

export interface Lookup {
  ix: LexiconIndex;
  ignored: Set<string>;
}

/** What the notes need to recognise notations; nothing to do while the lexicon is empty. */
export function lexiconLookup(ws: FileReader): Lookup | null {
  return memo(ws, "lexiconLookup", () => {
    const list = lexicon(ws);
    return list.length ? { ix: lexiconIndex(list), ignored: ignoredKeys(ws) } : null;
  });
}

/** The notations of a formula, and its symbols not yet in the lexicon (nor set aside). */
export function formulaInfo(lk: Lookup, tex: string): { notations: Notation[]; unknown: string[] } {
  const notations: Notation[] = [];
  const unknown: string[] = [];
  for (const s of symbolsIn(tex)) {
    const n = findSymbol(lk.ix, s);
    if (n) {
      if (!notations.includes(n)) notations.push(n);
    } else if (!lk.ignored.has(symbolKey(s)) && !unknown.includes(s)) unknown.push(s);
  }
  return { notations, unknown };
}
