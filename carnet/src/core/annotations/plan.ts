/**
 * The writing plan (« Plan de rédaction »): the outline of a chapter or of the state of the art,
 * with the reading notes placed under its sections in the order they will be used — the notes
 * become the skeleton of the text, exported to Word with their citations. One file,
 * `bibliotheque/plan-de-redaction.json`; a note is named by its reference and its id
 * (`BIB-003/a1b2c3`), so it stays in place when it is edited and is skipped once deleted.
 */
import { inlineRuns, type Block, type Run } from "../docx";
import type { Reference } from "../library";
import { stableJson } from "../store/files";
import { quoteCitation, quoteSource, type LibraryNote } from "./library";
import { keywords } from "./suggest";

export const PLAN_PATH = "bibliotheque/plan-de-redaction.json";

export type Level = 1 | 2 | 3;

export interface PlanSection {
  id: string;
  titre: string;
  niveau: Level;
  /** Note keys (`BIB-003/a1b2c3`), in the order of the text. */
  notes: string[];
  /** What the section should say, in a sentence or two (optional). */
  texte: string;
}

export interface Plan {
  titre: string;
  sections: PlanSection[];
}

export const noteKey = (refId: string, id: string) => `${refId}/${id}`;
export const keyOfNote = (n: Pick<LibraryNote, "refId" | "a">) => noteKey(n.refId, n.a.id);

export function parsePlan(text: string | null): Plan {
  const plan: Plan = { titre: "", sections: [] };
  try {
    const o = text ? (JSON.parse(text) as unknown) : null;
    if (!o || typeof o !== "object") return plan;
    const r = o as Record<string, unknown>;
    if (typeof r.titre === "string") plan.titre = r.titre;
    const seen = new Set<string>();
    for (const s of Array.isArray(r.sections) ? r.sections : []) {
      if (!s || typeof s !== "object") continue;
      const x = s as Record<string, unknown>;
      const id = typeof x.id === "string" && x.id && !seen.has(x.id) ? x.id : nextId(plan);
      seen.add(id);
      const niveau = x.niveau === 2 || x.niveau === 3 ? x.niveau : 1;
      const notes = Array.isArray(x.notes) ? [...new Set(x.notes.filter((k): k is string => typeof k === "string" && k.includes("/")))] : [];
      plan.sections.push({ id, titre: typeof x.titre === "string" ? x.titre : "", niveau, notes, texte: typeof x.texte === "string" ? x.texte : "" });
    }
  } catch {
    // unreadable: an empty plan (the file stays in the history)
  }
  return plan;
}

export const planJson = (p: Plan) => stableJson({ titre: p.titre, sections: p.sections.map((s) => ({ id: s.id, titre: s.titre, niveau: s.niveau, texte: s.texte, notes: s.notes })) });

