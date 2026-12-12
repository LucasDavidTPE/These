/**
 * All the reading notes of the library: gathered, filtered, grouped, counted and exported —
 * to the reading sheet of a reference, to a state-of-the-art paragraph, to Markdown.
 */
import { inlineRuns, type Block, type Run } from "../docx";
import { citation, FICHE_FIELDS, type FicheField, type Paragraph, type Reference } from "../library";
import { shiftDay } from "../dates";
import { memo } from "../memo";
import { normalize } from "../text";
import { keywords } from "./suggest";
import type { Reader } from "../views";
import { library } from "../views";
import {
  ANNOTATIONS_DIR,
  COLORS,
  COLOR_NAMES_PATH,
  annotationsJson,
  annotationsPath,
  colorLabel,
  parseAnnotations,
  parseColorNames,
  type Annotation,
  type AnnotationDoc,
  type Color,
  type ColorNames,
} from "./model";

export interface LibraryNote {
  refId: string;
  ref: Reference | null;
  a: Annotation;
}

/** Every annotation of every reference (memoised until a file changes). */
export function libraryNotes(ws: Reader): LibraryNote[] {
  return memo(ws, "libraryNotes", () => {
    const { byId } = library(ws);
    const out: LibraryNote[] = [];
    for (const f of ws.list(ANNOTATIONS_DIR)) {
      const m = /\/(BIB-\d{3,})\.json$/.exec(f.path);
      if (!m) continue;
      for (const a of parseAnnotations(m[1]!, f.content).annotations) out.push({ refId: m[1]!, ref: byId.get(m[1]!) ?? null, a });
    }
    return out;
  });
}

/** The notes on one reference (memoised until a file changes). */
export function annotationsOf(ws: Pick<Reader, "read"> & object, ref: string): AnnotationDoc {
  return memo(ws, `annotations:${ref}`, () => parseAnnotations(ref, ws.read(annotationsPath(ref))));
}

/** When each reference was last annotated (the latest change of one of its notes). */
export function lastNoteByRef(ws: Reader): Map<string, string> {
  return memo(ws, "lastNoteByRef", () => {
    const out = new Map<string, string>();
    for (const { refId, a } of libraryNotes(ws)) {
      const t = a.modified || a.created;
      if (t > (out.get(refId) ?? "")) out.set(refId, t);
    }
    return out;
  });
}

/** Every tag used, most used first (suggestions when tagging). */
export function libraryTags(ws: Reader): string[] {
  return memo(ws, "libraryTags", () => tagCounts(libraryNotes(ws)).map(([t]) => t));
}

/** The names given to the colours (memoised until a file changes). */
export function colorNames(ws: Pick<Reader, "read"> & object): ColorNames {
  return memo(ws, "colorNames", () => parseColorNames(ws.read(COLOR_NAMES_PATH)));
}

/** The tags of the notes of each reference, in one string (to find references by them). */
export function tagsByRef(ws: Reader): Map<string, string> {
  return memo(ws, "tagsByRef", () => {
    const m = new Map<string, Set<string>>();
    for (const n of libraryNotes(ws)) for (const t of n.a.tags) m.set(n.refId, (m.get(n.refId) ?? new Set()).add(t));
    return new Map([...m].map(([r, ts]) => [r, [...ts].join(" ")]));
  });
}

/** Number of notes per reference (for the lists). */
export function notesCount(ws: Reader): Map<string, number> {
  return memo(ws, "notesCount", () => {
    const m = new Map<string, number>();
    for (const n of libraryNotes(ws)) m.set(n.refId, (m.get(n.refId) ?? 0) + 1);
    return m;
  });
}

export interface NotesFilter {
  colors?: readonly Color[];
  tags?: readonly string[];
  refs?: readonly string[];
  axis?: number | null;
  /** Words to find in the quote, the note, the tags or the reference (accents ignored). */
  text?: string;
  /** Only the notes with a comment. */
  withNote?: boolean;
  /** Only the notes without a tag (still to sort). */
  untagged?: boolean;
  /** Only the notes of these references (e.g. those cited in a manuscript). */
  within?: ReadonlySet<string> | null;
  /** Only these notes (`BIB-001/<id>`: the passages not found in their PDF). */
  only?: ReadonlySet<string>;
}

