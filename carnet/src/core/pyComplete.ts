/**
 * Completion of the Python editor: what is before the caret (`np.li|`, `carnet.figure(|`, in a
 * string → nothing), the suggestions that need no Python (keywords, builtins, the script's names,
 * `carnet.` from its documentation), their order, and the parameter being typed in a call. The
 * rest (numpy, pandas…) comes from jedi in the Python worker, merged here.
 */
import { formatParams, type CarnetDoc, type CarnetParam } from "./pythonDocs";
import { PY_BUILTINS, PY_KEYWORDS, inStringOrComment, tokenize, type Token } from "./pyTokens";

export type CompletionContext =
  | { kind: "name"; prefix: string; start: number; importing: boolean }
  | { kind: "attr"; object: string; prefix: string; start: number; importing: boolean };

export type ItemKind = "mot-clé" | "fonction" | "classe" | "module" | "variable" | "paramètre" | "propriété" | "mot" | "chemin";

export interface CompletionItem {
  name: string;
  kind: ItemKind;
  /** `carnet`: from the docs of carnet.py; `python`: keywords and builtins; `script`: names of the script; `jedi`. */
  source: "carnet" | "python" | "script" | "jedi";
  /** Signature or short doc to show next to it (carnet: French docs). */
  detail?: string;
  doc?: string;
}

const ID_CHAR = /[\p{ID_Continue}]/u;
const isId = (c: string | undefined) => c !== undefined && ID_CHAR.test(c);

/** What the caret at `offset` completes, or null (in a string, a comment, a number, a name being defined). */
export function completionContext(code: string, offset: number, tokens: readonly Token[] = tokenize(code)): CompletionContext | null {
  if (inStringOrComment(tokens, offset)) return null;
  let start = offset;
  while (start > 0 && isId(code[start - 1])) start--;
  const prefix = code.slice(start, offset);
  if (/^\d/.test(prefix)) return null;
  const lineStart = code.lastIndexOf("\n", start - 1) + 1;
  const before = code.slice(lineStart, start);
  const importing = /^\s*(import\s|from\s+[\w.]*$|from\s+[\w.]+\s+import\s)/.test(before) && !/\bas\s+$/.test(before);
  // A name being defined: no suggestion.
  if (/(^|[^\w.])(def|class|as|global|nonlocal)\s+$/.test(before) || /^\s*(for|with)\s+[^:]*\bas\s+$/.test(before)) return null;
  let j = start - 1;
  while (j >= lineStart && (code[j] === " " || code[j] === "\t")) j--;
  if (code[j] !== ".") return { kind: "name", prefix, start, importing };
  // `a.b.c|`: the dotted name before the dot (calls and indexes are left to jedi).
  let k = j - 1;
  while (k >= lineStart && (code[k] === " " || code[k] === "\t")) k--;
  const end = k + 1;
  if (code[k] === ")" || code[k] === "]") return { kind: "attr", object: "", prefix, start, importing };
  while (k >= lineStart && (isId(code[k]) || code[k] === ".")) k--;
  const object = code.slice(k + 1, end);
  if (!object || /^\d/.test(object) || object.startsWith(".")) {
    if (importing && /^from\s+\.*$/.test(before.trim())) return { kind: "name", prefix, start, importing };
    return null;
  }
  return { kind: "attr", object, prefix, start, importing };
}

export interface CallContext {
  /** `carnet.figure`, `np.linspace`, `print` (or "" for `f()(…`). */
  callee: string;
  /** Index of the `(`. */
  open: number;
  /** Number of the argument being typed (0 for the first). */
  argIndex: number;
  /** `titre` in `carnet.figure(fig, titre=|`, or null. */
  keyword: string | null;
}

