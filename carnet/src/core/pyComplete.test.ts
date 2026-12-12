import { describe, expect, it } from "vitest";
import carnetPy from "../../python/carnet.py?raw";
import lanceurPy from "../../python/carnet_lanceur.py?raw";
import {
  activeParam,
  applyCompletion,
  callContext,
  completionContext,
  exampleInsertion,
  matchScore,
  nameAt,
  pyPosition,
  rankCompletions,
  scriptNames,
  shortParam,
  staticCompletions,
  type CompletionItem,
} from "./pyComplete";
import { parseCarnetDocs } from "./pythonDocs";

const docs = parseCarnetDocs(carnetPy, lanceurPy).functions;
/** The code with « | » for the caret. */
const at = (s: string) => ({ code: s.replace("|", ""), offset: s.indexOf("|") });
const ctx = (s: string) => {
  const { code, offset } = at(s);
  return completionContext(code, offset);
};
const call = (s: string) => {
  const { code, offset } = at(s);
  return callContext(code, offset);
};

describe("completionContext", () => {
  it("a name, an attribute, a dotted object", () => {
    expect(ctx("x = pri|")).toEqual({ kind: "name", prefix: "pri", start: 4, importing: false });
    expect(ctx("np.li|")).toEqual({ kind: "attr", object: "np", prefix: "li", start: 3, importing: false });
    expect(ctx("y = carnet.|")).toMatchObject({ kind: "attr", object: "carnet", prefix: "" });
    expect(ctx("a.b.c|")).toMatchObject({ kind: "attr", object: "a.b", prefix: "c" });
    expect(ctx("plt.figure().|")).toMatchObject({ kind: "attr", object: "", prefix: "" });
    expect(ctx("a = 1\nnp.lin|space")).toMatchObject({ kind: "attr", object: "np", prefix: "lin" });
  });

  it("nothing in a string, a comment, a number, a name being defined", () => {
    expect(ctx('s = "np.li|"')).toBeNull();
    expect(ctx("# carnet.|")).toBeNull();
    expect(ctx('"""doc\ncarnet.|\n"""')).toBeNull();
    expect(ctx("x = 1.|")).toBeNull();
    expect(ctx("x = 12|")).toBeNull();
    expect(ctx("def fon|")).toBeNull();
    expect(ctx("class Mon|")).toBeNull();
    expect(ctx("import numpy as n|")).toBeNull();
    expect(ctx("with open(f) as fi|")).toBeNull();
  });

  it("in the fields of an f-string, completion works", () => {
    expect(ctx('f"{np.pi|}"')).toMatchObject({ kind: "attr", object: "np", prefix: "pi" });
  });

  it("imports", () => {
    expect(ctx("import nu|")).toMatchObject({ kind: "name", prefix: "nu", importing: true });
    expect(ctx("from scipy.|")).toMatchObject({ kind: "attr", object: "scipy", importing: true });
    expect(ctx("from math import sq|")).toMatchObject({ kind: "name", importing: true });
  });
});

