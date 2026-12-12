import { describe, expect, it } from "vitest";
import {
  captureOf,
  dataRefOfPythonPath,
  downloadSize,
  errorHint,
  errorTitle,
  figurePaths,
  figureRecord,
  figuresOfScript,
  keptProduct,
  literalDataRefs,
  localIso,
  neededPackages,
  newScriptPath,
  parseDataRef,
  progressText,
  pythonScripts,
  pythonTemplate,
  renamedScriptPath,
  scriptImports,
  scriptRoots,
  trashPath,
  withScript,
  type PyManifest,
} from "./python";
import { DEMO_SCRIPT, DEMO_SCRIPT_PATH } from "./pythonDemo";
import { campaignScripts } from "./campaigns";
import { demoFiles } from "./demo";

const lister = (files: Record<string, string>) => ({
  read: (p: string) => files[p] ?? null,
  list: (prefix: string) =>
    Object.entries(files)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([path, content]) => ({ path, content })),
});

const MANIFEST: PyManifest = {
  version: "314.0.8",
  python: "3.14.2",
  core: { "pyodide.asm.wasm": 9_600_000, "python_stdlib.zip": 2_500_000 },
  packages: {
    numpy: { file: "numpy.whl", size: 3_000_000, depends: [], imports: ["numpy"] },
    six: { file: "six.whl", size: 10_000, depends: [], imports: ["six"] },
    "python-dateutil": { file: "d.whl", size: 200_000, depends: ["six"], imports: ["dateutil"] },
    pandas: { file: "pandas.whl", size: 4_000_000, depends: ["numpy", "python-dateutil"], imports: ["pandas"] },
    matplotlib: { file: "mpl.whl", size: 7_000_000, depends: ["numpy"], imports: ["matplotlib", "mpl_toolkits", "pylab"] },
    scipy: { file: "scipy.whl", size: 14_000_000, depends: ["numpy"], imports: ["scipy"] },
    "et-xmlfile": { file: "et.whl", size: 18_000, depends: [], imports: ["et_xmlfile"] },
    openpyxl: { file: "openpyxl.whl", size: 250_000, depends: ["et-xmlfile"], imports: ["openpyxl"] },
    xlrd: { file: "xlrd.whl", size: 100_000, depends: [], imports: ["xlrd"] },
  },
};

describe("Python scripts of the repository", () => {
  const ws = lister({
    "campagnes/serie-a/scripts/sigma_t.py": "",
    "campagnes/serie-a/scripts/.supprimes/ancien.py": "",
    "campagnes/serie-a/scripts/donnees.csv": "",
    "scripts/essai_libre.py": "",
    "scripts/.supprimes/vieux.py": "",
    "carnet.py": "",
  });

  it("lists campaign scripts then the others, never the deleted ones", () => {
    expect(pythonScripts(ws).map((s) => [s.path, s.campaign])).toEqual([
      ["campagnes/serie-a/scripts/sigma_t.py", "serie-a"],
      ["scripts/essai_libre.py", null],
    ]);
    expect(campaignScripts(ws, "serie-a")).toEqual(["campagnes/serie-a/scripts/sigma_t.py"]);
  });

  it("names new and renamed scripts as Python modules", () => {
    expect(newScriptPath("Courbe maîtresse", null)).toBe("scripts/courbe_maitresse.py");
    expect(newScriptPath("2S2P1D calage", "serie-a")).toBe("campagnes/serie-a/scripts/s_2s2p1d_calage.py");
    expect(renamedScriptPath("campagnes/serie-a/scripts/sigma_t.py", "σ(T) final")).toBe("campagnes/serie-a/scripts/t_final.py");
    expect(renamedScriptPath("scripts/a.py", "  ")).toBeNull();
  });

  it("puts a deleted script in .supprimes without overwriting an earlier one", () => {
    const taken = new Set(["scripts/.supprimes/a.py"]);
    expect(trashPath("scripts/a.py", (p) => taken.has(p))).toBe("scripts/.supprimes/a-2.py");
    expect(trashPath("campagnes/x/scripts/b.py", () => false)).toBe("campagnes/x/scripts/.supprimes/b.py");
  });

  it("new scripts import carnet as in VS Code and show a figure", () => {
    const t = pythonTemplate("Mon essai", { titre: "Série A", donnees: "essais:serie-a" });
    expect(t).toContain('(p / ".carnet.json").exists()');
    expect(t).toContain("import carnet");
    expect(t).toContain("plt.show()");
    expect(t).toContain('carnet.donnees("essais:serie-a/essai.csv")');
  });
});

