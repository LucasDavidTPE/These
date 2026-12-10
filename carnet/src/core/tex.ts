/**
 * Reading the notations a TeX formula uses: `E^*`, `\varphi`, `T_\mathrm{ref}`, `|E^*|`…, each
 * written one way (`E^{*}` is `E^*`), with a looser key to match them (`T_{ref}` is
 * `T_\mathrm{ref}`). Operators, numbers, units in \mathrm and text in \text are not notations.
 */

type Tok = { k: "cmd"; v: string } | { k: "ch"; v: string };

const GREEK_ORDER = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "zeta",
  "eta",
  "theta",
  "iota",
  "kappa",
  "lambda",
  "mu",
  "nu",
  "xi",
  "omicron",
  "pi",
  "rho",
  "sigma",
  "tau",
  "upsilon",
  "phi",
  "chi",
  "psi",
  "omega",
];
const GREEK = new Set([...GREEK_ORDER, ...GREEK_ORDER.map((g) => g[0]!.toUpperCase() + g.slice(1)), "varepsilon", "vartheta", "varkappa", "varpi", "varrho", "varsigma", "varphi", "digamma"]);
/** Other letters a notation can be made of. */
const LETTERS = new Set(["ell", "hbar", "imath", "jmath", "aleph", "wp"]);
/** Commands that change a letter into another notation: \bar{x}, \mathbf{u}… */
const DECORATE = new Set(["hat", "widehat", "bar", "overline", "tilde", "widetilde", "dot", "ddot", "vec", "check", "breve", "mathring", "underline", "mathbf", "boldsymbol", "bm", "mathcal", "mathbb", "mathfrak", "mathsf", "mathscr", "mathit"]);
/** Commands whose argument is text or a unit, not notations. */
const TEXT = new Set(["text", "textrm", "textit", "textbf", "textsf", "texttt", "mathrm", "operatorname", "mbox", "label", "tag", "unit", "si", "begin", "end"]);
const SIZES = new Set(["left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "middle", "displaystyle", "textstyle", "scriptstyle", "limits", "nolimits"]);
const BARS = new Set(["vert", "lvert", "rvert"]);
const UNICODE: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ",
  varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ",
  Psi: "Ψ", Omega: "Ω", ell: "ℓ", hbar: "ℏ", ast: "*", star: "⋆", prime: "′", infty: "∞", partial: "∂", nabla: "∇", cdot: "·", times: "×",
};

function tokens(tex: string): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < tex.length; ) {
    const c = tex[i]!;
    if (c === "\\") {
      const m = /^[A-Za-z]+/.exec(tex.slice(i + 1));
      const v = m ? m[0] : (tex[i + 1] ?? "");
      i += 1 + Math.max(1, v.length);
      if (SIZES.has(v)) continue;
      out.push(BARS.has(v) ? { k: "ch", v: "|" } : { k: "cmd", v });
    } else if (/\s/.test(c)) i++;
    else {
      const num = /^\d+/.exec(tex.slice(i));
      const v = num ? num[0] : String.fromCodePoint(tex.codePointAt(i)!);
      out.push({ k: "ch", v });
      i += v.length;
    }
  }
  return out;
}

/** Index after the `{…}` group that starts at `i`. */
function afterGroup(t: Tok[], i: number): number {
  let depth = 0;
  for (let j = i; j < t.length; j++) {
    const x = t[j]!;
    if (x.k !== "ch") continue;
    if (x.v === "{") depth++;
    else if (x.v === "}" && --depth === 0) return j + 1;
  }
  return t.length;
}

/** The range of one argument at `i`: a group, a command with its own argument, or one token. */
function argEnd(t: Tok[], i: number): number {
  const x = t[i];
  if (!x) return i;
  if (x.k === "ch" && x.v === "{") return afterGroup(t, i);
  if (x.k === "cmd" && (TEXT.has(x.v) || DECORATE.has(x.v))) return argEnd(t, i + 1);
  return i + 1;
}

const text = (x: Tok) => (x.k === "cmd" ? `\\${x.v}` : x.v);

