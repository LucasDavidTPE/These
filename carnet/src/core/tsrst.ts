/**
 * TSRST (essai de retrait thermique empêché) dans une campagne : des formulations, et dans
 * chacune des éprouvettes avec leur date, leurs masses et leurs mesures (le tableau exporté par
 * la machine, collé depuis Excel ou lu dans un fichier).
 *
 *   campagnes/<slug>/tsrst/reglages.json                          champs de masse de la campagne
 *   campagnes/<slug>/tsrst/<formulation>/formulation.json         nom, couleur, notes
 *   campagnes/<slug>/tsrst/<formulation>/essais/<essai>.json      date, masses, résultats, courbe
 *
 * Les mesures brutes (des dizaines de milliers de lignes) ne vont pas dans le dépôt : on garde
 * les résultats et une courbe réduite (≤ 500 points), assez pour tracer et comparer.
 */
import { stableJson } from "./store/files";
import { slugify } from "./text";

export const TSRST_DIR = (slug: string) => `campagnes/${slug}/tsrst`;
export const MASSES_PAR_DEFAUT = ["Masse (g)"];
/** Couleurs proposées aux formulations, dans l'ordre (lisibles en clair et en sombre). */
export const COULEURS_FORMULATIONS = ["#2f6db5", "#c0592b", "#2e8b57", "#8a4fb0", "#b8860b", "#c2185b", "#00838f", "#5d6d7e"];

export interface Mesures {
  /** Temps (h), température (°C), contrainte (MPa, traction positive). */
  t: number[];
  T: number[];
  s: number[];
  /** −1 quand la machine donne la traction en négatif (retournée ici). */
  signe: 1 | -1;
  colonnes: { temps: string; temperature: string; contrainte: string };
}

export interface ResultatsTsrst {
  /** Rupture : contrainte maximale, température et instant où elle est atteinte. */
  sigmaRupture: number;
  tempRupture: number;
  tempsRupture: number;
  /** Faux si la contrainte ne chute pas après le maximum (essai arrêté avant la rupture ?). */
  rompu: boolean;
  /** Température de transition : intersection des deux droites de σ(T) (relaxation, puis élastique). */
  tempTransition: number | null;
  /** Pente de la partie élastique, |dσ/dT| (MPa/°C). */
  pente: number | null;
  /** Vitesse de refroidissement (°C/h, positive). */
  vitesse: number | null;
  tempInitiale: number;
  duree: number;
}

export interface Formulation {
  id: string;
  nom: string;
  couleur: string;
  notes: string;
}

export interface Pesee {
  /** AAAA-MM-JJ. */
  date: string;
  masses: Record<string, number | null>;
}

export const PESEE_VIDE: Pesee = { date: "", masses: {} };

/** La veille d'un jour AAAA-MM-JJ (date de la pesée J-1 proposée). */
export function veilleDe(jour: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jour);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
  return d.toISOString().slice(0, 10);
}

/** Masse prise en compte pour un champ : J-1, sinon la première pesée. */
export function masseRetenue(e: Pick<EssaiTsrst, "pesees">, champ: string): number | null {
  return e.pesees.veille.masses[champ] ?? e.pesees.initiale.masses[champ] ?? null;
}

/** Variation entre les deux pesées (%), quand les deux existent. */
export function variationMasse(e: Pick<EssaiTsrst, "pesees">, champ: string): number | null {
  const a = e.pesees.initiale.masses[champ];
  const b = e.pesees.veille.masses[champ];
  return a === null || a === undefined || b === null || b === undefined || a === 0 ? null : ((b - a) / a) * 100;
}

export interface EssaiTsrst {
  formulation: string;
  nom: string;
  /** AAAA-MM-JJ. */
  date: string;
  /**
   * Deux pesées : une première à une date choisie, puis la veille de l'essai (J-1). La masse
   * prise en compte (graphes, synthèse) est celle de J-1, ou la première à défaut.
   */
  pesees: { initiale: Pesee; veille: Pesee };
  /** « valide », « ecarte » (hors moyennes) ou vide. */
  validite: string;
  notes: string;
  fichier: string;
  lignes: number;
  resultats: ResultatsTsrst | null;
  courbe: { t: number[]; T: number[]; s: number[] };
}

