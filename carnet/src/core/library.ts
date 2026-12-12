/**
 * Bibliography: the references of the old app (`bibliotheque/references/BIB-001.json`, the
 * former Excel workbook), read as they are. The Carnet only changes a few fields (status,
 * reading date, comment, reading notes…) and keeps every other field of the file untouched,
 * so the old app still reads them.
 *
 * Citation, state, score and reading time are the formulas of the old app (themselves the
 * workbook's formulas), ported without change.
 *
 * New in the Carnet: photos of annotated pages (`bibliotheque/photos/BIB-001/…jpg`) and
 * state-of-the-art paragraphs (`bibliotheque/paragraphes/…md`).
 */
import { rankingOrder } from "./referenceKind";
import { isDay } from "./dates";
import { linksAsText } from "./markdown";
import { stableJson } from "./store/files";

export const LIBRARY_DIR = "bibliotheque";
export const REFERENCES_DIR = `${LIBRARY_DIR}/references`;
export const PARAMETERS_PATH = `${LIBRARY_DIR}/parametres.json`;
export const PHOTOS_DIR = `${LIBRARY_DIR}/photos`;
export const PARAGRAPHS_DIR = `${LIBRARY_DIR}/paragraphes`;

export const PRIORITIES = ["INCONTOURNABLE", "Important", "A consulter"] as const;
export const STATUSES = ["À lire", "En cours", "Lu", "Écarté"] as const;

/** Reading notes of the old app (« fiche »): the fields the Carnet shows and edits. */
export const FICHE_FIELDS = [
  ["objectif", "Objectif"],
  ["methode", "Méthode"],
  ["resultats", "Résultats"],
  ["limites", "Limites"],
  ["pourThese", "Pour la thèse"],
] as const;
export type FicheField = (typeof FICHE_FIELDS)[number][0];

export interface Reference {
  id: string;
  cle: string;
  titre: string;
  auteurs: string;
  annee: number | null;
  support: string;
  doi: string;
  url: string;
  priorite: string;
  mois: number | null;
  statut: string;
  dateLecture: string;
  commentaire: string;
  fichierPdf: string;
  accesDocument: string;
  verification: string;
  tfe: boolean;
  fiche: Record<FicheField, string>;
  /** Thesis axis (number of the parameters' « axes »), old workbook. */
  axe: number | null;
  /** What the reference brings (old workbook, written from its abstract). */
  contribution: string;
  /** How to get the document. */
  commentObtenir: string;
  /** Related references, as citations « De Beer & Fisher (2013) ; … ». */
  voirAussi: string;
  /** Link to the PDF on kDrive (opens it on the phone, where the PC's folder is out of reach). */
  lienKdrive: string;
  /** Kind of document, as an RIS code (JOUR, CONF…): written by the Zotero and Crossref imports, or by hand. "" = not said. */
  typeRis: string;
  /** Free ranking of the journal or conference: « Q1 », « A* », « B »… "" = not said. */
  classement: string;
}

export interface LibraryParameters {
  debutPlan: string;
  nbMois: number;
  /** Days before following up a sent request. */
  delaiRelanceJours: number;
  /** Reading hours available per month. */
  capaciteHeures: number;
  bareme: { priorites: Record<string, number>; parMoisDAvance: number; retard: number; tfe: number; verification: number; pdfLibre: number };
  tempsHeures: Record<string, number>;
}

export const DEFAULT_PARAMETERS: LibraryParameters = {
  debutPlan: "2026-10-01",
  nbMois: 6,
  delaiRelanceJours: 21,
  capaciteHeures: 65,
  bareme: { priorites: { INCONTOURNABLE: 100, Important: 60, "A consulter": 30 }, parMoisDAvance: 5, retard: 40, tfe: 10, verification: 15, pdfLibre: 5 },
  tempsHeures: { INCONTOURNABLE: 6, Important: 3, "A consulter": 1 },
};

const ID = /^BIB-(\d{3,})$/;
const txt = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export const referencePath = (id: string) => `${REFERENCES_DIR}/${id}.json`;