export function filterNotes(list: readonly LibraryNote[], f: NotesFilter): LibraryNote[] {
  const words = normalize(f.text ?? "")
    .split(" ")
    .filter(Boolean);
  return list.filter(({ refId, ref, a }) => {
    if (f.colors?.length && !f.colors.includes(a.color)) return false;
    if (f.tags?.length && !f.tags.every((t) => a.tags.includes(t))) return false;
    if (f.refs?.length && !f.refs.includes(refId)) return false;
    if (f.within && !f.within.has(refId)) return false;
    if (f.axis !== undefined && f.axis !== null && ref?.axe !== f.axis) return false;
    if (f.withNote && !a.note.trim()) return false;
    if (f.untagged && a.tags.length) return false;
    if (f.only && !f.only.has(`${refId}/${a.id}`)) return false;
    if (words.length) {
      const hay = normalize(`${a.quote} ${a.note} ${a.tags.join(" ")} ${ref ? `${citation(ref)} ${ref.titre}` : refId}`);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

export type GroupBy = "reference" | "couleur" | "etiquette" | "date";

/** Groups in a useful order: references by citation, colours in their order, tags by count, dates newest first. */
export function groupNotes(list: readonly LibraryNote[], by: GroupBy, names?: ColorNames): { key: string; label: string; notes: LibraryNote[] }[] {
  const groups = new Map<string, { key: string; label: string; notes: LibraryNote[] }>();
  const put = (key: string, label: string, n: LibraryNote) => {
    const g = groups.get(key) ?? { key, label, notes: [] };
    g.notes.push(n);
    groups.set(key, g);
  };
  for (const n of list) {
    if (by === "reference") put(n.refId, n.ref ? citation(n.ref) || n.ref.titre || n.refId : n.refId, n);
    else if (by === "couleur") put(n.a.color, colorLabel(n.a.color, names), n);
    else if (by === "date") put(n.a.modified.slice(0, 10), n.a.modified.slice(0, 10), n);
    else if (n.a.tags.length) for (const t of n.a.tags) put(t, t, n);
    else put("", "Sans étiquette", n);
  }
  const out = [...groups.values()];
  for (const g of out) g.notes.sort((x, y) => x.refId.localeCompare(y.refId) || x.a.page - y.a.page || (x.a.boxes[0]?.[1] ?? 0) - (y.a.boxes[0]?.[1] ?? 0));
  if (by === "couleur") out.sort((a, b) => COLORS.findIndex(([c]) => c === a.key) - COLORS.findIndex(([c]) => c === b.key));
  else if (by === "date") out.sort((a, b) => b.key.localeCompare(a.key));
  else if (by === "etiquette") out.sort((a, b) => (a.key === "" ? 1 : b.key === "" ? -1 : b.notes.length - a.notes.length || a.label.localeCompare(b.label, "fr")));
  else out.sort((a, b) => a.label.localeCompare(b.label, "fr"));
  return out;
}

/** Tags of the library with their count, most used first. */
export function tagCounts(list: readonly LibraryNote[]): [string, number][] {
  const m = new Map<string, number>();
  for (const n of list) for (const t of n.a.tags) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
}

/** « « quote » (p. 3) — note » : one line of a note, for exports. */
export function noteLine(a: Annotation): string {
  const q = a.quote ? `« ${a.quote} »` : a.kind === "zone" ? "[zone de la page]" : "";
  return [q, `(p. ${a.page})`, a.note ? `— ${a.note}` : ""].filter(Boolean).join(" ");
}

/** The notes of a group as Markdown: by reference, in reading order, with the colour meaning. */
export function notesMarkdown(title: string, list: readonly LibraryNote[], names?: ColorNames): string {
  const L = [`# ${title}`, ""];
  for (const g of groupNotes(list, "reference")) {
    L.push(`## ${g.label}`, "");
    if (g.notes[0]?.ref?.titre) L.push(`*${g.notes[0].ref.titre}*`, "");
    for (const { a } of g.notes) L.push(`- **${colorLabel(a.color, names)}** ${noteLine(a)}${a.tags.length ? ` \`${a.tags.join("` `")}\`` : ""}`);
    L.push("");
  }
  return L.join("\n").trimEnd() + "\n";
}

/**
 * A passage as quoted in a text: « … » (Bernard & Moreau, 2017, p. 4), as plain text and as HTML
 * (passage in italics) for Word. `label` names the reference when it has no authors.
 */
export function quoteSource(page: number, ref: Pick<Reference, "auteurs" | "annee" | "cle"> | null, label: string): string {
  const c = ref ? citation(ref) : "";
  const who = /^(.*) \(([^)]*)\)$/.exec(c);
  return `${who ? `${who[1]}, ${who[2]}` : c || label}, p. ${page}`;
}

export function quoteCitation(quote: string, page: number, ref: Pick<Reference, "auteurs" | "annee" | "cle"> | null, label: string, remark = ""): { text: string; html: string } {
  const source = quoteSource(page, ref, label);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const tail = remark.trim() ? ` — ${remark.trim()}` : "";
  return { text: `« ${quote} » (${source})${tail}`, html: `« <i>${esc(quote)}</i> » (${esc(source)})${esc(tail)}` };
}

/** Where each colour goes in the reading sheet (« fiche ») of the old app. */
export const COLOR_TO_FICHE: Record<Color, FicheField> = { jaune: "objectif", vert: "methode", bleu: "resultats", rose: "limites", violet: "pourThese" };

/** « À retenir → objectif, Méthode → méthode… », with the names given to the colours. */
export function ficheMapping(names?: ColorNames): string {
  return COLORS.map(([c]) => `${colorLabel(c, names)} → ${(FICHE_FIELDS.find(([f]) => f === COLOR_TO_FICHE[c])?.[1] ?? "").toLowerCase()}`).join(", ");
}

/**
 * The reading sheet filled from the notes of a reference: for each field, its notes in reading
 * order (what was already written in the field is kept, then the notes that are not in it yet).
 */
export function ficheFromNotes(current: Readonly<Record<FicheField, string>>, notes: readonly Annotation[]): Record<FicheField, string> {
  const out = { ...current } as Record<FicheField, string>;
  for (const [field] of FICHE_FIELDS) {
    const lines = notes
      .filter((a) => COLOR_TO_FICHE[a.color] === field)
      .map((a) => `- ${noteLine(a)}`)
      .filter((l) => !out[field].includes(l));
    if (lines.length) out[field] = [out[field].trim(), ...lines].filter(Boolean).join("\n");
  }
  return out;
}

/** A state-of-the-art paragraph started from a note: the comment, then the quote, cited. */
export function paragraphFromNote(refId: string, a: Annotation): string {
  return [a.note.trim(), a.quote ? `« ${a.quote} » (p. ${a.page})` : "", `[@${refId}]`].filter(Boolean).join(" ");
}

/** The notes as a Word document (blocks of `docx.ts`): one heading per group, the passages in italics. */
export function notesBlocks(title: string, subtitle: string, groups: readonly { label: string; notes: readonly LibraryNote[] }[], showSource: boolean, names?: ColorNames): Block[] {
  const out: Block[] = [{ kind: "title", runs: [{ text: title }] }];
  if (subtitle) out.push({ kind: "note", runs: [{ text: subtitle }] });
  for (const g of groups) {
    out.push({ kind: "h1", runs: [{ text: g.label }] });
    for (const { a, ref, refId } of g.notes) {
      const runs: Run[] = [{ text: `${colorLabel(a.color, names)} — `, bold: true }];
      if (a.quote) runs.push({ text: `« ${a.quote} »`, italic: true }, { text: ` (p. ${a.page})` });
      else runs.push({ text: `p. ${a.page}` });
      if (a.note) runs.push({ text: " " }, ...inlineRuns(a.note));
      if (showSource) runs.push({ text: ` [${ref ? citation(ref) || ref.cle || refId : refId}]` });
      if (a.tags.length) runs.push({ text: `  #${a.tags.join(" #")}`, italic: true });
      out.push({ kind: "li", runs });
    }
  }
  return out;
}

/**
 * Files to write to change the tags of many notes at once: `rename` replaces a tag by another
 * everywhere (two tags merged if the new one exists), `add` / `remove` act on the notes given.
 */
export function retag(
  ws: Pick<Reader, "read"> & object,
  notes: readonly Pick<LibraryNote, "refId" | "a">[],
  change: { add: string } | { remove: string } | { rename: string; to: string },
  now: string,
): { path: string; content: string }[] {
  const ids = new Map<string, Set<string>>();
  for (const n of notes) ids.set(n.refId, (ids.get(n.refId) ?? new Set()).add(n.a.id));
  const out: { path: string; content: string }[] = [];
  for (const [refId, set] of ids) {
    const doc = annotationsOf(ws, refId);
    let changed = false;
    const annotations = doc.annotations.map((a) => {
      if (!set.has(a.id)) return a;
      const tags =
        "add" in change
          ? a.tags.includes(change.add)
            ? a.tags
            : [...a.tags, change.add]
          : "remove" in change
            ? a.tags.filter((t) => t !== change.remove)
            : [...new Set(a.tags.map((t) => (t === change.rename ? change.to : t)))];
      if (tags.join("\u0000") === a.tags.join("\u0000")) return a;
      changed = true;
      return { ...a, tags, modified: now };
    });
    if (changed) out.push({ path: annotationsPath(refId), content: annotationsJson({ ...doc, annotations }) });
  }
  return out;
}

export interface NoteMatrix {
  cols: { key: string; label: string; total: number }[];
  rows: { refId: string; label: string; title: string; cells: number[]; notes: LibraryNote[][]; total: number }[];
}

/**
 * The literature matrix: one row per reference, one column per tag (the most used) or per colour,
 * the number of notes in each cell. Shows at a glance which papers speak of what — and the gaps.
 */
export function noteMatrix(list: readonly LibraryNote[], by: "etiquette" | "couleur", maxCols = 12, names?: ColorNames): NoteMatrix {
  const cols =
    by === "couleur"
      ? COLORS.map(([c]) => ({ key: c as string, label: colorLabel(c, names), total: list.filter((n) => n.a.color === c).length })).filter((c) => c.total > 0)
      : tagCounts(list)
          .slice(0, maxCols)
          .map(([t, total]) => ({ key: t, label: t, total }));
  const byRef = new Map<string, LibraryNote[]>();
  for (const n of list) byRef.set(n.refId, [...(byRef.get(n.refId) ?? []), n]);
  const rows = [...byRef]
    .map(([refId, notes]) => ({
      refId,
      label: notes[0]!.ref ? citation(notes[0]!.ref) || notes[0]!.ref.cle || refId : refId,
      title: notes[0]!.ref?.titre ?? "",
      notes: cols.map((c) => notes.filter((n) => (by === "couleur" ? n.a.color === c.key : n.a.tags.includes(c.key)))),
      total: notes.length,
    }))
    .map((r) => ({ ...r, cells: r.notes.map((x) => x.length) }));
  rows.sort((a, b) => a.label.localeCompare(b.label, "fr"));
  return { cols, rows };
}

/** One note in a few words, as in a cell of the synthesis grid: « passage » (p. 3) — remark. */
export function noteExcerpt(a: Pick<Annotation, "quote" | "note" | "page">, max = 0): string {
  const quote = max && a.quote.length > max ? `${a.quote.slice(0, max).replace(/\s+\S*$/, "")}…` : a.quote;
  return `${quote ? `« ${quote} » ` : ""}(p. ${a.page})${a.note ? ` — ${a.note}` : ""}`;
}

const csvCell = (s: string) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/**
 * The synthesis grid for Excel: one row per reference, one column per tag or colour, each cell the
 * notes in full. Semicolons and a byte-order mark, as French Excel expects.
 */
export function matrixCsv(m: NoteMatrix): string {
  const lines = [["Référence", "Titre", ...m.cols.map((c) => c.label)], ...m.rows.map((r) => [r.label, r.title, ...r.notes.map((ns) => ns.map((n) => noteExcerpt(n.a)).join("\n"))])];
  return `\uFEFF${lines.map((l) => l.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

/**
 * The references closest to one, by what was noted in them: shared tags (a rare tag counts more),
 * then shared rare words in the passages and remarks. Finds the papers that speak of the same thing.
 */
export function relatedRefs(refId: string, list: readonly LibraryNote[], max = 4): { refId: string; label: string; shared: string[]; score: number }[] {
  const tags = new Map<string, Set<string>>();
  const words = new Map<string, Set<string>>();
  const labels = new Map<string, string>();
  for (const n of list) {
    if (!tags.has(n.refId)) {
      tags.set(n.refId, new Set());
      words.set(n.refId, new Set());
      labels.set(n.refId, n.ref ? citation(n.ref) || n.ref.cle || n.refId : n.refId);
    }
    for (const t of n.a.tags) tags.get(n.refId)!.add(t);
    for (const w of keywords(`${n.a.quote} ${n.a.note}`)) words.get(n.refId)!.add(w);
  }
  const mine = tags.get(refId);
  if (!mine) return [];
  const df = (m: Map<string, Set<string>>, x: string) => [...m.values()].filter((s) => s.has(x)).length;
  const out = [];
  for (const [other, ts] of tags) {
    if (other === refId) continue;
    const shared = [...ts].filter((t) => mine.has(t)).sort((a, b) => df(tags, a) - df(tags, b) || a.localeCompare(b, "fr"));
    let score = shared.reduce((s, t) => s + 2 / df(tags, t), 0);
    let fromWords = 0;
    for (const w of words.get(other)!) if (words.get(refId)!.has(w)) fromWords += 1 / df(words, w);
    score += Math.min(2, fromWords);
    if (score >= 1) out.push({ refId: other, label: labels.get(other)!, shared, score: Math.round(score * 100) / 100 });
  }
  return out.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, "fr")).slice(0, max);
}

/**
 * One older note to read again today (the same all day, another tomorrow): notes of at least two
 * weeks with a remark, or marked « À citer » or « Limite ». What was read stays alive.
 */
export function noteToRecall(list: readonly LibraryNote[], today: string): LibraryNote | null {
  const limit = shiftDay(today, -14);
  const pool = list.filter((n) => n.a.created && n.a.created.slice(0, 10) <= limit && (n.a.note || ((n.a.color === "violet" || n.a.color === "rose") && n.a.quote)));
  if (!pool.length) return null;
  let h = 2166136261;
  for (const c of today) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return [...pool].sort((x, y) => (x.refId + x.a.id).localeCompare(y.refId + y.a.id))[(h >>> 0) % pool.length]!;
}

/**
 * Passages marked « À citer » (violet) not yet used: no paragraph of the same reference contains
 * them (accents and spacing ignored). What remains to write in the state of the art.
 */
export function notesToCite(list: readonly LibraryNote[], paragraphs: readonly Pick<Paragraph, "reference" | "text">[]): LibraryNote[] {
  const written = new Map<string, string>();
  for (const p of paragraphs) written.set(p.reference, `${written.get(p.reference) ?? ""} ${normalize(p.text)}`);
  const flat = (s: string) => normalize(s).replace(/\s+/g, " ").trim();
  return list.filter((n) => n.a.color === "violet" && n.a.quote && !(written.get(n.refId) ?? "").replace(/\s+/g, " ").includes(flat(n.a.quote).slice(0, 60)));
}