function nextId(p: Plan): string {
  let n = 0;
  for (const s of p.sections) {
    const m = /^s(\d+)$/.exec(s.id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  return `s${n + 1}`;
}

/** A new section, after the given one (and its subsections), or at the end. */
export function addSection(p: Plan, titre: string, niveau: Level, after?: string): { plan: Plan; id: string } {
  const id = nextId(p);
  const s: PlanSection = { id, titre: titre.trim(), niveau, notes: [], texte: "" };
  const i = after ? p.sections.findIndex((x) => x.id === after) : -1;
  const at = i < 0 ? p.sections.length : blockEnd(p, i);
  return { plan: { ...p, sections: [...p.sections.slice(0, at), s, ...p.sections.slice(at)] }, id };
}

export function updateSection(p: Plan, id: string, patch: Partial<Pick<PlanSection, "titre" | "niveau" | "texte">>): Plan {
  return { ...p, sections: p.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
}

/** Only this section goes; its subsections move up into the one before, its notes go back to « to place ». */
export function removeSection(p: Plan, id: string): Plan {
  return { ...p, sections: p.sections.filter((s) => s.id !== id) };
}

/** The end (exclusive) of a section with its subsections. */
function blockEnd(p: Plan, i: number): number {
  const lv = p.sections[i]!.niveau;
  let j = i + 1;
  while (j < p.sections.length && p.sections[j]!.niveau > lv) j++;
  return j;
}

/** Moves a section with its subsections above or below the next section of the same level. */
export function moveSection(p: Plan, id: string, delta: -1 | 1): Plan {
  const s = p.sections;
  const i = s.findIndex((x) => x.id === id);
  if (i < 0) return p;
  const lv = s[i]!.niveau;
  const end = blockEnd(p, i);
  if (delta < 0) {
    let k = i - 1;
    while (k >= 0 && s[k]!.niveau > lv) k--;
    if (k < 0 || s[k]!.niveau < lv) return p;
    return { ...p, sections: [...s.slice(0, k), ...s.slice(i, end), ...s.slice(k, i), ...s.slice(end)] };
  }
  if (end >= s.length || s[end]!.niveau !== lv) return p;
  const end2 = blockEnd(p, end);
  return { ...p, sections: [...s.slice(0, i), ...s.slice(end, end2), ...s.slice(i, end), ...s.slice(end2)] };
}

const withNotes = (p: Plan, id: string, f: (notes: string[]) => string[]): Plan => ({ ...p, sections: p.sections.map((s) => (s.id === id ? { ...s, notes: f(s.notes) } : s)) });

/** Puts a note in a section, at the end or before another note (a note dropped on another). */
export const placeNote = (p: Plan, id: string, key: string, before?: string): Plan =>
  withNotes(p, id, (ns) => {
    const rest = ns.filter((k) => k !== key);
    const at = before && before !== key ? rest.indexOf(before) : -1;
    return at < 0 ? (ns.includes(key) ? ns : [...rest, key]) : [...rest.slice(0, at), key, ...rest.slice(at)];
  });
export const unplaceNote = (p: Plan, id: string, key: string): Plan => withNotes(p, id, (ns) => ns.filter((k) => k !== key));

export function moveNote(p: Plan, id: string, key: string, delta: -1 | 1): Plan {
  return withNotes(p, id, (ns) => {
    const i = ns.indexOf(key);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ns.length) return ns;
    const out = [...ns];
    [out[i], out[j]] = [out[j]!, out[i]!];
    return out;
  });
}

export function moveNoteTo(p: Plan, key: string, from: string, to: string): Plan {
  return from === to ? p : placeNote(unplaceNote(p, from, key), to, key);
}

/** The sections where each note is placed. */
export function placements(p: Plan): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const s of p.sections) for (const k of s.notes) out.set(k, [...(out.get(k) ?? []), s.id]);
  return out;
}

/** « 1 », « 1.2 », « 1.2.1 »: numbers as in the manuscript. */
export function numbering(p: Plan): Map<string, string> {
  const out = new Map<string, string>();
  const n = [0, 0, 0];
  for (const s of p.sections) {
    const i = s.niveau - 1;
    n[i]!++;
    for (let j = i + 1; j < 3; j++) n[j] = 0;
    out.set(
      s.id,
      n
        .slice(0, i + 1)
        .map((x) => x || 1)
        .join("."),
    );
  }
  return out;
}

/** The plan in Markdown: headings, then each note as a quote with its citation and the remark. */
export function planMarkdown(p: Plan, byKey: ReadonlyMap<string, LibraryNote>): string {
  const num = numbering(p);
  const out: string[] = [`# ${p.titre || "Plan de rédaction"}`, ""];
  for (const s of p.sections) {
    out.push(`${"#".repeat(s.niveau + 1)} ${num.get(s.id)} ${s.titre}`, "");
    if (s.texte.trim()) out.push(s.texte.trim(), "");
    for (const k of s.notes) {
      const n = byKey.get(k);
      if (!n) continue;
      if (n.a.quote) out.push(`> ${quoteCitation(n.a.quote, n.a.page, n.ref, n.refId).text}`);
      else out.push(`> [${n.a.kind === "zone" ? "Figure" : "Note"} : ${quoteSource(n.a.page, n.ref, n.refId)}]`);
      if (n.a.note.trim()) out.push(">", `> → ${n.a.note.trim()}`);
      out.push("");
    }
  }
  return out.join("\n").trimEnd() + "\n";
}

