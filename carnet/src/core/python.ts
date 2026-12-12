/**
 * Python in the Carnet (0.81.0): scripts run on the device with Pyodide (src/platform/python/),
 * the same files as in VS Code:
 *
 *   campagnes/<slug>/scripts/<nom>.py   a script of a campaign (figures in its gallery)
 *   scripts/<nom>.py                    a script of no campaign (figures in figures/)
 *   …/.supprimes/<nom>.py               a deleted script (never erased)
 *
 * In Python, the repository is mounted at /depot (scripts, carnet.py, .carnet.json), so
 * `import carnet` and `carnet.figure(...)` work unchanged; raw data are copied on demand from the
 * folders of this PC to /donnees/<racine>/<chemin> (what `carnet.donnees("racine:chemin")` gives).
 */
import { CAMPAIGNS_DIR, type FigureInfo, type FileLister, figuresIn, scriptPath } from "./campaigns";
import { slugify } from "./text";

export const FREE_SCRIPTS_DIR = "scripts";
export const FREE_FIGURES_DIR = "figures";
export const TRASH = ".supprimes";
/** Where the repository and the raw data are, inside Python. */
export const PY_REPO = "/depot";
export const PY_DATA = "/donnees";
/** A file of raw data copied into Python: no more than this (the browser keeps it in memory). */
export const MAX_DATA_FILE = 150 * 1024 * 1024;
export const MAX_DATA_TOTAL = 400 * 1024 * 1024;
/** A run longer than this is stopped (Python restarts). */
export const RUN_LIMIT_MS = 10 * 60 * 1000;

export interface PyScript {
  path: string;
  /** File name without « .py ». */
  name: string;
  /** Campaign folder, or null for scripts/. */
  campaign: string | null;
}

const SCRIPT_RE = /^(?:campagnes\/([^/]+)\/scripts|scripts)\/([^/]+)\.py$/;

export function scriptOf(path: string): PyScript | null {
  const m = SCRIPT_RE.exec(path);
  return m ? { path, name: m[2]!, campaign: m[1] ?? null } : null;
}

/** Every script of the repository (campaigns, then the others), not the deleted ones. */
export function pythonScripts(ws: FileLister): PyScript[] {
  const out: PyScript[] = [];
  for (const r of [...ws.list(CAMPAIGNS_DIR), ...ws.list(FREE_SCRIPTS_DIR)]) {
    const s = scriptOf(r.path);
    if (s) out.push(s);
  }
  return out.sort((a, b) => Number(a.campaign === null) - Number(b.campaign === null) || (a.campaign ?? "").localeCompare(b.campaign ?? "", "fr") || a.name.localeCompare(b.name, "fr"));
}

/** Path of a new script, in a campaign or in scripts/ (a Python module name: letters, digits, _). */
export function newScriptPath(name: string, campaign: string | null): string {
  if (campaign) return scriptPath(campaign, name);
  const base = slugify(name).replace(/-/g, "_") || "script";
  return `${FREE_SCRIPTS_DIR}/${/^\d/.test(base) ? `s_${base}` : base}.py`;
}

/** Same folder, another name (null: the name is empty). */
export function renamedScriptPath(path: string, name: string): string | null {
  const s = scriptOf(path);
  if (!s || !slugify(name)) return null;
  return newScriptPath(name, s.campaign);
}

/** Where a deleted script goes: `<dossier>/.supprimes/<nom>.py` (-2, -3… if taken). */
export function trashPath(path: string, taken: (p: string) => boolean): string {
  const cut = path.lastIndexOf("/");
  const dir = `${path.slice(0, cut)}/${TRASH}`;
  const base = path.slice(cut + 1).replace(/\.py$/, "");
  if (!taken(`${dir}/${base}.py`)) return `${dir}/${base}.py`;
  for (let i = 2; ; i++) if (!taken(`${dir}/${base}-${i}.py`)) return `${dir}/${base}-${i}.py`;
}