/** The call whose arguments the caret is in, or null. Looks back at most 4 000 characters. */
export function callContext(code: string, offset: number, tokens: readonly Token[] = tokenize(code)): CallContext | null {
  if (inStringOrComment(tokens, offset)) return null;
  // The tokens of strings and comments before the caret, to jump over them.
  const skip = tokens.filter((t) => (t.kind === "str" || t.kind === "com") && t.start < offset && t.start >= offset - 4000);
  let s = skip.length - 1;
  let depth = 0;
  let commas = 0;
  let carried = false;
  for (let i = offset - 1; i >= Math.max(0, offset - 4000); i--) {
    while (s >= 0 && skip[s]!.start > i) s--;
    const t = s >= 0 ? skip[s]! : null;
    if (t && i < t.end && i >= t.start) {
      i = t.start;
      continue;
    }
    const c = code[i]!;
    if (c === ")" || c === "]" || c === "}") depth++;
    else if (c === "[" || c === "{") {
      if (depth) depth--;
      else {
        commas = 0; // `f([1, 2|`: inside a list, still the first argument of f
      }
    } else if (c === "(") {
      if (depth) depth--;
      else {
        let k = i - 1;
        while (k >= 0 && (code[k] === " " || code[k] === "\t")) k--;
        const end = k + 1;
        while (k >= 0 && (isId(code[k]) || code[k] === ".")) k--;
        const callee = code.slice(k + 1, end);
        // `(1 + 2|`, `if (`: a bracket, not a call.
        if (callee && /^(if|elif|while|and|or|not|in|is|return|for|with|assert|yield)$/.test(callee)) return null;
        if (!callee && code[end - 1] !== ")") return null;
        const arg = code.slice(nextComma(code, i, offset), offset);
        const kw = /^\s*([\p{ID_Start}_][\p{ID_Continue}]*)\s*=(?!=)/u.exec(arg);
        return { callee, open: i, argIndex: commas, keyword: kw ? kw[1]! : null };
      }
    } else if (c === "," && depth === 0) commas++;
    else if (c === ";" || (c === "\n" && depth === 0 && !lineContinues(code, i))) {
      // A new statement (the call cannot go over it), unless an open bracket carries the line.
      if (c === ";") return null;
      if (!carried && !openBefore(code, i, skip)) return null;
      carried = true;
    }
  }
  return null;
}

/** Start of the argument being typed: after the last top-level comma between `open` and `offset`. */
function nextComma(code: string, open: number, offset: number): number {
  let depth = 0;
  let last = open + 1;
  let quote = "";
  for (let i = open + 1; i < offset; i++) {
    const c = code[i]!;
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) last = i + 1;
  }
  return last;
}

const lineContinues = (code: string, nl: number) => code[nl - 1] === "\\";

/** Whether an unclosed bracket before `i` carries the line on (a call over several lines). */
function openBefore(code: string, i: number, skip: readonly Token[]): boolean {
  let depth = 0;
  const from = Math.max(0, i - 4000);
  for (let j = i - 1; j >= from; j--) {
    const t = skip.find((x) => j >= x.start && j < x.end);
    if (t) {
      j = t.start;
      continue;
    }
    const c = code[j]!;
    if (")]}".includes(c)) depth++;
    else if ("([{".includes(c)) {
      if (!depth) return true;
      depth--;
    }
  }
  return false;
}

/** Which parameter of `params` the argument at `call` fills (index in `params`), or -1. */
export function activeParam(params: readonly CarnetParam[], call: Pick<CallContext, "argIndex" | "keyword">): number {
  if (call.keyword) {
    const i = params.findIndex((p) => p.name === call.keyword);
    if (i >= 0) return i;
    return params.findIndex((p) => p.name.startsWith("**"));
  }
  const star = params.findIndex((p) => p.name.startsWith("*"));
  const positional = star < 0 ? params.length : star;
  if (call.argIndex < positional) return call.argIndex;
  return star >= 0 && !params[star]!.name.startsWith("**") ? star : -1;
}

/** `start: _ToArrayFloat64` → `start`; `num: SupportsIndex=50` → `num=50` (jedi's params, shorter). */
export function shortParam(p: string): string {
  const m = /^(\**[\p{ID_Start}_][\p{ID_Continue}]*)\s*(?::\s*(.*?))?\s*(?:=\s*(.*))?$/u.exec(p.trim());
  if (!m) return p;
  const def = m[3];
  return def !== undefined ? `${m[1]}=${def}` : m[1]!;
}

