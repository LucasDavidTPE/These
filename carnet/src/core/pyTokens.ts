/**
 * A small Python tokenizer for the editor of the Python page: colours (keywords, strings with
 * their triple quotes and f-strings, comments, numbers, decorators, builtins, `carnet` names) and
 * « is the caret in a string or a comment? » for the completion. Only what is coloured is kept:
 * the rest of the text is plain. Fast enough to run on every keystroke (a 1 000-line script in a
 * few milliseconds).
 */

export type TokenKind = "kw" | "str" | "com" | "num" | "dec" | "blt" | "carnet" | "def" | "self";

export interface Token {
  kind: TokenKind;
  start: number;
  end: number;
  /** A string not closed (at the end of its line, or of the file for a triple-quoted one). */
  open?: true;
}

export const PY_KEYWORDS: readonly string[] = [
  "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del", "elif", "else", "except",
  "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try",
  "while", "with", "yield",
];
/** Keywords only at the start of a statement (`match x:`, `case 1:`, `type T = …`). */
const SOFT = new Set(["match", "case", "type"]);

export const PY_BUILTINS: readonly string[] = [
  "abs", "aiter", "all", "anext", "any", "ascii", "bin", "bool", "breakpoint", "bytearray", "bytes", "callable", "chr", "classmethod",
  "compile", "complex", "delattr", "dict", "dir", "divmod", "enumerate", "eval", "exec", "filter", "float", "format", "frozenset",
  "getattr", "globals", "hasattr", "hash", "help", "hex", "id", "input", "int", "isinstance", "issubclass", "iter", "len", "list",
  "locals", "map", "max", "memoryview", "min", "next", "object", "oct", "open", "ord", "pow", "print", "property", "range", "repr",
  "reversed", "round", "set", "setattr", "slice", "sorted", "staticmethod", "str", "sum", "super", "tuple", "type", "vars", "zip",
  "__file__", "__name__", "Exception", "ValueError", "TypeError", "KeyError", "IndexError", "FileNotFoundError", "ZeroDivisionError",
  "RuntimeError", "NameError", "AttributeError", "ImportError", "ModuleNotFoundError", "OSError", "StopIteration", "NotImplementedError",
  "AssertionError", "ArithmeticError", "LookupError", "UnicodeDecodeError", "Warning", "NotImplemented", "Ellipsis",
];

const KEYWORDS = new Set(PY_KEYWORDS);
const BUILTINS = new Set(PY_BUILTINS);

