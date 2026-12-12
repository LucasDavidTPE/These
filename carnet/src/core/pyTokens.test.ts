import { describe, expect, it } from "vitest";
import { highlightLines, inStringOrComment, tokenize, type Token } from "./pyTokens";

const CARNET = new Set(["figure", "donnees", "note"]);
/** `kind:text` of each token. */
const kinds = (code: string) => tokenize(code, CARNET).map((t: Token) => `${t.kind}:${code.slice(t.start, t.end)}`);

describe("tokenize", () => {
  it("keywords, builtins, numbers, comments, def names", () => {
    expect(kinds("def f(x):\n    return len(x) + 1.5e-3  # fin")).toEqual(["kw:def", "def:f", "kw:return", "blt:len", "num:1.5e-3", "com:# fin"]);
  });

  it("does not colour names inside identifiers or after a dot", () => {
    expect(kinds("x1 = obj.print + list_2")).toEqual([]);
    expect(kinds("a = 0x1F + .5 + 10_000j")).toEqual(["num:0x1F", "num:.5", "num:10_000j"]);
  });

  it("strings with prefixes, escapes and both quotes", () => {
    expect(kinds(`s = r"C:\\dossier" + b'\\x00' + "il dit \\"oui\\""`)).toEqual([`str:r"C:\\dossier"`, `str:b'\\x00'`, `str:"il dit \\"oui\\""`]);
    expect(kinds(`"un # pas un commentaire" # vrai`)).toEqual([`str:"un # pas un commentaire"`, "com:# vrai"]);
  });

  it("triple-quoted strings over several lines, with quotes inside", () => {
    const code = `"""Doc "avec" des 'guillemets'\nsur deux lignes"""\nx = 1`;
    expect(kinds(code)).toEqual([`str:"""Doc "avec" des 'guillemets'\nsur deux lignes"""`, "num:1"]);
  });

  it("an unclosed string ends at its line (or the file when triple)", () => {
    const t = tokenize(`a = "pas fini\nb = 2`);
    expect(t[0]).toMatchObject({ kind: "str", open: true });
    expect(kinds(`a = "pas fini\nb = 2`)).toEqual([`str:"pas fini`, "num:2"]);
    expect(tokenize(`'''sans fin\nx`)[0]).toMatchObject({ kind: "str", end: 13, open: true });
  });

  it("f-strings: code inside the fields, doubled braces stay text, formats, nested quotes", () => {
    expect(kinds(`f"T = {len(x)} °C"`)).toEqual([`str:f"T = {`, "blt:len", `str:}`, `str: °C"`]);
    expect(kinds(`f"{{pas un champ}}"`)).toEqual([`str:f"{{pas un champ}}"`]);
    expect(kinds(`f"{x:.2f} {y!r}"`)).toEqual([`str:f"{`, "str::.2f", "str:}", "str: {", "str:!r", "str:}", `str:"`]);
    expect(kinds(`f"{d["clé"]}"`)).toEqual([`str:f"{`, `str:"clé"`, "str:}", `str:"`]);
    expect(kinds(`f"{x:{w}.1f}"`)).toEqual([`str:f"{`, "str::{", "str:}", "str:.1f", "str:}", `str:"`]);
    expect(kinds(`f'''a\n{1 + 2}\nb'''`)).toEqual([`str:f'''a\n{`, "num:1", "num:2", "str:}", `str:\nb'''`]);
  });

  it("decorators at the start of a line only; @ elsewhere is an operator", () => {
    expect(kinds("@functools.cache\ndef g(): pass")).toEqual(["dec:@functools.cache", "kw:def", "def:g", "kw:pass"]);
    expect(kinds("c = a @ b")).toEqual([]);
  });

  it("carnet and its public names, self, soft keywords", () => {
    expect(kinds("carnet.figure(fig, 'x')\ncarnet._prive\nautre.figure")).toEqual(["carnet:carnet", "carnet:figure", "str:'x'", "carnet:carnet"]);
    expect(kinds("class A:\n    def m(self): return self.x")).toEqual(["kw:class", "def:A", "kw:def", "def:m", "self:self", "kw:return", "self:self"]);
    expect(kinds("match x:\n    case 1: pass\nmatch = 3\ntype(x)")).toEqual(["kw:match", "kw:case", "num:1", "kw:pass", "num:3", "blt:type"]);
  });
});

describe("inStringOrComment", () => {
  const at = (code: string) => {
    const i = code.indexOf("|");
    const c = code.slice(0, i) + code.slice(i + 1);
    return inStringOrComment(tokenize(c), i);
  };
  it("strings, comments, closed or not", () => {
    expect(at(`x = "abc|"`)).toBe(true);
    expect(at(`x = "abc"|`)).toBe(false);
    expect(at(`x = "abc|`)).toBe(true);
    expect(at(`x = 1  # np.li|`)).toBe(true);
    expect(at(`np.li|`)).toBe(false);
    expect(at(`f"{np.li|}"`)).toBe(false);
    expect(at(`f"texte np.li| {x}"`)).toBe(true);
    expect(at(`"""doc\nnp.li|\n"""`)).toBe(true);
  });
});

describe("highlightLines", () => {
  it("escapes the text and cuts tokens at line ends", () => {
    const code = `x = "<a>"\n"""1\n2"""\n# a & b`;
    expect(highlightLines(code, tokenize(code))).toEqual([
      'x = <span class="t-str">"&lt;a&gt;"</span>',
      '<span class="t-str">"""1</span>',
      '<span class="t-str">2"""</span>',
      '<span class="t-com"># a &amp; b</span>',
    ]);
  });

  it("one line per line of the code, empty ones included", () => {
    expect(highlightLines("a\n\nb\n", [])).toEqual(["a", "", "b", ""]);
  });

  it("stays fast on a 1 000-line script", () => {
    const block = `import numpy as np\n\ndef f(x, y=2):\n    """Doc."""\n    s = f"{x:.2f} et {y}"  # commentaire\n    return np.linspace(0, 1, 50) * 3.5\n\n`;
    const code = block.repeat(143);
    expect(code.split("\n").length).toBeGreaterThan(1000);
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) highlightLines(code, tokenize(code, CARNET));
    expect((performance.now() - t0) / 10).toBeLessThan(40);
  });
});