/** Python identifiers of the script (outside strings and comments), the most used first. */
export function scriptNames(code: string, tokens: readonly Token[] = tokenize(code), except = -1): string[] {
  const counts = new Map<string, number>();
  let from = 0;
  const scan = (to: number) => {
    for (const m of code.slice(from, to).matchAll(/[\p{ID_Start}_][\p{ID_Continue}]*/gu)) {
      const at = from + m.index;
      if (except >= at && except <= at + m[0].length) continue; // the word being typed
      if (/\d/.test(code[at - 1] ?? "")) continue;
      counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
    }
  };
  for (const t of tokens) {
    if (t.kind !== "str" && t.kind !== "com") continue;
    scan(t.start);
    from = t.end;
  }
  scan(code.length);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

const KEYWORDS = new Set(PY_KEYWORDS);
/** What a script imports most (the modules the Carnet has). */
const MODULES = ["carnet", "numpy", "pandas", "matplotlib", "matplotlib.pyplot", "scipy", "scipy.optimize", "scipy.interpolate", "scipy.signal", "scipy.stats", "math", "os", "sys", "pathlib", "json", "csv", "re", "datetime", "statistics", "itertools", "collections", "glob"];

/** Suggestions that need no Python: in `carnet.`, its functions; elsewhere keywords, builtins, the script's names. */
export function staticCompletions(ctx: CompletionContext, code: string, carnet: readonly CarnetDoc[], tokens?: readonly Token[]): CompletionItem[] {
  if (ctx.kind === "attr") {
    if (ctx.object === "carnet") return carnet.map(carnetItem);
    if (ctx.importing && /^(scipy|matplotlib)$/.test(ctx.object))
      return MODULES.filter((m) => m.startsWith(`${ctx.object}.`)).map((m) => ({ name: m.slice(ctx.object.length + 1), kind: "module" as const, source: "python" as const }));
    return [];
  }
  if (ctx.importing) return MODULES.filter((m) => !m.includes(".")).map((m) => ({ name: m, kind: "module" as const, source: "python" as const }));
  const seen = new Set<string>();
  const out: CompletionItem[] = [];
  const add = (it: CompletionItem) => {
    if (seen.has(it.name)) return;
    seen.add(it.name);
    out.push(it);
  };
  for (const w of scriptNames(code, tokens, ctx.start)) if (!KEYWORDS.has(w)) add({ name: w, kind: "mot", source: "script" });
  for (const k of PY_KEYWORDS) add({ name: k, kind: "mot-clé", source: "python" });
  for (const b of PY_BUILTINS) add({ name: b, kind: /^[A-Z]/.test(b) ? "classe" : "fonction", source: "python" });
  return out;
}

export const carnetItem = (d: CarnetDoc): CompletionItem => ({ name: d.name, kind: "fonction", source: "carnet", detail: `carnet.${d.name}(${formatParams(d.params)})`, doc: d.summary });

const fold = (s: string) => s.toLowerCase();

/** How well `name` matches `prefix` (lower is better), or -1: no match. */
export function matchScore(name: string, prefix: string): number {
  if (!prefix) return 0;
  if (name.startsWith(prefix)) return name === prefix ? 1 : 0;
  const n = fold(name);
  const p = fold(prefix);
  if (n.startsWith(p)) return 2;
  // `lsp` → `linspace`, `sx` → `set_xlabel`: the letters in order, the first one first.
  if (n[0] !== p[0]) return n.includes(p) && p.length >= 2 ? 4 : -1;
  let i = 0;
  for (const c of n) if (c === p[i]) i++;
  return i === p.length ? 3 : -1;
}

/**
 * The suggestions for `prefix`, best first: matching the start (exact case first), then the
 * letters in order; names with « _ » last unless asked; then the source (carnet, the script, jedi,
 * Python's), the shorter, the alphabet. Same name twice: the first source wins.
 */
export function rankCompletions(items: readonly CompletionItem[], prefix: string, limit = 80): CompletionItem[] {
  const order = { carnet: 0, jedi: 1, script: 2, python: 3 } as const;
  const seen = new Map<string, CompletionItem>();
  for (const it of items) {
    const had = seen.get(it.name);
    // jedi knows the kind better than the script's words; carnet has the French docs.
    if (!had || order[it.source] < order[had.source]) seen.set(it.name, had && had.source === "carnet" ? had : { ...had, ...it, ...(had?.doc && !it.doc ? { doc: had.doc } : {}) });
  }
  const scored = [...seen.values()]
    .map((it) => ({ it, s: matchScore(it.name, prefix) }))
    .filter((x) => x.s >= 0 && !(x.it.name === prefix && x.it.source === "script"));
  const under = (n: string) => (prefix.startsWith("_") ? 0 : n.startsWith("__") ? 2 : n.startsWith("_") ? 1 : 0);
  scored.sort(
    (a, b) =>
      a.s - b.s ||
      under(a.it.name) - under(b.it.name) ||
      (prefix ? 0 : order[a.it.source] - order[b.it.source]) ||
      (a.s > 1 ? a.it.name.length - b.it.name.length : 0) ||
      fold(a.it.name).localeCompare(fold(b.it.name)),
  );
  return scored.slice(0, limit).map((x) => x.it);
}

/** jedi's « type » in French. */
export function jediKind(t: string): ItemKind {
  switch (t) {
    case "module":
    case "namespace":
      return "module";
    case "class":
      return "classe";
    case "function":
      return "fonction";
    case "param":
      return "paramètre";
    case "property":
      return "propriété";
    case "keyword":
      return "mot-clé";
    case "path":
      return "chemin";
    default:
      return "variable";
  }
}

/** Line (from 1) and column (in characters, as Python counts them) of `offset`, for jedi. */
export function pyPosition(code: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lineStart = 0;
  for (let i = code.indexOf("\n"); i >= 0 && i < offset; i = code.indexOf("\n", i + 1)) {
    line++;
    lineStart = i + 1;
  }
  return { line, column: [...code.slice(lineStart, offset)].length };
}

/** The name under `offset` (`linspace` in `np.lin|space(`), with what is before it (`np.linspace`), or null. */
export function nameAt(code: string, offset: number): { start: number; end: number; expr: string } | null {
  let start = offset;
  while (start > 0 && isId(code[start - 1])) start--;
  let end = offset;
  while (end < code.length && isId(code[end])) end++;
  if (start === end || /^\d/.test(code.slice(start, end))) return null;
  let k = start;
  while (k > 0 && (isId(code[k - 1]) || code[k - 1] === ".")) k--;
  return { start, end, expr: code.slice(k, end).replace(/^\.+/, "") };
}

/** The text after accepting `name` for the word from `start` to the caret (the rest of a word after the caret is replaced too). */
export function applyCompletion(code: string, start: number, offset: number, name: string): { code: string; caret: number; from: number; to: number } {
  let to = offset;
  while (to < code.length && isId(code[to])) to++;
  return { code: code.slice(0, start) + name + code.slice(to), caret: start + name.length, from: start, to };
}

/**
 * An example to insert at the caret: on an empty line, there, indented like it; otherwise on a
 * new line after the caret's line. Returns the range to replace and the text.
 */
export function exampleInsertion(code: string, caret: number, example: string): { from: number; to: number; text: string } {
  const ls = code.lastIndexOf("\n", caret - 1) + 1;
  const le = code.indexOf("\n", caret) < 0 ? code.length : code.indexOf("\n", caret);
  const line = code.slice(ls, le);
  const indent = /^[ \t]*/.exec(line)![0];
  const body = example
    .split("\n")
    .map((l, i) => (i === 0 || !l ? l : indent + l))
    .join("\n");
  if (!line.trim()) return { from: ls, to: le, text: indent + body };
  const nextIndent = /:\s*(#.*)?$/.test(line) ? `${indent}    ` : indent;
  return { from: le, to: le, text: `\n${nextIndent}${body.split("\n").map((l, i) => (i === 0 || !l ? l : l.replace(indent, nextIndent))).join("\n")}` };
}

/** The column on screen of `index` in a line (a tab goes to the next multiple of `tab`). */
export function visualColumn(line: string, index: number, tab = 4): number {
  let col = 0;
  for (let i = 0; i < index && i < line.length; i++) col = line[i] === "\t" ? (Math.floor(col / tab) + 1) * tab : col + 1;
  return col;
}

/** The index in a line of the character at screen column `col` (the nearest gap), clamped to the line. */
export function indexAtColumn(line: string, col: number, tab = 4): number {
  let c = 0;
  for (let i = 0; i < line.length; i++) {
    const next = line[i] === "\t" ? (Math.floor(c / tab) + 1) * tab : c + 1;
    if (col < (c + next) / 2) return i;
    c = next;
  }
  return line.length;
}

/** Offset in `code` of a point at `line` (from 0) and screen column `col`, or null past the last line. */
export function offsetAt(code: string, line: number, col: number): number | null {
  if (line < 0) return null;
  let start = 0;
  for (let l = 0; l < line; l++) {
    const nl = code.indexOf("\n", start);
    if (nl < 0) return null;
    start = nl + 1;
  }
  const end = code.indexOf("\n", start) < 0 ? code.length : code.indexOf("\n", start);
  return start + indexAtColumn(code.slice(start, end), col);
}

/** Line (from 0) and screen column of `offset`. */
export function lineAndColumn(code: string, offset: number): { line: number; col: number } {
  const ls = code.lastIndexOf("\n", offset - 1) + 1;
  let line = 0;
  for (let i = code.indexOf("\n"); i >= 0 && i < ls; i = code.indexOf("\n", i + 1)) line++;
  return { line, col: visualColumn(code.slice(ls), offset - ls) };
}

/** Whether jedi's list was cut (asked again when the prefix changes). */
export const jediMore = (raw: unknown) => Boolean((raw as { more?: unknown } | null)?.more);

/** jedi's suggestions (`{items: [{name, type}], more}`, or the list alone), for rankCompletions. */
export function jediItems(raw: unknown): CompletionItem[] {
  const list = Array.isArray(raw) ? raw : (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return [];
  return list.flatMap((r: unknown) => {
    const o = r as { name?: unknown; type?: unknown };
    return typeof o?.name === "string" ? [{ name: o.name, kind: jediKind(typeof o.type === "string" ? o.type : ""), source: "jedi" as const }] : [];
  });
}

export interface SignatureView {
  name: string;
  params: string[];
  /** Index in `params` of the one being typed, or -1. */
  active: number;
  /** First paragraph of the documentation. */
  doc: string;
  /** Other ways of calling it (jedi: overloads of numpy). */
  variants: number;
}

/** jedi's answer to « signature » as shown, or null. */
export function jediSignature(raw: unknown): SignatureView | null {
  const o = raw as { signatures?: { name: string; params: string[]; index: number | null; doc: string }[]; variants?: number } | null;
  const s = o?.signatures?.[0];
  if (!s) return null;
  return { name: s.name, params: s.params.map(shortParam), active: s.index ?? -1, doc: firstParagraph(s.doc), variants: Math.max(0, (o.variants ?? 1) - 1) };
}

/** The first paragraph of a docstring, without a leading signature line (`linspace(start, …)`), cut at 280 characters. */
export function firstParagraph(doc: string): string {
  const paras = doc.trim().split(/\n\s*\n/);
  const first = paras.find((p) => !/^[\w.]+\(.*\)(\s*->.*)?$/s.test(p.trim())) ?? "";
  const t = first.replace(/\s*\n\s*/g, " ").trim();
  return t.length > 280 ? `${t.slice(0, 277).replace(/\s+\S*$/, "")}…` : t;
}
