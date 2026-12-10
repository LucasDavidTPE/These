/**
 * What the pages show, computed from the workspace. Pure functions of the files: the pages stay
 * thin, and all of this is tested under Node.
 */
import { ANNOTATIONS_DIR, COLOR_NAMES_PATH, colorLabel, parseAnnotations, parseColorNames } from "./annotations/model";
import { memo } from "./memo";
import { research } from "./research";
import { normalize } from "./text";
import { dayTitle, mediumDay, shortDay } from "./dates";
import { INBOX_DIR, captureMoment, captureTitle } from "./inbox";
import { JOURNAL_DIR, addTask, dayOfPath, focusMinutes, journalPath, newNote, notesSection, previousDay, tasks } from "./journal";
import {
  PARAGRAPHS_DIR,
  PARAMETERS_PATH,
  REFERENCES_DIR,
  citation,
  idOfReferencePath,
  parseParagraph,
  parseParameters,
  parseReference,
  photosDir,
  type LibraryParameters,
  type Paragraph,
  type Reference,
} from "./library";
import { CATEGORIES_PATH, PLANNING_DIR, idOfPath, parseCategories, parseItem, type Category, type PlanningItem } from "./planning";
import { campaignFigures, campaignNotes, campaigns, typeOf } from "./campaigns";
import { manuscripts, parseState, statePath } from "./manuscripts";
import { LEADS_DIR, parseLead, type Lead } from "./leads";
import { RECURRING_PATH, parseRecurring, recurringOn } from "./recurring";
import { REQUESTS_DIR, parseRequest, type DocRequest } from "./requests";
import type { SearchEntry } from "./search";
import type { FileRecord } from "./store/files";
import { CONFLICTS_DIR } from "./store/workspace";
import { isSymbol, kindOf, lexicon } from "./lexicon";
import { texPlain } from "./tex";

/** The part of the workspace the views need (lets tests use a plain map). */
export interface Reader {
  read(path: string): string | null;
  list(prefix: string): FileRecord[];
}

// ---- Journal -----------------------------------------------------------------------------

export function journalDays(ws: Reader): string[] {
  return memo(ws, "journalDays", () => {
    return ws
      .list(JOURNAL_DIR)
      .map((r) => dayOfPath(r.path))
      .filter((d): d is string => d !== null)
      .sort();
  });
}

export interface DayNote {
  content: string;
  /** False: nothing written that day yet (the note is created at the first change). */
  exists: boolean;
}

/**
 * The note of a day. If it does not exist yet: for today, a new note carrying the unfinished
 * tasks of the latest note; for another day, an empty note.
 */
export function noteFor(ws: Reader, day: string, today: string): DayNote {
  const content = ws.read(journalPath(day));
  if (content !== null) return { content, exists: true };
  const prev = day === today ? previousDay(journalDays(ws), day) : null;
  let md = newNote(day, prev ? ws.read(journalPath(prev)) : null);
  // Recurring tasks of that weekday, unless already carried over.
  const open = new Set(tasks(md).map((t) => t.text.toLowerCase()));
  for (const t of recurringOn(parseRecurring(ws.read(RECURRING_PATH)), day)) if (!open.has(t.toLowerCase())) md = addTask(md, t);
  return { content: md, exists: false };
}

export interface JournalEntry {
  day: string;
  open: number;
  done: number;
  excerpt: string;
  /** What was done that day: the checked tasks. */
  doneTasks: string[];
  /** Minutes of focus sessions that day. */
  focus: number;
  /** The whole note, normalized, to filter on. */
  text: string;
}

export function journalEntries(ws: Reader): JournalEntry[] {
  return memo(ws, "journalEntries", () => {
    return [...journalDays(ws)].reverse().map((day) => {
      const md = ws.read(journalPath(day)) ?? "";
      const list = tasks(md);
      const open = list.filter((t) => !t.done).length;
      const done = list.length - open;
      return { day, open, done, excerpt: notesSection(md).replace(/\s+/g, " ").slice(0, 240), doneTasks: list.filter((t) => t.done).map((t) => t.text), focus: focusMinutes(md), text: normalize(md) };
    });
  });
}

export type JournalFilter = "tous" | "notes" | "ouvertes";

