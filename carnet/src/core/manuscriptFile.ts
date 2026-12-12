/**
 * A manuscript written in one Word file (the thesis, an article): its folder is chosen once per PC,
 * the Carnet reads the file and never writes it. The plan is read in the headings (Titre 1, 2, 3):
 * each section gets its own counts, and chapters add up their sections.
 *
 * Kept in the repository (so the phone sees it): `etat.json` → `document` (the counts below) and
 * the word count of each chapter in `progression.json`. The Word file stays in its folder.
 */
import { lireCommentaires, lireDocument, lireNumerotation, lireProprietes, lireStyles, niveauTitre, numeroter, ouvrirDocx } from "./word/ooxml";
import { citationsOfPackage, type DocCitations } from "./citations";
import { LECTURE_PAR_DEFAUT, type ReglagesLecture } from "./word/reglages";
import { empreinte } from "./word/versions";

/** The root of a manuscript's folder (one per manuscript, chosen once per PC). */
export const manuscriptRoot = (projet: string) => `manuscrit-${projet}`;

/** Counts of the text under a heading, up to the next heading (any level). */
export interface Counts {
  mots: number;
  aRediger: number;
  commentaires: number;
  modifications: number;
  figures: number;
  tableaux: number;
  citations: number;
}

export interface SectionStats extends Counts {
  /** 1 to 9; 0 for the text before the first heading (title page, abstract…). */
  niveau: number;
  numero: string;
  texte: string;
  /** Stable key of the heading (numbers and accents removed), for goals and progress. */
  cle: string;
}

export interface DocStats extends Counts {
  /** Name of the Word file. */
  fichier: string;
  titre: string;
  empreinte: string;
  taille: number;
  /** File date seen by the browser (ms), to skip reading an unchanged file. */
  dateFichier: number;
  /** Last modification written by Word (core.xml). */
  modifie: string;
  sections: SectionStats[];
}

const ZERO: Counts = { mots: 0, aRediger: 0, commentaires: 0, modifications: 0, figures: 0, tableaux: 0, citations: 0 };
const KEYS = Object.keys(ZERO) as (keyof Counts)[];
const add = (a: Counts, b: Counts): Counts => Object.fromEntries(KEYS.map((k) => [k, a[k] + b[k]])) as unknown as Counts;
export const countsOf = (x: Counts): Counts => Object.fromEntries(KEYS.map((k) => [k, x[k]])) as unknown as Counts;

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** « Chapitre 2 – Matériaux et méthodes » and « 2. Matériaux et méthodes » → « materiaux et methodes ». */
export function sectionKey(texte: string): string {
  const k = plain(texte)
    .replace(/^\s*(chapitre|chapter|partie|part|annexe|appendix|section)\s+([0-9]+|[ivxlc]+|[a-z])\b\s*[-–—:.]?\s*/, "")
    .replace(/^\s*([0-9]+|[a-z])([.][0-9]+)*[.)]?\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return (
    k ||
    plain(texte)
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
  );
}

/** Reads the Word file: counts per section, in the order of the document. */
export function analyseDocument(bytes: Uint8Array, name: string, dateFichier: number, lecture: ReglagesLecture = LECTURE_PAR_DEFAUT): DocStats {
  return readManuscript(bytes, name, dateFichier, lecture).stats;
}

