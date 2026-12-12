/**
 * The bibliography of a manuscript: the references of the library it cites.
 *
 *   manuscrits/<projet>/bibliographie.json         the works cited in the Word file, as Zotero
 *                                                  (Mendeley, EndNote) wrote them, in the order
 *                                                  of their first citation; written by each reading
 *   manuscrits/<projet>/bibliographie-main.json    marked by hand: references added (cited
 *                                                  without Zotero), references taken out
 *
 * The works are matched against the library when shown, not when read: a reference added to the
 * library (or its DOI corrected) is found at once, on the phone too, without reading the Word
 * file again. Matching: same DOI; else same title (letters and digits) and close year; else same
 * citation key; else one title starting the other (subtitle left out) with the same first author.
 */
import { newReferenceFiles, type ImportedReference } from "./biblio/zotero";
import type { CitationTool, CitedWork, DocCitations } from "./citations";
import { titleWords } from "./titles";
import { citation, type Reference } from "./library";
import { MANUSCRIPTS_DIR, manuscripts } from "./manuscripts";
import { memo } from "./memo";
import { stableJson } from "./store/files";
import { normalize } from "./text";
import { library, type Reader } from "./views";

export const biblioPath = (projet: string) => `${MANUSCRIPTS_DIR}/${projet}/bibliographie.json`;
export const manualPath = (projet: string) => `${MANUSCRIPTS_DIR}/${projet}/bibliographie-main.json`;

// ---- The works read in the Word file ------------------------------------------------------------

export interface AutoBibliography {
  /** Name of the Word file read. */
  fichier: string;
  /** When the citations last changed (ISO with offset), and on which device. */
  date: string;
  poste: string;
  outil: CitationTool;
  /** Citation fields read, and those that could not be. */
  champs: number;
  illisibles: number;
  /** Works added to the Zotero bibliography without a citation (not readable: only an address). */
  horsTexte: number;
  oeuvres: CitedWork[];
}

const WORK_FIELDS = ["cle", "titre", "auteurs", "annee", "typeRis", "support", "volume", "numero", "pages", "editeur", "doi", "url", "n", "uri"] as const;
const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const nat = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export function parseAutoBibliography(text: string | null): AutoBibliography | null {
  if (!text) return null;
  let b: Record<string, unknown>;
  try {
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    b = raw as Record<string, unknown>;
  } catch {
    return null;
  }
  const works = Array.isArray(b.oeuvres) ? b.oeuvres : [];
  return {
    fichier: str(b.fichier),
    date: str(b.date),
    poste: str(b.poste),
    outil: (["zotero", "mendeley", "endnote"] as const).find((t) => t === b.outil) ?? "",
    champs: nat(b.champs),
    illisibles: nat(b.illisibles),
    horsTexte: nat(b.horsTexte),
    oeuvres: works.flatMap((x): CitedWork[] => {
      if (typeof x !== "object" || x === null) return [];
      const o = x as Record<string, unknown>;
      const w: CitedWork = {
        cle: str(o.cle),
        titre: str(o.titre),
        auteurs: str(o.auteurs),
        annee: typeof o.annee === "number" && Number.isFinite(o.annee) ? o.annee : null,
        typeRis: str(o.typeRis),
        support: str(o.support),
        volume: str(o.volume),
        numero: str(o.numero),
        pages: str(o.pages),
        editeur: str(o.editeur),
        doi: str(o.doi),
        url: str(o.url),
        n: Math.max(1, nat(o.n)),
        uri: str(o.uri),
      };
      return w.titre || w.doi || w.uri ? [w] : [];
    }),
  };
}

const workRecord = (w: CitedWork) => Object.fromEntries(WORK_FIELDS.map((k) => [k, w[k]]).filter(([, v]) => v !== "" && v !== null));

/**
 * The file after a reading of the Word file, or null when nothing changed (the date of the
 * reading is not enough to write it again: one commit less each time the page is opened).
 */
export function autoBibliographyAfterReading(previous: string | null, c: DocCitations, fichier: string, date: string, poste: string): string | null {
  const body = { fichier, outil: c.tool, champs: c.fields, illisibles: c.unreadable, horsTexte: c.uncited, oeuvres: c.works.map(workRecord) };
  const before = parseAutoBibliography(previous);
  if (before) {
    const same = stableJson({ fichier: before.fichier, outil: before.outil, champs: before.champs, illisibles: before.illisibles, horsTexte: before.horsTexte, oeuvres: before.oeuvres.map(workRecord) });
    if (same === stableJson(body)) return null;
  } else if (!c.fields && previous === null) return null;
  return stableJson({ date, poste, ...body });
}

// ---- Marked by hand ------------------------------------------------------------------------------