/** The days to show: those with notes, or with tasks still open, and containing every word typed. */
export function filterJournal(entries: readonly JournalEntry[], filter: JournalFilter, query: string): JournalEntry[] {
  const words = normalize(query).split(" ").filter(Boolean);
  return entries.filter((e) => (filter === "notes" ? e.excerpt !== "" : filter === "ouvertes" ? e.open > 0 : true) && words.every((w) => e.text.includes(w)));
}

export interface JournalMonth {
  /** YYYY-MM. */
  month: string;
  entries: JournalEntry[];
}

/** Entries (newest first) grouped by month, in the same order. */
export function journalMonths(entries: readonly JournalEntry[]): JournalMonth[] {
  const out: JournalMonth[] = [];
  for (const e of entries) {
    const month = e.day.slice(0, 7);
    const last = out[out.length - 1];
    if (last?.month === month) last.entries.push(e);
    else out.push({ month, entries: [e] });
  }
  return out;
}

// ---- Planning ----------------------------------------------------------------------------

export interface FileProblem {
  path: string;
  message: string;
}

export interface Planning {
  items: PlanningItem[];
  categories: Category[];
  problems: FileProblem[];
}

export function planning(ws: Reader): Planning {
  return memo(ws, "planning", () => {
    const items: PlanningItem[] = [];
    const problems: FileProblem[] = [];
    for (const r of ws.list(PLANNING_DIR)) {
      const id = idOfPath(r.path);
      if (!id) continue;
      try {
        items.push(parseItem(id, r.content));
      } catch (e) {
        problems.push({ path: r.path, message: e instanceof SyntaxError ? `JSON invalide : ${e.message}` : e instanceof Error ? e.message : String(e) });
      }
    }
    return { items, categories: parseCategories(ws.read(CATEGORIES_PATH)), problems };
  });
}

export function categoryOf(categories: readonly Category[], id: string): Category | undefined {
  return categories.find((c) => c.id === id);
}

/** « 3 déc., 14:00 – 16:00 », « 1 déc. 2026 → 20 déc. 2026 », « ◆ 15 déc. 2026 ». */
export function itemWhen(i: PlanningItem): string {
  if (!i.fin) return `◆ ${mediumDay(i.debut)}`;
  if (i.heureDebut) return `${shortDay(i.debut)}, ${i.heureDebut} – ${i.heureFin}`;
  if (i.fin === i.debut) return mediumDay(i.debut);
  return `${mediumDay(i.debut)} → ${mediumDay(i.fin)}`;
}

// ---- Library -----------------------------------------------------------------------------

export interface Library {
  refs: Reference[];
  byId: Map<string, Reference>;
  params: LibraryParameters;
  problems: FileProblem[];
}

export function library(ws: Reader): Library {
  return memo(ws, "library", () => {
    const refs: Reference[] = [];
    const problems: FileProblem[] = [];
    for (const r of ws.list(REFERENCES_DIR)) {
      const id = idOfReferencePath(r.path);
      if (!id) continue;
      try {
        refs.push(parseReference(id, r.content));
      } catch (e) {
        problems.push({ path: r.path, message: e instanceof SyntaxError ? `JSON invalide : ${e.message}` : e instanceof Error ? e.message : String(e) });
      }
    }
    return { refs, byId: new Map(refs.map((r) => [r.id, r])), params: parseParameters(ws.read(PARAMETERS_PATH)), problems };
  });
}

export function paragraphs(ws: Reader): Paragraph[] {
  return memo(ws, "paragraphs", () => {
    return ws
      .list(PARAGRAPHS_DIR)
      .filter((r) => r.path.endsWith(".md"))
      .map((r) => parseParagraph(r.path, r.content));
  });
}

/** Photo paths of a reference, oldest first. */
export function photos(ws: Reader, id: string): string[] {
  return ws
    .list(photosDir(id))
    .filter((r) => /\.(jpe?g|png|webp)$/i.test(r.path))
    .map((r) => r.path);
}

// ---- Inbox -------------------------------------------------------------------------------

export interface Capture {
  path: string;
  content: string;
  title: string;
  day: string | null;
  time: string | null;
}

/** Captures, newest first. */
export function captures(ws: Reader): Capture[] {
  return memo(ws, "captures", () => {
    return ws
      .list(INBOX_DIR)
      .filter((r) => r.path.endsWith(".md") && r.path.split("/").length === 2)
      .map((r) => {
        const m = captureMoment(r.path);
        return { path: r.path, content: r.content, title: captureTitle(r.content), day: m?.day ?? null, time: m?.time ?? null };
      })
      .sort((a, b) => (a.path < b.path ? 1 : -1));
  });
}

