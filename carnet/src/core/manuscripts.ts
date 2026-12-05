/**
 * Manuscripts in the Carnet: the plans of the old app (`manuscrits/<projet>/manuscrit.json`),
 * the Word files read on the PC (statistics, merge: ported core in `word/`), and two small
 * files that make them visible everywhere, phone included:
 *
 *   manuscrits/<projet>/etat.json                          last analysis of the Word files
 *   manuscrits/<projet>/versions/<partie>/<nom>.json       a saved version (as in the old app)
 *
 * The Word files themselves, and the copies of saved versions, stay in the synchronised folder
 * (OneDrive, kDrive): never in the repository.
 */
import { chapters, goalOf, type DocStats } from "./manuscriptFile";
import { memo } from "./memo";
import { stableJson } from "./store/files";
import { lireManuscrit, type Manuscrit } from "./word/plan";
import type { Inventaire } from "./word/inventaire";
import { lireVersion, type Version } from "./word/versions";

export const MANUSCRIPTS_DIR = "manuscrits";
export const planPath = (projet: string) => `${MANUSCRIPTS_DIR}/${projet}/manuscrit.json`;
export const statePath = (projet: string) => `${MANUSCRIPTS_DIR}/${projet}/etat.json`;
export const versionsDir = (projet: string, partie: string) => `${MANUSCRIPTS_DIR}/${projet}/versions/${partie}`;

interface Lister {
  read(path: string): string | null;
  list(prefix: string): { path: string; content: string }[];
}

export interface ManuscriptDoc {
  projet: string;
  m: Manuscrit;
}

export function manuscripts(ws: Lister): { docs: ManuscriptDoc[]; problems: { path: string; message: string }[] } {
  return memo(ws, "manuscripts", () => {
    const docs: ManuscriptDoc[] = [];
    const problems: { path: string; message: string }[] = [];
    for (const r of ws.list(MANUSCRIPTS_DIR)) {
      const m = /^manuscrits\/([^/]+)\/manuscrit\.json$/.exec(r.path);
      if (!m) continue;
      try {
        docs.push({ projet: m[1]!, m: lireManuscrit(JSON.parse(r.content)) });
      } catch (e) {
        problems.push({ path: r.path, message: e instanceof SyntaxError ? `JSON invalide : ${e.message}` : String(e) });
      }
    }
    const order = (d: ManuscriptDoc) => (d.m.type === "these" ? 0 : 1);
    return { docs: docs.sort((a, b) => order(a) - order(b) || a.m.titre.localeCompare(b.m.titre, "fr")), problems };
  });
}

// ---- Sources: « racine:chemin » ----------------------------------------------------------

export interface Source {
  root: string;
  path: string;
}

/** « espace:manuscrits/these/parties/01.docx » → { root: "espace", path: "manuscrits/…" }. */
export function parseSource(source: string): Source | null {
  const i = source.indexOf(":");
  if (i <= 0) return null;
  const root = source.slice(0, i);
  const path = source
    .slice(i + 1)
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(root) || !path || path.split("/").some((p) => p === ".." || p === "")) return null;
  return { root, path };
}

export const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** Roots used by the parts of all documents (« espace », « onedrive », « manuscrits »…). */
export function usedRoots(docs: readonly ManuscriptDoc[]): string[] {
  const s = new Set<string>();
  for (const d of docs) {
    for (const p of d.m.fichier ? [] : d.m.parties) {
      const src = parseSource(p.source);
      if (src) s.add(src.root);
    }
    const f = d.m.fichier ? parseSource(d.m.fichier) : null;
    if (f) s.add(f.root);
  }
  return [...s].sort();
}

// ---- Analysis summary (visible on the phone) ---------------------------------------------

export interface PartStats {
  titre: string;
  mots: number;
  aRediger: number;
  consignes: number;
  commentaires: number;
  modifications: number;
  figures: number;
  tableaux: number;
  citations: number;
  /** Fingerprint of the file (versions.ts). */
  empreinte: string;
  /** Last modification written by Word (core.xml). */
  modifie: string;
  plan: { niveau: number; numero: string; texte: string }[];
}

export interface AnalysisState {
  date: string;
  poste: string;
  parties: Record<string, PartStats>;
  /** Parts that could not be read, with why. */
  erreurs: Record<string, string>;
  /** A manuscript in one Word file (manuscriptFile.ts): its last reading. */
  document?: DocStats;
}

export function statsOf(inv: Inventaire, empreinte: string): PartStats {
  return {
    titre: inv.titre,
    mots: inv.mots,
    aRediger: inv.aRediger,
    consignes: inv.consignes,
    commentaires: inv.commentaires.filter((c) => !c.resolu).length,
    modifications: inv.modifications.length,
    figures: inv.figures,
    tableaux: inv.tableaux,
    citations: inv.citations,
    empreinte,
    modifie: inv.modifie,
    plan: inv.plan.map((t) => ({ niveau: t.niveau, numero: t.numero, texte: t.texte })),
  };
}