export interface ManualMarks {
  /** References cited without Zotero (added by hand). */
  ajoutees: string[];
  /** References found in the Word file but taken out by hand. */
  retirees: string[];
}

const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^BIB-\d{3,}$/.test(x)))] : []);

export function parseManual(text: string | null): ManualMarks {
  try {
    const b = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    return { ajoutees: ids(b?.ajoutees), retirees: ids(b?.retirees) };
  } catch {
    return { ajoutees: [], retirees: [] };
  }
}

const byId = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true });
export const manualJson = (m: ManualMarks) => stableJson({ ajoutees: [...new Set(m.ajoutees)].sort(byId), retirees: [...new Set(m.retirees)].sort(byId) });

/** Marks a reference as cited in the manuscript, or not: `auto`, it is found in the Word file. */
export function setCited(m: ManualMarks, id: string, cited: boolean, auto: boolean): ManualMarks {
  const ajoutees = m.ajoutees.filter((x) => x !== id);
  const retirees = m.retirees.filter((x) => x !== id);
  if (auto && !cited) retirees.push(id);
  if (!auto && cited) ajoutees.push(id);
  return { ajoutees, retirees };
}

// ---- Matching against the library --------------------------------------------------------------

type LibraryRef = Pick<Reference, "id" | "doi" | "titre" | "auteurs" | "annee" | "cle">;

export const doiOf = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "")
    .replace(/^doi:\s*/, "");
const firstAuthor = (auteurs: string) => normalize(auteurs.split(";")[0]?.split(",")[0] ?? "").replace(/[^a-z]+/g, "");
const closeYears = (a: number | null, b: number | null) => a === null || b === null || Math.abs(a - b) <= 1;

export interface LibraryIndex {
  refs: readonly LibraryRef[];
  byDoi: Map<string, LibraryRef>;
  byTitle: Map<string, LibraryRef[]>;
  byKey: Map<string, LibraryRef[]>;
  titles: { t: string; r: LibraryRef }[];
}

export function libraryIndex(refs: readonly LibraryRef[]): LibraryIndex {
  const ix: LibraryIndex = { refs, byDoi: new Map(), byTitle: new Map(), byKey: new Map(), titles: [] };
  const push = <K>(m: Map<K, LibraryRef[]>, k: K, r: LibraryRef) => m.set(k, [...(m.get(k) ?? []), r]);
  for (const r of [...refs].sort((a, b) => byId(a.id, b.id))) {
    const d = doiOf(r.doi);
    if (d && !ix.byDoi.has(d)) ix.byDoi.set(d, r);
    const t = titleWords(r.titre);
    if (t) {
      push(ix.byTitle, t, r);
      ix.titles.push({ t, r });
    }
    if (r.cle.trim()) push(ix.byKey, r.cle.trim().toLowerCase(), r);
  }
  return ix;
}

export type MatchReason = "doi" | "titre" | "cle" | "debut-du-titre";

