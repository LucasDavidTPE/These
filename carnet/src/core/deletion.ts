/**
 * Deleting things, the same way everywhere, and putting them back.
 *
 * Nothing is ever erased without a trace. For an object (a manuscript, a campaign, a reference,
 * a day note…), a **deletion plan** says which files go with it (a folder: every file under it)
 * and what still points to it elsewhere (a reference cited in paragraphs, hypotheses,
 * comparisons, manuscripts…): those are not touched, only listed, so that the confirmation says
 * what will happen.
 *
 * Where each file is kept:
 * - its content is already in the repository's history (connected, sent, unchanged since):
 *   it is simply deleted, git keeps it, and the log notes its blob to read it back;
 * - otherwise (no repository linked — demonstration, this device only —, or changes not sent
 *   yet): it is moved to `.supprimes/<date>/<its path>`, so nothing is lost either.
 *
 * One deletion is one entry of `.supprimes/journal.json` (date, device, what, its files and where
 * each one is kept): « Supprimés récemment » shows it as one line, « Remettre » restores every
 * file at once. The log keeps the latest {@link LOG_MAX} deletions; older ones remain in the
 * history (« Chercher dans les 30 derniers envois ») or in `.supprimes/`.
 */
import { comparisonPath, comparisons, comparisonsWith } from "./annotations/comparisons";
import { annotationsPath, parseAnnotations } from "./annotations/model";
import { campaigns, CAMPAIGNS_DIR } from "./campaigns";
import { mediumDay } from "./dates";
import { figureSourcesPath, parseFigureSources } from "./figureSources";
import { journalPath } from "./journal";
import { leadPath } from "./leads";
import { citation, photosDir, referencePath } from "./library";
import { linksTo } from "./links";
import { citedIn } from "./manuscriptBiblio";
import { MANUSCRIPTS_DIR, manuscripts } from "./manuscripts";
import { memo } from "./memo";
import { DELETED_DIR, idOfPath } from "./planning";
import { evidenceOf, research, researchPath } from "./research";
import { requestPath } from "./requests";
import { encodingFor, stableJson, type Encoding, type FileRecord } from "./store/files";
import { describePath } from "./trash";
import { texPlain } from "./tex";
import { lexicon, notationPath } from "./lexicon";
import { leads, library, paragraphs, planning, requests, type Reader } from "./views";

export const TRASH_DIR = ".supprimes";
export const TRASH_LOG = `${TRASH_DIR}/journal.json`;
/** Deletions kept in the log (one line each in « Supprimés récemment »). */
export const LOG_MAX = 60;

export type DeletionKind =
  | "manuscrit"
  | "campagne"
  | "reference"
  | "jour"
  | "demande"
  | "piste"
  | "bilan"
  | "retour"
  | "version"
  | "note-essai"
  | "figure"
  | "comparaison"
  | "question"
  | "hypothese"
  | "notation"
  | "capture"
  | "photo"
  | "paragraphe"
  | "eprouvette"
  | "copie"
  | "essai";

/**
 * What to delete. `key`: the project (manuscript), the slug (campaign), the identifier
 * (reference, request, lead, comparison, question, hypothesis, notation), the day (day note),
 * the folder (feedback received), or the path of the file (anything else).
 */
export interface DeletionTarget {
  kind: DeletionKind;
  key: string;
}

/** How each kind is named: « le manuscrit », « une référence », feminine or not, big or not. */
const KINDS: Record<DeletionKind, { the: string; a: string; label: string; feminine: boolean; big?: boolean; back: string }> = {
  manuscrit: { the: "le manuscrit", a: "un manuscrit", label: "Manuscrit", feminine: false, big: true, back: "#/manuscrits" },
  campagne: { the: "la campagne", a: "une campagne", label: "Campagne", feminine: true, big: true, back: "#/campagnes" },
  reference: { the: "la référence", a: "une référence", label: "Référence", feminine: true, big: true, back: "#/lectures" },
  jour: { the: "la note du jour", a: "une note supprimée", label: "Note", feminine: true, back: "#/journal" },
  demande: { the: "la demande", a: "une demande", label: "Demande", feminine: true, back: "#/demandes" },
  piste: { the: "la piste", a: "une piste", label: "Piste", feminine: true, back: "#/pistes" },
  bilan: { the: "le bilan", a: "un bilan", label: "Bilan", feminine: false, back: "#/bilan" },
  retour: { the: "le retour", a: "un retour", label: "Retour", feminine: false, back: "" },
  version: { the: "la version", a: "une version", label: "Version", feminine: true, back: "" },
  "note-essai": { the: "la note", a: "une note", label: "Note d'essai", feminine: true, back: "" },
  figure: { the: "la figure", a: "une figure", label: "Figure", feminine: true, back: "" },
  comparaison: { the: "la comparaison", a: "une comparaison", label: "Comparaison", feminine: true, back: "#/confronter" },
  question: { the: "la question", a: "une question", label: "Question", feminine: true, back: "#/questions" },
  hypothese: { the: "l'hypothèse", a: "une hypothèse", label: "Hypothèse", feminine: true, back: "#/questions" },
  notation: { the: "la notation", a: "une notation", label: "Notation", feminine: true, back: "#/lexique" },
  capture: { the: "la capture", a: "une capture", label: "Capture", feminine: true, back: "" },
  photo: { the: "la photo", a: "une photo", label: "Photo", feminine: true, back: "" },
  paragraphe: { the: "le paragraphe", a: "un paragraphe", label: "Paragraphe", feminine: false, back: "" },
  eprouvette: { the: "l'éprouvette", a: "une éprouvette", label: "Éprouvette", feminine: true, back: "" },
  essai: { the: "l'essai", a: "un essai", label: "Essai", feminine: false, back: "" },
  copie: { the: "l'autre version", a: "une autre version", label: "Autre version de", feminine: true, back: "" },
};

