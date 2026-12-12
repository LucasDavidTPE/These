/**
 * The help of the Python page, without loading Python: the documentation of `carnet` read from
 * carnet.py itself (signature and docstring of each public function), with what changes in the
 * Carnet read from carnet_lanceur.py (the docstrings « Dans le Carnet : … » of what it replaces),
 * a short « Bien démarrer », and the official documentation of the other modules.
 */
import { normalize } from "./text";

export interface CarnetParam {
  /** `titre`, `*args`, `**champs`. */
  name: string;
  /** Default value as written (`""`, `None`), or null. */
  default: string | null;
}

export interface CarnetDoc {
  name: string;
  /** `figure(fig, nom, titre="", campagne=None, png=False)`: without the types, as it is called. */
  signature: string;
  params: CarnetParam[];
  /** Returned type (`Path`), or "". */
  returns: string;
  /** The first sentence of the docstring. */
  summary: string;
  /** The other paragraphs (with ``code``). */
  body: string[];
  /** The example, ready to insert. */
  example: string;
  /** What differs in the Carnet (from carnet_lanceur.py, or the docstring), or null: the same as in VS Code. */
  inCarnet: string | null;
}

export interface CarnetDocs {
  /** First line of the module's docstring. */
  summary: string;
  functions: CarnetDoc[];
  /** `plt.show()` in the Carnet (from the launcher). */
  show: string | null;
}

/** Top-level `def name(…)` and `class Name` that do not start with « _ ». */
export function publicDefs(src: string): string[] {
  return [...src.matchAll(/^(?:def|class)\s+([A-Za-z]\w*)/gm)].map((m) => m[1]!);
}

/** Splits `a, b=(1, 2), *c` at the commas outside brackets and strings. */
export function splitTopLevel(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) {
      out.push(s.slice(from, i));
      from = i + 1;
    }
  }
  out.push(s.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}

/** `nom: str = ""` → { name: "nom", default: '""' }. */
function param(p: string): CarnetParam {
  const eq = splitAt(p, "=");
  const left = eq[0]!;
  const colon = left.indexOf(":");
  return { name: (colon < 0 ? left : left.slice(0, colon)).trim(), default: eq.length > 1 ? eq.slice(1).join("=").trim() : null };
}

/** The first `sep` outside brackets and strings (an annotation `dict[str, int] = {}`). */
function splitAt(s: string, sep: string): string[] {
  let depth = 0;
  let quote = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === sep && depth === 0) return [s.slice(0, i), s.slice(i + 1)];
  }
  return [s];
}

export const formatParams = (params: readonly CarnetParam[]) => params.map((p) => (p.default === null ? p.name : `${p.name}=${p.default}`)).join(", ");

/** Removes the common indentation of the lines of a docstring (after the first one). */
function dedent(lines: string[]): string[] {
  const indents = lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length);
  const n = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(n));
}