describe("what a script needs", () => {
  it("reads its imports", () => {
    const code = "import numpy as np, os\nfrom matplotlib import pyplot as plt\nfrom scipy.optimize import curve_fit\n  import pandas  # in a block\n# import nothing\nfrom . import voisin\nx = 'import faux'\n";
    expect(scriptImports(code).sort()).toEqual(["matplotlib", "numpy", "os", "pandas", "scipy"]);
  });

  it("loads the packages of its imports and their dependencies only", () => {
    expect(neededPackages("print('ok')", MANIFEST)).toEqual([]);
    expect(neededPackages("import pandas as pd", MANIFEST)).toEqual(["numpy", "pandas", "python-dateutil", "six"]);
    // pandas reads Excel files with openpyxl (.xlsx) or xlrd (.xls), imported only when reading.
    expect(neededPackages('import pandas as pd\ndf = pd.read_excel(carnet.donnees("essais:abc.xlsx"))', MANIFEST)).toEqual(["et-xmlfile", "numpy", "openpyxl", "pandas", "python-dateutil", "six"]);
    expect(neededPackages('import pandas as pd\npd.read_excel("vieux.xls")', MANIFEST)).toContain("xlrd");
    expect(neededPackages("import pandas as pd\n# pd.read_excel plus tard", MANIFEST)).not.toContain("openpyxl");
    expect(neededPackages("import matplotlib.pyplot as plt\nimport sklearn", MANIFEST)).toEqual(["matplotlib", "numpy"]);
    expect(downloadSize(MANIFEST, ["matplotlib", "numpy"])).toBe(22_100_000);
    expect(progressText(12_400_000, 31_000_000)).toBe("12 / 31 Mo");
    expect(progressText(0, 0)).toBe("0 / 1 Mo");
  });

  it("finds the data it names literally", () => {
    const code = `p = carnet.donnees("essais:serie-a/E3/E3.csv")\nq = carnet.donnees('recherche:tableaux/a.xlsx')\ndf = pd.read_csv("/donnees/essais/E4.csv")\nr = carnet.donnees(f"essais:{nom}.csv")\ns = carnet.donnees("petit.csv")`;
    expect(literalDataRefs(code)).toEqual([
      { root: "essais", path: "serie-a/E3/E3.csv" },
      { root: "recherche", path: "tableaux/a.xlsx" },
      { repo: "petit.csv" },
      { root: "essais", path: "E4.csv" },
    ]);
    expect(scriptRoots(code)).toEqual(["essais", "recherche"]);
  });

  it("parses data references as carnet.donnees does", () => {
    expect(parseDataRef("essais:tsrst\\E3.csv")).toEqual({ root: "essais", path: "tsrst/E3.csv" });
    expect(parseDataRef("C:\\donnees\\a.csv")).toBeNull();
    expect(parseDataRef("essais:")).toBeNull();
    expect(dataRefOfPythonPath("/donnees/essais/E3/E3.csv")).toEqual({ root: "essais", path: "E3/E3.csv" });
    expect(dataRefOfPythonPath("/depot/a.csv")).toBeNull();
  });
});