/** TeX of tokens, a space only where a command name would run into a letter. */
function serialize(t: Tok[]): string {
  let s = "";
  for (const x of t) {
    const part = x.k === "cmd" && x.v === "ast" ? "*" : x.k === "cmd" && (x.v === "text" || x.v === "textrm" || x.v === "operatorname") ? "\\mathrm" : text(x);
    if (/\\[A-Za-z]+$/.test(s) && /^[A-Za-z]/.test(part)) s += " ";
    s += part;
  }
  return s;
}

/** An argument as written after `_` or `^`: one character or command bare, the rest in braces. */
function argTex(t: Tok[], from: number, to: number): string {
  let inner = t.slice(from, to);
  if (inner[0]?.k === "ch" && inner[0].v === "{") inner = inner.slice(1, -1);
  const s = serialize(inner);
  return inner.length === 1 && (inner[0]!.k === "cmd" || inner[0]!.v.length === 1) ? s : `{${s}}`;
}

/** A superscript that is part of the name (E^*, E', T^\mathrm{exp}), not a power. */
function isMark(t: Tok[]): boolean {
  const inner = t[0]?.k === "ch" && t[0].v === "{" ? t.slice(1, -1) : t;
  if (!inner.length) return false;
  if (inner[0]!.k === "cmd" && TEXT.has(inner[0]!.v)) return true;
  return inner.every((x) => (x.k === "ch" && (x.v === "*" || x.v === "'")) || (x.k === "cmd" && (x.v === "ast" || x.v === "star" || x.v === "prime" || x.v === "dagger")));
}

const isLetter = (x: Tok | undefined) => !!x && ((x.k === "ch" && /^[A-Za-z]$/.test(x.v)) || (x.k === "cmd" && (GREEK.has(x.v) || LETTERS.has(x.v))));

class Reader {
  found: string[] = [];
  constructor(private t: Tok[]) {}

