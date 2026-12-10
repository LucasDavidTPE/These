/**
 * The texts of the notes (journal, state of the art, reading cards and notes, logbooks, Inbox,
 * writing plan, planning notes), each with where it is: what the lexicon and the links read.
 */
import { ANNOTATIONS_DIR, parseAnnotations } from "./annotations/model";
import { PLAN_PATH, parsePlan } from "./annotations/plan";
import { campaignNotes, campaigns } from "./campaigns";
import { mediumDay } from "./dates";
import { journalPath } from "./journal";
import { citation } from "./library";
import { parseMarkdown, type Inline } from "./markdown";
import { research } from "./research";
import { captures, journalDays, library, paragraphs, planning, type Reader } from "./views";

export interface Place {
  label: string;
  href: string;
  /** The sentence around (Markdown, formulas between dollars). */
  context: string;
  /** What the text belongs to, when a link can point to it (a day, a reading note `BIB-001/id`…). */
  key?: string;
}

export interface Source {
  label: string;
  href: string;
  text: string;
  key?: string;
}

/** Every text where notations may be written. */
export function textSources(ws: Reader): Source[] {
  const out: Source[] = [];
  for (const day of journalDays(ws)) out.push({ label: `Note du ${mediumDay(day)}`, href: `#/jour/${day}`, text: ws.read(journalPath(day)) ?? "", key: day });
  const lib = library(ws);
  for (const p of paragraphs(ws)) out.push({ label: `État de l'art · ${p.theme || "sans thème"}`, href: "#/etat-de-l-art", text: p.text });
  const analysis = ws.read("bibliotheque/analyse/analyse-croisee.md");
  if (analysis) out.push({ label: "Analyse croisée", href: "#/etat-de-l-art", text: analysis });
  for (const r of lib.refs) {
    const text = [r.commentaire, r.contribution, ...Object.values(r.fiche)].filter((t) => t.trim()).join("\n\n");
    if (text) out.push({ label: `Fiche · ${citation(r) || r.id}`, href: `#/lectures/${r.id}`, text, key: r.id });
  }
  for (const f of ws.list(ANNOTATIONS_DIR)) {
    const m = /\/(BIB-\d+)\.json$/.exec(f.path);
    if (!m) continue;
    const r = lib.byId.get(m[1]!);
    for (const a of parseAnnotations(m[1]!, f.content).annotations)
      if (a.note.trim()) out.push({ label: `Note de lecture · ${r ? citation(r) || r.cle : m[1]}, p. ${a.page}`, href: `#/lire/${m[1]}?note=${a.id}`, text: a.note, key: `${m[1]}/${a.id}` });
  }
  for (const c of campaigns(ws).campaigns) for (const n of campaignNotes(ws, c.slug)) out.push({ label: `Carnet de bord · ${c.titre}`, href: `#/campagnes/${c.slug}`, text: n.text, key: c.slug });
  for (const c of captures(ws)) out.push({ label: "Boîte", href: "#/boite", text: c.content });
  const plan = ws.read(PLAN_PATH);
  if (plan) {
    try {
      for (const s of parsePlan(plan).sections) if (s.texte.trim()) out.push({ label: `Plan · ${s.titre}`, href: "#/plan", text: s.texte });
    } catch {
      // A plan that cannot be read is reported by its own page.
    }
  }
  for (const i of planning(ws).items) if (i.notes.trim()) out.push({ label: i.titre, href: `#/semaine/${i.debut}?element=${i.id}`, text: i.notes, key: i.id });
  const { questions, hypotheses, numbers } = research(ws);
  for (const q of questions) out.push({ label: `Question ${numbers.get(q.id)}`, href: `#/questions?q=${q.id}`, text: [q.titre, q.detail, q.reponse].filter((t) => t.trim()).join("\n\n"), key: q.id });
  for (const h of hypotheses)
    out.push({ label: `Hypothèse ${numbers.get(h.id)}`, href: `#/questions/${h.id}`, text: [h.enonce, h.test, ...h.pieces.map((p) => p.note)].filter((t) => t.trim()).join("\n\n"), key: h.id });
  return out;
}

export const plainOf = (p: Inline) => (p.type === "math" ? `$${p.tex}$` : p.type === "code" ? `\`${p.text}\`` : p.type === "cite" || p.type === "wiki" ? p.raw : p.text);

/** About 90 characters on each side of part `k` (and `from`…`to` inside it), never cutting a formula. */
export function around(parts: readonly Inline[], k: number, from = 0, to?: number): string {
  const all = plainOf(parts[k]!);
  const mid = parts[k]!.type === "math" ? all : all.slice(from, to);
  let left = parts[k]!.type === "math" ? "" : all.slice(0, from);
  let right = parts[k]!.type === "math" ? "" : all.slice(to ?? all.length);
  for (let i = k - 1; i >= 0 && left.length < 90; i--) {
    const t = plainOf(parts[i]!);
    if (parts[i]!.type === "math" && left.length + t.length > 90) break;
    left = t + left;
  }
  for (let i = k + 1; i < parts.length && right.length < 90; i++) {
    const t = plainOf(parts[i]!);
    if (parts[i]!.type === "math" && right.length + t.length > 90) break;
    right += t;
  }
  const cutLeft = left.length > 90 && !/\$/.test(left.slice(0, left.length - 90));
  const cutRight = right.length > 90 && !/\$/.test(right.slice(90));
  if (cutLeft) left = "…" + left.slice(left.length - 90).replace(/^\S*\s/, "");
  if (cutRight) right = right.slice(0, 90).replace(/\s\S*$/, "") + "…";
  return `${left}${mid}${right}`.replace(/\s+/g, " ").trim();
}

/** The lines of inline parts of a Markdown text, formula blocks as one part. */
export function sourceLines(text: string): Inline[][] {
  const out: Inline[][] = [];
  for (const b of parseMarkdown(text)) {
    if (b.type === "math") out.push([{ type: "math", tex: b.tex, display: true }]);
    else if (b.type === "list") out.push(...b.items);
    else out.push(b.content);
  }
  return out;
}