export function idOfReferencePath(path: string): string | null {
  const m = /^bibliotheque\/references\/(BIB-\d{3,})\.json$/.exec(path);
  return m ? m[1]! : null;
}

export function parseReference(id: string, text: string): Reference {
  const b: unknown = JSON.parse(text);
  if (typeof b !== "object" || b === null || Array.isArray(b)) throw new Error("Le fichier ne contient pas un objet JSON.");
  const r = b as Record<string, unknown>;
  if (typeof r.titre !== "string" && typeof r.cle !== "string") throw new Error("Ni clé ni titre : ce n'est pas une référence.");
  const f = obj(r.fiche);
  return {
    id,
    cle: txt(r.cle),
    titre: txt(r.titre),
    auteurs: txt(r.auteurs),
    annee: num(r.annee),
    support: txt(r.support),
    doi: txt(r.doi),
    url: txt(r.url),
    priorite: txt(r.priorite),
    mois: num(r.mois),
    statut: txt(r.statut) || "À lire",
    dateLecture: txt(r.dateLecture),
    commentaire: txt(r.commentaire),
    fichierPdf: txt(r.fichierPdf),
    accesDocument: txt(r.accesDocument),
    verification: txt(r.verification),
    tfe: r.tfe === true,
    fiche: Object.fromEntries(FICHE_FIELDS.map(([k]) => [k, txt(f[k])])) as Record<FicheField, string>,
    axe: num(r.axe),
    contribution: txt(r.contribution),
    commentObtenir: txt(r.commentObtenir),
    voirAussi: txt(r.voirAussi),
    lienKdrive: txt(r.lienKdrive),
    typeRis: txt(r.typeRis),
    classement: txt(r.classement),
  };
}

export type ReferencePatch = Partial<Omit<Reference, "id" | "fiche">> & { fiche?: Partial<Record<FicheField, string>> };

/**
 * Applies changes to the text of a reference file, keeping every other field (and their order)
 * as they are. `text` null: a new reference.
 */
export function patchReference(id: string, text: string | null, patch: ReferencePatch): string {
  const raw: Record<string, unknown> = text ? { ...obj(JSON.parse(text)) } : { id };
  const { fiche, ...fields } = patch;
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) raw[k] = v;
  if (fiche) raw.fiche = { ...obj(raw.fiche), ...fiche };
  if (!("id" in raw)) return stableJson({ id, ...raw });
  return stableJson(raw);
}

/** max(existing) + 1, three digits at least: `BIB-181`. */
export function nextReferenceId(ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) {
    const m = ID.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `BIB-${String(max + 1).padStart(3, "0")}`;
}

/** A key for a new reference, as in the workbook: first author's name + year (« Olard2003 »). */
export function makeKey(auteurs: string, annee: number | null, taken: (key: string) => boolean): string {
  const first = auteurs.split(";")[0]?.split(",")[0]?.trim() ?? "";
  const base =
    first
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z]/g, "") || "Ref";
  let key = `${base}${annee ?? ""}`;
  for (let i = 0; taken(key); i++) key = `${base}${annee ?? ""}${"abcdefghijklmnopqrstuvwxyz"[i] ?? i}`;
  return key;
}

export function parseParameters(text: string | null): LibraryParameters {
  if (!text) return DEFAULT_PARAMETERS;
  let b: Record<string, unknown>;
  try {
    b = obj(JSON.parse(text));
  } catch {
    return DEFAULT_PARAMETERS;
  }
  const d = DEFAULT_PARAMETERS;
  const bar = obj(b.bareme);
  const numbers = (v: unknown, def: Record<string, number>) => Object.fromEntries(Object.entries({ ...def, ...obj(v) }).filter((e): e is [string, number] => typeof e[1] === "number"));
  return {
    debutPlan: isDay(txt(b.debutPlan)) ? txt(b.debutPlan) : d.debutPlan,
    nbMois: num(b.nbMois) ?? d.nbMois,
    delaiRelanceJours: num(b.delaiRelanceJours) ?? d.delaiRelanceJours,
    capaciteHeures: num(b.capaciteHeures) ?? d.capaciteHeures,
    bareme: {
      priorites: numbers(bar.priorites, d.bareme.priorites),
      parMoisDAvance: num(bar.parMoisDAvance) ?? d.bareme.parMoisDAvance,
      retard: num(bar.retard) ?? d.bareme.retard,
      tfe: num(bar.tfe) ?? d.bareme.tfe,
      verification: num(bar.verification) ?? d.bareme.verification,
      pdfLibre: num(bar.pdfLibre) ?? d.bareme.pdfLibre,
    },
    tempsHeures: numbers(b.tempsHeures, d.tempsHeures),
  };
}