// ---- Problems ----------------------------------------------------------------------------

export interface ConflictCopy {
  path: string;
  /** The file it is a copy of. */
  original: string;
  /** "2026-11-28T14-30-05". */
  stamp: string;
}

export function conflicts(ws: Reader): ConflictCopy[] {
  return memo(ws, "conflicts", () => {
    return ws.list(CONFLICTS_DIR).map((r) => {
      const rest = r.path.slice(CONFLICTS_DIR.length + 1);
      const i = rest.indexOf("/");
      return { path: r.path, stamp: rest.slice(0, i), original: rest.slice(i + 1) };
    });
  });
}

// ---- Search ------------------------------------------------------------------------------

export function searchEntries(ws: Reader): SearchEntry[] {
  return memo(ws, "searchEntries", () => {
    const out: SearchEntry[] = [];
    for (const day of journalDays(ws)) {
      const md = ws.read(journalPath(day)) ?? "";
      out.push({ id: `j:${day}`, kind: "Journal", title: dayTitle(day), words: md, href: `#/jour/${day}` });
    }
    const { items } = planning(ws);
    for (const i of items) {
      out.push({ id: `p:${i.id}`, kind: i.fin ? "Planning" : "Échéance", title: i.titre, detail: itemWhen(i), words: i.notes, href: `#/semaine/${i.debut}?element=${i.id}` });
    }
    const lib = library(ws);
    for (const r of lib.refs) {
      out.push({
        id: `r:${r.id}`,
        kind: "Référence",
        title: citation(r) || r.titre,
        detail: r.titre,
        words: `${r.auteurs} ${r.cle} ${r.support} ${r.commentaire} ${r.contribution} ${Object.values(r.fiche).join(" ")}`,
        href: `#/lectures/${r.id}`,
      });
    }
    // Reading notes on the PDFs: the passage is the title, the comment and tags are searched too.
    const names = parseColorNames(ws.read(COLOR_NAMES_PATH));
    for (const f of ws.list(ANNOTATIONS_DIR)) {
      const m = /\/(BIB-\d+)\.json$/.exec(f.path);
      if (!m) continue;
      const r = lib.byId.get(m[1]!);
      for (const a of parseAnnotations(m[1]!, f.content).annotations) {
        const label = colorLabel(a.color, names);
        out.push({
          id: `n:${m[1]}:${a.id}`,
          kind: "Note de lecture",
          title: a.quote ? `« ${a.quote.length > 120 ? a.quote.slice(0, 119) + "…" : a.quote} »` : a.note.slice(0, 120) || `${label}, p. ${a.page}`,
          detail: `${label} · ${r ? citation(r) || r.cle : m[1]} · p. ${a.page}`,
          words: `${a.quote} ${a.note} ${a.tags.join(" ")}`,
          href: `#/lire/${m[1]}?note=${a.id}`,
        });
      }
    }
    for (const p of paragraphs(ws)) {
      const r = lib.byId.get(p.reference);
      out.push({ id: `a:${p.path}`, kind: "État de l'art", title: p.theme, detail: r ? citation(r) : undefined, words: p.text, href: r ? `#/lectures/${r.id}` : "#/etat-de-l-art" });
    }
    const res = research(ws);
    for (const q of res.questions)
      out.push({ id: `q:${q.id}`, kind: "Question", title: `${res.numbers.get(q.id)} · ${q.titre}`, detail: q.statut, words: `${q.detail} ${q.reponse}`, href: `#/questions?q=${q.id}` });
    for (const h of res.hypotheses) {
      const words = `${h.id} ${h.test} ${h.pieces.map((x) => `${x.note} ${x.titre ?? ""}`).join(" ")}`;
      out.push({ id: `h:${h.id}`, kind: "Hypothèse", title: `${res.numbers.get(h.id)} · ${h.enonce}`, detail: h.statut, words, href: `#/questions/${h.id}` });
    }
    for (const c of campaigns(ws).campaigns) {
      out.push({
        id: `k:${c.slug}`,
        kind: "Campagne",
        title: c.titre,
        detail: [typeOf(c.type).label, c.materiau, c.statut].filter(Boolean).join(" · "),
        words: c.notes,
        href: `#/campagnes/${c.slug}`,
      });
      for (const n of campaignNotes(ws, c.slug))
        out.push({ id: `kn:${n.path}`, kind: "Note d'essai", title: n.titre, detail: `${c.titre} · ${mediumDay(n.date || "2000-01-01")}`, words: n.text, href: `#/campagnes/${c.slug}` });
      for (const f of campaignFigures(ws, c.slug))
        out.push({ id: `kf:${f.path}`, kind: "Figure", title: f.info?.titre || f.name, detail: c.titre, words: `${f.info?.script ?? ""} ${f.name}`, href: `#/campagnes/${c.slug}` });
    }
    for (const { projet, m } of manuscripts(ws).docs) {
      const st = parseState(ws.read(statePath(projet)));
      if (m.fichier || !m.parties.length) {
        const d = st?.document;
        out.push({
          id: `m:${projet}`,
          kind: "Manuscrit",
          title: m.titre,
          detail: d?.fichier ?? "un fichier Word",
          words: d ? d.sections.map((x) => x.texte).join(" ") : "",
          href: `#/manuscrits/${projet}`,
        });
        continue;
      }
      out.push({ id: `m:${projet}`, kind: "Manuscrit", title: m.titre, detail: `${m.parties.length} parties`, href: `#/manuscrits/${projet}` });
      for (const p of m.parties) {
        const s = st?.parties[p.id];
        out.push({ id: `mp:${projet}/${p.id}`, kind: "Partie", title: s?.titre || p.nom, detail: m.titre, words: s ? s.plan.map((x) => x.texte).join(" ") : p.source, href: `#/manuscrits/${projet}` });
      }
    }
    for (const d of requests(ws)) {
      out.push({
        id: `d:${d.id}`,
        kind: "Demande",
        title: d.document,
        detail: [d.interlocuteur, d.statut].filter(Boolean).join(" · "),
        words: `${d.references} ${d.pourquoi} ${d.commentaire}`,
        href: "#/demandes",
      });
    }
    for (const l of leads(ws)) {
      out.push({ id: `l:${l.id}`, kind: "Piste", title: l.sujet, detail: l.statut, words: `${l.constat} ${l.suite} ${l.referenceTrouvee}`, href: "#/pistes" });
    }
    for (const x of lexicon(ws)) {
      const plain = isSymbol(kindOf(x)) ? texPlain(x.symbole) : x.symbole;
      out.push({ id: `x:${x.id}`, kind: "Notation", title: x.nom ? `${x.nom} (${plain})` : plain, detail: x.unite ? texPlain(x.unite) : undefined, words: `${x.symbole} ${x.variantes.join(" ")} ${x.definition}`, href: `#/lexique?n=${x.id}` });
    }
    for (const c of captures(ws)) {
      out.push({ id: `c:${c.path}`, kind: "Capture", title: c.title, detail: c.day ? mediumDay(c.day) : undefined, words: c.content, href: "#/boite" });
    }
    return out;
  });
}

