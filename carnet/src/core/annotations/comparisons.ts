/**
 * Setting articles against each other on one point, and keeping it.
 *
 * A **theme** (a tag of the reading notes, or a hypothesis) gives one column per article: its
 * passages on that point, in page order, the articles by year. A **comparison** keeps a set of
 * passages under a name (« Conditions aux limites : Martin / Bernard »), with what one takes from
 * it: found again on every device, linked with `[[CMP-001]]`, a piece of a hypothesis like any
 * link. One file per comparison, `comparaisons/CMP-001.json`, other fields kept when writing.
 */
import { memo } from "../memo";
import { stableJson } from "../store/files";
import type { Reader } from "../views";
import type { LibraryNote } from "./library";
import { refOfKey } from "./pupitre";

export const COMPARISONS_DIR = "comparaisons";
export const comparisonPath = (id: string) => `${COMPARISONS_DIR}/${id}.json`;
export const isComparisonId = (s: string) => /^CMP-\d{3,}$/.test(s);

/** Where the passages of a comparison came from: a tag, a hypothesis, or chosen one by one. */
export interface ComparisonTheme {
  etiquette?: string;
  hypothese?: string;
}

export interface Comparison {
  id: string;
  titre: string;
  /** The passages, `BIB-001/<id>`, in the order they were put. */
  notes: string[];
  theme: ComparisonTheme;
  /** What one takes from it (Markdown, formulas, links). */
  retenu: string;
  creee: string;
  modifiee: string;
}

const txt = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const isNoteKey = (k: unknown): k is string => typeof k === "string" && /^BIB-\d{3,}\/\S+$/.test(k);

export function parseComparison(id: string, text: string): Comparison {
  const b = obj(JSON.parse(text));
  const seen = new Set<string>();
  const notes = (Array.isArray(b.notes) ? b.notes : []).filter((k): k is string => isNoteKey(k) && !seen.has(k) && !!seen.add(k));
  const t = obj(b.theme);
  const theme: ComparisonTheme = {};
  if (txt(t.etiquette)) theme.etiquette = txt(t.etiquette);
  if (txt(t.hypothese)) theme.hypothese = txt(t.hypothese);
  return { id, titre: txt(b.titre), notes, theme, retenu: txt(b.retenu), creee: txt(b.creee), modifiee: txt(b.modifiee) };
}

/** Writes the fields given, keeps the others (and those of a newer version of the Carnet). */
export function patchComparison(id: string, text: string | null, patch: Partial<Omit<Comparison, "id">>): string {
  const raw: Record<string, unknown> = text ? { ...obj(JSON.parse(text)) } : {};
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) raw[k] = v;
  return stableJson({ id, ...raw });
}

export function nextComparisonId(ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) {
    const m = /^CMP-(\d{3,})$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `CMP-${String(max + 1).padStart(3, "0")}`;
}

/** Every comparison, the last changed first (memoised until a file changes). */
export function comparisons(ws: Reader): Comparison[] {
  return memo(ws, "comparisons", () => {
    const out: Comparison[] = [];
    for (const f of ws.list(COMPARISONS_DIR)) {
      const m = /\/(CMP-\d{3,})\.json$/.exec(f.path);
      if (!m) continue;
      try {
        out.push(parseComparison(m[1]!, f.content));
      } catch {
        // An unreadable file is reported by the sync (« À régler »).
      }
    }
    return out.sort((a, b) => (b.modifiee || b.creee).localeCompare(a.modifiee || a.creee) || b.id.localeCompare(a.id));
  });
}

export const comparisonOf = (ws: Reader, id: string) => comparisons(ws).find((c) => c.id === id);

/** The comparisons that hold this passage, or a passage of this reference. */
export function comparisonsWith(ws: Reader, key: string): Comparison[] {
  return comparisons(ws).filter((c) => c.notes.some((k) => k === key || refOfKey(k) === key));
}

/** A name to start from: the articles compared (« Martin / Bernard »), with the theme first. */
export function suggestedTitle(theme: string, authors: readonly string[]): string {
  const names = [...new Set(authors.map((a) => a.split(/[,;&]| et | and /)[0]!.trim()).filter(Boolean))];
  const who = names.length > 3 ? `${names.slice(0, 3).join(" / ")}…` : names.join(" / ");
  return [theme.trim(), who].filter(Boolean).join(" : ");
}

// ---- Columns: one per article ----------------------------------------------------------------

export interface Column {
  refId: string;
  /** « Martin et al. (2019) », or the reference id when it is gone. */
  label: string;
  year: string;
  notes: LibraryNote[];
}

/** Top of the passage on its page (its first box), for the order inside a page. */
const topOf = (n: LibraryNote) => n.a.boxes.reduce((t, b) => Math.min(t, b[1]), 1);

/**
 * The passages grouped by article: the articles by year (then name), the passages by page then
 * from the top. `label` names an article (its citation).
 */
export function columnsOf(notes: readonly LibraryNote[], label: (n: LibraryNote) => string): Column[] {
  const by = new Map<string, Column>();
  for (const n of notes) {
    let c = by.get(n.refId);
    if (!c) {
      c = { refId: n.refId, label: label(n), year: n.ref?.annee ? String(n.ref.annee) : "", notes: [] };
      by.set(n.refId, c);
    }
    c.notes.push(n);
  }
  for (const c of by.values()) c.notes.sort((a, b) => a.a.page - b.a.page || topOf(a) - topOf(b) || a.a.created.localeCompare(b.a.created));
  return [...by.values()].sort((a, b) => (a.year || "9999").localeCompare(b.year || "9999") || a.label.localeCompare(b.label, "fr") || a.refId.localeCompare(b.refId));
}

/** The passages that carry a tag (case and accents aside). */
export function notesTagged(notes: readonly LibraryNote[], tag: string): LibraryNote[] {
  const t = fold(tag);
  return notes.filter((n) => n.a.tags.some((x) => fold(x) === t));
}

/** The passages of a list of keys, in that order (those gone are left out). */
export function notesOf(notes: readonly LibraryNote[], keys: readonly string[]): LibraryNote[] {
  const by = new Map(notes.map((n) => [`${n.refId}/${n.a.id}`, n]));
  return keys.flatMap((k) => {
    const n = by.get(k);
    return n ? [n] : [];
  });
}

/** The passages of a theme not yet in a comparison made from it (new notes tagged since). */
export function newInTheme(c: Pick<Comparison, "notes">, themeNotes: readonly LibraryNote[]): LibraryNote[] {
  const kept = new Set(c.notes);
  return themeNotes.filter((n) => !kept.has(`${n.refId}/${n.a.id}`));
}

/**
 * What to put on the pupitre for a set of columns: the first passage of up to three articles, side
 * by side (the first ones kept, the last one following J / K).
 */
export function firstOfEach(columns: readonly Column[], max = 3): string[] {
  return columns.slice(0, max).flatMap((c) => (c.notes[0] ? [`${c.refId}/${c.notes[0].a.id}`] : []));
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^#/, "")
    .trim();