const ID = /[\p{ID_Start}_][\p{ID_Continue}]*/uy;
const NUMBER = /(?:0[xX][\da-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?[jJ]?)/y;
const DECORATOR = /@[ \t]*[\p{ID_Start}_][\p{ID_Continue}]*(?:[ \t]*\.[ \t]*[\p{ID_Start}_][\p{ID_Continue}]*)*/uy;
const PREFIX = /(?:[rR][bBfFtT]?|[bBfFtT][rR]?|[uU])(?=["'])/y;
const isIdChar = (c: string | undefined) => c !== undefined && /[\p{ID_Continue}]/u.test(c);

class Scanner {
  out: Token[] = [];
  /** Kind of the previous identifier-like token (def / class, a dot before…). */
  private afterDef = false;
  constructor(
    private readonly code: string,
    private readonly carnet: ReadonlySet<string>,
  ) {}

  private push(kind: TokenKind, start: number, end: number, open = false) {
    if (end > start) this.out.push(open ? { kind, start, end, open: true } : { kind, start, end });
  }

  /** Whether `i` starts a statement (only spaces before it on its line), for soft keywords and decorators. */
  private lineStart(i: number): boolean {
    for (let j = i - 1; j >= 0; j--) {
      const c = this.code[j];
      if (c === "\n") return true;
      if (c !== " " && c !== "\t") return false;
    }
    return true;
  }

  private prevChar(i: number): string {
    let j = i - 1;
    while (j >= 0 && (this.code[j] === " " || this.code[j] === "\t")) j--;
    return this.code[j] ?? "";
  }

  /** The identifier just before a dot that precedes `i` (« carnet » in `carnet.fig`). */
  private objectBefore(i: number): string {
    let j = i - 1;
    while (j >= 0 && (this.code[j] === " " || this.code[j] === "\t")) j--;
    if (this.code[j] !== ".") return "";
    j--;
    while (j >= 0 && (this.code[j] === " " || this.code[j] === "\t")) j--;
    const end = j + 1;
    while (j >= 0 && isIdChar(this.code[j])) j--;
    return this.code.slice(j + 1, end);
  }

  /** `match x:` / `case 1:` (a space, then a line ending with « : »), `type T = …`. */
  private softKeyword(w: string, end: number): boolean {
    const nl = this.code.indexOf("\n", end);
    const rest = this.code.slice(end, nl < 0 ? this.code.length : nl);
    if (w === "type") return /^[ \t]+[\p{ID_Start}_][\p{ID_Continue}]*[ \t]*(\[[^\]]*\])?[ \t]*=[^=]/u.test(rest);
    return /^[ \t]+[^=.,)\s]/.test(rest) && rest.includes(":");
  }

  /**
   * Code from `i` up to `end`; inside an f-string field (`inField`), stops at the `}` or `:`
   * that closes it and returns its index.
   */
  code_(i: number, inField: boolean): number {
    const s = this.code;
    const n = s.length;
    let depth = 0;
    while (i < n) {
      const c = s[i]!;
      if (c === "\n" || c === " " || c === "\t" || c === "\r") {
        i++;
        continue;
      }
      if (c === "#") {
        if (inField) return i; // not allowed in a field: let the string end it
        const e = s.indexOf("\n", i);
        const end = e < 0 ? n : e;
        this.push("com", i, end);
        i = end;
        continue;
      }
      if (inField && depth === 0 && (c === "}" || (c === ":" && s[i + 1] !== "=") || (c === "!" && s[i + 1] !== "="))) return i;
      if (c === "(" || c === "[" || c === "{") {
        depth++;
        i++;
        continue;
      }
      if (c === ")" || c === "]" || c === "}") {
        if (depth > 0) depth--;
        i++;
        continue;
      }
      if (c === "'" || c === '"') {
        i = this.string(i, i, "");
        continue;
      }
      if (c === "@" && !inField && this.lineStart(i)) {
        DECORATOR.lastIndex = i;
        const m = DECORATOR.exec(s);
        if (m) {
          this.push("dec", i, i + m[0].length);
          i += m[0].length;
          continue;
        }
      }
      if ((c >= "0" && c <= "9") || (c === "." && s[i + 1]! >= "0" && s[i + 1]! <= "9")) {
        if (!isIdChar(s[i - 1])) {
          NUMBER.lastIndex = i;
          const m = NUMBER.exec(s);
          if (m && m[0].length) {
            this.push("num", i, i + m[0].length);
            i += m[0].length;
            continue;
          }
        }
        i++;
        continue;
      }
      PREFIX.lastIndex = i;
      const p = isIdChar(s[i - 1]) ? null : PREFIX.exec(s);
      if (p) {
        i = this.string(i, i + p[0].length, p[0].toLowerCase());
        continue;
      }
      ID.lastIndex = i;
      const m = ID.exec(s);
      if (m) {
        const w = m[0];
        const end = i + w.length;
        const dotted = this.prevChar(i) === ".";
        if (this.afterDef) {
          this.push("def", i, end);
          this.afterDef = false;
        } else if (dotted) {
          if (this.carnet.has(w) && this.objectBefore(i) === "carnet") this.push("carnet", i, end);
        } else if (KEYWORDS.has(w)) {
          this.push("kw", i, end);
          this.afterDef = w === "def" || w === "class";
        } else if (SOFT.has(w) && this.lineStart(i) && this.softKeyword(w, end)) {
          this.push("kw", i, end);
        } else if (w === "carnet") this.push("carnet", i, end);
        else if (w === "self" || w === "cls") this.push("self", i, end);
        else if (BUILTINS.has(w)) this.push("blt", i, end);
        i = end;
        continue;
      }
      i++;
    }
    return i;
  }

  /** A string from its prefix at `start`, its quote at `q`; returns the index after it. */
  string(start: number, q: number, prefix: string): number {
    const s = this.code;
    const n = s.length;
    const quote = s[q]!;
    const triple = s[q + 1] === quote && s[q + 2] === quote;
    const fmt = prefix.includes("f") || prefix.includes("t");
    let i = q + (triple ? 3 : 1);
    let from = start;
    while (i < n) {
      const c = s[i]!;
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === quote && (!triple || (s[i + 1] === quote && s[i + 2] === quote))) {
        const end = i + (triple ? 3 : 1);
        this.push("str", from, end);
        return end;
      }
      if (c === "\n" && !triple) {
        this.push("str", from, i, true);
        return i;
      }
      if (fmt && c === "{") {
        if (s[i + 1] === "{") {
          i += 2;
          continue;
        }
        // A replacement field: the literal so far, then code, then its format.
        this.push("str", from, i + 1);
        i = this.field(i + 1, quote, triple);
        from = i;
        continue;
      }
      i++;
    }
    this.push("str", from, n, true);
    return n;
  }

  /** `{expr!r:format}` of an f-string, from after the `{`; returns the index after the `}`. */
  private field(i: number, quote: string, triple: boolean): number {
    const s = this.code;
    // Python 3.12+ allows the same quote inside a field: the code scanner takes care of strings.
    const stop = this.code_(i, true);
    let j = stop;
    if (s[j] === "!") {
      const st = j;
      j++;
      while (j < s.length && /[a-z]/.test(s[j]!)) j++;
      this.push("str", st, j);
    }
    if (s[j] === ":") {
      // The format: literal, with nested fields (`{x:{w}.2f}`).
      let from = j;
      while (j < s.length && s[j] !== "}") {
        if (s[j] === "\n" && !triple) break;
        if (s[j] === quote) break;
        if (s[j] === "{") {
          this.push("str", from, j + 1);
          j = this.field(j + 1, quote, triple);
          from = j;
          continue;
        }
        j++;
      }
      this.push("str", from, j);
    }
    if (s[j] === "}") {
      this.push("str", j, j + 1);
      return j + 1;
    }
    return j;
  }
}