/** The figures folder of a script (carnet.figure writes there). */
export function figuresDirOf(scriptPathValue: string): string {
  const s = scriptOf(scriptPathValue);
  return s?.campaign ? `${CAMPAIGNS_DIR}/${s.campaign}/figures` : FREE_FIGURES_DIR;
}

/** Figures produced by a script (from their record), newest first. */
export function figuresOfScript(ws: FileLister, path: string) {
  return figuresIn(ws, figuresDirOf(path)).filter((f) => f.info?.script === path);
}

// ---- What a script needs ------------------------------------------------------------------

/** The code without its comments (a « # » outside of a string ends the line). */
export function withoutComments(code: string): string {
  return code
    .split("\n")
    .map((line) => {
      let quote = "";
      for (let i = 0; i < line.length; i++) {
        const c = line[i]!;
        if (quote) {
          if (c === "\\") i++;
          else if (c === quote) quote = "";
        } else if (c === '"' || c === "'") quote = c;
        else if (c === "#") return line.slice(0, i);
      }
      return line;
    })
    .join("\n");
}

/** Top-level modules imported by a script (`import a.b, c as d`, `from e.f import g`). */
export function scriptImports(code: string): string[] {
  const out = new Set<string>();
  for (const line of withoutComments(code).split("\n")) {
    let m = /^\s*from\s+([A-Za-z_]\w*)[\w.]*\s+import\b/.exec(line);
    if (m) {
      out.add(m[1]!);
      continue;
    }
    m = /^\s*import\s+(.+)$/.exec(line);
    if (m) for (const part of m[1]!.split(",")) {
      const name = /^\s*([A-Za-z_]\w*)/.exec(part);
      if (name) out.add(name[1]!);
    }
  }
  return [...out];
}

export interface PyPackage {
  file: string;
  size: number;
  depends: string[];
  imports: string[];
}

/** `carnet-pyodide.json`, written by scripts/pyodide-assets.mjs. */
export interface PyManifest {
  version: string;
  python: string;
  core: Record<string, number>;
  packages: Record<string, PyPackage>;
}

/** Packages to load for a script: those of its imports (and the Excel readers when it reads Excel), and their dependencies (sorted). */
export function neededPackages(code: string, manifest: Pick<PyManifest, "packages">): string[] {
  const byImport = new Map<string, string>();
  for (const [name, p] of Object.entries(manifest.packages)) for (const i of p.imports) byImport.set(i, name);
  const seen = new Set<string>();
  const visit = (n: string) => {
    if (seen.has(n) || !manifest.packages[n]) return;
    seen.add(n);
    manifest.packages[n].depends.forEach(visit);
  };
  for (const i of scriptImports(code)) {
    const n = byImport.get(i);
    if (n) visit(n);
  }
  // pandas imports its Excel readers only when reading: no `import` line to see them by.
  const plain = withoutComments(code);
  if (/\b(read_excel|ExcelFile|ExcelWriter|to_excel)\b|\.xls[xm]\b/.test(plain)) visit("openpyxl");
  if (/\.xls\b/.test(plain)) visit("xlrd");
  return [...seen].sort();
}

/** Bytes to download for a first run: the core and these packages. */
export function downloadSize(manifest: PyManifest, packages: readonly string[]): number {
  return Object.values(manifest.core).reduce((a, b) => a + b, 0) + packages.reduce((a, n) => a + (manifest.packages[n]?.size ?? 0), 0);
}

/** « 12 / 31 Mo ». */
export function progressText(loaded: number, total: number): string {
  const mo = (n: number) => Math.round(n / 1e6);
  return `${Math.min(mo(loaded), mo(total))} / ${Math.max(1, mo(total))} Mo`;
}

/** A data file a script reads: a root of this PC and a path in it, or a file of the repository. */
export type DataRef = { root: string; path: string } | { repo: string };