/** A docstring right after a line (the body of a def), or null. */
function docstringAfter(lines: string[], i: number): string | null {
  const first = lines[i];
  if (!first) return null;
  const m = /^\s*("""|''')(.*)$/.exec(first);
  if (!m) return null;
  const q = m[1]!;
  const rest = m[2]!;
  if (rest.includes(q)) return rest.slice(0, rest.indexOf(q));
  const body = [rest];
  for (let j = i + 1; j < lines.length; j++) {
    const l = lines[j]!;
    const at = l.indexOf(q);
    if (at >= 0) {
      body.push(l.slice(0, at));
      break;
    }
    body.push(l);
  }
  return [body[0]!, ...dedent(body.slice(1))].join("\n").trim();
}

/** « Dans le Carnet : … » docstrings of the functions the launcher puts in place of carnet's: name → text. */
export function launcherNotes(lanceur: string): Map<string, string> {
  const lines = lanceur.split("\n");
  const out = new Map<string, string>();
  lines.forEach((l, i) => {
    const m = /^\s+def\s+(\w+)\s*\(/.exec(l);
    if (!m) return;
    let j = i;
    while (j < lines.length && !/\)\s*(->[^:]*)?:\s*$/.test(lines[j]!)) j++;
    const doc = docstringAfter(lines, j + 1);
    if (doc?.startsWith("Dans le Carnet :")) out.set(m[1]!, doc.slice("Dans le Carnet :".length).trim().replace(/\s+/g, " "));
  });
  return out;
}

/** The documentation of carnet.py (its public functions, in the file's order). */
export function parseCarnetDocs(carnet: string, lanceur: string): CarnetDocs {
  const lines = carnet.split("\n");
  const notes = launcherNotes(lanceur);
  const functions: CarnetDoc[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^def\s+([A-Za-z]\w*)\s*\(/.exec(lines[i]!);
    if (!m) continue;
    // The signature can go over several lines: up to the « ): » or « ) -> X: ».
    let head = lines[i]!;
    let j = i;
    while (!/\)\s*(->\s*[^:]+)?:\s*$/.test(head) && j + 1 < lines.length) head += ` ${lines[++j]!.trim()}`;
    const open = head.indexOf("(");
    const close = head.lastIndexOf(")");
    const params = splitTopLevel(head.slice(open + 1, close)).filter((p) => p !== "*" && p !== "/").map(param);
    const returns = (/->\s*([^:]+):\s*$/.exec(head.slice(close))?.[1] ?? "").trim();
    const doc = docstringAfter(lines, j + 1) ?? "";
    const paras = doc.split(/\n\s*\n/);
    let example = "";
    const body: string[] = [];
    let inCarnet: string | null = null;
    for (let k = 1; k < paras.length; k++) {
      const p = paras[k]!;
      if (/^Exemples?\s*::\s*$/.test(p.trim())) {
        example = dedent(paras.slice(k + 1).join("\n\n").split("\n")).join("\n").trim();
        break;
      }
      const text = p.replace(/\s*\n\s*/g, " ").trim();
      if (text.startsWith("Dans le Carnet :")) inCarnet = text.slice("Dans le Carnet :".length).trim();
      else body.push(text);
    }
    const name = m[1]!;
    functions.push({
      name,
      signature: `${name}(${formatParams(params)})`,
      params,
      returns,
      summary: (paras[0] ?? "").replace(/\s*\n\s*/g, " ").trim(),
      body,
      example,
      inCarnet: notes.get(name) ?? inCarnet,
    });
    i = j;
  }
  const moduleDoc = docstringAfter(lines, 0) ?? "";
  return { summary: moduleDoc.split("\n")[0] ?? "", functions, show: notes.get("show") ?? null };
}

/** The order of the help: what a script uses most first (the others after, in the file's order). */
const USE_ORDER = ["donnees", "figure", "note", "essai", "envoyer", "depot", "racines", "definir_racine"];
const useRank = (name: string) => (USE_ORDER.includes(name) ? USE_ORDER.indexOf(name) : USE_ORDER.length);

/** The functions whose name, summary or text has all the words of `query` (accents ignored), the most used first. */
export function searchCarnetDocs(docs: readonly CarnetDoc[], query: string): CarnetDoc[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...docs].sort((a, b) => useRank(a.name) - useRank(b.name));
  const scored = docs
    .map((d) => {
      const name = normalize(d.name);
      const text = normalize([d.name, d.summary, ...d.body, d.inCarnet ?? "", d.example].join(" "));
      if (!words.every((w) => text.includes(w))) return null;
      return { d, score: words.some((w) => name.startsWith(w)) ? 0 : words.some((w) => name.includes(w)) ? 1 : 2 };
    })
    .filter((x): x is { d: CarnetDoc; score: number } => x !== null);
  return scored.sort((a, b) => a.score - b.score || useRank(a.d.name) - useRank(b.d.name)).map((x) => x.d);
}

/** Text with ``code`` (docstrings) or `code` (the guide) → parts to show. */
export function inlineCode(text: string): { code: boolean; text: string }[] {
  const out: { code: boolean; text: string }[] = [];
  const re = /``(.+?)``|`([^`]+)`/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ code: false, text: text.slice(last, m.index) });
    out.push({ code: true, text: m[1] ?? m[2]! });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ code: false, text: text.slice(last) });
  return out;
}

export interface GuideSection {
  id: string;
  title: string;
  paragraphs: string[];
  code?: string;
}

/** « Bien démarrer » with Python in the Carnet. */
export const PYTHON_GUIDE: readonly GuideSection[] = [
  {
    id: "meme-script",
    title: "Un script, deux endroits",
    paragraphs: [
      "Le même script marche ici et dans VS Code. Les lignes du début (« ne pas modifier ») trouvent `carnet.py` à la racine du dépôt, où que soit le script : garde-les en haut de chaque script.",
      "Un nouveau script part d'un modèle : ces lignes, numpy, matplotlib et une courbe d'exemple.",
    ],
    code: `import sys, pathlib\nsys.path.insert(0, str(next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".carnet.json").exists())))\nimport carnet`,
  },
  {
    id: "donnees",
    title: "Les données",
    paragraphs: [
      "Les données brutes restent sur la clé ou le disque : on les désigne par « racine:chemin », par exemple `carnet.donnees(\"essais:serie-a/E3/E3.csv\")`. La racine dit où est le dossier sur chaque PC.",
      "Ici, sur le PC (Edge, Chrome) : choisis le dossier de la racine une fois (sous le code, ou Réglages → Dossiers sur ce PC) ; il est seulement lu. Sur le téléphone : choisis les fichiers. Rien n'est envoyé dans le dépôt. 150 Mo au plus par fichier.",
      "Dans VS Code : une fois par PC, `python carnet.py racine essais \"E:\\\"` dans le terminal.",
    ],
  },
  {
    id: "figures",
    title: "Les figures",
    paragraphs: [
      "`plt.show()` montre les figures à droite du code (sur le téléphone : dessous). « Enregistrer la figure » la range dans la campagne du script, avec sa fiche (script, ligne, données).",
      "Ou directement dans le script : `carnet.figure(fig, \"nom\", titre=\"…\")`. Un nuage de milliers de points : `ax.plot(…, rasterized=True)` allège beaucoup le SVG.",
    ],
  },
  {
    id: "enregistrer",
    title: "Enregistrer",
    paragraphs: [
      "Le script s'enregistre tout seul une seconde après la dernière frappe (Ctrl+S pour tout de suite).",
      "Ce que `carnet.figure`, `carnet.note` et `carnet.essai` écrivent va dans le dépôt à la fin du script. Les autres fichiers écrits par le script se téléchargent sous la sortie.",
    ],
  },
  {
    id: "vscode",
    title: "Dans VS Code",
    paragraphs: [
      "Le bouton « VS Code » ouvre le script sur ce PC. À la fin d'un script lancé dans VS Code, `carnet.envoyer()` envoie figures, notes et essais vers le dépôt ; ici, il n'a rien à faire.",
    ],
  },
  {
    id: "editeur",
    title: "L'éditeur",
    paragraphs: [
      "Ctrl+Espace : propositions (noms, fonctions, et après un point, ce que contient le module ou l'objet). Elles s'ouvrent aussi seules après « . ». ↑ ↓ pour choisir, Entrée ou Tab pour prendre, Échap pour fermer.",
      "Après « ( » : les paramètres de la fonction, celui que tu tapes en gras. F1 (ou le bouton « ? ») : la documentation du nom sous le curseur ; avec la souris, laisse-la sur un nom.",
      "Pour numpy, pandas, matplotlib, scipy et le reste de Python, l'aide vient de Python lui-même : elle est complète une fois Python chargé (après un premier « Exécuter »), et encore meilleure sur les variables après avoir exécuté le script.",
      "Tab : 4 espaces (ou décale les lignes choisies), Maj+Tab : l'inverse, Entrée garde le retrait, Ctrl+Entrée exécute, Échap puis Tab sort de l'éditeur.",
    ],
  },
  {
    id: "limites",
    title: "Ce qui ne marche pas ici",
    paragraphs: [
      "Python tourne dans le navigateur : pas d'Internet depuis le script, pas de `input()`, seulement la bibliothèque standard, numpy, pandas, matplotlib et scipy. Plus lent que sur le PC. « Arrêter » redémarre Python.",
    ],
  },
];

export interface DocLink {
  name: string;
  href: string;
  what: string;
}

/** The official documentation of the other modules (links, opened in a new tab). */
export const OFFICIAL_DOCS: readonly DocLink[] = [
  { name: "Python", href: "https://docs.python.org/fr/3/library/index.html", what: "la bibliothèque standard (en français)" },
  { name: "numpy", href: "https://numpy.org/doc/stable/reference/index.html", what: "tableaux, calcul" },
  { name: "pandas", href: "https://pandas.pydata.org/docs/reference/index.html", what: "tableaux de données, CSV, Excel" },
  { name: "matplotlib", href: "https://matplotlib.org/stable/api/index.html", what: "figures" },
  { name: "scipy", href: "https://docs.scipy.org/doc/scipy/reference/index.html", what: "ajustements, interpolation, signal" },
];

/** `np` → `numpy`, `plt` → `matplotlib.pyplot`… from the imports of the script. */
export function importAliases(code: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of code.matchAll(/^[ \t]*import[ \t]+([^\n#]+)/gm))
    for (const part of splitTopLevel(m[1]!)) {
      const a = /^([\w.]+)(?:\s+as\s+(\w+))?$/.exec(part.trim());
      if (a) out.set(a[2] ?? a[1]!.split(".")[0]!, a[2] ? a[1]! : a[1]!.split(".")[0]!);
    }
  for (const m of code.matchAll(/^[ \t]*from[ \t]+([\w.]+)[ \t]+import[ \t]+\(?([^\n#)]+)/gm))
    for (const part of splitTopLevel(m[2]!)) {
      const a = /^(\w+)(?:\s+as\s+(\w+))?$/.exec(part.trim());
      if (a) out.set(a[2] ?? a[1]!, `${m[1]!}.${a[1]!}`);
    }
  return out;
}

const STDLIB_LINK = /^(os|sys|re|math|json|csv|datetime|pathlib|statistics|itertools|functools|collections|random|time|shutil|glob|string|textwrap|typing|dataclasses|io|zipfile|decimal|fractions)(\.|$)/;

/** The page of the official documentation of a public name (`numpy.linspace`), or null. */
export function docUrl(full: string): string | null {
  if (!/^[\w.]+$/.test(full)) return null;
  if (/^numpy\.\w/.test(full)) return `https://numpy.org/doc/stable/reference/generated/${full}.html`;
  if (/^pandas\.\w/.test(full)) return `https://pandas.pydata.org/docs/reference/api/${full}.html`;
  if (/^matplotlib\.pyplot\.\w/.test(full)) return `https://matplotlib.org/stable/api/_as_gen/${full}.html`;
  if (/^scipy\.\w+\.\w/.test(full)) return `https://docs.scipy.org/doc/scipy/reference/generated/${full}.html`;
  const std = STDLIB_LINK.exec(full);
  if (std) return `https://docs.python.org/fr/3/library/${std[1]}.html${full.includes(".") ? `#${full}` : ""}`;
  return null;
}

/** The public name of an expression of the script (`np.linspace` → `numpy.linspace`). */
export function publicName(expr: string, code: string): string {
  const [head = "", ...rest] = expr.split(".");
  const full = importAliases(code).get(head);
  return full ? [full, ...rest].join(".") : expr;
}