/** What still points to the object (not deleted, listed in the confirmation). */
export type DependentGroup = "paragraphe" | "hypothese" | "comparaison" | "manuscrit" | "figure" | "piste" | "demande" | "note";

export interface Dependent {
  group: DependentGroup;
  label: string;
  href: string;
}

const GROUP_WORDS: Record<DependentGroup, [string, string]> = {
  paragraphe: ["paragraphe d'état de l'art", "paragraphes d'état de l'art"],
  hypothese: ["hypothèse", "hypothèses"],
  comparaison: ["comparaison", "comparaisons"],
  manuscrit: ["bibliographie de manuscrit", "bibliographies de manuscrits"],
  figure: ["figure de manuscrit", "figures de manuscrits"],
  piste: ["piste", "pistes"],
  demande: ["demande", "demandes"],
  note: ["note", "notes"],
};
const GROUP_ORDER: DependentGroup[] = ["paragraphe", "hypothese", "comparaison", "manuscrit", "figure", "piste", "demande", "note"];

export interface DeletionPlan {
  target: DeletionTarget;
  /** What it is, for the log, the toast and « Supprimés récemment »: « Manuscrit « Thèse » ». */
  title: string;
  /** The question of the confirmation: « Supprimer le manuscrit « Thèse » ? ». */
  question: string;
  /** The confirm button: names the object for big things. */
  confirm: string;
  /** After deleting: « Manuscrit « Thèse » supprimé. » */
  done: string;
  files: string[];
  /** What goes: « le plan, la dernière analyse, la bibliographie et 1 version ». */
  contents: string;
  dependents: Dependent[];
  /** « Elle est citée dans 3 paragraphes et 1 hypothèse : ces liens resteront, mais mèneront à une référence supprimée. » */
  dependentsText: string;
  /** What is not touched (big files outside the repository), or "". */
  untouched: string;
  /** Where to go after deleting it from its own page ("" : stay). */
  back: string;
  /** « Tu pourras la remettre depuis À régler → Supprimés récemment. » */
  restoreHint: string;
}