describe("after a run", () => {
  it("keeps in the repository what carnet.figure, note and essai wrote, not the rest", () => {
    const p = (path: string, text: string | null = "x") => keptProduct({ path, text, size: 1 });
    expect(p("campagnes/serie-a/figures/courbe.svg")).toBe(true);
    expect(p("campagnes/serie-a/figures/courbe.json")).toBe(true);
    expect(p("figures/libre.svg")).toBe(true);
    expect(p("campagnes/serie-a/notes/2026-12-11_depouillement.md")).toBe(true);
    expect(p("campagnes/serie-a/essais/E3/essai.json")).toBe(true);
    expect(p("campagnes/serie-a/figures/courbe.png", null)).toBe(false);
    expect(p("campagnes/serie-a/scripts/resultats.csv")).toBe(false);
  });

  it("says where an error is and what to do", () => {
    const e = { type: "NameError", message: "name 'x' is not defined", line: 12, frames: [], text: "" };
    expect(errorTitle(e)).toBe("Ligne 12 — NameError : name 'x' is not defined");
    expect(errorHint({ ...e, type: "ModuleNotFoundError", message: "No module named 'sklearn'" })).toContain("« sklearn »");
    expect(errorHint(e)).toBeNull();
  });
});

describe("figures saved from the Carnet", () => {
  it("writes the record of carnet.figure, with the rank of the figure", () => {
    const text = figureRecord({
      titre: "Plan Cole-Cole",
      script: "campagnes/serie-a/scripts/courbe_maitresse.py",
      ligne: 70,
      date: localIso(new Date(2026, 11, 11, 9, 5, 3)),
      poste: "PC-BUREAU",
      python: "3.14.2",
      donnees: ["essais:serie-a/module.csv"],
      empreinteScript: "abc",
      capture: 2,
    });
    const b = JSON.parse(text);
    expect(Object.keys(b)).toEqual(["titre", "script", "ligne", "date", "poste", "python", "donnees", "empreinteScript", "commande", "lanceur", "capture"]);
    expect(b.date).toBe("2026-12-11T09:05:03");
    expect(b.commande).toBe("python campagnes/serie-a/scripts/courbe_maitresse.py");
    expect(captureOf(text)).toBe(2);
    expect(captureOf("{}")).toBeNull();
    expect(captureOf("pas du json")).toBeNull();
    expect(JSON.parse(withScript(text, "scripts/autre.py")!)).toMatchObject({ script: "scripts/autre.py", commande: "python scripts/autre.py", capture: 2 });
  });

  it("files them in the campaign of the script, or in figures/", () => {
    expect(figurePaths("campagnes/serie-a/scripts/x.py", "Plan Cole-Cole")).toEqual({ svg: "campagnes/serie-a/figures/plan-cole-cole.svg", json: "campagnes/serie-a/figures/plan-cole-cole.json" });
    expect(figurePaths("scripts/x.py", "")).toEqual({ svg: "figures/figure.svg", json: "figures/figure.json" });
  });

  it("the demonstration has a script and the figure it made", () => {
    const files = Object.fromEntries(demoFiles("2026-12-11").map((f) => [f.path, f.content]));
    expect(files[DEMO_SCRIPT_PATH]).toBe(DEMO_SCRIPT);
    expect(figuresOfScript(lister(files), DEMO_SCRIPT_PATH).map((f) => f.name)).toEqual(["courbe-maitresse"]);
    expect(neededPackages(DEMO_SCRIPT, MANIFEST)).toEqual(["matplotlib", "numpy"]);
    const lines = DEMO_SCRIPT.split("\n");
    const rec = JSON.parse(files["campagnes/serie-a/figures/courbe-maitresse.json"]!);
    expect(lines[rec.ligne - 1]).toContain("carnet.figure(fig");
  });
});

describe("comments", () => {
  it("are left out when looking for imports and data", () => {
    const code = `# chemin = carnet.donnees("essais:a.csv")\nx = "# pas un commentaire"  # import pandas\np = carnet.donnees('essais:b.csv')  # carnet.donnees("essais:c.csv")`;
    expect(literalDataRefs(code)).toEqual([{ root: "essais", path: "b.csv" }]);
    expect(scriptImports(code)).toEqual([]);
  });
});