describe("callContext", () => {
  it("the call and the argument being typed", () => {
    expect(call("carnet.figure(|")).toEqual({ callee: "carnet.figure", open: 13, argIndex: 0, keyword: null });
    expect(call("np.linspace(0, 10, |")).toMatchObject({ callee: "np.linspace", argIndex: 2, keyword: null });
    expect(call('carnet.figure(fig, "nom", titre=|')).toMatchObject({ callee: "carnet.figure", argIndex: 2, keyword: "titre" });
    expect(call('carnet.figure(fig, "a, b", png=Tr|')).toMatchObject({ argIndex: 2, keyword: "png" });
  });

  it("nested calls, lists, strings and comments with brackets are skipped", () => {
    expect(call("print(len(x), |")).toMatchObject({ callee: "print", argIndex: 1 });
    expect(call("print(len(x|")).toMatchObject({ callee: "len", argIndex: 0 });
    expect(call("f([1, 2|")).toMatchObject({ callee: "f", argIndex: 0 });
    expect(call('f("(", 1, |')).toMatchObject({ callee: "f", argIndex: 2 });
    expect(call("f(a,  # (\n  b|")).toMatchObject({ callee: "f", argIndex: 1 });
    expect(call("f(x == 1, |")).toMatchObject({ argIndex: 1, keyword: null });
  });

  it("not in a call: after it, in a string, a bracket of an expression, another statement", () => {
    expect(call("f(1)|")).toBeNull();
    expect(call('f("abc|')).toBeNull();
    expect(call("x = (1 + |")).toBeNull();
    expect(call("if (|")).toBeNull();
    expect(call("f(1; |")).toBeNull();
  });

  it("the active parameter of carnet's functions", () => {
    const figure = docs.find((d) => d.name === "figure")!.params;
    expect(activeParam(figure, { argIndex: 1, keyword: null })).toBe(1);
    expect(activeParam(figure, { argIndex: 2, keyword: "png" })).toBe(4);
    expect(activeParam(figure, { argIndex: 9, keyword: null })).toBe(-1);
    const essai = docs.find((d) => d.name === "essai")!.params;
    expect(activeParam(essai, { argIndex: 1, keyword: "etat" })).toBe(3);
    expect(activeParam([{ name: "x", default: null }, { name: "*args", default: null }], { argIndex: 5, keyword: null })).toBe(1);
  });

  it("jedi's parameters, shorter", () => {
    expect(shortParam("start: _ToArrayFloat64")).toBe("start");
    expect(shortParam("num: SupportsIndex=50")).toBe("num=50");
    expect(shortParam('device: L["cpu"] | None=None')).toBe("device=None");
    expect(shortParam("*args")).toBe("*args");
    expect(shortParam("**kwargs: Any")).toBe("**kwargs");
  });
});

describe("static completions and ranking", () => {
  const names = (items: CompletionItem[]) => items.map((i) => i.name);

  it("carnet. lists carnet's functions with their French docs", () => {
    const c = completionContext("carnet.", 7)!;
    const items = rankCompletions(staticCompletions(c, "carnet.", docs), "");
    expect(names(items)).toContain("figure");
    const fig = items.find((i) => i.name === "figure")!;
    expect(fig.detail).toBe('carnet.figure(fig, nom, titre="", campagne=None, png=False)');
    expect(fig.doc).toMatch(/^Enregistre une figure/);
    expect(names(rankCompletions(staticCompletions(c, "carnet.", docs), "fi"))).toEqual(["figure", "definir_racine"]);
  });

  it("other objects: nothing without Python", () => {
    expect(staticCompletions(completionContext("np.", 3)!, "np.", docs)).toEqual([]);
  });

  it("names: the script's, keywords, builtins; not the word being typed", () => {
    const code = "temperature = 3\ntemps = 2\nte";
    const c = completionContext(code, code.length)!;
    const r = names(rankCompletions(staticCompletions(c, code, docs), "te"));
    expect(r.slice(0, 2).sort()).toEqual(["temperature", "temps"]);
    expect(r).not.toContain("te");
    const p = names(rankCompletions(staticCompletions(completionContext("pri", 3)!, "pri", docs), "pri"));
    expect(p[0]).toBe("print");
    expect(names(rankCompletions(staticCompletions(completionContext("import n", 8)!, "import n", docs), "n"))).toEqual(["numpy"]);
  });

  it("scriptNames ignores strings and comments", () => {
    expect(scriptNames('a = "mot_cache"  # autre_mot\nb = a')).toEqual(["a", "b"]);
  });

  it("ranking: case, prefix, letters in order, underscores last, carnet before jedi", () => {
    expect(matchScore("linspace", "lin")).toBe(0);
    expect(matchScore("Linspace", "lin")).toBe(2);
    expect(matchScore("linspace", "lsp")).toBe(3);
    expect(matchScore("set_xlabel", "sxl")).toBe(3);
    expect(matchScore("arange", "lsp")).toBe(-1);
    const items: CompletionItem[] = [
      { name: "_prive", kind: "fonction", source: "jedi" },
      { name: "linalg", kind: "module", source: "jedi" },
      { name: "linspace", kind: "fonction", source: "jedi" },
      { name: "__len__", kind: "fonction", source: "jedi" },
      { name: "Line", kind: "classe", source: "jedi" },
      { name: "figure", kind: "fonction", source: "carnet", doc: "Enregistre" },
      { name: "figure", kind: "fonction", source: "jedi", doc: "anglais" },
    ];
    expect(names(rankCompletions(items, "li"))).toEqual(["linalg", "linspace", "Line"]);
    expect(names(rankCompletions(items, "")).slice(-2)).toEqual(["_prive", "__len__"]);
    expect(rankCompletions(items, "fig")[0]!.doc).toBe("Enregistre");
    expect(names(rankCompletions(items, "_p"))).toEqual(["_prive"]);
  });
});