/** « cette référence », « ce manuscrit », and whether the word is feminine (for « supprimée »). */
export function kindWords(kind: DeletionKind): { the: string; that: string; feminine: boolean } {
  const k = KINDS[kind];
  return { the: k.the, that: k.the.replace(/^(le |la |l')/, k.feminine ? "cette " : "ce "), feminine: k.feminine };
}

// ---- Words ------------------------------------------------------------------------------------

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** « a, b et c ». */
export function listWords(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} et ${parts.at(-1)}`;
}

const quoted = (s: string) => `« ${s.trim()} »`;
const fileOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- What is it -------------------------------------------------------------------------------

/** The name of the object (« Thèse », « Martin (2019) », « 8 déc. 2026 »), or "" if it no longer exists. */
function nameOf(ws: Reader, t: DeletionTarget): string {
  switch (t.kind) {
    case "manuscrit":
      return manuscripts(ws).docs.find((d) => d.projet === t.key)?.m.titre || t.key;
    case "campagne":
      return campaigns(ws).campaigns.find((c) => c.slug === t.key)?.titre || t.key;
    case "reference": {
      const r = library(ws).byId.get(t.key);
      return r ? citation(r) || r.cle || r.titre || t.key : t.key;
    }
    case "jour":
      return mediumDay(t.key);
    case "demande":
      return requests(ws).find((d) => d.id === t.key)?.document || t.key;
    case "piste":
      return leads(ws).find((l) => l.id === t.key)?.sujet || t.key;
    case "comparaison":
      return comparisons(ws).find((c) => c.id === t.key)?.titre || t.key;
    case "question": {
      const { questions, numbers } = research(ws);
      const q = questions.find((x) => x.id === t.key);
      return q ? `${numbers.get(q.id) ?? q.id} · ${q.titre}` : t.key;
    }
    case "hypothese": {
      const { hypotheses, numbers } = research(ws);
      const h = hypotheses.find((x) => x.id === t.key);
      return h ? (numbers.get(h.id) ?? h.id) : t.key;
    }
    case "notation": {
      const n = lexicon(ws).find((x) => x.id === t.key);
      return n ? texPlain(n.symbole) || n.nom : t.key;
    }
    case "bilan": {
      const m = /(\d{4})-S(\d+)\.md$/.exec(t.key);
      return m ? `semaine ${Number(m[2])} de ${m[1]}` : fileOf(t.key);
    }
    case "note-essai": {
      const first = (ws.read(t.key) ?? "").split("\n").find((l) => l.startsWith("# "));
      return first ? first.slice(2).trim() : fileOf(t.key);
    }
    case "figure": {
      const info = ws.read(t.key.replace(/\.svg$/, ".json"));
      try {
        const titre = info ? (JSON.parse(info) as { titre?: unknown }).titre : "";
        if (typeof titre === "string" && titre.trim()) return titre.trim();
      } catch {
        // no card: its file name
      }
      return fileOf(t.key).replace(/\.svg$/, "");
    }
    case "retour": {
      const raw = ws.read(`${t.key}/retour.json`);
      try {
        const r = raw ? (JSON.parse(raw) as { de?: unknown; recu?: unknown }) : {};
        const de = typeof r.de === "string" && r.de ? r.de : "relecteur";
        const recu = typeof r.recu === "string" && r.recu ? ` du ${r.recu.split("-").reverse().join("/")}` : "";
        return `${de}${recu}`;
      } catch {
        return fileOf(t.key);
      }
    }
    case "version":
      return fileOf(t.key).replace(/\.json$/, "").replace(/_/g, " ");
    case "eprouvette":
      return fileOf(t.key).replace(/\.json$/, "");
    case "essai":
      return fileOf(t.key);
    case "copie":
      return describePath(t.key.replace(/^\.conflits\/[^/]+\//, ""));
    default:
      return "";
  }
}

/** The files that go with an object (a folder: every file under it), sorted. */
export function filesOf(ws: Reader, t: DeletionTarget): string[] {
  const one = (p: string) => (ws.read(p) !== null || ws.list(p.slice(0, p.lastIndexOf("/"))).some((r) => r.path === p) ? [p] : []);
  const under = (dir: string) => ws.list(dir).map((r) => r.path);
  switch (t.kind) {
    case "manuscrit":
      return under(`${MANUSCRIPTS_DIR}/${t.key}`);
    case "campagne":
      return under(`${CAMPAIGNS_DIR}/${t.key}`);
    case "reference":
      return [...one(referencePath(t.key)), ...one(annotationsPath(t.key)), ...under(photosDir(t.key))];
    case "jour":
      return one(journalPath(t.key));
    case "demande":
      return one(requestPath(t.key));
    case "piste":
      return one(leadPath(t.key));
    case "comparaison":
      return one(comparisonPath(t.key));
    case "question":
    case "hypothese":
      return one(researchPath(t.key));
    case "notation":
      return one(notationPath(t.key));
    case "retour":
    case "essai":
      return under(t.key);
    case "figure":
      return [...one(t.key), ...one(t.key.replace(/\.svg$/, ".json"))];
    default:
      return one(t.key);
  }
}

/** « le plan, la dernière analyse, la bibliographie et 2 versions ». */
function contentsOf(ws: Reader, t: DeletionTarget, files: readonly string[]): string {
  const parts: string[] = [];
  let others = 0;
  const count = (test: (p: string) => boolean) => files.filter(test).length;
  if (t.kind === "manuscrit") {
    const dir = `${MANUSCRIPTS_DIR}/${t.key}/`;
    const rest = (p: string) => p.slice(dir.length);
    const known = (p: string) => /^(manuscrit|etat|bibliographie|bibliographie-main|figures-sources|progression)\.json$/.test(rest(p)) || /^(versions|retours)\//.test(rest(p));
    if (files.some((p) => rest(p) === "manuscrit.json")) parts.push("le plan");
    if (files.some((p) => rest(p) === "etat.json")) parts.push("la dernière analyse");
    if (files.some((p) => /^bibliographie(-main)?\.json$/.test(rest(p)))) parts.push("la bibliographie");
    if (files.some((p) => rest(p) === "figures-sources.json")) parts.push("les sources des figures");
    if (files.some((p) => rest(p) === "progression.json")) parts.push("l'historique des mots écrits");
    const versions = count((p) => rest(p).startsWith("versions/") && p.endsWith(".json"));
    if (versions) parts.push(plural(versions, "version", "versions"));
    const fb = count((p) => /^retours\/[^/]+\/retour\.json$/.test(rest(p)));
    if (fb) parts.push(plural(fb, "retour reçu", "retours reçus"));
    others = count((p) => !known(p));
  } else if (t.kind === "campagne") {
    const dir = `${CAMPAIGNS_DIR}/${t.key}/`;
    const rest = (p: string) => p.slice(dir.length);
    if (files.some((p) => rest(p) === "campagne.json")) parts.push("la fiche");
    const trials = count((p) => /^essais\/[^/]+\/essai\.json$/.test(rest(p)));
    if (trials) parts.push(plural(trials, "essai", "essais"));
    const tsrst = count((p) => /^tsrst\/[^/]+\/essais\/[^/]+\.json$/.test(rest(p)));
    if (tsrst) parts.push(plural(tsrst, "éprouvette TSRST", "éprouvettes TSRST"));
    else if (files.some((p) => rest(p).startsWith("tsrst/"))) parts.push("les réglages TSRST");
    const notes = count((p) => /^notes\/.+\.md$/.test(rest(p)));
    if (notes) parts.push(plural(notes, "note du carnet de bord", "notes du carnet de bord"));
    const scripts = count((p) => /^scripts\/.+\.py$/.test(rest(p)));
    if (scripts) parts.push(plural(scripts, "script Python", "scripts Python"));
    const figs = count((p) => /^figures\/.+\.svg$/.test(rest(p)));
    if (figs) parts.push(plural(figs, "figure", "figures"));
    others = count(
      (p) =>
        rest(p) !== "campagne.json" &&
        !/^essais\/[^/]+\/essai\.json$/.test(rest(p)) &&
        !rest(p).startsWith("tsrst/") &&
        !/^notes\/.+\.md$/.test(rest(p)) &&
        !/^scripts\/.+\.py$/.test(rest(p)) &&
        !/^figures\/.+\.(svg|json)$/.test(rest(p)),
    );
  } else if (t.kind === "reference") {
    if (files.includes(referencePath(t.key))) parts.push("la fiche");
    if (files.includes(annotationsPath(t.key))) {
      let n = 0;
      try {
        n = parseAnnotations(t.key, ws.read(annotationsPath(t.key)) ?? "{}").annotations.length;
      } catch {
        // unreadable: its file anyway
      }
      parts.push(n ? plural(n, "note de lecture", "notes de lecture") : "le fichier des notes de lecture");
    }
    const ph = count((p) => p.startsWith(`${photosDir(t.key)}/`));
    if (ph) parts.push(plural(ph, "photo de pages annotées", "photos de pages annotées"));
  } else if (t.kind === "retour") {
    let n = 0;
    try {
      const r = JSON.parse(ws.read(`${t.key}/retour.json`) ?? "{}") as { remarques?: unknown };
      n = Array.isArray(r.remarques) ? r.remarques.length : 0;
    } catch {
      // unreadable
    }
    parts.push(n ? `le retour et ses ${plural(n, "remarque", "remarques")}` : "le retour");
  } else if (t.kind === "hypothese") {
    const h = research(ws).hypotheses.find((x) => x.id === t.key);
    parts.push(h?.pieces.length ? `l'hypothèse et ${h.pieces.length > 1 ? `ses ${h.pieces.length} pièces` : "sa pièce"}` : "l'hypothèse");
  } else if (t.kind === "figure") {
    parts.push(files.length > 1 ? "la figure et sa fiche" : "la figure");
  } else if (t.kind === "jour") {
    parts.push("la note du jour, ses tâches et ses notes");
  } else if (t.kind === "essai") {
    parts.push("la fiche de l'essai");
  } else if (t.kind === "version") {
    parts.push("la fiche de la version");
  } else {
    parts.push(KINDS[t.kind].the);
  }
  if (others) parts.push(plural(others, "autre fichier", "autres fichiers"));
  return listWords(parts);
}

function untouchedOf(t: DeletionTarget): string {
  switch (t.kind) {
    case "manuscrit":
      return "Le fichier Word, les copies des versions et les fichiers reçus (dossier « espace » du PC) ne sont pas touchés.";
    case "campagne":
      return "Les données brutes (dans ton dossier synchronisé) ne sont pas touchées.";
    case "reference":
      return "Le PDF (gardé sur cet appareil ou dans ton dossier) n'est pas touché, ni tes paragraphes d'état de l'art.";
    case "retour":
      return "Le fichier reçu (dossier « espace » du PC) n'est pas touché.";
    case "version":
      return "La copie .docx (dossier « espace » du PC) n'est pas touchée.";
    case "comparaison":
      return "Les notes de lecture ne changent pas.";
    case "essai":
      return "Les données brutes (dans ton dossier synchronisé) ne sont pas touchées.";
    default:
      return "";
  }
}

// ---- What points to it -----------------------------------------------------------------------

const mentions = (text: string, ...keys: string[]) => keys.filter(Boolean).some((k) => new RegExp(`(?:@|\\[\\[)${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, "i").test(text));

/** The figures of the manuscripts whose source is this path or under this folder. */
function figureSourcesTo(ws: Reader, test: (chemin: string) => boolean): Dependent[] {
  const out: Dependent[] = [];
  for (const { projet, m } of manuscripts(ws).docs) {
    const doc = parseFigureSources(ws.read(figureSourcesPath(projet)));
    for (const e of doc.entries)
      if (e.sources.some((s) => (s.type === "script" || s.type === "figure") && test(s.chemin)))
        out.push({ group: "figure", label: `Figure ${e.numero || e.legende || e.media} de ${quoted(m.titre || projet)}`, href: `#/manuscrits/${projet}` });
  }
  return out;
}

/** Hypotheses whose pieces are this target (or a part of it). */
function evidenceTo(ws: Reader, key: string): Dependent[] {
  const seen = new Set<string>();
  const out: Dependent[] = [];
  for (const { h, number } of evidenceOf(ws, key)) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    out.push({ group: "hypothese", label: `Hypothèse ${number}`, href: `#/questions/${h.id}` });
  }
  return out;
}