/** The plan as the skeleton of a Word draft; the references quoted at the end. */
export function planBlocks(p: Plan, byKey: ReadonlyMap<string, LibraryNote>, subtitle: string, refRuns: (r: Reference) => Run[]): Block[] {
  const num = numbering(p);
  const out: Block[] = [{ kind: "title", runs: [{ text: p.titre || "Plan de rédaction" }] }];
  if (subtitle) out.push({ kind: "note", runs: [{ text: subtitle }] });
  const used = new Map<string, Reference>();
  for (const s of p.sections) {
    out.push({ kind: s.niveau === 1 ? "h1" : "h2", runs: [{ text: `${num.get(s.id)} ${s.titre}` }] });
    if (s.texte.trim()) out.push({ kind: "p", runs: [{ text: s.texte.trim() }] });
    for (const k of s.notes) {
      const n = byKey.get(k);
      if (!n) continue;
      if (n.ref) used.set(n.refId, n.ref);
      const runs: Run[] = n.a.quote
        ? [{ text: `« ${n.a.quote} »`, italic: true }, { text: ` (${quoteSource(n.a.page, n.ref, n.refId)})` }]
        : [{ text: `[${n.a.kind === "zone" ? "Figure" : "Note"} : ${quoteSource(n.a.page, n.ref, n.refId)}]` }];
      out.push({ kind: "li", runs });
      if (n.a.note.trim()) out.push({ kind: "note", runs: [{ text: "→ " }, ...inlineRuns(n.a.note.trim())] });
    }
  }
  if (used.size) {
    out.push({ kind: "h1", runs: [{ text: "Références" }] });
    for (const r of [...used.values()].sort((a, b) => a.auteurs.localeCompare(b.auteurs, "fr") || (a.annee ?? 0) - (b.annee ?? 0))) out.push({ kind: "ref", runs: refRuns(r) });
  }
  return out;
}

/**
 * A plan pasted as text, one section per line: the level comes from the numbering (« 1.2 »), from
 * Markdown titles (« ## »), or from the indentation (two spaces or a tab per level).
 */
export function planFromText(text: string, titre = ""): Plan {
  let p: Plan = { titre, sections: [] };
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const indent = /^[ \t]*/.exec(raw)![0].replace(/\t/g, "  ").length;
    let line = raw.trim().replace(/^[-*•]\s+/, "");
    let niveau = Math.min(3, Math.floor(indent / 2) + 1);
    const md = /^(#{1,6})\s+/.exec(line);
    if (md) {
      niveau = Math.min(3, md[1]!.length);
      line = line.slice(md[0].length);
    }
    const num = /^(\d+(?:\.\d+)*)[.)]?\s+/.exec(line) ?? /^([IVX]+|[A-Z])[.)]\s+/.exec(line);
    if (num) {
      niveau = Math.min(3, num[1]!.split(".").length);
      line = line.slice(num[0].length);
    }
    if (line.trim()) p = addSection(p, line.trim(), niveau as Level).plan;
  }
  return p;
}

/** A first plan from the tags: one section per tag (most used first), its notes already placed. */
export function planFromTags(notes: readonly LibraryNote[], tags: readonly string[], titre = ""): Plan {
  let p: Plan = { titre, sections: [] };
  for (const t of tags) {
    const r = addSection(p, t.charAt(0).toUpperCase() + t.slice(1), 1);
    p = r.plan;
    for (const n of notes) if (n.a.tags.includes(t)) p = placeNote(p, r.id, keyOfNote(n));
  }
  return p;
}

/**
 * References not read yet that seem to speak of what a section is about: the words of its title,
 * its idea, its notes and their tags, against the title and the contribution of each reference
 * (rare words count more). Two words in common at least; the references already quoted are left out.
 */
export function readingFor(s: PlanSection, byKey: ReadonlyMap<string, LibraryNote>, refs: readonly Reference[], max = 3): Reference[] {
  const notes = s.notes.map((k) => byKey.get(k)).filter((n): n is LibraryNote => !!n);
  const words = keywords([s.titre, s.texte, ...notes.flatMap((n) => [n.a.quote, n.a.note, ...n.a.tags])].join(" "));
  const quoted = new Set(notes.map((n) => n.refId));
  const cands = refs.filter((r) => r.statut !== "Lu" && r.statut !== "Écarté" && !quoted.has(r.id));
  const kw = cands.map((r) => keywords(`${r.titre} ${r.contribution} ${r.commentaire}`));
  const df = new Map<string, number>();
  for (const k of kw) for (const w of k) df.set(w, (df.get(w) ?? 0) + 1);
  return cands
    .map((r, i) => {
      const shared = [...kw[i]!].filter((w) => words.has(w));
      return { r, n: shared.length, score: shared.reduce((t, w) => t + Math.log(1 + cands.length / df.get(w)!), 0) };
    })
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.score - a.score || a.r.id.localeCompare(b.r.id))
    .slice(0, max)
    .map((x) => x.r);
}

/** The sections where the notes of a reference are placed, with how many: « 1.1 Le modèle (3) ». */
export function sectionsOfReference(p: Plan, refId: string): { id: string; number: string; titre: string; n: number }[] {
  const num = numbering(p);
  return p.sections.map((s) => ({ id: s.id, number: num.get(s.id)!, titre: s.titre, n: s.notes.filter((k) => k.startsWith(`${refId}/`)).length })).filter((x) => x.n > 0);
}