/** The library reference a cited work is, or null. */
export function matchWork(w: Pick<ImportedReference, "doi" | "url" | "titre" | "auteurs" | "annee" | "cle">, ix: LibraryIndex): { id: string; reason: MatchReason } | null {
  const d = doiOf(w.doi || (/doi\.org\//i.test(w.url) ? w.url : ""));
  const hit = d ? ix.byDoi.get(d) : undefined;
  if (hit) return { id: hit.id, reason: "doi" };
  const t = titleWords(w.titre);
  const author = firstAuthor(w.auteurs);
  const sameAuthor = (r: LibraryRef) => !author || !firstAuthor(r.auteurs) || firstAuthor(r.auteurs) === author;
  if (t) {
    // A short title (« Discussion », « Preface ») is only trusted with its author and year.
    const short = t.length < 12;
    const cands = (ix.byTitle.get(t) ?? []).filter((r) => closeYears(r.annee, w.annee) && (!short || (w.annee !== null && r.annee === w.annee && !!author && sameAuthor(r))));
    const best = cands.find((r) => r.annee === w.annee) ?? cands[0];
    if (best) return { id: best.id, reason: "titre" };
  }
  if (w.cle.trim()) {
    const r = (ix.byKey.get(w.cle.trim().toLowerCase()) ?? []).find((x) => closeYears(x.annee, w.annee));
    if (r) return { id: r.id, reason: "cle" };
  }
  if (t.length >= 25) {
    for (const { t: lt, r } of ix.titles) {
      const [shorter, longer] = lt.length < t.length ? [lt, t] : [t, lt];
      if (shorter.length >= 25 && longer.startsWith(`${shorter} `) && closeYears(r.annee, w.annee) && w.annee !== null && r.annee !== null && sameAuthor(r) && author)
        return { id: r.id, reason: "debut-du-titre" };
    }
  }
  return null;
}

// ---- The bibliography of a manuscript ----------------------------------------------------------

export interface CitedReference {
  id: string;
  /** Times cited in the Word file (0: added by hand). */
  n: number;
  /** Found in the Word file (else: added by hand). */
  auto: boolean;
  /** Place in the order of first citation (1, 2…); added by hand: after them. */
  rang: number;
}

export interface Bibliography {
  /** The references cited: from the Word file in the order of first citation, then those added by hand. */
  refs: CitedReference[];
  /** Works cited in the Word file that are not in the library. */
  missing: CitedWork[];
  /** References of the Word file taken out by hand. */
  removed: string[];
  auto: AutoBibliography | null;
  manual: ManualMarks;
}

export function resolveBibliography(auto: AutoBibliography | null, manual: ManualMarks, ix: LibraryIndex): Bibliography {
  const known = new Set(ix.refs.map((r) => r.id));
  const found = new Map<string, CitedReference>();
  const missing: CitedWork[] = [];
  for (const w of auto?.oeuvres ?? []) {
    const m = matchWork(w, ix);
    if (!m) {
      missing.push(w);
      continue;
    }
    const x = found.get(m.id);
    if (x) x.n += w.n;
    else found.set(m.id, { id: m.id, n: w.n, auto: true, rang: found.size + 1 });
  }
  const removed = manual.retirees.filter((id) => found.has(id));
  const refs = [...found.values()].filter((r) => !removed.includes(r.id));
  let rang = found.size;
  for (const id of [...manual.ajoutees].sort(byId)) if (known.has(id) && !found.has(id)) refs.push({ id, n: 0, auto: false, rang: ++rang });
  return { refs, missing, removed, auto, manual };
}

export interface ManuscriptBibliography {
  projet: string;
  titre: string;
  type: string;
  biblio: Bibliography;
}

/** The bibliography of every manuscript, against the library as it is now. */
export function bibliographies(ws: Reader): ManuscriptBibliography[] {
  return memo(ws, "manuscriptBibliographies", () => {
    const ix = libraryIndex(library(ws).refs);
    return manuscripts(ws).docs.map(({ projet, m }) => ({
      projet,
      titre: m.titre,
      type: m.type,
      biblio: resolveBibliography(parseAutoBibliography(ws.read(biblioPath(projet))), parseManual(ws.read(manualPath(projet))), ix),
    }));
  });
}

export const bibliographyOf = (ws: Reader, projet: string) => bibliographies(ws).find((b) => b.projet === projet) ?? null;

/** For each reference, the manuscripts that cite it (thesis first, then by title). */
export function citedIn(ws: Reader): Map<string, { projet: string; titre: string; auto: boolean }[]> {
  return memo(ws, "citedInManuscripts", () => {
    const out = new Map<string, { projet: string; titre: string; auto: boolean }[]>();
    for (const b of bibliographies(ws)) for (const r of b.biblio.refs) out.set(r.id, [...(out.get(r.id) ?? []), { projet: b.projet, titre: b.titre, auto: r.auto }]);
    return out;
  });
}

/** Whether a reference is found in the Word file of a manuscript (cited by Zotero), taken out or not. */
export function inWordFile(b: Bibliography, id: string): boolean {
  return b.refs.some((r) => r.id === id && r.auto) || b.removed.includes(id);
}

// ---- Adding the missing works to the library ---------------------------------------------------

/**
 * Files of the references for works cited but not in the library: what the citation says
 * (authors, year, title, journal, DOI…), « Lu » (it is cited), and where it was found.
 */
export function missingReferenceFiles(works: readonly CitedWork[], refs: readonly { id: string; cle: string }[], manuscriptTitle: string, tool: CitationTool): { path: string; content: string; id: string }[] {
  return newReferenceFiles(works, refs, "Important").map((f) => {
    const raw = JSON.parse(f.content) as Record<string, unknown>;
    raw.statut = "Lu";
    raw.commentaire = `Ajoutée depuis la bibliographie de « ${manuscriptTitle} ».`;
    if (tool !== "zotero") delete raw.dansZotero;
    return { ...f, content: stableJson(raw) };
  });
}

/** « Bernard & Moreau (2017) » for a cited work (as the library names its references). */
export function workLabel(w: Pick<ImportedReference, "auteurs" | "annee" | "titre">): string {
  if (!w.auteurs.trim()) return w.titre || "Sans titre";
  return citation({ auteurs: w.auteurs, annee: w.annee, cle: "x" }).replace(/ \(\)$/, " (s.d.)");
}