/** The notes that link to it (`[[key]]`, `[@key]`), except those that go with it. */
function linksFrom(ws: Reader, key: string, own: (href: string, k: string | undefined) => boolean): Dependent[] {
  return linksTo(ws, key)
    .filter((p) => !own(p.href, p.key))
    .map((p) => {
      const group: DependentGroup = p.href.startsWith("#/questions/") ? "hypothese" : p.href === "#/etat-de-l-art" && p.label.startsWith("État de l'art") ? "paragraphe" : "note";
      return { group, label: p.label, href: p.href };
    });
}

function dependentsOf(ws: Reader, t: DeletionTarget): Dependent[] {
  const out: Dependent[] = [];
  switch (t.kind) {
    case "reference": {
      const r = library(ws).byId.get(t.key);
      for (const p of paragraphs(ws))
        if (p.reference === t.key || mentions(p.text, t.key, r?.cle ?? "")) out.push({ group: "paragraphe", label: `État de l'art · ${p.theme || "sans thème"}`, href: "#/etat-de-l-art" });
      out.push(...evidenceTo(ws, t.key));
      for (const c of comparisonsWith(ws, t.key)) out.push({ group: "comparaison", label: `Comparaison ${quoted(c.titre || c.id)}`, href: `#/confronter?comparaison=${c.id}` });
      for (const m of citedIn(ws).get(t.key) ?? []) out.push({ group: "manuscrit", label: `Bibliographie de ${quoted(m.titre)}`, href: `#/manuscrits/${m.projet}` });
      for (const l of leads(ws)) if (l.referenceTrouvee.trim() === t.key || (r?.cle && l.referenceTrouvee.trim() === r.cle)) out.push({ group: "piste", label: `Piste ${quoted(l.sujet || l.id)}`, href: `#/pistes?p=${l.id}` });
      for (const d of requests(ws))
        if (mentions(`@${d.cles} @${d.references}`.replace(/[\s,;]+/g, " @"), t.key, r?.cle ?? "")) out.push({ group: "demande", label: `Demande ${quoted(d.document || d.id)}`, href: `#/demandes?d=${d.id}` });
      const own = (href: string, k: string | undefined) => k === t.key || href.startsWith(`#/lire/${t.key}?`) || href === `#/lectures/${t.key}`;
      // Paragraphs are counted above; « Analyse croisée » (same page, not a paragraph) is a note.
      out.push(...linksFrom(ws, t.key, own).filter((d) => d.group !== "paragraphe"));
      break;
    }
    case "campagne": {
      out.push(...evidenceTo(ws, t.key), ...evidenceTo(ws, `${CAMPAIGNS_DIR}/${t.key}`));
      out.push(...figureSourcesTo(ws, (c) => c.startsWith(`${CAMPAIGNS_DIR}/${t.key}/`)));
      out.push(...linksFrom(ws, t.key, (_h, k) => k === t.key));
      break;
    }
    case "figure":
      out.push(...evidenceTo(ws, t.key), ...figureSourcesTo(ws, (c) => c === t.key));
      break;
    case "question": {
      const { hypotheses, numbers } = research(ws);
      for (const h of hypotheses) if (h.question === t.key) out.push({ group: "hypothese", label: `Hypothèse ${numbers.get(h.id) ?? h.id}`, href: `#/questions/${h.id}` });
      out.push(...linksFrom(ws, t.key, (_h, k) => k === t.key));
      break;
    }
    case "hypothese":
      for (const c of comparisons(ws)) if (c.theme.hypothese === t.key) out.push({ group: "comparaison", label: `Comparaison ${quoted(c.titre || c.id)}`, href: `#/confronter?comparaison=${c.id}` });
      out.push(...evidenceTo(ws, t.key).filter((d) => d.href !== `#/questions/${t.key}`), ...linksFrom(ws, t.key, (h, k) => k === t.key || h === `#/questions/${t.key}`));
      break;
    case "jour":
    case "demande":
    case "piste":
    case "comparaison":
    case "notation":
      out.push(...evidenceTo(ws, t.key), ...linksFrom(ws, t.key, (_h, k) => k === t.key));
      break;
    default:
      break;
  }
  // Once each (a hypothesis both cites it in a piece and links to it).
  const seen = new Set<string>();
  return out
    .filter((d) => {
      const k = `${d.group}|${d.label}|${d.href}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
}

function dependentsTextOf(t: DeletionTarget, deps: readonly Dependent[]): string {
  if (!deps.length) return "";
  const k = KINDS[t.kind];
  if (t.kind === "question") {
    const n = deps.filter((d) => d.group === "hypothese").length;
    const others = deps.length - n;
    const parts = [n ? `${n > 1 ? `Ses ${n} hypothèses resteront` : "Son hypothèse restera"}, « sans question »` : "", others ? `${plural(others, "note y renvoie", "notes y renvoient")} : ces liens resteront, mais mèneront à une question supprimée` : ""];
    return `${parts.filter(Boolean).join(" ; ")}.`;
  }
  const counts = GROUP_ORDER.map((g) => [g, deps.filter((d) => d.group === g).length] as const).filter(([, n]) => n > 0);
  const list = listWords(counts.map(([g, n]) => plural(n, GROUP_WORDS[g][0], GROUP_WORDS[g][1])));
  const e = k.feminine ? "e" : "";
  const verb = t.kind === "reference" ? `citée` : `mentionné${e}`;
  return `${k.feminine ? "Elle" : "Il"} est ${verb} dans ${list} : ces liens resteront, mais mèneront à ${k.a}${t.kind === "jour" ? "" : ` supprimé${e}`}.`;
}

/** The plan of the deletion of an object: its files, what goes, what still points to it. */
export function deletionPlan(ws: Reader, t: DeletionTarget): DeletionPlan {
  const k = KINDS[t.kind];
  const name = nameOf(ws, t);
  const files = filesOf(ws, t);
  const dependents = dependentsOf(ws, t);
  const e = k.feminine ? "e" : "";
  const named = t.kind === "jour" ? `du ${name}` : t.kind === "bilan" ? `de la ${name}` : t.kind === "hypothese" ? name : quoted(name);
  const titled = name ? `${k.label} ${named}` : capital(k.the);
  const theNamed = name ? `${k.the} ${named}` : k.the;
  return {
    target: t,
    title: titled,
    question: `Supprimer ${theNamed} ?`,
    confirm: k.big ? `Supprimer ${theNamed}` : "Supprimer",
    done: `${titled} supprimé${e}.`,
    files,
    contents: contentsOf(ws, t, files),
    dependents,
    dependentsText: dependentsTextOf(t, dependents),
    untouched: untouchedOf(t),
    back: k.back,
    restoreHint: `Tu pourras ${k.feminine ? "la" : "le"} remettre depuis À régler → Supprimés récemment.`,
  };
}

// ---- The log ----------------------------------------------------------------------------------

/** Where one file of a deletion is kept: in the history (its blob) or moved under `.supprimes/`. */
export interface TrashFile {
  chemin: string;
  blob?: string;
  copie?: string;
}

export interface TrashEntry {
  id: string;
  /** ISO date-time with offset. */
  date: string;
  poste: string;
  genre: string;
  cle: string;
  titre: string;
  fichiers: TrashFile[];
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function parseTrashLog(text: string | null): TrashEntry[] {
  if (!text) return [];
  try {
    const raw = JSON.parse(text) as { suppressions?: unknown };
    if (!Array.isArray(raw.suppressions)) return [];
    return raw.suppressions.flatMap((x): TrashEntry[] => {
      if (typeof x !== "object" || x === null) return [];
      const o = x as Record<string, unknown>;
      const fichiers = (Array.isArray(o.fichiers) ? o.fichiers : []).flatMap((f): TrashFile[] => {
        if (typeof f !== "object" || f === null) return [];
        const g = f as Record<string, unknown>;
        if (!str(g.chemin)) return [];
        return [{ chemin: str(g.chemin), ...(str(g.blob) ? { blob: str(g.blob) } : {}), ...(str(g.copie) ? { copie: str(g.copie) } : {}) }];
      });
      if (!str(o.id) || !fichiers.length) return [];
      return [{ id: str(o.id), date: str(o.date), poste: str(o.poste), genre: str(o.genre), cle: str(o.cle), titre: str(o.titre), fichiers }];
    });
  } catch {
    return [];
  }
}

/** Newest first, {@link LOG_MAX} at most. */
export function trashLogJson(entries: readonly TrashEntry[]): string {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, LOG_MAX);
  return stableJson({ suppressions: sorted });
}

/**
 * Two devices deleted things before syncing: the log of both. An entry restored on one device
 * (gone from its log) comes back only if the other still has it: its « Remettre » then finds the
 * files already there and drops it.
 */
export function mergeTrashLogs(ours: string, theirs: string): string {
  const byId = new Map<string, TrashEntry>();
  for (const e of [...parseTrashLog(theirs), ...parseTrashLog(ours)]) byId.set(e.id, e);
  return trashLogJson([...byId.values()]);
}

export const trashLog = (ws: Reader): TrashEntry[] => memo(ws, "trashLog", () => parseTrashLog(ws.read(TRASH_LOG)));

// ---- Deleting and putting back -----------------------------------------------------------------

/** What the deletion needs from the workspace (the `Workspace` itself). */
export interface DeletionStore extends Reader {
  record(path: string): FileRecord | undefined;
  exists(path: string): boolean;
  readonly connected: boolean;
  writeMany(entries: { path: string; content: string; encoding?: Encoding }[]): Promise<void>;
  remove(path: string): Promise<void>;
  readBinary(path: string): Promise<string | null>;
  /** A deletion not sent yet, undone (the file as it was). */
  unremove(path: string): Promise<boolean>;
  /** A blob of the repository (null without one). */
  readRemoteBlob(sha: string, encoding: Encoding): Promise<string | null>;
}

/** The contents as they were just before a deletion (« Annuler » works offline). */
export type Snapshot = Map<string, { content: string; encoding: Encoding }>;

export interface Deleted {
  entry: TrashEntry;
  snapshot: Snapshot;
}

const pad = (n: number) => String(n).padStart(2, "0");
const stampOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
function isoLocal(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  return `${stampOf(d).replace(/T(\d\d)-(\d\d)-(\d\d)$/, "T$1:$2:$3")}${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

/** Deletes the files of the plan, keeping each one (history or `.supprimes/`), in one log entry. */
export async function applyDeletion(ws: DeletionStore, plan: Pick<DeletionPlan, "target" | "title" | "files">, opts: { now: Date; device: string }): Promise<Deleted> {
  const log = trashLog(ws);
  const base = stampOf(opts.now);
  let id = base;
  for (let n = 2; log.some((e) => e.id === id) || ws.list(`${TRASH_DIR}/${id}`).length; n++) id = `${base}-${n}`;
  const fichiers: TrashFile[] = [];
  const copies: { path: string; content: string; encoding: Encoding }[] = [];
  const snapshot: Snapshot = new Map();
  const gone: string[] = [];
  for (const path of plan.files) {
    const rec = ws.record(path);
    if (!rec) continue;
    if (!rec.lazy) snapshot.set(path, { content: rec.content, encoding: rec.encoding });
    // Its content is in the history of the repository: git keeps it.
    if (ws.connected && rec.base !== null && !rec.dirty) {
      fichiers.push({ chemin: path, blob: rec.base });
      gone.push(path);
      continue;
    }
    const content = rec.lazy ? await ws.readBinary(path) : rec.content;
    if (content === null) {
      if (rec.base === null) continue; // cannot happen: a file not downloaded is in the repository
      fichiers.push({ chemin: path, blob: rec.base });
    } else {
      const copie = `${TRASH_DIR}/${id}/${path}`;
      copies.push({ path: copie, content, encoding: rec.encoding });
      fichiers.push({ chemin: path, copie });
    }
    gone.push(path);
  }
  const entry: TrashEntry = { id, date: isoLocal(opts.now), poste: opts.device, genre: plan.target.kind, cle: plan.target.key, titre: plan.title, fichiers };
  if (!fichiers.length) return { entry, snapshot };
  // The copies and the log first, then the deletions: nothing is ever only in memory.
  await ws.writeMany([...copies, { path: TRASH_LOG, content: trashLogJson([entry, ...log]) }]);
  for (const p of gone) await ws.remove(p);
  return { entry, snapshot };
}

export interface Restored {
  restored: number;
  /** Paths that could not be put back now (offline, history unreachable). */
  missing: string[];
  error: string | null;
}

/** Puts back every file of a deletion; the entry leaves the log (or keeps the files not put back). */
export async function restoreDeletion(ws: DeletionStore, entry: TrashEntry, snapshot?: Snapshot): Promise<Restored> {
  const writes: { path: string; content: string; encoding: Encoding }[] = [];
  const moved: string[] = [];
  const missing: TrashFile[] = [];
  let restored = 0;
  let error: string | null = null;
  for (const f of entry.fichiers) {
    const encoding = encodingFor(f.chemin);
    if (ws.exists(f.chemin)) {
      // Already there (put back by hand, or written again since).
      if (f.copie && ws.exists(f.copie)) moved.push(f.copie);
      restored++;
      continue;
    }
    try {
      if (f.copie && ws.exists(f.copie)) {
        const content = ws.record(f.copie)?.lazy ? await ws.readBinary(f.copie) : ws.read(f.copie);
        if (content !== null) {
          writes.push({ path: f.chemin, content, encoding });
          moved.push(f.copie);
          restored++;
          continue;
        }
      }
      if (await ws.unremove(f.chemin)) {
        restored++;
        continue;
      }
      const kept = snapshot?.get(f.chemin);
      if (kept) {
        writes.push({ path: f.chemin, content: kept.content, encoding: kept.encoding });
        restored++;
        continue;
      }
      const content = f.blob ? await ws.readRemoteBlob(f.blob, encoding) : null;
      if (content === null) {
        missing.push(f);
        error ??= f.blob ? "Ce fichier est dans l'historique du dépôt : relie d'abord ce dépôt (Réglages)." : "Copie introuvable dans .supprimes.";
        continue;
      }
      writes.push({ path: f.chemin, content, encoding });
      restored++;
    } catch (e) {
      missing.push(f);
      error ??= e instanceof Error ? e.message : String(e);
    }
  }
  const log = trashLog(ws).filter((e) => e.id !== entry.id);
  const next = missing.length ? [{ ...entry, fichiers: missing }, ...log] : log;
  await ws.writeMany([...writes, { path: TRASH_LOG, content: trashLogJson(next) }]);
  for (const p of moved) await ws.remove(p);
  return { restored, missing: missing.map((f) => f.chemin), error };
}

/** The latest deletion of this object (its page shows « supprimé le … · Remettre »). */
export function deletionOf(ws: Reader, kind: DeletionKind, key: string): TrashEntry | undefined {
  return trashLog(ws).find((e) => e.genre === kind && e.cle === key);
}

/**
 * The deletion behind a link or a piece that leads nowhere: `[[BIB-001]]`, `BIB-001/k3x9` (a
 * passage of a deleted reference), `serie-a`, `campagnes/serie-a/figures/x.svg`, a day.
 */
export function deletionOfTarget(ws: Reader, target: string): TrashEntry | undefined {
  const t = target.trim().toLowerCase();
  if (!t) return undefined;
  return trashLog(ws).find((e) => {
    const k = e.cle.toLowerCase();
    if (e.genre !== "bilan" && e.genre !== "version" && e.genre !== "copie" && (k === t || t.startsWith(`${k}/`))) return true;
    return e.fichiers.some((f) => f.chemin.toLowerCase() === t);
  });
}

/** The latest deletion that took this file. */
export function deletionOfPath(ws: Reader, path: string): TrashEntry | undefined {
  return trashLog(ws).find((e) => e.fichiers.some((f) => f.chemin === path || f.chemin.startsWith(`${path}/`)));
}

// ---- « Supprimés récemment » ---------------------------------------------------------------------

/** One line of « Supprimés récemment »: one deletion, however many files. */
export interface TrashGroup {
  id: string;
  title: string;
  /** ISO date-time, or "" when unknown. */
  date: string;
  poste: string;
  count: number;
  /** Logged deletion, or files to move back (`.supprimes` without log, planning, scripts). */
  entry?: TrashEntry;
  moves?: { from: string; to: string }[];
}

const STAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/;

/** Everything that can be put back without the history, newest first. */
export function trashGroups(ws: Reader): TrashGroup[] {
  const exists = (p: string) => ws.read(p) !== null || ws.list(p.slice(0, p.lastIndexOf("/"))).some((r) => r.path === p);
  const out: TrashGroup[] = [];
  const logged = new Set<string>();
  for (const e of trashLog(ws)) {
    for (const f of e.fichiers) if (f.copie) logged.add(f.copie);
    const left = e.fichiers.filter((f) => !exists(f.chemin));
    if (!left.length) continue;
    out.push({ id: e.id, title: e.titre || describePath(e.fichiers[0]!.chemin), date: e.date, poste: e.poste, count: left.length, entry: e });
  }
  // Moved under `.supprimes/<date>/` but no longer in the log (older deletions).
  const orphans = new Map<string, { from: string; to: string }[]>();
  for (const r of ws.list(TRASH_DIR)) {
    if (r.path === TRASH_LOG || logged.has(r.path)) continue;
    const rest = r.path.slice(TRASH_DIR.length + 1);
    const i = rest.indexOf("/");
    if (i < 0) continue;
    const stamp = rest.slice(0, i);
    orphans.set(stamp, [...(orphans.get(stamp) ?? []), { from: r.path, to: rest.slice(i + 1) }]);
  }
  for (const [stamp, moves] of orphans) {
    const m = STAMP.exec(stamp);
    out.push({
      id: `${TRASH_DIR}/${stamp}`,
      title: moves.length > 1 ? `${describePath(moves[0]!.to)} et ${plural(moves.length - 1, "autre fichier", "autres fichiers")}` : describePath(moves[0]!.to),
      date: m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}` : "",
      poste: "",
      count: moves.length,
      moves,
    });
  }
  // The planning's own bin (since 0.1) and the deleted scripts (0.81.0).
  const items = new Map(planning(ws).items.map((i) => [i.id, i]));
  for (const r of ws.list(DELETED_DIR)) {
    const id = idOfPath(r.path.replace(`${DELETED_DIR}/`, "planning/"));
    if (!id || items.has(id)) continue;
    let titre = "";
    try {
      titre = str((JSON.parse(r.content) as { titre?: unknown }).titre);
    } catch {
      // unreadable: its identifier
    }
    out.push({ id: r.path, title: `Élément du planning ${titre ? quoted(titre) : id}`, date: new Date(r.mtime).toISOString(), poste: "", count: 1, moves: [{ from: r.path, to: `planning/${id}.json` }] });
  }
  for (const root of [CAMPAIGNS_DIR, "scripts"])
    for (const r of ws.list(root)) {
      const m = /^(.*)\/\.supprimes\/([^/]+\.py)$/.exec(r.path);
      if (!m) continue;
      out.push({ id: r.path, title: `Script ${m[2]}${m[1]!.startsWith(`${CAMPAIGNS_DIR}/`) ? ` (${m[1]!.split("/")[1]})` : ""}`, date: new Date(r.mtime).toISOString(), poste: "", count: 1, moves: [{ from: r.path, to: `${m[1]}/${m[2]}` }] });
    }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Where a file moved back goes when its place is taken (« x-remis.py »). */
export function freePath(path: string, taken: (p: string) => boolean): string {
  if (!taken(path)) return path;
  const dot = path.lastIndexOf(".");
  const [stem, ext] = dot > path.lastIndexOf("/") ? [path.slice(0, dot), path.slice(dot)] : [path, ""];
  for (let n = 1; ; n++) {
    const p = `${stem}-remis${n > 1 ? `-${n}` : ""}${ext}`;
    if (!taken(p)) return p;
  }
}

/** Puts back one line of « Supprimés récemment ». */
export async function restoreGroup(ws: DeletionStore, g: TrashGroup, snapshot?: Snapshot): Promise<Restored> {
  if (g.entry) return restoreDeletion(ws, g.entry, snapshot);
  let restored = 0;
  const missing: string[] = [];
  let error: string | null = null;
  for (const { from, to } of g.moves ?? []) {
    try {
      const rec = ws.record(from);
      const content = rec?.lazy ? await ws.readBinary(from) : (rec?.content ?? null);
      if (content === null) {
        missing.push(to);
        continue;
      }
      // A planning item keeps its identifier; anything else takes a free name.
      const dest = to.startsWith("planning/") ? to : freePath(to, (p) => ws.exists(p));
      await ws.writeMany([{ path: dest, content, encoding: rec?.encoding ?? encodingFor(dest) }]);
      await ws.remove(from);
      restored++;
    } catch (e) {
      missing.push(to);
      error ??= e instanceof Error ? e.message : String(e);
    }
  }
  return { restored, missing, error };
}

/** Paths covered by the log or the bins (left out of the list read from the history). */
export function trashedPaths(ws: Reader): Set<string> {
  const out = new Set<string>();
  for (const e of trashLog(ws)) for (const f of e.fichiers) out.add(f.chemin);
  return out;
}

/** Whether a path is in a bin (never shown as a user's object). */
export const inTrash = (path: string) => path.startsWith(`${TRASH_DIR}/`) || path.includes(`/${TRASH_DIR}/`);

