import { describe, expect, it } from "vitest";
import carnetPy from "../../python/carnet.py?raw";
import lanceurPy from "../../python/carnet_lanceur.py?raw";
import { docUrl, importAliases, inlineCode, launcherNotes, parseCarnetDocs, publicDefs, publicName, searchCarnetDocs, splitTopLevel } from "./pythonDocs";

const docs = parseCarnetDocs(carnetPy, lanceurPy);

describe("the documentation of carnet.py", () => {
  it("covers every public function of carnet.py, each with a summary, an explanation and an example", () => {
    const names = publicDefs(carnetPy);
    expect(names.length).toBeGreaterThanOrEqual(8);
    expect(docs.functions.map((f) => f.name)).toEqual(names);
    for (const f of docs.functions) {
      expect(f.summary, f.name).toMatch(/^[A-ZÀ-Ü].{15,}\.$/);
      expect(f.body.length, f.name).toBeGreaterThan(0);
      expect(f.example, `${f.name} : exemple`).toContain(`carnet.${f.name}(`);
      // The example is valid-looking Python, not the docstring's indentation.
      expect(f.example.startsWith(" "), f.name).toBe(false);
    }
  });

  it("and __all__ lists them all", () => {
    const all = /__all__ = \[([^\]]*)\]/.exec(carnetPy)![1]!.match(/\w+/g)!;
    expect([...all].sort()).toEqual(publicDefs(carnetPy).sort());
  });

  it("signatures as they are called, without the types", () => {
    const figure = docs.functions.find((f) => f.name === "figure")!;
    expect(figure.signature).toBe('figure(fig, nom, titre="", campagne=None, png=False)');
    expect(figure.returns).toBe("Path");
    expect(docs.functions.find((f) => f.name === "essai")!.signature).toBe("essai(nom, campagne=None, fiche=None, **champs)");
    expect(docs.functions.find((f) => f.name === "envoyer")!.example).toBe('carnet.envoyer("Courbes σ(T) de la série A")');
  });

  it("what changes in the Carnet comes from the launcher (or the docstring)", () => {
    const of = (n: string) => docs.functions.find((f) => f.name === n)!.inCarnet ?? "";
    expect(of("envoyer")).toMatch(/rien à faire/);
    expect(of("donnees")).toMatch(/\/donnees\/<racine>\/<chemin>/);
    expect(of("figure")).toMatch(/montrée dans la page/);
    expect(of("racines")).toMatch(/Réglages/);
    expect(of("note")).toMatch(/dépôt/);
    expect(of("depot")).toMatch(/\/depot/);
    expect(docs.show).toMatch(/dans la page/);
    // Every function the launcher puts in place of carnet's says what it does.
    const replaced = [...lanceurPy.matchAll(/carnet\.([a-z]\w*) = (\w+)/g)].map((m) => m[1]!);
    expect(replaced.length).toBeGreaterThanOrEqual(5);
    for (const n of replaced) expect(launcherNotes(lanceurPy).has(n), n).toBe(true);
  });

  it("is small", () => {
    expect(JSON.stringify(docs).length).toBeLessThan(12000);
  });
});

describe("searchCarnetDocs", () => {
  it("by name first, then by text, accents ignored", () => {
    expect(searchCarnetDocs(docs.functions, "figure")[0]!.name).toBe("figure");
    expect(searchCarnetDocs(docs.functions, "donnees").map((f) => f.name)[0]).toBe("donnees");
    expect(searchCarnetDocs(docs.functions, "éprouvette").map((f) => f.name)).toEqual(["essai"]);
    expect(searchCarnetDocs(docs.functions, "").map((f) => f.name).slice(0, 3)).toEqual(["donnees", "figure", "note"]);
    expect(searchCarnetDocs(docs.functions, "")).toHaveLength(docs.functions.length);
    expect(searchCarnetDocs(docs.functions, "zzz")).toEqual([]);
  });
});

describe("helpers", () => {
  it("splitTopLevel keeps brackets and strings", () => {
    expect(splitTopLevel(`a, b=(1, 2), c="x, y", *d`)).toEqual(["a", "b=(1, 2)", 'c="x, y"', "*d"]);
  });
  it("inlineCode", () => {
    expect(inlineCode("voir ``carnet.figure`` et `plt.show()`.")).toEqual([
      { code: false, text: "voir " },
      { code: true, text: "carnet.figure" },
      { code: false, text: " et " },
      { code: true, text: "plt.show()" },
      { code: false, text: "." },
    ]);
  });
  it("import aliases, public names and links to the official documentation", () => {
    const code = "import numpy as np\nimport matplotlib.pyplot as plt\nimport os, json\nfrom scipy.optimize import curve_fit as cf\nimport pandas";
    expect(Object.fromEntries(importAliases(code))).toEqual({ np: "numpy", plt: "matplotlib.pyplot", os: "os", json: "json", cf: "scipy.optimize.curve_fit", pandas: "pandas" });
    expect(publicName("np.linspace", code)).toBe("numpy.linspace");
    expect(docUrl(publicName("np.linspace", code))).toBe("https://numpy.org/doc/stable/reference/generated/numpy.linspace.html");
    expect(docUrl(publicName("plt.plot", code))).toBe("https://matplotlib.org/stable/api/_as_gen/matplotlib.pyplot.plot.html");
    expect(docUrl(publicName("cf", code))).toBe("https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.curve_fit.html");
    expect(docUrl("pandas.read_csv")).toBe("https://pandas.pydata.org/docs/reference/api/pandas.read_csv.html");
    expect(docUrl("os.path.join")).toBe("https://docs.python.org/fr/3/library/os.html#os.path.join");
    expect(docUrl("x.y")).toBeNull();
  });
});