/** Files that cannot be read (planning, library): reported, never lost. */
export function fileProblems(ws: Reader): FileProblem[] {
  return [...planning(ws).problems, ...library(ws).problems, ...campaigns(ws).problems, ...manuscripts(ws).problems];
}

/** Number of things needing a decision (badge of « À régler »). */
export function issueCount(ws: Reader): number {
  return conflicts(ws).length + fileProblems(ws).length;
}

export function requests(ws: Reader): DocRequest[] {
  return memo(ws, "requests", () => {
    const out: DocRequest[] = [];
    for (const r of ws.list(REQUESTS_DIR)) {
      const m = /\/(DEM-\d{3,})\.json$/.exec(r.path);
      if (!m) continue;
      try {
        out.push(parseRequest(m[1]!, r.content));
      } catch {
        // unreadable: left as is
      }
    }
    return out;
  });
}

export function leads(ws: Reader): Lead[] {
  return memo(ws, "leads", () => {
    const out: Lead[] = [];
    for (const r of ws.list(LEADS_DIR)) {
      const m = /\/(PIS-\d{3,})\.json$/.exec(r.path);
      if (!m) continue;
      try {
        out.push(parseLead(m[1]!, r.content));
      } catch {
        // unreadable: left as is
      }
    }
    return out;
  });
}