// ---- Lecture du tableau de mesures ----------------------------------------------------------

const nombre = (v: unknown): number => {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return NaN;
  const x = v
    .trim()
    .replace(/\s|\u00a0|\u202f/g, "")
    .replace(",", ".");
  return x === "" ? NaN : Number(x);
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Le tableau de la machine (en-tête puis lignes) : texte collé depuis Excel (tabulations),
 * export .csv / .txt (« ; », virgule décimale), ou lignes d'un classeur.
 */
export function lireMesures(source: string | readonly (readonly unknown[])[]): Mesures {
  let lignes: unknown[][];
  if (typeof source === "string") {
    const brutes = source
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .filter((l) => l.trim());
    const premiere = brutes[0] ?? "";
    const sep = premiere.includes("\t") ? "\t" : premiere.includes(";") ? ";" : ",";
    lignes = brutes.map((l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1")));
  } else lignes = source.map((l) => [...l]);

  const iEntete = lignes.findIndex((l) => l.some((c) => typeof c === "string" && /contrainte|temp|force/i.test(c)));
  if (iEntete < 0) throw new Error("En-tête introuvable : la première ligne doit porter les noms des colonnes (Temps (h), …, Contrainte (MPa)).");
  const entete = lignes[iEntete]!.map((c) => (typeof c === "string" ? c : String(c ?? "")));
  const n = entete.map(norm);
  const chercher = (...re: RegExp[]) => {
    for (const r of re) {
      const i = n.findIndex((h) => r.test(h));
      if (i >= 0) return i;
    }
    return -1;
  };
  const iH = chercher(/^temps\s*\(h\)/, /temps.*\(h\)/);
  const iS = iH >= 0 ? -1 : chercher(/temps.*\(s\)/);
  const iT = chercher(/\btemp\b.*\(°c\)/, /\(°c\)/, /temperature/);
  const iSig = chercher(/contrainte/);
  if (iT < 0) throw new Error("Colonne de température introuvable (« …TEMP) (°C) »).");
  if (iSig < 0) throw new Error("Colonne « Contrainte (MPa) » introuvable.");
  if (iH < 0 && iS < 0) throw new Error("Colonne de temps introuvable (« Temps (h) » ou « Temps de cycle écoulé (s) »).");

  const t: number[] = [];
  const T: number[] = [];
  const s: number[] = [];
  for (const l of lignes.slice(iEntete + 1)) {
    const temps = iH >= 0 ? nombre(l[iH]) : nombre(l[iS]) / 3600;
    const temp = nombre(l[iT]);
    const sig = nombre(l[iSig]);
    if (!Number.isFinite(temps) || !Number.isFinite(temp) || !Number.isFinite(sig)) continue;
    t.push(temps);
    T.push(temp);
    s.push(sig);
  }
  if (t.length < 20) throw new Error(`Trop peu de lignes lisibles (${t.length}) : vérifie le séparateur et les colonnes.`);
  let max = -Infinity;
  let min = Infinity;
  for (const x of s) {
    if (x > max) max = x;
    if (x < min) min = x;
  }
  const signe: 1 | -1 = -min > max ? -1 : 1;
  if (signe < 0) for (let i = 0; i < s.length; i++) s[i] = -s[i]!;
  return { t, T, s, signe, colonnes: { temps: entete[iH >= 0 ? iH : iS]!, temperature: entete[iT]!, contrainte: entete[iSig]! } };
}

// ---- Résultats ------------------------------------------------------------------------------

/** Droite des moindres carrés y = a·x + b sur [i, j[ à partir des sommes cumulées. */
function droite(c: Cumuls, i: number, j: number): { a: number; b: number; sse: number } | null {
  const n = j - i;
  const sx = c.x[j]! - c.x[i]!;
  const sy = c.y[j]! - c.y[i]!;
  const sxx = c.xx[j]! - c.xx[i]!;
  const sxy = c.xy[j]! - c.xy[i]!;
  const syy = c.yy[j]! - c.yy[i]!;
  const d = n * sxx - sx * sx;
  if (n < 2 || Math.abs(d) < 1e-12) return null;
  const a = (n * sxy - sx * sy) / d;
  const b = (sy - a * sx) / n;
  const sse = syy - 2 * a * sxy - 2 * b * sy + a * a * sxx + 2 * a * b * sx + n * b * b;
  return { a, b, sse: Math.max(0, sse) };
}

interface Cumuls {
  x: Float64Array;
  y: Float64Array;
  xx: Float64Array;
  xy: Float64Array;
  yy: Float64Array;
}

function cumuls(x: readonly number[], y: readonly number[], de: number, a: number): Cumuls {
  const n = a - de;
  const c = { x: new Float64Array(n + 1), y: new Float64Array(n + 1), xx: new Float64Array(n + 1), xy: new Float64Array(n + 1), yy: new Float64Array(n + 1) };
  for (let k = 0; k < n; k++) {
    const u = x[de + k]!;
    const v = y[de + k]!;
    c.x[k + 1] = c.x[k]! + u;
    c.y[k + 1] = c.y[k]! + v;
    c.xx[k + 1] = c.xx[k]! + u * u;
    c.xy[k + 1] = c.xy[k]! + u * v;
    c.yy[k + 1] = c.yy[k]! + v * v;
  }
  return c;
}

export function resultats(m: Mesures): ResultatsTsrst {
  const n = m.s.length;
  let imax = 0;
  for (let i = 1; i < n; i++) if (m.s[i]! > m.s[imax]!) imax = i;
  const sigmaRupture = m.s[imax]!;
  let rompu = false;
  for (let i = imax + 1; i < n; i++)
    if (m.s[i]! < 0.5 * sigmaRupture) {
      rompu = true;
      break;
    }

  // Début du refroidissement : 1 °C sous la température des premières mesures.
  const debutT = [...m.T.slice(0, Math.min(20, n))].sort((a, b) => a - b)[Math.min(9, Math.floor(Math.min(20, n) / 2))]!;
  let i0 = m.T.findIndex((x) => x < debutT - 1);
  if (i0 < 0 || i0 >= imax) i0 = 0;

  const fT = droite(cumuls(m.t, m.T, i0, imax + 1), 0, imax + 1 - i0);
  const vitesse = fT ? Math.abs(fT.a) : null;

  // Deux droites sur σ(T) entre le début du refroidissement et la rupture.
  let tempTransition: number | null = null;
  let pente: number | null = null;
  const nb = imax + 1 - i0;
  const marge = Math.max(5, Math.floor(nb * 0.05));
  if (nb >= 2 * marge + 2) {
    const c = cumuls(m.T, m.s, i0, imax + 1);
    let meilleur: { k: number; g: { a: number; b: number }; d: { a: number; b: number }; sse: number } | null = null;
    for (let k = marge; k <= nb - marge; k++) {
      const g = droite(c, 0, k);
      const d = droite(c, k, nb);
      if (!g || !d) continue;
      if (!meilleur || g.sse + d.sse < meilleur.sse) meilleur = { k, g, d, sse: g.sse + d.sse };
    }
    if (meilleur) {
      pente = Math.abs(meilleur.d.a);
      const da = meilleur.g.a - meilleur.d.a;
      const x = Math.abs(da) > 1e-9 ? (meilleur.d.b - meilleur.g.b) / da : NaN;
      const lo = Math.min(m.T[imax]!, m.T[i0]!);
      const hi = Math.max(m.T[imax]!, m.T[i0]!);
      tempTransition = Number.isFinite(x) && x >= lo && x <= hi ? x : m.T[i0 + meilleur.k]!;
    }
  }
  return {
    sigmaRupture,
    tempRupture: m.T[imax]!,
    tempsRupture: m.t[imax]!,
    rompu,
    tempTransition,
    pente,
    vitesse,
    tempInitiale: m.T[0]!,
    duree: m.t[n - 1]! - m.t[0]!,
  };
}

/** Courbe réduite (≤ `max` points), qui garde le point de rupture et un peu de la chute. */
export function reduire(m: Mesures, r: ResultatsTsrst, max = 500): EssaiTsrst["courbe"] {
  const imax = m.t.indexOf(r.tempsRupture);
  const fin = Math.min(m.t.length, imax + Math.max(5, Math.ceil(m.t.length * 0.02)));
  const pas = Math.max(1, Math.ceil(fin / max));
  const idx: number[] = [];
  for (let i = 0; i < fin; i += pas) idx.push(i);
  if (!idx.includes(imax)) idx.push(imax);
  if (idx.at(-1)! !== fin - 1) idx.push(fin - 1);
  idx.sort((a, b) => a - b);
  const arr = (v: readonly number[], d: number) => idx.map((i) => Number(v[i]!.toFixed(d)));
  return { t: arr(m.t, 4), T: arr(m.T, 3), s: arr(m.s, 4) };
}

// ---- Fichiers -----------------------------------------------------------------------------

export interface FileLister {
  read(path: string): string | null;
  list(prefix: string): { path: string; content: string }[];
}

const o = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const txt = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const nums = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => typeof x === "number" && Number.isFinite(x)) : []);

export const reglagesPath = (slug: string) => `${TSRST_DIR(slug)}/reglages.json`;
export const formulationPath = (slug: string, id: string) => `${TSRST_DIR(slug)}/${id}/formulation.json`;
export const essaiTsrstPath = (slug: string, f: string, nom: string) => `${TSRST_DIR(slug)}/${f}/essais/${nom}.json`;

export function champsMasse(ws: FileLister, slug: string): string[] {
  try {
    const m = o(JSON.parse(ws.read(reglagesPath(slug)) ?? "{}")).masses;
    const l = Array.isArray(m) ? m.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
    return l.length ? l : MASSES_PAR_DEFAUT;
  } catch {
    return MASSES_PAR_DEFAUT;
  }
}

export const reglagesContent = (masses: readonly string[]) => stableJson({ masses: [...masses] });

export function formulations(ws: FileLister, slug: string): Formulation[] {
  const out: Formulation[] = [];
  for (const r of ws.list(TSRST_DIR(slug))) {
    const m = /\/tsrst\/([^/]+)\/formulation\.json$/.exec(r.path);
    if (!m) continue;
    try {
      const b = o(JSON.parse(r.content));
      out.push({ id: m[1]!, nom: txt(b.nom) || m[1]!, couleur: txt(b.couleur) || COULEURS_FORMULATIONS[0]!, notes: txt(b.notes) });
    } catch {
      out.push({ id: m[1]!, nom: `${m[1]} (fichier illisible)`, couleur: "#777777", notes: "" });
    }
  }
  return out.sort((a, b) => a.nom.localeCompare(b.nom, "fr", { numeric: true }));
}

export function formulationId(nom: string, pris: readonly string[]): string {
  const base = slugify(nom) || "formulation";
  if (!pris.includes(base)) return base;
  for (let i = 2; ; i++) if (!pris.includes(`${base}-${i}`)) return `${base}-${i}`;
}

export const formulationContent = (f: Omit<Formulation, "id">) => stableJson({ nom: f.nom.trim(), couleur: f.couleur, notes: f.notes });

function lireResultats(v: unknown): ResultatsTsrst | null {
  const b = o(v);
  const s = num(b.sigmaRupture);
  const T = num(b.tempRupture);
  if (s === null || T === null) return null;
  return {
    sigmaRupture: s,
    tempRupture: T,
    tempsRupture: num(b.tempsRupture) ?? 0,
    rompu: b.rompu !== false,
    tempTransition: num(b.tempTransition),
    pente: num(b.pente),
    vitesse: num(b.vitesse),
    tempInitiale: num(b.tempInitiale) ?? T,
    duree: num(b.duree) ?? 0,
  };
}

export function essaisTsrst(ws: FileLister, slug: string): EssaiTsrst[] {
  const out: EssaiTsrst[] = [];
  for (const r of ws.list(TSRST_DIR(slug))) {
    const m = /\/tsrst\/([^/]+)\/essais\/([^/]+)\.json$/.exec(r.path);
    if (!m) continue;
    try {
      const b = o(JSON.parse(r.content));
      const pesee = (v: unknown): Pesee => {
        const p = o(v);
        const masses: Record<string, number | null> = {};
        for (const [k, x] of Object.entries(o(p.masses))) masses[k] = num(x);
        return { date: txt(p.date), masses };
      };
      const pe = o(b.pesees);
      // Premiers fichiers (0.61.0) : une seule série de masses, celle des calculs → pesée J-1.
      const pesees = b.pesees ? { initiale: pesee(pe.initiale), veille: pesee(pe.veille) } : { initiale: { ...PESEE_VIDE }, veille: pesee({ masses: b.masses }) };
      const c = o(b.courbe);
      out.push({
        formulation: m[1]!,
        nom: m[2]!,
        date: txt(b.date),
        pesees,
        validite: b.validite === "valide" || b.validite === "ecarte" ? b.validite : "",
        notes: txt(b.notes),
        fichier: txt(b.fichier),
        lignes: num(b.lignes) ?? 0,
        resultats: lireResultats(b.resultats),
        courbe: { t: nums(c.t), T: nums(c.T), s: nums(c.s) },
      });
    } catch {
      // fichier illisible : ignoré ici, visible dans l'historique du dépôt
    }
  }
  return out.sort((a, b) => a.formulation.localeCompare(b.formulation) || a.nom.localeCompare(b.nom, "fr", { numeric: true }));
}

export function essaiTsrstContent(e: Omit<EssaiTsrst, "formulation" | "nom">): string {
  const r = e.resultats;
  const arrondi = (x: number | null, d: number) => (x === null ? null : Number(x.toFixed(d)));
  return stableJson({
    date: e.date,
    pesees: e.pesees,
    validite: e.validite,
    notes: e.notes,
    fichier: e.fichier,
    lignes: e.lignes,
    resultats: r
      ? {
          sigmaRupture: arrondi(r.sigmaRupture, 4),
          tempRupture: arrondi(r.tempRupture, 3),
          tempsRupture: arrondi(r.tempsRupture, 4),
          rompu: r.rompu,
          tempTransition: arrondi(r.tempTransition, 3),
          pente: arrondi(r.pente, 5),
          vitesse: arrondi(r.vitesse, 3),
          tempInitiale: arrondi(r.tempInitiale, 3),
          duree: arrondi(r.duree, 4),
        }
      : null,
    courbe: e.courbe,
  });
}

// ---- Synthèse ----------------------------------------------------------------------------

export const GRANDEURS = [
  ["tempRupture", "Température de rupture", "°C"],
  ["sigmaRupture", "Contrainte de rupture", "MPa"],
  ["tempTransition", "Température de transition", "°C"],
  ["pente", "Pente dσ/dT", "MPa/°C"],
  ["vitesse", "Vitesse de refroidissement", "°C/h"],
] as const;
export type Grandeur = (typeof GRANDEURS)[number][0];

export interface Stat {
  n: number;
  moyenne: number | null;
  ecartType: number | null;
}

export function stat(v: readonly number[]): Stat {
  const n = v.length;
  if (!n) return { n, moyenne: null, ecartType: null };
  const m = v.reduce((a, b) => a + b, 0) / n;
  return { n, moyenne: m, ecartType: n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : null };
}

/** Moyenne et écart-type de chaque grandeur, par formulation, sans les essais écartés. */
export function synthese(es: readonly EssaiTsrst[], f: string): Record<Grandeur, Stat> {
  const garde = es.filter((e) => e.formulation === f && e.validite !== "ecarte" && e.resultats);
  const out = {} as Record<Grandeur, Stat>;
  for (const [g] of GRANDEURS) out[g] = stat(garde.map((e) => e.resultats![g]).filter((x): x is number => x !== null));
  return out;
}
