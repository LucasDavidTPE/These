/**
 * Research questions and hypotheses: the thread of the thesis. A question (`QUE-001`) has
 * hypotheses (`HYP-001`), each with a state (to test, supported, refuted…) and the pieces of
 * evidence for or against it: reading notes, references, days of the journal, campaigns, figures,
 * or a free remark. Each change of state is kept with its date and why.
 *
 * `questions/QUE-001.json` and `questions/HYP-001.json`, one file per object, other fields kept
 * when writing. Numbers shown (Q1, H1.2) follow the order chosen, not the identifiers.
 */
import { memo } from "./memo";
import { stableJson } from "./store/files";
import type { Reader } from "./views";

export const QUESTIONS_DIR = "questions";
export const researchPath = (id: string) => `${QUESTIONS_DIR}/${id}.json`;

export const QUESTION_STATUSES = ["Ouverte", "Répondue", "Mise de côté"] as const;
export const HYPOTHESIS_STATUSES = ["À tester", "En test", "Étayée", "Nuancée", "Réfutée", "Abandonnée"] as const;
export type HypothesisStatus = (typeof HYPOTHESIS_STATUSES)[number];

/** What each state means, for the help under the buttons. */
export const STATUS_HELP: Record<HypothesisStatus, string> = {
  "À tester": "pas encore de quoi trancher",
  "En test": "des essais ou des lectures en cours",
  Étayée: "les pièces la soutiennent",
  Nuancée: "vraie sous conditions, à reformuler",
  Réfutée: "les pièces la contredisent",
  Abandonnée: "mise de côté sans conclure",
};

/** For the colours: open, for, against, or set aside. */
export const statusTone = (s: string): "ouverte" | "pour" | "nuance" | "contre" | "cote" =>
  s === "Étayée" ? "pour" : s === "Réfutée" ? "contre" : s === "Nuancée" ? "nuance" : s === "Abandonnée" || s === "Mise de côté" ? "cote" : "ouverte";

export const isSettled = (s: string) => s === "Étayée" || s === "Réfutée" || s === "Nuancée";

export type Sens = "pour" | "contre" | "neutre";
export const SENS: readonly Sens[] = ["pour", "contre", "neutre"];
export const SENS_LABEL: Record<Sens, string> = { pour: "Pour", contre: "Contre", neutre: "À voir" };

/** One piece of evidence. */
export interface Piece {
  id: string;
  /**
   * What it is: a reading note (`BIB-001/abc`), a reference, a day, a campaign, a figure
   * (`campagnes/…/figures/x.svg`), anything a `[[link]]` can point to — or nothing (a free remark).
   */
  cible: string;
  sens: Sens;
  /** Why it counts, in a sentence (Markdown, formulas). */
  note: string;
  /** Day it was added. */
  date: string;
  /** For a free remark or a passage of a note without a page of its own: its title and where it is. */
  titre?: string;
  lien?: string;
}

export interface StatusChange {
  date: string;
  statut: string;
  note: string;
}

export interface Question {
  id: string;
  titre: string;
  /** Context, scope (Markdown). */
  detail: string;
  statut: string;
  /** The answer, once there is one (Markdown). */
  reponse: string;
  ordre: number;
  creee: string;
}

export interface Hypothesis {
  id: string;
  question: string;
  enonce: string;
  /** How to test it: tests, readings, criteria (Markdown). */
  test: string;
  statut: string;
  ordre: number;
  pieces: Piece[];
  historique: StatusChange[];
  creee: string;
}

const txt = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function readPiece(v: unknown, i: number): Piece {
  const o = obj(v);
  const sens = SENS.includes(o.sens as Sens) ? (o.sens as Sens) : "neutre";
  const p: Piece = { id: txt(o.id) || `p${i + 1}`, cible: txt(o.cible), sens, note: txt(o.note), date: txt(o.date) };
  if (txt(o.titre)) p.titre = txt(o.titre);
  if (txt(o.lien)) p.lien = txt(o.lien);
  return p;
}

export function parseQuestion(id: string, text: string): Question {
  const b = obj(JSON.parse(text));
  return { id, titre: txt(b.titre), detail: txt(b.detail), statut: txt(b.statut) || "Ouverte", reponse: txt(b.reponse), ordre: num(b.ordre, 999), creee: txt(b.creee) };
}