describe("positions and edits", () => {
  it("pyPosition counts characters as Python does", () => {
    expect(pyPosition("ab\ncd", 4)).toEqual({ line: 2, column: 1 });
    expect(pyPosition("x = '😀'\ny", 7)).toEqual({ line: 1, column: 6 });
    expect(pyPosition("", 0)).toEqual({ line: 1, column: 0 });
  });

  it("nameAt gives the dotted expression", () => {
    const { code, offset } = at("y = np.lin|space(0, 1)");
    expect(nameAt(code, offset)).toEqual({ start: 7, end: 15, expr: "np.linspace" });
    expect(nameAt("a + 1", 5)).toBeNull();
  });

  it("applyCompletion replaces the word, also its end after the caret", () => {
    expect(applyCompletion("np.linsp(0)", 3, 6, "linspace")).toEqual({ code: "np.linspace(0)", caret: 11, from: 3, to: 8 });
  });

  it("exampleInsertion: on an empty line there, otherwise on the next line, indented", () => {
    expect(exampleInsertion("a = 1\n\nb", 6, "x()\ny()")).toEqual({ from: 6, to: 6, text: "x()\ny()" });
    expect(exampleInsertion("def f():\n    \n", 13, "x()\ny()")).toEqual({ from: 9, to: 13, text: "    x()\n    y()" });
    expect(exampleInsertion("a = 1", 2, "x()")).toEqual({ from: 5, to: 5, text: "\nx()" });
    expect(exampleInsertion("for i in r:", 3, "x()\ny()")).toEqual({ from: 11, to: 11, text: "\n    x()\n    y()" });
  });
});

describe("geometry of the editor", () => {
  it("columns with tabs, offsets from a point and back", async () => {
    const { visualColumn, indexAtColumn, offsetAt, lineAndColumn } = await import("./pyComplete");
    expect(visualColumn("\tab", 2)).toBe(5);
    expect(visualColumn("a\tb", 2)).toBe(4);
    expect(indexAtColumn("abc", 1.4)).toBe(1);
    expect(indexAtColumn("abc", 1.6)).toBe(2);
    expect(indexAtColumn("abc", 99)).toBe(3);
    expect(indexAtColumn("\tx", 3.9)).toBe(1);
    const code = "un\ndeux\ntrois";
    expect(offsetAt(code, 1, 2)).toBe(5);
    expect(offsetAt(code, 2, 50)).toBe(code.length);
    expect(offsetAt(code, 3, 0)).toBeNull();
    expect(lineAndColumn(code, 5)).toEqual({ line: 1, col: 2 });
    expect(lineAndColumn(code, 0)).toEqual({ line: 0, col: 0 });
  });
});

describe("jedi's answers", () => {
  it("suggestions and signatures, shorter", async () => {
    const { jediItems, jediSignature, firstParagraph } = await import("./pyComplete");
    expect(jediItems([{ name: "linspace", type: "function" }, { name: "linalg", type: "module" }, { bad: 1 }])).toEqual([
      { name: "linspace", kind: "fonction", source: "jedi" },
      { name: "linalg", kind: "module", source: "jedi" },
    ]);
    expect(jediItems(null)).toEqual([]);
    expect(jediItems({ items: [{ name: "a", type: "param" }], more: true })).toEqual([{ name: "a", kind: "paramètre", source: "jedi" }]);
    const s = jediSignature({ signatures: [{ name: "linspace", params: ["start: _A", "stop: _A", "num: SupportsIndex=50"], index: 2, doc: "linspace(start, stop)\n\nReturn evenly spaced numbers\nover an interval.\n\nMore." }], variants: 3 });
    expect(s).toEqual({ name: "linspace", params: ["start", "stop", "num=50"], active: 2, doc: "Return evenly spaced numbers over an interval.", variants: 2 });
    expect(jediSignature({ signatures: [] })).toBeNull();
    expect(firstParagraph("x".repeat(400)).length).toBeLessThanOrEqual(281);
  });
});