/** The coloured tokens of `code`, in order. `carnet`: the public names of carnet.py. */
export function tokenize(code: string, carnet: ReadonlySet<string> = new Set()): Token[] {
  const sc = new Scanner(code, carnet);
  sc.code_(0, false);
  return sc.out;
}

/** The token around `offset` (a caret between two characters), by binary search. */
export function tokenAt(tokens: readonly Token[], offset: number): Token | null {
  let lo = 0;
  let hi = tokens.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const t = tokens[mid]!;
    if (t.end < offset) lo = mid + 1;
    else if (t.start >= offset) hi = mid - 1;
    else return t;
  }
  return null;
}

/** Whether a caret at `offset` is inside a string or a comment (no completion there). */
export function inStringOrComment(tokens: readonly Token[], offset: number): boolean {
  const t = tokenAt(tokens, offset);
  if (!t || (t.kind !== "str" && t.kind !== "com")) return false;
  if (offset < t.end) return true;
  // Right at the end: inside only if nothing closed it (a comment, an unclosed string).
  return t.kind === "com" || Boolean(t.open);
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ESC[c]!);

/**
 * The HTML of each line (`<span class="t-kw">def</span> f():`), escaped; a token over several
 * lines (a docstring) is cut at each line end.
 */
export function highlightLines(code: string, tokens: readonly Token[]): string[] {
  const lines: string[] = [];
  let line = "";
  let pos = 0;
  const plain = (to: number) => {
    while (pos < to) {
      const nl = code.indexOf("\n", pos);
      if (nl < 0 || nl >= to) {
        line += esc(code.slice(pos, to));
        pos = to;
        return;
      }
      line += esc(code.slice(pos, nl));
      lines.push(line);
      line = "";
      pos = nl + 1;
    }
  };
  for (const t of tokens) {
    if (t.start < pos) continue;
    plain(t.start);
    let from = t.start;
    while (from < t.end) {
      const nl = code.indexOf("\n", from);
      const to = nl < 0 || nl >= t.end ? t.end : nl;
      if (to > from) line += `<span class="t-${t.kind}">${esc(code.slice(from, to))}</span>`;
      if (to === nl && nl < t.end) {
        lines.push(line);
        line = "";
        from = nl + 1;
      } else from = to;
    }
    pos = t.end;
  }
  plain(code.length);
  lines.push(line);
  return lines;
}