export function parseHypothesis(id: string, text: string): Hypothesis {
  const b = obj(JSON.parse(text));
  return {
    id,
    question: txt(b.question),
    enonce: txt(b.enonce),
    test: txt(b.test),
    statut: txt(b.statut) || "À tester",
    ordre: num(b.ordre, 999),
    pieces: arr(b.pieces).map(readPiece),
    historique: arr(b.historique)
      .map((v) => obj(v))
      .map((o) => ({ date: txt(o.date), statut: txt(o.statut), note: txt(o.note) }))
      .filter((c) => c.statut),
    creee: txt(b.creee),
  };
}

/** Writes the fields given, keeps the others (and those of a newer version of the Carnet). */
export function patchResearch<T extends Question | Hypothesis>(id: string, text: string | null, patch: Partial<Omit<T, "id">>): string {
  const raw: Record<string, unknown> = text ? { ...obj(JSON.parse(text)) } : {};
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) raw[k] = v;
  return stableJson({ id, ...raw });
}

export function nextResearchId(prefix: "QUE" | "HYP", ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) {
    const m = new RegExp(`^${prefix}-(\\d{3,})$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

export interface Research {
  questions: Question[];
  hypotheses: Hypothesis[];
  /** Hypotheses of each question, in their order (those whose question is gone: key ""). */
  byQuestion: Map<string, Hypothesis[]>;
  /** « Q1 », « H1.2 » (« H? » for a hypothesis without question). */
  numbers: Map<string, string>;
}

const byOrder = <T extends { ordre: number; id: string }>(a: T, b: T) => a.ordre - b.ordre || a.id.localeCompare(b.id);

/** Every question and hypothesis, in order and numbered (memoised until a file changes). */
export function research(ws: Reader): Research {
  return memo(ws, "research", () => {
    const questions: Question[] = [];
    const hypotheses: Hypothesis[] = [];
    for (const f of ws.list(QUESTIONS_DIR)) {
      const m = /\/((QUE|HYP)-\d{3,})\.json$/.exec(f.path);
      if (!m) continue;
      try {
        if (m[2] === "QUE") questions.push(parseQuestion(m[1]!, f.content));
        else hypotheses.push(parseHypothesis(m[1]!, f.content));
      } catch {
        // An unreadable file is reported by the sync (« À régler »).
      }
    }
    questions.sort(byOrder);
    hypotheses.sort(byOrder);
    const known = new Set(questions.map((q) => q.id));
    const byQuestion = new Map<string, Hypothesis[]>(questions.map((q) => [q.id, []]));
    for (const h of hypotheses) {
      const k = known.has(h.question) ? h.question : "";
      byQuestion.set(k, [...(byQuestion.get(k) ?? []), h]);
    }
    const numbers = new Map<string, string>();
    questions.forEach((q, i) => {
      numbers.set(q.id, `Q${i + 1}`);
      (byQuestion.get(q.id) ?? []).forEach((h, j) => numbers.set(h.id, `H${i + 1}.${j + 1}`));
    });
    for (const h of byQuestion.get("") ?? []) numbers.set(h.id, "H?");
    return { questions, hypotheses, byQuestion, numbers };
  });
}

export const hypothesisOf = (ws: Reader, id: string) => research(ws).hypotheses.find((h) => h.id === id);
export const questionOf = (ws: Reader, id: string) => research(ws).questions.find((q) => q.id === id);

export interface Balance {
  pour: number;
  contre: number;
  neutre: number;
}

export function balance(h: Pick<Hypothesis, "pieces">): Balance {
  const b: Balance = { pour: 0, contre: 0, neutre: 0 };
  for (const p of h.pieces) b[p.sens]++;
  return b;
}

/**
 * What the pieces suggest, as a hint next to the state (never changes it): only once there are
 * at least two pieces for or against, and when the state says otherwise.
 */
export function leaning(h: Pick<Hypothesis, "pieces" | "statut">): { statut: HypothesisStatus; text: string } | null {
  const { pour, contre } = balance(h);
  if (pour + contre < 2 || h.statut === "Abandonnée") return null;
  if (pour && contre) return h.statut === "Nuancée" ? null : { statut: "Nuancée", text: `${pour} pour, ${contre} contre : peut-être « Nuancée » ?` };
  if (pour >= 2 && h.statut !== "Étayée") return { statut: "Étayée", text: `${pour} pièces pour, aucune contre : « Étayée » ?` };
  if (contre >= 2 && h.statut !== "Réfutée") return { statut: "Réfutée", text: `${contre} pièces contre, aucune pour : « Réfutée » ?` };
  return null;
}

/** The new state, kept in the history with its date and why (nothing when it is the same). */
export function withStatus(h: Pick<Hypothesis, "statut" | "historique">, statut: string, date: string, note = ""): Pick<Hypothesis, "statut" | "historique"> {
  if (statut === h.statut) return h;
  return { statut, historique: [...h.historique, { date, statut, note: note.trim() }] };
}

/**
 * A piece added (or its side and note changed when the same target is already there for this
 * hypothesis: one target counts once).
 */
export function withPiece(h: Pick<Hypothesis, "pieces">, p: Omit<Piece, "id"> & { id?: string }): Piece[] {
  const same = p.cible ? h.pieces.findIndex((x) => x.cible === p.cible) : -1;
  if (same >= 0) return h.pieces.map((x, i) => (i === same ? { ...x, sens: p.sens, note: p.note || x.note } : x));
  const used = new Set(h.pieces.map((x) => x.id));
  let n = h.pieces.length + 1;
  while (used.has(`p${n}`)) n++;
  const piece: Piece = { id: p.id && !used.has(p.id) ? p.id : `p${n}`, cible: p.cible, sens: p.sens, note: p.note, date: p.date };
  if (p.titre) piece.titre = p.titre;
  if (p.lien) piece.lien = p.lien;
  return [...h.pieces, piece];
}

/** New order values after moving one item up (-1) or down (+1) among its siblings. */
export function reorder<T extends { id: string; ordre: number }>(siblings: readonly T[], id: string, delta: -1 | 1): Map<string, number> {
  const list = [...siblings].sort(byOrder);
  const i = list.findIndex((x) => x.id === id);
  const j = i + delta;
  const out = new Map<string, number>();
  if (i < 0 || j < 0 || j >= list.length) return out;
  [list[i], list[j]] = [list[j]!, list[i]!];
  list.forEach((x, k) => {
    if (x.ordre !== k + 1) out.set(x.id, k + 1);
  });
  return out;
}

/** The pieces that are this target, or a part of it (a reference's reading notes). */
export function evidenceOf(ws: Reader, key: string): { h: Hypothesis; number: string; piece: Piece }[] {
  const { hypotheses, numbers } = research(ws);
  const out: { h: Hypothesis; number: string; piece: Piece }[] = [];
  for (const h of hypotheses) for (const piece of h.pieces) if (piece.cible === key || piece.cible.startsWith(`${key}/`)) out.push({ h, number: numbers.get(h.id) ?? "", piece });
  return out;
}

/** For each target, the hypotheses it counts for: « H1.1 + », « H2.1 − », « H1.3 ? » (memoised). */
export function evidenceIndex(ws: Reader): Map<string, string> {
  return memo(ws, "evidenceIndex", () => {
    const { hypotheses, numbers } = research(ws);
    const out = new Map<string, string>();
    for (const h of hypotheses)
      for (const p of h.pieces) {
        if (!p.cible) continue;
        const mark = `${numbers.get(h.id)} ${p.sens === "pour" ? "+" : p.sens === "contre" ? "−" : "?"}`;
        out.set(p.cible, out.has(p.cible) ? `${out.get(p.cible)}, ${mark}` : mark);
      }
    return out;
  });
}

/** Counts by state, for the overview and the dashboard. */
export function researchCounts(ws: Reader): { questions: number; hypotheses: number; byStatus: Map<string, number>; settled: number; pieces: number } {
  const { questions, hypotheses } = research(ws);
  const byStatus = new Map<string, number>();
  for (const h of hypotheses) byStatus.set(h.statut, (byStatus.get(h.statut) ?? 0) + 1);
  return {
    questions: questions.length,
    hypotheses: hypotheses.length,
    byStatus,
    settled: hypotheses.filter((h) => isSettled(h.statut)).length,
    pieces: hypotheses.reduce((s, h) => s + h.pieces.length, 0),
  };
}

/** What changed between two days (included): states and pieces, for the weekly review. */
export function researchActivity(ws: Reader, from: string, to: string): { number: string; h: Hypothesis; changes: StatusChange[]; added: Piece[] }[] {
  const { hypotheses, numbers } = research(ws);
  const inside = (d: string) => d >= from && d <= to;
  return hypotheses
    .map((h) => ({ number: numbers.get(h.id) ?? "", h, changes: h.historique.filter((c) => inside(c.date)), added: h.pieces.filter((p) => inside(p.date)) }))
    .filter((x) => x.changes.length || x.added.length);
}