// ---- Formulas of the old app (modules/bibliotheque/core/calculs.ts), unchanged ----------

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function split(date: string): [number, number, number] {
  const [a, m, j] = date.split("-").map(Number);
  return [a!, m!, j!];
}

/** Current month of the reading plan, from 1 to nbMois + 1 (plan finished). */
export function currentMonth(today: string, p: LibraryParameters): number {
  const [a, m] = split(today);
  const [a0, m0] = split(p.debutPlan);
  return Math.max(1, Math.min(p.nbMois + 1, (a - a0) * 12 + m - m0 + 1));
}

/** « octobre 2026 » for month `n` of the plan. */
export function monthLabel(n: number, p: LibraryParameters): string {
  const [a0, m0] = split(p.debutPlan);
  const d = new Date(Date.UTC(a0, m0 - 1 + n - 1, 1));
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « De Beer et al. (2012) », « Olard & Di Benedetto (2003) », « Tielking (1989) ». */
export function citation(r: Pick<Reference, "auteurs" | "annee" | "cle">): string {
  if (!r.cle) return "";
  const authors = r.auteurs.split(";").map((a) => a.trim());
  const name = (a: string) => (a.includes(",") ? a.slice(0, a.indexOf(",")) : a);
  const rest = authors.length === 1 ? "" : authors.length === 2 ? ` & ${name(authors[1]!)}` : " et al.";
  return `${name(authors[0] ?? "")}${rest} (${r.annee ?? ""})`;
}

/** How a reference is named in lists: its citation, or its title when it has no author yet. */
export const referenceLabel = (r: Pick<Reference, "auteurs" | "annee" | "cle" | "titre">): string => (r.auteurs.trim() ? citation(r) : "") || r.titre || r.cle;

export type State = "Lu" | "Écarté" | "EN RETARD" | "Ce mois-ci" | "Mois prochain" | "À venir" | "";

export function state(r: Reference, mc: number): State {
  if (!r.cle) return "";
  if (r.statut === "Lu") return "Lu";
  if (r.statut === "Écarté") return "Écarté";
  const m = r.mois ?? 0;
  if (m < mc) return "EN RETARD";
  if (m === mc) return "Ce mois-ci";
  if (m === mc + 1) return "Mois prochain";
  return "À venir";
}

const FREE_PDF = (r: Reference) => r.accesDocument === "PDF libre" || r.accesDocument === "PDF libre (dépôt)";
export const hasPdf = (r: Reference) => r.fichierPdf.trim() !== "";

/** Priority score: what to read now. */
export function score(r: Reference, p: LibraryParameters, mc: number): number {
  if (!r.cle || r.statut === "Lu" || r.statut === "Écarté") return 0;
  const b = p.bareme;
  const m = r.mois ?? 0;
  return (
    (b.priorites[r.priorite] ?? 0) +
    b.parMoisDAvance * (7 - m) +
    (m < mc ? b.retard : 0) +
    (r.tfe ? b.tfe : 0) +
    (r.verification !== "Vérifié" ? b.verification : 0) +
    (!hasPdf(r) && FREE_PDF(r) ? b.pdfLibre : 0)
  );
}

/** Estimated reading time (hours). */
export function readingHours(r: Reference, p: LibraryParameters): number {
  return r.cle ? (p.tempsHeures[r.priorite] ?? 0) : 0;
}

// ---- Reading list ------------------------------------------------------------------------

export interface RankedReference {
  ref: Reference;
  citation: string;
  state: State;
  score: number;
  hours: number;
}

export type ReferenceOrder = "priorite" | "annotees" | "notes" | "annee" | "auteur" | "classement";

/**
 * Another order for the list: the references annotated most recently, the most annotated, the
 * newest, by first author, or the best ranked (Q1, A*) first; ties keep the order given (the priority).
 */
export function sortRanked(list: readonly RankedReference[], by: ReferenceOrder, notes: ReadonlyMap<string, number>, lastNote: ReadonlyMap<string, string>): RankedReference[] {
  const key = (r: RankedReference): [number | string, number | string] => {
    switch (by) {
      case "annotees":
        return [lastNote.get(r.ref.id) ?? "", 0];
      case "notes":
        return [notes.get(r.ref.id) ?? 0, 0];
      case "annee":
        return [r.ref.annee ?? 0, 0];
      case "auteur":
        return [0, r.ref.auteurs.trim() ? r.citation.toLocaleLowerCase("fr") : "\uffff"];
      case "classement":
        return [-rankingOrder(r.ref.classement), 0];
      default:
        return [0, 0];
    }
  };
  if (by === "priorite") return [...list];
  return list
    .map((r, i) => ({ r, i, k: key(r) }))
    .sort((a, b) => {
      const [x, y] = [a.k[0], b.k[0]];
      // The first key goes from the most to the least (recent, annotated, new); the second, alphabetical.
      if (x !== y) return x < y ? 1 : -1;
      if (a.k[1] !== b.k[1]) return String(a.k[1]).localeCompare(String(b.k[1]), "fr");
      return a.i - b.i;
    })
    .map((x) => x.r);
}

/** All references with their computed columns, best score first, then the workbook order. */
export function rank(refs: readonly Reference[], p: LibraryParameters, today: string): RankedReference[] {
  const mc = currentMonth(today, p);
  return [...refs]
    .sort((a, b) => a.id.localeCompare(b.id, "fr", { numeric: true }))
    .map((ref, i) => ({ ref, citation: citation(ref) || ref.titre.slice(0, 40), state: state(ref, mc), score: score(ref, p, mc), hours: readingHours(ref, p), i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ i, ...r }) => r);
}

export type Shelf = "a-lire" | "en-cours" | "lu" | "toutes";

export function onShelf(r: Reference, shelf: Shelf): boolean {
  if (shelf === "toutes") return true;
  if (shelf === "en-cours") return r.statut === "En cours";
  if (shelf === "lu") return r.statut === "Lu";
  return r.statut !== "Lu" && r.statut !== "Écarté" && r.statut !== "En cours";
}

// ---- Photos of annotated pages -----------------------------------------------------------

export const photosDir = (id: string) => `${PHOTOS_DIR}/${id}`;

export function photoPath(id: string, now: Date, taken: (p: string) => boolean): string {
  const p2 = (n: number) => String(n).padStart(2, "0");
  const base = `${photosDir(id)}/${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`;
  if (!taken(`${base}.jpg`)) return `${base}.jpg`;
  for (let i = 2; ; i++) if (!taken(`${base}-${i}.jpg`)) return `${base}-${i}.jpg`;
}

// ---- State-of-the-art paragraphs ---------------------------------------------------------

export interface Paragraph {
  path: string;
  /** Reference it comes from (« BIB-020 »), or empty. */
  reference: string;
  theme: string;
  /** YYYY-MM-DD. */
  date: string;
  text: string;
}

/**
 * A paragraph file: a small header, then the text.
 * ```
 * ---
 * reference: BIB-020
 * theme: Comportement à basse température
 * date: 2026-11-28
 * ---
 * Le TSRST mesure… [@BIB-020]
 * ```
 */
export function parseParagraph(path: string, content: string): Paragraph {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(content);
  const head: Record<string, string> = {};
  if (m) {
    for (const line of m[1]!.split(/\r?\n/)) {
      const i = line.indexOf(":");
      if (i > 0) head[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return { path, reference: head.reference ?? "", theme: head.theme || "Sans thème", date: isDay(head.date ?? "") ? head.date! : "", text: (m ? m[2]! : content).trim() };
}

export function paragraphContent(p: Omit<Paragraph, "path">): string {
  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  return ["---", `reference: ${oneLine(p.reference)}`, `theme: ${oneLine(p.theme) || "Sans thème"}`, `date: ${p.date}`, "---", p.text.trim(), ""].join("\n");
}

export function paragraphPath(reference: string, now: Date, taken: (p: string) => boolean): string {
  const p2 = (n: number) => String(n).padStart(2, "0");
  const base = `${PARAGRAPHS_DIR}/${reference || "libre"}-${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`;
  if (!taken(`${base}.md`)) return `${base}.md`;
  for (let i = 2; ; i++) if (!taken(`${base}-${i}.md`)) return `${base}-${i}.md`;
}

/** Paragraphs grouped by theme (themes sorted), oldest first inside a theme. */
export function byTheme(paragraphs: readonly Paragraph[]): [string, Paragraph[]][] {
  const m = new Map<string, Paragraph[]>();
  for (const p of paragraphs) m.set(p.theme, [...(m.get(p.theme) ?? []), p]);
  return [...m].sort((a, b) => a[0].localeCompare(b[0], "fr")).map(([t, ps]) => [t, [...ps].sort((a, b) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path))]);
}

/**
 * A paragraph of the draft: `[@BIB-020]` and `[[BIB-020]]` → « Olard & Di Benedetto (2003) », its
 * reference cited at the end if not already; other links → their text.
 */
export function draftText(p: Pick<Paragraph, "text" | "reference">, refs: ReadonlyMap<string, Reference>, used: Set<string>): string {
  const cite = (id: string) => {
    const r = refs.get(id);
    if (!r) return `[@${id}]`;
    used.add(id);
    return citation(r) || r.titre;
  };
  // A link to a reference is a citation too: [[BIB-020]] (or [[BIB-020|text]], which keeps its text),
  // and so is a link to one of its passages, [[BIB-020/k3x9]].
  let text = p.text.replace(/\[@(BIB-\d{3,})\]/g, (_, id: string) => cite(id)).replace(/\[\[(BIB-\d{3,})(?:\/[^[\]|\n]+)?(?:\|([^[\]\n]+))?\]\]/g, (_, id: string, label?: string) => {
    const c = cite(id);
    return label ? label.trim() : c;
  });
  text = linksAsText(text);
  if (p.reference && refs.has(p.reference) && !p.text.includes(`[@${p.reference}]`)) text = `${text} (${cite(p.reference)})`;
  return text;
}

/** The references cited, in the order of the list at the end (authors). */
export function citedReferences(used: Iterable<string>, refs: ReadonlyMap<string, Reference>): Reference[] {
  return [...used]
    .map((id) => refs.get(id))
    .filter((r): r is Reference => !!r)
    .sort((a, b) => a.auteurs.localeCompare(b.auteurs, "fr"));
}

/**
 * A theme as a Markdown draft for the manuscript: citations `[@BIB-020]` become « Olard &
 * Di Benedetto (2003) », and the references used are listed at the end.
 */
export function themeDraft(theme: string, paragraphs: readonly Paragraph[], refs: ReadonlyMap<string, Reference>): string {
  const used = new Set<string>();
  const body = paragraphs.map((p) => draftText(p, refs, used));
  const biblio = citedReferences(used, refs).map((r) => `- ${r.auteurs || "?"} (${r.annee ?? "s.d."}). ${r.titre}.${r.support ? ` *${r.support}*.` : ""}${r.doi ? ` https://doi.org/${r.doi}` : ""}`);
  return [`## ${theme}`, "", ...body.flatMap((t) => [t, ""]), ...(biblio.length ? ["### Références", "", ...biblio, ""] : [])].join("\n");
}

/** The full bibliographic line of a reference (as in the drafts' list of references). */
export function bibliographyLine(r: Pick<Reference, "auteurs" | "annee" | "titre" | "support" | "doi" | "url">): string {
  return `${r.auteurs || "?"} (${r.annee ?? "s.d."}). ${r.titre}.${r.support ? ` ${r.support}.` : ""}${r.doi ? ` https://doi.org/${r.doi}` : r.url ? ` ${r.url}` : ""}`;
}

/** A month of the reading plan (old workbook, « Objectifs » of the parameters). */
export interface MonthObjective {
  titre: string;
  /** What should be understood (and explainable) at the end of the month. */
  finDeMois: string;
  /** Documents to ask for now. */
  aDemander: string;
}

/** The objectives of the plan, by month number. */
export function readObjectives(text: string | null): Map<number, MonthObjective> {
  const out = new Map<number, MonthObjective>();
  let b: unknown;
  try {
    b = text ? JSON.parse(text) : null;
  } catch {
    return out;
  }
  const o = obj(obj(b).objectifs);
  for (const [k, v] of Object.entries(o)) {
    const n = Number(k);
    const x = obj(v);
    if (Number.isInteger(n) && typeof x.titre === "string" && x.titre.trim()) out.set(n, { titre: x.titre, finDeMois: txt(x.finDeMois), aDemander: txt(x.aDemander) });
  }
  return out;
}

/** The thesis axes (« 3 » → « Viscoélasticité des enrobés »). */
export function readAxisNames(text: string | null): Map<number, string> {
  const out = new Map<number, string>();
  try {
    const axes = obj(text ? JSON.parse(text) : null).axes;
    if (Array.isArray(axes)) for (const a of axes.map(obj)) if (typeof a.numero === "number" && typeof a.intitule === "string") out.set(a.numero, a.intitule);
  } catch {
    // unreadable parameters: no names
  }
  return out;
}

/** The axis number of a reference file (kept by the Carnet, not in its Reference type). */
export function axisOf(text: string | null): number | null {
  try {
    const a = obj(text ? JSON.parse(text) : null).axe;
    return typeof a === "number" && Number.isFinite(a) ? a : null;
  } catch {
    return null;
  }
}

/** « Voir aussi » as links: each citation of the list, with the library reference it names when found. */
export function seeAlso(text: string, refs: readonly Reference[]): { label: string; ref: Reference | null }[] {
  const key = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\bet al\.?/g, "et al")
      .replace(/[^a-z0-9&]+/g, " ")
      .trim();
  const byCitation = new Map<string, Reference>();
  for (const r of refs) {
    const c = citation(r);
    if (c && !byCitation.has(key(c))) byCitation.set(key(c), r);
  }
  return text
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((label) => ({ label, ref: byCitation.get(key(label)) ?? null }));
}

/**
 * A kDrive link pasted on a reference: null when empty; otherwise whether it can be used, and
 * whether it is a public share link (readable by anyone who has it: to avoid for unpublished
 * documents) or a private link (opens after logging in to kDrive).
 */
export function kdriveLink(text: string): { ok: boolean; publicShare: boolean; message: string } | null {
  const t = text.trim();
  if (!t) return null;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return { ok: false, publicShare: false, message: "Ce n'est pas une adresse : copie le lien depuis kDrive." };
  }
  if (u.protocol !== "https:" || !/(^|\.)infomaniak\.com$/.test(u.hostname)) return { ok: false, publicShare: false, message: "Ce lien ne vient pas de kDrive (adresse en …infomaniak.com attendue)." };
  const publicShare = /\/share\//.test(u.pathname) || /^kshare\./.test(u.hostname);
  return {
    ok: true,
    publicShare,
    message: publicShare
      ? "Lien de partage public : toute personne qui l'a peut lire le PDF. Préfère le lien privé (adresse du fichier ouvert dans kDrive)."
      : "Lien privé : il s'ouvre une fois connecté à kDrive.",
  };
}