/** Reads the Word file once: its counts, and the works its citations (Zotero, Mendeley, EndNote) cite. */
export function readManuscript(bytes: Uint8Array, name: string, dateFichier: number, lecture: ReglagesLecture = LECTURE_PAR_DEFAUT): { stats: DocStats; citations: DocCitations } {
  const paquet = ouvrirDocx(bytes);
  const styles = lireStyles(paquet.fichiers["word/styles.xml"]);
  const xml = paquet.fichiers["word/document.xml"];
  if (!xml) throw new Error("Ce fichier n'est pas un document Word (.docx).");
  const doc = lireDocument(xml, styles);
  const numeros = numeroter(doc.paragraphes, styles, lireNumerotation(paquet.fichiers["word/numbering.xml"]));
  const consignes = new Set(lecture.consignes);
  const mini = new Set(lecture.miniSommaires);
  const debut = plain(lecture.debutARediger);

  const sections: SectionStats[] = [{ niveau: 0, numero: "", texte: "", cle: "", ...ZERO }];
  const at: number[] = []; // paragraph → section index
  let inTable = false;
  for (const [i, p] of doc.paragraphes.entries()) {
    const niveau = niveauTitre(p.style, styles);
    if (niveau > 0 && p.texte.trim()) sections.push({ niveau, numero: numeros[i] ?? "", texte: p.texte.trim(), cle: sectionKey(p.texte.trim()), ...ZERO });
    const s = sections[sections.length - 1]!;
    at[i] = sections.length - 1;
    if (consignes.has(p.style)) {
      if (plain(p.texte.trim()).startsWith(debut)) s.aRediger++;
    } else if (!mini.has(p.style)) s.mots += p.texte.split(/\s+/).filter(Boolean).length;
    if (p.dessin) s.figures++;
    if (p.tableau && !inTable) s.tableaux++;
    inTable = p.tableau;
    for (const c of p.champs) if (/^\s*(?:ADDIN\s+)?(?:ZOTERO_ITEM|CSL_CITATION|EN\.CITE)\b/.test(c)) s.citations++;
  }
  for (const c of lireCommentaires(paquet, doc, styles)) if (!c.resolu) sections[c.paragraphe >= 0 ? (at[c.paragraphe] ?? 0) : 0]!.commentaires++;
  for (const m of doc.modifications) sections[at[m.paragraphe] ?? 0]!.modifications++;

  const head = sections[0]!;
  const kept = KEYS.some((k) => head[k] > 0) ? sections : sections.slice(1);
  const total = kept.reduce<Counts>((a, s) => add(a, s), ZERO);
  const stats: DocStats = {
    fichier: name,
    titre: sections.find((s) => s.niveau === 1)?.texte ?? lireProprietes(paquet).titre,
    empreinte: empreinte(bytes),
    taille: bytes.length,
    dateFichier,
    modifie: lireProprietes(paquet).modifie,
    ...total,
    sections: kept,
  };
  let citations: DocCitations;
  try {
    citations = citationsOfPackage(paquet, styles, doc);
  } catch {
    // The counts stay useful even if the notes cannot be read.
    citations = { works: [], fields: 0, unreadable: 0, uncited: 0, bibliography: false, tool: "" };
  }
  return { stats, citations };
}

/** Same file as the one already read (date and size): no need to read it again. */
export const unchanged = (d: DocStats | null | undefined, file: { size: number; lastModified: number }) => !!d && d.taille === file.size && d.dateFichier === file.lastModified;

// ---- The plan: chapters made of sections ---------------------------------------------------

export interface PlanSection extends Counts {
  niveau: number;
  numero: string;
  texte: string;
  cle: string;
  /** Headings below it (level + 1 and deeper), each with its own counts. */
  sous: SectionStats[];
}

export interface Chapter extends PlanSection {
  sections: PlanSection[];
}

/**
 * Groups the sections under the top headings (Titre 1, or the highest level used), sections
 * under the next level; deeper headings stay listed under their section. Text before the first
 * heading is a chapter of its own (« Début du document »).
 */
export function chapters(d: Pick<DocStats, "sections">): Chapter[] {
  const levels = d.sections.map((s) => s.niveau).filter((n) => n > 0);
  const top = levels.length ? Math.min(...levels) : 1;
  const out: Chapter[] = [];
  for (const s of d.sections) {
    const own = countsOf(s);
    if (s.niveau === 0 || s.niveau === top || !out.length) {
      out.push({ ...own, niveau: s.niveau, numero: s.numero, texte: s.niveau === 0 ? "Début du document" : s.texte, cle: s.cle, sous: [], sections: [] });
      continue;
    }
    const ch = out[out.length - 1]!;
    Object.assign(ch, add(ch, own));
    if (s.niveau === top + 1 || !ch.sections.length) ch.sections.push({ ...own, niveau: s.niveau, numero: s.numero, texte: s.texte, cle: s.cle, sous: [] });
    else {
      const sec = ch.sections[ch.sections.length - 1]!;
      Object.assign(sec, add(sec, own));
      sec.sous.push(s);
    }
  }
  return out;
}

/** Word count per chapter key, for the progress file. */
export const chapterWords = (chs: readonly Chapter[]): Record<string, number> => Object.fromEntries(chs.filter((c) => c.cle).map((c) => [c.cle, c.mots]));

/** Sum of the goals of the chapters still in the document. */
export function goalOf(objectifs: Record<string, number> | undefined, chs: readonly Chapter[] | null): number {
  if (!objectifs) return 0;
  const present = chs ? new Set(chs.map((c) => c.cle)) : null;
  return Object.entries(objectifs).reduce((n, [k, v]) => n + (!present || present.has(k) ? v : 0), 0);
}

/** Words written in a chapter since `since` (yyyy-mm-dd), from the progress points; null if unknown. */
export function wordsSince(points: readonly { date: string; chapitres?: Record<string, number> }[], cle: string, since: string, now: number): number | null {
  const before = [...points].reverse().find((p) => p.date < since && p.chapitres && cle in p.chapitres);
  if (!before) return null;
  return now - before.chapitres![cle]!;
}

// ---- Choosing the file in its folder ----------------------------------------------------------

/** The Word files of a folder that can be the manuscript (lock files and copies left aside). */
export const wordFiles = (names: readonly string[]): string[] => names.filter((n) => /\.docx$/i.test(n) && !n.startsWith("~$") && !n.startsWith(".")).sort((a, b) => a.localeCompare(b, "fr"));