  /** A notation starting at `i` (a letter, or a decorated letter), with its subscript and marks. */
  symbol(i: number, end: number): number {
    const x = this.t[i]!;
    let base: string;
    let j: number;
    if (x.k === "cmd" && DECORATE.has(x.v)) {
      j = argEnd(this.t, i + 1);
      const inner = this.t.slice(i + 1, j);
      const content = inner[0]?.k === "ch" && inner[0].v === "{" ? inner.slice(1, -1) : inner;
      // \bar{x}, \mathbf{u}, \hat{\sigma}: a notation of its own; \mathbf{12} is not one.
      if (!content.some((y) => isLetter(y))) return j;
      base = `\\${x.v}{${serialize(content)}}`;
    } else {
      base = text(x);
      j = i + 1;
    }
    let sub = "";
    let sup = "";
    let primes = "";
    while (j < end) {
      const y = this.t[j]!;
      if (y.k === "ch" && y.v === "_") {
        const e = argEnd(this.t, j + 1);
        sub = argTex(this.t, j + 1, e);
        j = e;
      } else if (y.k === "ch" && y.v === "^") {
        const e = argEnd(this.t, j + 1);
        const arg = this.t.slice(j + 1, e);
        if (isMark(arg)) {
          const tex = argTex(this.t, j + 1, e).replace(/\\prime/g, "'");
          if (/^\{?'+\}?$/.test(tex)) primes += tex.replace(/[{}]/g, "");
          else sup = tex;
        }
        // A power: the letters in it are notations of their own (k in (iωτ)^{-k}).
        else this.walk(j + 1, e);
        j = e;
      } else if (y.k === "ch" && y.v === "'") {
        primes += "'";
        j++;
      } else break;
    }
    this.found.push(base + primes + (sub ? `_${sub}` : "") + (sup ? `^${sup}` : ""));
    return j;
  }

  walk(i: number, end: number): void {
    while (i < end) {
      const x = this.t[i]!;
      if (x.k === "ch" && x.v === "{") {
        const e = afterGroup(this.t, i);
        this.walk(i + 1, Math.min(e - 1, end));
        i = e;
      } else if (x.k === "ch" && x.v === "|") {
        // |E^*| : the absolute value of one notation is a notation of its own.
        let j = i + 1;
        while (j < end && !(this.t[j]!.k === "ch" && this.t[j]!.v === "|")) j = this.t[j]!.k === "ch" && this.t[j]!.v === "{" ? afterGroup(this.t, j) : j + 1;
        if (j < end && j > i + 1) {
          const before = this.found.length;
          const next = isLetter(this.t[i + 1]) || (this.t[i + 1]!.k === "cmd" && DECORATE.has((this.t[i + 1] as Tok).v)) ? this.symbol(i + 1, j) : -1;
          if (next === j && this.found.length === before + 1) this.found[before] = `|${this.found[before]}|`;
          else {
            this.found.length = before;
            this.walk(i + 1, j);
          }
          i = j + 1;
        } else i++;
      } else if (x.k === "cmd" && TEXT.has(x.v)) i = argEnd(this.t, i + 1);
      else if (isLetter(x) || (x.k === "cmd" && DECORATE.has(x.v))) i = this.symbol(i, end);
      else i++;
    }
  }
}

/** The notations of a formula, each once, in order of appearance (canonical TeX). */
export function symbolsIn(tex: string): string[] {
  const t = tokens(tex);
  const r = new Reader(t);
  r.walk(0, t.length);
  return [...new Set(r.found)];
}

/** Looser key: `T_{ref}`, `T_\text{ref}` and `T_\mathrm{ref}` are one notation; spaces never count. */
export function symbolKey(tex: string): string {
  const canonical = symbolsIn(tex);
  const s = canonical.length === 1 ? canonical[0]! : serialize(tokens(tex));
  return s
    .replace(/\\(?:mathrm|text|textrm|operatorname|mathit)\s*\{([^{}]*)\}/g, "$1")
    .replace(/([_^])\{([^{}\\])\}/g, "$1$2")
    .replace(/\s+/g, "");
}

/** The family of a notation for the list of notations: Latin, Greek, or a subscript / superscript alone. */
export function symbolFamily(tex: string): "latin" | "grec" | "indice" {
  const t = tokens(tex);
  const first = t.find((x) => !(x.k === "ch" && (x.v === "|" || x.v === "{" || x.v === "(")) && !(x.k === "cmd" && DECORATE.has(x.v)));
  if (!first || (first.k === "ch" && (first.v === "_" || first.v === "^"))) return "indice";
  return first.k === "cmd" && GREEK.has(first.v) ? "grec" : "latin";
}

/**
 * Sorting key in the order of a nomenclature: by letter (Latin a–z, Greek α–ω), capital then small,
 * then the bare notation before its variants (E, E', E^*, E_0, E_{00}).
 */
export function symbolSortKey(tex: string): string {
  const t = tokens(tex);
  const first = t.find((x) => (x.k === "ch" && /^[A-Za-z]$/.test(x.v)) || (x.k === "cmd" && (GREEK.has(x.v) || LETTERS.has(x.v))));
  if (!first) return `~${tex}`;
  let letter: string;
  let capital: boolean;
  if (first.k === "cmd" && GREEK.has(first.v)) {
    const name = first.v.replace(/^var/, "").toLowerCase();
    letter = String.fromCharCode(97 + Math.max(0, GREEK_ORDER.indexOf(name)));
    capital = /^[A-Z]/.test(first.v);
  } else {
    letter = first.v.toLowerCase().slice(0, 1);
    capital = /^[A-Z]/.test(first.v);
  }
  const rest = symbolKey(tex).replace(/[|{}\\]/g, "");
  return `${letter}${capital ? 0 : 1}${String(rest.length).padStart(3, "0")}${rest}`;
}

/** A plain-text rendering for tooltips: E* — φ — T_ref — |E*|. */
export function texPlain(tex: string): string {
  return tex
    .replace(/\\(?:mathrm|text|textrm|operatorname|mathit|mathbf|boldsymbol)\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\([A-Za-z]+)\s*/g, (m, name: string) => UNICODE[name] ?? m)
    .replace(/\^\{?\*\}?/g, "*")
    .replace(/[{}]/g, "")
    .replace(/_(\d)\b/g, (_, d: string) => String.fromCharCode(0x2080 + Number(d)));
}

/** Nomenclature order of two notations (code-point order of the keys, not the locale's). */
export function compareSymbols(a: string, b: string): number {
  const x = symbolSortKey(a);
  const y = symbolSortKey(b);
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
}
