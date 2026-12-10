/**
 * TeX formulas → Office Math (OMML), so that a formula typed `$|E^*|$` in the Carnet arrives in
 * Word as a real equation, editable there. Covers what a thesis in materials uses: scripts,
 * fractions, roots, Greek letters and operators, sums and integrals, accents, \left…\right,
 * \text and \mathrm, functions (log, exp…), aligned, cases and matrices. An unknown command keeps
 * its name as text; nothing throws.
 */

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/[^\t\n\r -�]/g, "");

const SYMBOLS: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ϵ",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  vartheta: "ϑ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  pi: "π",
  varpi: "ϖ",
  rho: "ρ",
  varrho: "ϱ",
  sigma: "σ",
  varsigma: "ς",
  tau: "τ",
  upsilon: "υ",
  phi: "ϕ",
  varphi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Upsilon: "Υ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
  cdot: "·",
  times: "×",
  div: "÷",
  pm: "±",
  mp: "∓",
  ast: "∗",
  star: "⋆",
  circ: "∘",
  bullet: "•",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ll: "≪",
  gg: "≫",
  neq: "≠",
  ne: "≠",
  approx: "≈",
  simeq: "≃",
  sim: "∼",
  equiv: "≡",
  cong: "≅",
  propto: "∝",
  infty: "∞",
  partial: "∂",
  nabla: "∇",
  in: "∈",
  notin: "∉",
  subset: "⊂",
  subseteq: "⊆",
  cup: "∪",
  cap: "∩",
  forall: "∀",
  exists: "∃",
  to: "→",
  rightarrow: "→",
  leftarrow: "←",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  leftrightarrow: "↔",
  Leftrightarrow: "⇔",
  mapsto: "↦",
  uparrow: "↑",
  downarrow: "↓",
  ldots: "…",
  cdots: "⋯",
  dots: "…",
  vdots: "⋮",
  prime: "′",
  degree: "°",
  angle: "∠",
  perp: "⊥",
  parallel: "∥",
  hbar: "ℏ",
  ell: "ℓ",
  Re: "ℜ",
  Im: "ℑ",
  emptyset: "∅",
  lbrace: "{",
  rbrace: "}",
  langle: "⟨",
  rangle: "⟩",
  vert: "|",
  Vert: "‖",
  mid: "∣",
  backslash: "\\",
  lvert: "|",
  rvert: "|",
  lVert: "‖",
  rVert: "‖",
  lfloor: "⌊",
  rfloor: "⌋",
  lceil: "⌈",
  rceil: "⌉",
  quad: " ",
  qquad: "  ",
  ",": " ",
  ":": " ",
  ";": " ",
  " ": " ",
  "!": "",
  "{": "{",
  "}": "}",
  "%": "%",
  $: "$",
  "&": "&",
  _: "_",
  "#": "#",
  "|": "‖",
};
const FUNCTIONS = new Set([
  "log",
  "ln",
  "lg",
  "exp",
  "sin",
  "cos",
  "tan",
  "sinh",
  "cosh",
  "tanh",
  "arcsin",
  "arccos",
  "arctan",
  "max",
  "min",
  "sup",
  "inf",
  "lim",
  "arg",
  "det",
  "dim",
  "ker",
  "gcd",
  "Pr",
  "mod",
]);
const NARY: Record<string, string> = { sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮", bigcup: "⋃", bigcap: "⋂" };
const ACCENTS: Record<string, string> = { hat: "̂", widehat: "̂", bar: "̅", overline: "̅", tilde: "̃", widetilde: "̃", dot: "̇", ddot: "̈", vec: "⃗", check: "̌", breve: "̆" };
const FONTS: Record<string, string> = { mathrm: "p", operatorname: "p", mathbf: "b", boldsymbol: "bi", mathit: "i", textrm: "p", textbf: "b", textit: "i" };
const FENCES: Record<string, [string, string]> = { pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"], matrix: ["", ""], cases: ["{", ""] };

type Tok = { k: "cmd"; v: string } | { k: "ch"; v: string } | { k: "raw"; v: string };

const TEXT = new Set(["text", "mbox", "textrm", "textit", "textbf"]);

function tokenize(tex: string): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < tex.length; ) {
    const c = tex[i]!;
    if (c === "\\") {
      const m = /^[A-Za-z]+/.exec(tex.slice(i + 1));
      const v = m ? m[0] : (tex[i + 1] ?? "");
      out.push({ k: "cmd", v: v === "\\" ? "\\\\" : v });
      i += 1 + Math.max(1, v.length);
      // A space after a command name only ends it.
      if (m) while (tex[i] === " ") i++;
      // \text{…} keeps its spaces: its content is one raw token.
      if (TEXT.has(v) && tex[i] === "{") {
        let depth = 0;
        let j = i;
        for (; j < tex.length; j++) {
          if (tex[j] === "{") depth++;
          else if (tex[j] === "}" && --depth === 0) break;
        }
        out.push({ k: "raw", v: tex.slice(i + 1, j) });
        i = j + 1;
      }
    } else if (/\s/.test(c)) i++;
    else {
      // A number stays one run (2,5 or 10.3).
      const num = /^\d+(?:[.,]\d+)*/.exec(tex.slice(i));
      const v = num ? num[0] : String.fromCodePoint(tex.codePointAt(i)!);
      out.push({ k: "ch", v });
      i += v.length;
    }
  }
  return out;
}

const run = (text: string, sty?: string, plain = false) =>
  text ? `<m:r>${sty || plain ? `<m:rPr>${plain ? "<m:nor/>" : ""}${sty ? `<m:sty m:val="${sty}"/>` : ""}</m:rPr>` : ""}<m:t xml:space="preserve">${esc(text)}</m:t></m:r>` : "";

/** Adjacent runs with the same properties become one. */
const mergeRuns = (xml: string) =>
  xml.replace(/<\/m:t><\/m:r><m:r>(<m:rPr>.*?<\/m:rPr>)?<m:t xml:space="preserve">/g, (all, props: string | undefined, offset: number, whole: string) => {
    // Only when the run before has the same properties.
    const open = whole.lastIndexOf("<m:r>", offset);
    const before = /^<m:r>(<m:rPr>.*?<\/m:rPr>)?<m:t/.exec(whole.slice(open))?.[1];
    return before === props ? "" : all;
  });

class Parser {
  i = 0;
  constructor(readonly t: Tok[]) {}

  private peek = () => this.t[this.i];
  private isCh = (v: string) => this.peek()?.k === "ch" && this.peek()!.v === v;
  private isCmd = (v: string) => this.peek()?.k === "cmd" && this.peek()!.v === v;

  /** A sequence up to `}`, `\right`, `\end`, `&` or `\\` (when `rows`), the closing `|` (when `bar`), or the end. */
  seq(rows = false, sty?: string, bar = false): string {
    let out = "";
    while (this.i < this.t.length) {
      if (this.isCh("}") || this.isCmd("right") || this.isCmd("end")) break;
      if (bar && this.isCh("|")) break;
      if (rows && (this.isCh("&") || this.isCmd("\\\\"))) break;
      const nary = this.peek()?.k === "cmd" ? NARY[this.peek()!.v] : undefined;
      if (nary) {
        this.i++;
        const { sub, sup } = this.scripts();
        const e = this.seq(rows, sty, bar);
        out += `<m:nary><m:naryPr><m:chr m:val="${nary}"/>${sub === null ? '<m:subHide m:val="1"/>' : ""}${sup === null ? '<m:supHide m:val="1"/>' : ""}</m:naryPr><m:sub>${sub ?? ""}</m:sub><m:sup>${sup ?? ""}</m:sup><m:e>${e}</m:e></m:nary>`;
        break;
      }
      const base = this.atom(sty);
      const { sub, sup } = this.scripts();
      if (sub !== null && sup !== null) out += `<m:sSubSup><m:e>${base}</m:e><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup></m:sSubSup>`;
      else if (sup !== null) out += `<m:sSup><m:e>${base}</m:e><m:sup>${sup}</m:sup></m:sSup>`;
      else if (sub !== null) out += `<m:sSub><m:e>${base}</m:e><m:sub>${sub}</m:sub></m:sSub>`;
      else out += base;
    }
    return out;
  }

  private scripts(): { sub: string | null; sup: string | null } {
    let sub: string | null = null;
    let sup: string | null = null;
    for (;;) {
      if (this.isCh("_")) {
        this.i++;
        sub = this.arg();
      } else if (this.isCh("^")) {
        this.i++;
        sup = (sup ?? "") + this.arg();
      } else if (this.isCh("'")) {
        this.i++;
        sup = (sup ?? "") + run("′");
      } else return { sub, sup };
    }
  }

  /** One argument: a `{group}` or a single atom. */
  private arg(sty?: string): string {
    if (this.isCh("{")) {
      this.i++;
      const s = this.seq(false, sty);
      if (this.isCh("}")) this.i++;
      return s;
    }
    return this.atom(sty);
  }

  /** The raw text of a `{group}` (for \text and \begin). */
  private rawArg(): string {
    if (this.peek()?.k === "raw") return this.t[this.i++]!.v;
    if (!this.isCh("{")) return this.peek() ? this.t[this.i++]!.v : "";
    this.i++;
    let depth = 1;
    let s = "";
    while (this.i < this.t.length) {
      const tk = this.t[this.i++]!;
      if (tk.k === "ch" && tk.v === "{") depth++;
      if (tk.k === "ch" && tk.v === "}" && --depth === 0) break;
      s += tk.k === "cmd" ? (SYMBOLS[tk.v] ?? `\\${tk.v}`) : tk.v;
    }
    return s;
  }

  private delimiter(): string {
    const tk = this.t[this.i++];
    if (!tk) return "";
    if (tk.k === "ch") return tk.v === "." ? "" : tk.v;
    return SYMBOLS[tk.v] ?? "";
  }

  private atom(sty?: string): string {
    const tk = this.t[this.i++];
    if (!tk) return "";
    if (tk.k === "raw") return run(tk.v, sty, true);
    if (tk.k === "ch") {
      if (tk.v === "{") {
        const s = this.seq(false, sty);
        if (this.isCh("}")) this.i++;
        return s;
      }
      if (tk.v === "~") return run(" ");
      // |x| is an absolute value: a pair of bars around it (a lone bar stays a bar).
      if (tk.v === "|") {
        const start = this.i;
        const e = this.seq(false, sty, true);
        if (this.isCh("|") && this.i > start) {
          this.i++;
          return `<m:d><m:dPr><m:begChr m:val="|"/><m:endChr m:val="|"/></m:dPr><m:e>${e}</m:e></m:d>`;
        }
        this.i = start;
        return run("|", sty);
      }
      // The asterisk of E* is the operator sign (Word and LibreOffice read it as such).
      return run(tk.v === "*" ? "∗" : tk.v, sty);
    }
    const c = tk.v;
    if (c === "frac" || c === "dfrac" || c === "tfrac" || c === "cfrac") {
      const num = this.arg();
      return `<m:f><m:num>${num}</m:num><m:den>${this.arg()}</m:den></m:f>`;
    }
    if (c === "binom") {
      const a = this.arg();
      return `<m:d><m:dPr><m:begChr m:val="("/><m:endChr m:val=")"/></m:dPr><m:e><m:f><m:fPr><m:type m:val="noBar"/></m:fPr><m:num>${a}</m:num><m:den>${this.arg()}</m:den></m:f></m:e></m:d>`;
    }
    if (c === "sqrt") {
      let deg: string | null = null;
      if (this.isCh("[")) {
        this.i++;
        deg = "";
        while (this.i < this.t.length && !this.isCh("]")) deg += this.atom();
        this.i++;
      }
      const e = this.arg();
      return `<m:rad>${deg === null ? '<m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>' : `<m:deg>${deg}</m:deg>`}<m:e>${e}</m:e></m:rad>`;
    }
    if (c === "left") {
      const open = this.delimiter();
      const e = this.seq(false, sty);
      let close = "";
      if (this.isCmd("right")) {
        this.i++;
        close = this.delimiter();
      }
      return `<m:d><m:dPr><m:begChr m:val="${esc(open)}"/><m:endChr m:val="${esc(close)}"/></m:dPr><m:e>${e}</m:e></m:d>`;
    }
    if (TEXT.has(c)) return run(this.rawArg(), FONTS[c], true);
    // \mathrm{ref}: one run, so the letters keep together.
    if (FONTS[c]) return mergeRuns(this.arg(FONTS[c]));
    if (ACCENTS[c]) return `<m:acc><m:accPr><m:chr m:val="${ACCENTS[c]}"/></m:accPr><m:e>${this.arg(sty)}</m:e></m:acc>`;
    if (c === "underline") return `<m:bar><m:barPr><m:pos m:val="bot"/></m:barPr><m:e>${this.arg(sty)}</m:e></m:bar>`;
    if (FUNCTIONS.has(c)) return run(c, "p");
    if (c === "begin") return this.environment(this.rawArg());
    if (
      c === "displaystyle" ||
      c === "textstyle" ||
      c === "limits" ||
      c === "nolimits" ||
      c === "big" ||
      c === "Big" ||
      c === "bigg" ||
      c === "Bigg" ||
      c === "bigl" ||
      c === "bigr" ||
      c === "Bigl" ||
      c === "Bigr"
    )
      return "";
    if (c === "\\\\") return "";
    if (SYMBOLS[c] !== undefined) return run(SYMBOLS[c]!, sty);
    return run(c, "p");
  }

  /** aligned / align / gather / cases / matrices. */
  private environment(name: string): string {
    const rows: string[][] = [[]];
    for (;;) {
      rows[rows.length - 1]!.push(this.seq(true));
      if (this.isCh("&")) this.i++;
      else if (this.isCmd("\\\\")) {
        this.i++;
        rows.push([]);
      } else break;
    }
    if (this.isCmd("end")) {
      this.i++;
      this.rawArg();
    }
    const kept = rows.filter((r) => r.some((c) => c));
    const base = name.replace(/\*$/, "");
    const fence = FENCES[base];
    if (fence && base !== "cases") {
      const cols = Math.max(1, ...kept.map((r) => r.length));
      const m = `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${cols}"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>${kept
        .map((r) => `<m:mr>${Array.from({ length: cols }, (_, k) => `<m:e>${r[k] ?? ""}</m:e>`).join("")}</m:mr>`)
        .join("")}</m:m>`;
      return fence[0] || fence[1] ? `<m:d><m:dPr><m:begChr m:val="${esc(fence[0])}"/><m:endChr m:val="${esc(fence[1])}"/></m:dPr><m:e>${m}</m:e></m:d>` : m;
    }
    // Aligned rows: Word aligns them on the first `=`; `&` columns are joined.
    const arr = `<m:eqArr>${kept.map((r) => `<m:e>${r.join(base === "cases" ? run(" ") : "")}</m:e>`).join("")}</m:eqArr>`;
    return base === "cases" ? `<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr><m:e>${arr}</m:e></m:d>` : arr;
  }
}

/** The inside of an `<m:oMath>` for a TeX formula. */
export function texToOmml(tex: string): string {
  const p = new Parser(tokenize(tex));
  let out = "";
  // Stray closing braces or \right are skipped rather than dropping the rest.
  while (p.i < p.t.length) {
    const before = p.i;
    out += p.seq();
    if (p.i === before) p.i++;
  }
  return out;
}

/** A formula in a line of a Word paragraph, or alone on its line (centered). */
export function ommlXml(tex: string, display = false): string {
  const math = `<m:oMath>${texToOmml(tex)}</m:oMath>`;
  return display ? `<m:oMathPara>${math}</m:oMathPara>` : math;
}

export const OMML_NS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