export function parseState(text: string | null): AnalysisState | null {
  if (!text) return null;
  try {
    const b = JSON.parse(text) as Partial<AnalysisState>;
    const doc = b.document && typeof b.document === "object" && Array.isArray(b.document.sections) ? { document: b.document } : {};
    return { date: String(b.date ?? ""), poste: String(b.poste ?? ""), parties: b.parties ?? {}, erreurs: b.erreurs ?? {}, ...doc };
  } catch {
    return null;
  }
}

export const stateJson = (s: AnalysisState) => stableJson(s);

export interface Totals {
  mots: number;
  objectif: number;
  aRediger: number;
  commentaires: number;
  modifications: number;
}

export function totals(m: Manuscrit, s: AnalysisState | null): Totals {
  const t: Totals = { mots: 0, objectif: 0, aRediger: 0, commentaires: 0, modifications: 0 };
  if (m.fichier) {
    const d = s?.document;
    t.objectif = goalOf(m.objectifs, d ? chapters(d) : null);
    if (d) Object.assign(t, { mots: d.mots, aRediger: d.aRediger, commentaires: d.commentaires, modifications: d.modifications });
    return t;
  }
  for (const p of m.parties) {
    t.objectif += p.objectifMots ?? 0;
    const x = s?.parties[p.id];
    if (!x) continue;
    t.mots += x.mots;
    t.aRediger += x.aRediger;
    t.commentaires += x.commentaires;
    t.modifications += x.modifications;
  }
  return t;
}

// ---- Versions ----------------------------------------------------------------------------

/** Versions of a part (records in the repository), most recent first. */
export function partVersions(ws: Lister, projet: string, partie: string): Version[] {
  const dir = versionsDir(projet, partie);
  return ws
    .list(dir)
    .filter((r) => r.path.endsWith(".json") && r.path.slice(dir.length + 1).indexOf("/") < 0)
    .map((r) => {
      let brut: unknown = {};
      try {
        brut = JSON.parse(r.content);
      } catch {
        // unreadable record: shown with its name only
      }
      return lireVersion(brut, `${fileName(r.path).slice(0, -5)}.docx`);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.fichier.localeCompare(a.fichier));
}

/** ISO date with the local offset (« 2026-11-28T14:30:05+01:00 »), as the old app writes it. */
export function isoWithOffset(d: Date): string {
  const p = (n: number) => String(Math.abs(n)).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off >= 0 ? "+" : "-"}${p(Math.floor(Math.abs(off) / 60))}:${p(Math.abs(off) % 60)}`;
}

export function versionRecord(v: Omit<Version, "fichier">): string {
  return stableJson({ date: v.date, poste: v.poste, note: v.note, taille: v.taille, empreinte: v.empreinte });
}

// ---- Writing progress ----------------------------------------------------------------------

/** Word count at each analysis, one point per day (the last one), to draw the progress. */
export interface ProgressPoint {
  date: string;
  mots: number;
  objectif: number;
  /** Words per chapter (key of its heading), for a manuscript in one Word file. */
  chapitres?: Record<string, number>;
}

export const progressPath = (projet: string) => `${MANUSCRIPTS_DIR}/${projet}/progression.json`;

export function parseProgress(text: string | null): ProgressPoint[] {
  if (!text) return [];
  try {
    const b = JSON.parse(text) as { points?: unknown };
    if (!Array.isArray(b.points)) return [];
    return b.points
      .filter((p): p is ProgressPoint => typeof p === "object" && p !== null && typeof (p as ProgressPoint).date === "string" && typeof (p as ProgressPoint).mots === "number")
      .map((p) => ({
        date: p.date.slice(0, 10),
        mots: p.mots,
        objectif: typeof p.objectif === "number" ? p.objectif : 0,
        ...(p.chapitres && typeof p.chapitres === "object" ? { chapitres: p.chapitres } : {}),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  }
}

export function addProgress(text: string | null, point: ProgressPoint): string {
  const points = parseProgress(text).filter((p) => p.date !== point.date.slice(0, 10));
  points.push({ ...point, date: point.date.slice(0, 10) });
  points.sort((a, b) => a.date.localeCompare(b.date));
  return stableJson({ points });
}

/** Working days (Monday to Friday) from `from` (included) to `to` (included). */
export function workingDays(from: string, to: string): number {
  if (to < from) return 0;
  let n = 0;
  for (let d = new Date(`${from}T12:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

/**
 * The pace to reach the goal by the end of the writing phase of the planning (the latest end
 * of an active « Rédaction » period still to come): words per working day, or null.
 */
export function writingPace(
  t: Pick<Totals, "mots" | "objectif">,
  items: readonly { categorie: string; fin: string; actif: boolean }[],
  today: string,
): { end: string; perDay: number; days: number; left: number } | null {
  if (!t.objectif || t.mots >= t.objectif) return null;
  const end = items
    .filter((i) => i.actif && i.categorie === "redaction" && i.fin >= today)
    .map((i) => i.fin)
    .sort()
    .at(-1);
  if (!end) return null;
  const days = workingDays(today, end);
  const left = t.objectif - t.mots;
  return { end, days, left, perDay: days ? Math.ceil(left / days) : left };
}
