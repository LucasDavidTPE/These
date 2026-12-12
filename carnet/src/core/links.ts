/**
 * Links between notes: `[[BIB-001]]`, `[[2026-12-08]]`, `[[LEX-003]]`, `[[PIS-002|la piste]]`,
 * `[[BIB-001/k3x9]]` (one passage of a reading)… What a link can point to (references, reading
 * passages, days, notations, leads, requests, campaigns, planning items), how a link is read, what to propose while typing `[[`, and the other way round: for
 * each note, the places that point to it (links and `[@BIB-…]` citations).
 */
import { libraryNotes } from "./annotations/library";
import { comparisonOf, comparisons, notesOf } from "./annotations/comparisons";
import { campaigns } from "./campaigns";
import { dayTitle, isDay, mediumDay, shiftDay } from "./dates";
import { journalPath, notesSection } from "./journal";
import { findSymbol, isSymbol, kindOf, lexicon, lexiconIndex } from "./lexicon";
import { citation } from "./library";
import type { Inline } from "./markdown";
import { memo } from "./memo";
import { balance, hypothesisOf, questionOf, research } from "./research";
import { around, sourceLines, textSources, type Place } from "./sources";
import { texPlain } from "./tex";
import { normalize } from "./text";
import { itemWhen, journalDays, leads, library, planning, requests, type Reader } from "./views";

export type LinkKind = "reference" | "passage" | "jour" | "notation" | "piste" | "demande" | "campagne" | "element" | "question" | "hypothese" | "comparaison";

/** How each kind is named, and the family colour of its pages. */
export const LINK_KINDS: Record<LinkKind, { label: string; tone: string }> = {
  reference: { label: "Référence", tone: "lecture" },
  passage: { label: "Passage", tone: "lecture" },
  jour: { label: "Jour", tone: "temps" },
  notation: { label: "Notation", tone: "ecriture" },
  piste: { label: "Piste", tone: "lecture" },
  demande: { label: "Demande", tone: "lecture" },
  campagne: { label: "Campagne", tone: "essais" },
  element: { label: "Planning", tone: "temps" },
  question: { label: "Question", tone: "pilotage" },
  hypothese: { label: "Hypothèse", tone: "pilotage" },
  comparaison: { label: "Comparaison", tone: "lecture" },
};

export interface LinkTarget {
  /** What goes between the brackets: an identifier, a date, a campaign slug. */
  key: string;
  kind: LinkKind;
  /** What the link shows: « Bernard & Moreau (2017) », « 8 déc. 2026 », « E* »… */
  title: string;
  /** One more line for the list of proposals and the preview. */
  detail: string;
  href: string;
  /** A notation: its symbol, drawn as a formula. */
  tex?: string;
  /** Other words that find it (a reference's key and title, a notation's name). */
  words: string;
}

/** About 48 characters, cut between words. */
const short = (s: string, n = 48) => (s.length > n ? `${s.slice(0, n).replace(/\s\S*$/, "")}…` : s);
/** A statement without its Markdown marks (formulas kept between dollars). */
const plainText = (s: string) =>
  s
    .replace(/\s*\n\s*/g, " ")
    .replace(/\*\*|__|\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (m, t: string, l: string) => (m.startsWith("[[") ? l || t : ""))
    .trim();