/** « essais:serie-a/E3.csv » → root and path; without a root, a file of the repository. */
export function parseDataRef(ref: string): DataRef | null {
  const r = ref.trim().replace(/\\/g, "/");
  if (!r) return null;
  if (/^[A-Za-z]:\//.test(r)) return null; // a Windows path: only on that PC
  const colon = r.indexOf(":");
  if (colon > 0) {
    const path = r.slice(colon + 1).replace(/^\/+/, "");
    return path ? { root: r.slice(0, colon), path } : null;
  }
  return { repo: r.replace(/^\/+/, "") };
}

/** Where a root file is in Python, and back. */
export const dataPathInPython = (root: string, path: string) => `${PY_DATA}/${root}/${path}`;
export function dataRefOfPythonPath(p: string): { root: string; path: string } | null {
  const m = /^\/donnees\/([^/]+)\/(.+)$/.exec(p.replace(/\\/g, "/"));
  return m ? { root: m[1]!, path: m[2]! } : null;
}

/** Data the script names literally (`carnet.donnees("…")`, "/donnees/…"): copied before it runs. */
export function literalDataRefs(source: string): DataRef[] {
  const out = new Map<string, DataRef>();
  const code = withoutComments(source);
  for (const m of code.matchAll(/carnet\.donnees\(\s*[rbuRBU]?(["'])([^"'\n]+)\1\s*\)/g)) {
    const d = parseDataRef(m[2]!);
    if (d) out.set(JSON.stringify(d), d);
  }
  for (const m of code.matchAll(/(["'])(\/donnees\/[^"'\n]+)\1/g)) {
    const d = dataRefOfPythonPath(m[2]!);
    if (d) out.set(JSON.stringify(d), d);
  }
  return [...out.values()];
}

/** Roots a script reads (to choose their folder on this PC). */
export function scriptRoots(code: string): string[] {
  return [...new Set(literalDataRefs(code).flatMap((d) => ("root" in d ? [d.root] : [])))];
}

// ---- After a run ---------------------------------------------------------------------------

export interface PyFrame {
  file: string;
  line: number;
  func: string;
  code: string;
}

export interface PyError {
  type: string;
  message: string;
  /** Line of the script where it happened (the deepest frame in the script), if any. */
  line: number | null;
  frames: PyFrame[];
  /** The traceback, without the frames of the Carnet's runner. */
  text: string;
}

/** A file written by the script under /depot (path relative to the repository). */
export interface PyProduct {
  path: string;
  text: string | null;
  size: number;
}

/** Text files that go into the repository as the script asked (carnet.figure, note, essai). */
export function keptProduct(p: PyProduct): boolean {
  if (p.text === null) return false;
  if (/^(campagnes\/[^/]+\/figures|figures)\/[^/]+\.(svg|json)$/.test(p.path)) return true;
  if (/^campagnes\/[^/]+\/notes\/[^/]+\.md$/.test(p.path)) return true;
  return /^campagnes\/[^/]+\/essais\/[^/]+\/essai\.json$/.test(p.path);
}

/** Error shown first: where, then what (« Ligne 12 : NameError: name 'x' is not defined »). */
export function errorTitle(e: PyError): string {
  const what = e.message ? `${e.type} : ${e.message}` : e.type;
  return e.line ? `Ligne ${e.line} — ${what}` : what;
}

/** Plain French hint for the errors met most often. */
export function errorHint(e: PyError): string | null {
  if (e.type === "ModuleNotFoundError") {
    const m = /'([^']+)'/.exec(e.message);
    return `Le module ${m ? `« ${m[1]} » ` : ""}n'est pas dans le Python du Carnet (numpy, pandas, matplotlib, scipy et la bibliothèque standard y sont). Lance ce script dans VS Code.`;
  }
  if (e.type === "DonneeManquante") return "Le Carnet n'a pas pu copier ce fichier dans Python : voir la raison ci-dessous.";
  if (e.type === "MemoryError") return "Le navigateur manque de mémoire : lis moins de données à la fois (colonnes utiles, usecols=…), ou lance le script dans VS Code.";
  if (e.type === "IndentationError" || e.type === "TabError") return "Les retraits du bloc ne sont pas alignés (4 espaces par niveau ; Tab en met 4).";
  return null;
}

// ---- Figures saved from the Carnet ---------------------------------------------------------

export interface FigureRecordInput {
  titre: string;
  script: string;
  ligne: number | null;
  /** Local time, « AAAA-MM-JJTHH:MM:SS ». */
  date: string;
  poste: string;
  python: string;
  donnees: string[];
  empreinteScript: string;
  /** Rank of the figure among those the run showed (1, 2…): to replace it when run again. */
  capture: number | null;
}

/** The record next to a figure, in the format of carnet.figure (python/carnet.py). */
export function figureRecord(i: FigureRecordInput): string {
  const info: Record<string, unknown> = {
    titre: i.titre,
    script: i.script,
    ligne: i.ligne,
    date: i.date,
    poste: i.poste,
    python: i.python,
    donnees: i.donnees,
    empreinteScript: i.empreinteScript,
    commande: i.script ? `python ${i.script}` : "",
    lanceur: "Carnet",
  };
  if (i.capture) info.capture = i.capture;
  return `${JSON.stringify(info, null, 2)}\n`;
}

/** File names for a figure saved from the page: `<dossier>/<nom>.svg` and `.json`. */
export function figurePaths(scriptPathValue: string, name: string): { svg: string; json: string } {
  const base = `${figuresDirOf(scriptPathValue)}/${slugify(name) || "figure"}`;
  return { svg: `${base}.svg`, json: `${base}.json` };
}

/** The record with its script renamed (a renamed script keeps its figures). */
export function withScript(recordText: string, script: string): string | null {
  try {
    const b = JSON.parse(recordText) as Record<string, unknown>;
    if (!b || typeof b !== "object") return null;
    return `${JSON.stringify({ ...b, script, commande: `python ${script}` }, null, 2)}\n`;
  } catch {
    return null;
  }
}

/** Rank of the captured figure a record was saved from (« capture »), if any. */
export function captureOf(recordText: string | null): number | null {
  if (!recordText) return null;
  try {
    const c = (JSON.parse(recordText) as { capture?: unknown }).capture;
    return typeof c === "number" && c > 0 ? c : null;
  } catch {
    return null;
  }
}

/** Local time as carnet.py writes it (`datetime.now().isoformat()` without microseconds). */
export function localIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export type { FigureInfo };

// ---- Templates -----------------------------------------------------------------------------

/** A new script: runs in the Carnet as in VS Code. */
export function pythonTemplate(name: string, campaign: { titre: string; donnees: string } | null): string {
  const data = campaign?.donnees ? (campaign.donnees.includes("/") || !campaign.donnees.includes(":") ? campaign.donnees : `${campaign.donnees}/essai.csv`) : "essais:dossier/essai.csv";
  return `"""${name}${campaign ? ` — campagne « ${campaign.titre} »` : ""}."""

# --- Carnet : trouve l'outil à la racine du dépôt (ne pas modifier) ---
import sys, pathlib
sys.path.insert(0, str(next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".carnet.json").exists())))
import carnet
# -----------------------------------------------------------------------

import numpy as np
import matplotlib.pyplot as plt

# Les données brutes restent sur la clé ou le disque : « racine:chemin ».
# chemin = carnet.donnees(${JSON.stringify(data)})
# import pandas as pd ; df = pd.read_csv(chemin, sep=";")

x = np.linspace(0, 10, 200)
fig, ax = plt.subplots(figsize=(6, 4))
ax.plot(x, np.sin(x))
ax.set_xlabel("x")
ax.set_ylabel("y")
ax.set_title(${JSON.stringify(name)})

plt.show()  # dans le Carnet : la figure s'affiche à droite (« Enregistrer la figure » pour la garder)
# carnet.figure(fig, ${JSON.stringify(slugify(name) || "figure")}, titre=${JSON.stringify(name)})  # ou l'enregistrer directement
`;
}

/** Python names are « courbe_maitresse », not « Courbe maîtresse » (for the list). */
export const scriptLabel = (s: PyScript) => s.name.replace(/_/g, " ");

/** Path of a Python script folder of a campaign (for the campaign page). */
export const campaignScriptsDir = (slug: string) => `${CAMPAIGNS_DIR}/${slug}/scripts`;