const firstLine = (s: string) =>
  s
    .split("\n")
    .map((l) => l.replace(/^#+\s*|^[-*]\s+(\[[ xX]\]\s+)?/, "").trim())
    .find((l) => l && !/^#/.test(l)) ?? "";

function dayTarget(day: string, notes = ""): LinkTarget {
  return { key: day, kind: "jour", title: mediumDay(day), detail: notes ? firstLine(notes) : dayTitle(day), href: `#/jour/${day}`, words: dayTitle(day) };
}

/** Everything a link can point to, in the order proposals are made. */
export function linkTargets(ws: Reader): LinkTarget[] {
  return memo(ws, "linkTargets", () => {
    const out: LinkTarget[] = [];
    for (const r of library(ws).refs)
      out.push({ key: r.id, kind: "reference", title: citation(r) || r.cle || r.id, detail: r.titre, href: `#/lectures/${r.id}`, words: `${r.cle} ${r.titre} ${r.auteurs}` });
    const { questions, hypotheses, numbers } = research(ws);
    const titles = new Map(questions.map((q) => [q.id, q.titre]));
    for (const h of hypotheses)
      out.push({
        key: h.id,
        kind: "hypothese",
        title: `${numbers.get(h.id)} · ${short(plainText(h.enonce))}`,
        detail: [h.statut, titles.get(h.question)].filter(Boolean).join(" · "),
        href: `#/questions/${h.id}`,
        words: h.enonce,
      });
    for (const q of questions) out.push({ key: q.id, kind: "question", title: `${numbers.get(q.id)} · ${short(q.titre)}`, detail: q.statut, href: `#/questions?q=${q.id}`, words: q.titre });
    for (const n of lexicon(ws)) {
      const symbol = isSymbol(kindOf(n));
      out.push({
        key: n.id,
        kind: "notation",
        title: symbol ? texPlain(n.symbole) : n.symbole,
        detail: n.nom,
        href: `#/lexique?n=${n.id}`,
        ...(symbol ? { tex: n.symbole } : {}),
        words: `${n.symbole} ${n.nom}`,
      });
    }
    for (const day of [...journalDays(ws)].reverse()) out.push(dayTarget(day, notesSection(ws.read(journalPath(day)) ?? "")));
    for (const c of campaigns(ws).campaigns)
      out.push({ key: c.slug, kind: "campagne", title: c.titre, detail: [c.statut, c.materiau].filter(Boolean).join(" · "), href: `#/campagnes/${c.slug}`, words: c.type });
    for (const l of leads(ws)) out.push({ key: l.id, kind: "piste", title: l.sujet || l.id, detail: [l.statut, l.constat].filter(Boolean).join(" · "), href: `#/pistes?p=${l.id}`, words: l.suite });
    for (const d of requests(ws))
      out.push({ key: d.id, kind: "demande", title: d.document || d.id, detail: [d.statut, d.interlocuteur].filter(Boolean).join(" · "), href: `#/demandes?d=${d.id}`, words: d.references });
    for (const i of planning(ws).items) out.push({ key: i.id, kind: "element", title: i.titre || i.id, detail: itemWhen(i), href: `#/semaine/${i.debut}?element=${i.id}`, words: i.notes });
    const notes = libraryNotes(ws);
    for (const c of comparisons(ws)) {
      const kept = notesOf(notes, c.notes);
      const articles = [...new Set(kept.map((n) => (n.ref ? citation(n.ref) || n.ref.cle || n.refId : n.refId)))];
      out.push({
        key: c.id,
        kind: "comparaison",
        title: c.titre || c.id,
        detail: `${kept.length} passage${kept.length > 1 ? "s" : ""} · ${articles.join(", ")}`,
        href: `#/confronter?comparaison=${c.id}`,
        words: `${c.theme.etiquette ?? ""} ${c.retenu}`,
      });
    }
    // Last: one passage of a reading (there are many), found by its words or its reference.
    for (const n of notes) {
      const r = n.ref;
      out.push({
        key: `${n.refId}/${n.a.id}`,
        kind: "passage",
        title: `${r ? citation(r) || r.cle || r.id : n.refId}, p. ${n.a.page}`,
        detail: n.a.quote ? `« ${short(n.a.quote, 70)} »` : short(n.a.note, 70) || (n.a.kind === "zone" ? "Zone de la page" : "Note"),
        href: `#/lire/${n.refId}?note=${n.a.id}`,
        words: `${r ? `${r.cle} ${r.auteurs}` : ""} ${n.a.quote} ${n.a.note} ${n.a.tags.join(" ")}`,
      });
    }
    return out;
  });
}

interface LinkIndex {
  byKey: Map<string, LinkTarget>;
}

function linkIndex(ws: Reader): LinkIndex {
  return memo(ws, "linkIndex", () => {
    const byKey = new Map<string, LinkTarget>();
    for (const t of linkTargets(ws)) if (!byKey.has(t.key.toLowerCase())) byKey.set(t.key.toLowerCase(), t);
    // A reference also answers to its citation key: [[Olard2003]].
    for (const r of library(ws).refs) if (r.cle && !byKey.has(r.cle.toLowerCase())) byKey.set(r.cle.toLowerCase(), byKey.get(r.id.toLowerCase())!);
    return { byKey };
  });
}

/** What `[[target]]` points to, or null when nothing has that name (the link shows as broken). */
export function resolveLink(ws: Reader, target: string): LinkTarget | null {
  const t = target.trim();
  const hit = linkIndex(ws).byKey.get(t.toLowerCase());
  if (hit) return hit;
  // Any day can be linked, even one without a note yet.
  if (isDay(t)) return dayTarget(t);
  // A notation by its symbol: [[E^*]], [[\varphi]].
  const list = lexicon(ws);
  const n = list.length ? findSymbol(lexiconIndex(list), t) : undefined;
  return n ? (linkIndex(ws).byKey.get(n.id.toLowerCase()) ?? null) : null;
}

// ---- Proposals while typing `[[` ------------------------------------------------------------

const WORD_DAYS: Record<string, number> = { "aujourd'hui": 0, aujourdhui: 0, hier: -1, "avant-hier": -2, demain: 1 };

/**
 * What to propose for `[[query`: today and yesterday first when nothing is typed; « hier »,
 * « demain » find their day; then what starts with the query, then what contains all its words.
 */
export function suggestLinks(ws: Reader, query: string, today: string, limit = 8): LinkTarget[] {
  const q = normalize(query.trim());
  const targets = linkTargets(ws);
  const out: LinkTarget[] = [];
  const add = (t: LinkTarget) => {
    if (out.length < limit && !out.some((o) => o.key === t.key)) out.push(t);
  };
  const day = (d: string) => resolveLink(ws, d) ?? dayTarget(d);
  if (!q) {
    add(day(today));
    add(day(shiftDay(today, -1)));
    for (const t of targets) if (t.kind !== "jour") add(t);
    return out;
  }
  for (const [w, n] of Object.entries(WORD_DAYS)) if (normalize(w).startsWith(q)) add(day(shiftDay(today, n)));
  const words = q.split(/\s+/);
  const hay = (t: LinkTarget) => normalize(`${t.key} ${t.title} ${t.detail} ${t.words}`);
  const ranked = targets
    .map((t) => {
      const key = normalize(t.key);
      const title = normalize(t.title);
      const rank = key.startsWith(q) || key === q ? 0 : title.startsWith(q) ? 1 : words.every((w) => hay(t).includes(w)) ? 2 : -1;
      // A passage (its title is its reference's citation) comes after everything else.
      return { t, rank: t.kind === "passage" && rank >= 0 ? 3 : rank };
    })
    .filter((x) => x.rank >= 0);
  for (const r of [0, 1, 2, 3]) for (const x of ranked) if (x.rank === r) add(x.t);
  return out;
}

// ---- Backlinks -------------------------------------------------------------------------------

export interface Backlinks {
  /** Target key → the places that point to it (links, and `[@BIB-…]` citations for references). */
  byKey: Map<string, Place[]>;
  /** Links that point to nothing, with where they are. */
  broken: { target: string; place: Place }[];
}

const citedIds = (raw: string) => [...raw.matchAll(/@([\w:-]+)/g)].map((m) => m[1]!);

/** Every link and citation of the notes, by what it points to. */
export function backlinks(ws: Reader): Backlinks {
  return memo(ws, "backlinks", () => {
    const byKey = new Map<string, Place[]>();
    const broken: Backlinks["broken"] = [];
    const add = (key: string, place: Place) => {
      const list = byKey.get(key) ?? [];
      if (!list.some((p) => p.href === place.href && p.label === place.label)) list.push(place);
      byKey.set(key, list);
    };
    for (const src of textSources(ws)) {
      for (const parts of sourceLines(src.text)) {
        parts.forEach((p: Inline, k) => {
          if (p.type === "wiki") {
            const t = resolveLink(ws, p.target);
            const place: Place = { label: src.label, href: src.href, context: around(parts, k), ...(src.key ? { key: src.key } : {}) };
            // A note that links to itself is not a backlink.
            if (t && t.href !== src.href) add(t.key, place);
            else if (!t) broken.push({ target: p.target, place });
          } else if (p.type === "cite") {
            for (const id of citedIds(p.raw)) {
              const t = resolveLink(ws, id);
              if (t?.kind === "reference" && t.href !== src.href) add(t.key, { label: src.label, href: src.href, context: around(parts, k), ...(src.key ? { key: src.key } : {}) });
            }
          }
        });
      }
    }
    return { byKey, broken };
  });
}

/** The places that point to one note. */
export const linksTo = (ws: Reader, key: string): Place[] => backlinks(ws).byKey.get(key) ?? [];

// ---- Preview ---------------------------------------------------------------------------------

/** A few lines about a target, for the preview shown on hover. */
export function linkPreview(ws: Reader, t: LinkTarget): string {
  switch (t.kind) {
    case "reference": {
      const r = library(ws).byId.get(t.key);
      return r ? [r.titre, r.auteurs, r.contribution || r.commentaire].filter((s) => s.trim()).join("\n") : t.detail;
    }
    case "jour": {
      const notes = notesSection(ws.read(journalPath(t.key)) ?? "").trim();
      return notes
        ? notes
            .split("\n")
            .filter((l) => l.trim())
            .slice(0, 4)
            .join("\n")
        : "Pas encore de note ce jour-là.";
    }
    case "notation": {
      const n = lexicon(ws).find((x) => x.id === t.key);
      return n ? [n.nom + (n.unite.trim() ? ` [${n.unite}]` : ""), n.definition].filter((s) => s.trim()).join("\n") : t.detail;
    }
    case "hypothese": {
      const h = hypothesisOf(ws, t.key);
      if (!h) return t.detail;
      const b = balance(h);
      const counts = [b.pour && `${b.pour} pour`, b.contre && `${b.contre} contre`, b.neutre && `${b.neutre} à voir`].filter(Boolean).join(" · ");
      return [h.enonce, `**${h.statut}**${counts ? ` — ${counts}` : ""}`].join("\n");
    }
    case "question": {
      const q = questionOf(ws, t.key);
      const n = q ? (research(ws).byQuestion.get(q.id) ?? []).length : 0;
      return q ? [q.titre, `**${q.statut}** — ${n} hypothèse${n > 1 ? "s" : ""}`, q.detail].filter((s) => s.trim()).join("\n") : t.detail;
    }
    case "passage": {
      const n = libraryNotes(ws).find((x) => `${x.refId}/${x.a.id}` === t.key);
      if (!n) return t.detail;
      return [n.a.quote ? `« ${n.a.quote} »` : "", n.a.note].filter((s) => s.trim()).join("\n");
    }
    case "comparaison": {
      const c = comparisonOf(ws, t.key);
      return c ? [t.detail, c.retenu].filter((s) => s.trim()).join("\n") : t.detail;
    }
    case "piste": {
      const l = leads(ws).find((x) => x.id === t.key);
      return l ? [l.statut, l.constat, l.suite].filter((s) => s.trim()).join("\n") : t.detail;
    }
    default:
      return t.detail;
  }
}

/** For Word: `[[BIB-001]]` → « Bernard & Moreau (2017) », `[[2026-12-08]]` → « 8 déc. 2026 ». */
export function linkLabel(ws: Reader) {
  return (target: string) => resolveLink(ws, target)?.title;
}
