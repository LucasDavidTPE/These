/**
 * The source of each figure of a manuscript (0.83.0): the file it was made from — a Python script
 * of the Carnet, a figure saved by `carnet.figure`, an Excel or PowerPoint file on OneDrive (its
 * web link), any other file of the PC (a path in one of its folders) — kept in
 * `manuscrits/<projet>/figures-sources.json`, one small file.
 *
 * A figure stays attached across versions of the Word file even when its number changes: it is
 * known by the bytes of its image first, then by its caption (without its number), then by the name
 * of its image in the Word file. Pure: nothing here touches the browser.
 */
import { CAMPAIGNS_DIR, campaignFigures, campaigns, figuresIn, type CampaignFigure, type FileLister } from "./campaigns";
import { captionText, type Figure, type OfficeApp } from "./manuscriptFigures";
import { FREE_FIGURES_DIR, figuresOfScript } from "./python";
import { MANUSCRIPTS_DIR } from "./manuscripts";
import { normalize } from "./text";

export const figureSourcesPath = (projet: string) => `${MANUSCRIPTS_DIR}/${projet}/figures-sources.json`;

export type SourceKind = "script" | "figure" | "office" | "fichier";

export interface FigureSource {
  type: SourceKind;
  /** script / figure: path in the repository; fichier: `racine:chemin` (or a path written by hand). */
  chemin: string;
  /** office: the https link (OneDrive « Partager → Copier le lien »). */
  lien: string;
  /** office: the application that opens it. */
  appli: OfficeApp;
  /** office: the file name read in the link, « » when it does not say. */
  nom: string;
  note: string;
  /** YYYY-MM-DD. */
  ajoute: string;
  /** Every field as read (those this version does not know are written back unchanged). */
  raw: Record<string, unknown>;
}

/** One figure of the Word file and its sources. */
export interface SourcesEntry {
  /** Fingerprint of the image bytes (see `bytesHash`). */
  empreinte: string;
  /** The caption without its number, normalised (see `captionKey`). */
  legende: string;
  /** Sub-figure letter (« a », « b »), « » when none. */
  partie: string;
  /** Name of the image in the Word file (`word/media/image3.png`). */
  media: string;
  /** Last number seen (« 3 »): only to show it where the figure is gone. */
  numero: string;
  sources: FigureSource[];
  /** Suggestions answered « Non » (paths of Carnet figures). */
  ecartees: string[];
  raw: Record<string, unknown>;
}

export interface SourcesDoc {
  entries: SourcesEntry[];
  raw: Record<string, unknown>;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const KINDS: SourceKind[] = ["script", "figure", "office", "fichier"];
const APPS: OfficeApp[] = ["excel", "powerpoint", "word", "autre"];

// ---- Fingerprints and keys ------------------------------------------------------------------------

/** A fingerprint of bytes (two 32-bit FNV-1a, 16 hex digits): the same image gives the same one. */
export function bytesHash(bytes: Uint8Array): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    const x = bytes[i]!;
    a = Math.imul(a ^ x, 0x01000193);
    b = Math.imul(b ^ x ^ (i & 0xff), 0x5bd1e995);
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

/** « Figure 3 – Module complexe des enrobés. » → « module complexe des enrobes »: the caption without its number. */
export function captionKey(caption: string): string {
  return normalize(captionText(caption))
    .replace(/[\s.;:,]+$/, "")
    .trim();
}

export interface FigureKey {
  hash: string;
  legende: string;
  partie: string;
  media: string;
  numero: string;
}

export const figureKey = (f: Pick<Figure, "bytes" | "caption" | "part" | "media" | "number">): FigureKey => ({
  hash: bytesHash(f.bytes),
  legende: captionKey(f.caption),
  partie: f.part,
  media: f.media,
  numero: f.number,
});

// ---- The file ---------------------------------------------------------------------------------------

function parseSource(v: unknown): FigureSource | null {
  const r = obj(v);
  const type = str(r.type) as SourceKind;
  if (!KINDS.includes(type)) return null;
  const appli = str(r.appli) as OfficeApp;
  return { type, chemin: str(r.chemin), lien: str(r.lien), appli: APPS.includes(appli) ? appli : "autre", nom: str(r.nom), note: str(r.note), ajoute: str(r.ajoute), raw: r };
}

/** The file, read leniently (a damaged file reads as empty: it is not written over until something changes). */
export function parseFigureSources(text: string | null): SourcesDoc {
  if (!text) return { entries: [], raw: {} };
  let raw: Record<string, unknown>;
  try {
    raw = obj(JSON.parse(text));
  } catch {
    return { entries: [], raw: {} };
  }
  const list = Array.isArray(raw.figures) ? raw.figures : [];
  const entries = list.map((v): SourcesEntry => {
    const r = obj(v);
    return {
      empreinte: str(r.empreinte),
      legende: str(r.legende),
      partie: str(r.partie),
      media: str(r.media),
      numero: str(r.numero),
      sources: (Array.isArray(r.sources) ? r.sources : []).map(parseSource).filter((s): s is FigureSource => s !== null),
      ecartees: (Array.isArray(r.ecartees) ? r.ecartees : []).filter((x): x is string => typeof x === "string"),
      raw: r,
    };
  });
  return { entries, raw };
}

function sourceJson(s: FigureSource): Record<string, unknown> {
  const out: Record<string, unknown> = { ...s.raw, type: s.type };
  const set = (k: string, v: string) => {
    if (v) out[k] = v;
    else delete out[k];
  };
  set("chemin", s.type === "office" ? "" : s.chemin);
  set("lien", s.type === "office" ? s.lien : "");
  set("appli", s.type === "office" ? s.appli : "");
  set("nom", s.type === "office" ? s.nom : "");
  set("note", s.note.trim());
  set("ajoute", s.ajoute);
  return out;
}

/** The file's text (entries with nothing left are dropped; unknown fields kept). */
export function serializeFigureSources(doc: SourcesDoc): string {
  const figures = doc.entries
    .filter((e) => e.sources.length || e.ecartees.length)
    .map((e) => {
      const out: Record<string, unknown> = { ...e.raw, empreinte: e.empreinte, legende: e.legende, partie: e.partie, media: e.media, numero: e.numero, sources: e.sources.map(sourceJson) };
      if (e.ecartees.length) out.ecartees = e.ecartees;
      else delete out.ecartees;
      return out;
    });
  return JSON.stringify({ ...doc.raw, version: 1, figures }, null, 2) + "\n";
}

/** What to write: null when nothing changed (the file is not rewritten). */
export function changedText(before: string | null, doc: SourcesDoc): string | null {
  const next = serializeFigureSources(doc);
  if (before !== null && before === next) return null;
  // An absent file and nothing to say: nothing to write either.
  if (before === null && !doc.entries.some((e) => e.sources.length || e.ecartees.length)) return null;
  return next;
}

// ---- Finding a figure again in a new version of the Word file --------------------------------------

export type MatchedBy = "image" | "legende" | "media";

export interface Match {
  /** Index in `doc.entries`, null when the figure has no entry. */
  entry: number | null;
  by: MatchedBy | null;
  /** Found by its caption or its name, not by its image: the image changed since the source was attached. */
  imageChanged: boolean;
}

/** Share of the words of the shorter text found in the other (0 to 1). */
export function wordOverlap(a: string, b: string): number {
  const wa = words(a);
  const wb = words(b);
  if (!wa.size || !wb.size) return 0;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  return common / Math.min(wa.size, wb.size);
}

const STOP = new Set(["le", "la", "les", "de", "des", "du", "un", "une", "et", "en", "au", "aux", "a", "d", "l", "pour", "par", "sur", "dans", "avec", "the", "of", "and", "in", "on", "for", "with", "at", "to", "fig", "figure"]);

function words(s: string): Set<string> {
  return new Set(
    normalize(s)
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w))),
  );
}

/**
 * Which entry each figure of the Word file is: same image bytes first; then same caption (and
 * sub-figure letter); then same image name in the Word file, when the captions do not say
 * otherwise (one of them empty, or half their words shared). Each entry is used once.
 */
export function matchFigures(figs: readonly FigureKey[], entries: readonly SourcesEntry[]): Match[] {
  const out: Match[] = figs.map(() => ({ entry: null, by: null, imageChanged: false }));
  const used = new Set<number>();
  const pass = (by: MatchedBy, ok: (f: FigureKey, e: SourcesEntry) => boolean) => {
    figs.forEach((f, i) => {
      if (out[i]!.entry !== null) return;
      const k = entries.findIndex((e, j) => !used.has(j) && ok(f, e));
      if (k < 0) return;
      used.add(k);
      out[i] = { entry: k, by, imageChanged: by !== "image" && !!entries[k]!.empreinte && entries[k]!.empreinte !== f.hash };
    });
  };
  pass("image", (f, e) => !!e.empreinte && e.empreinte === f.hash);
  pass("legende", (f, e) => !!e.legende && e.legende === f.legende && e.partie === f.partie);
  pass("media", (f, e) => !!e.media && e.media === f.media && (!e.legende || !f.legende || wordOverlap(e.legende, f.legende) >= 0.5));
  return out;
}

/**
 * The entries brought up to date with the figures found (their caption, letter, name and number of
 * now), so that a figure is still found after its caption and then its image change. The image
 * fingerprint is kept when the image changed (« image changée depuis » stays until accepted).
 */
export function refreshKeys(doc: SourcesDoc, figs: readonly FigureKey[], matches: readonly Match[]): SourcesDoc {
  const entries = doc.entries.slice();
  matches.forEach((m, i) => {
    if (m.entry === null) return;
    const e = entries[m.entry]!;
    const f = figs[i]!;
    entries[m.entry] = { ...e, empreinte: m.imageChanged ? e.empreinte : f.hash, legende: f.legende, partie: f.partie, media: f.media, numero: f.numero };
  });
  return { ...doc, entries };
}

/** The entry of a figure (made when it has none yet) and the document with it. */
export function entryFor(doc: SourcesDoc, key: FigureKey, match: Match | undefined): { doc: SourcesDoc; index: number } {
  if (match?.entry !== null && match?.entry !== undefined && doc.entries[match.entry]) return { doc, index: match.entry };
  const entry: SourcesEntry = { empreinte: key.hash, legende: key.legende, partie: key.partie, media: key.media, numero: key.numero, sources: [], ecartees: [], raw: {} };
  return { doc: { ...doc, entries: [...doc.entries, entry] }, index: doc.entries.length };
}

const withEntry = (doc: SourcesDoc, index: number, f: (e: SourcesEntry) => SourcesEntry): SourcesDoc => ({ ...doc, entries: doc.entries.map((e, i) => (i === index ? f(e) : e)) });

/** Same file twice is the same source. */
export const sameSource = (a: Pick<FigureSource, "type" | "chemin" | "lien">, b: Pick<FigureSource, "type" | "chemin" | "lien">) =>
  a.type === b.type && (a.type === "office" ? a.lien === b.lien : a.chemin === b.chemin);

export type NewSource = Pick<FigureSource, "type"> & Partial<Omit<FigureSource, "type" | "raw">>;

export function makeSource(s: NewSource, today: string): FigureSource {
  return { chemin: "", lien: "", appli: "autre", nom: "", note: "", ...s, ajoute: s.ajoute || today, raw: {} };
}

/** Adds a source to a figure (a source already there is left as it is). */
export function addSource(doc: SourcesDoc, key: FigureKey, match: Match | undefined, source: FigureSource): SourcesDoc {
  const { doc: d, index } = entryFor(doc, key, match);
  return withEntry(d, index, (e) => (e.sources.some((x) => sameSource(x, source)) ? e : { ...e, sources: [...e.sources, source] }));
}

export function removeSource(doc: SourcesDoc, index: number, at: number): SourcesDoc {
  return withEntry(doc, index, (e) => ({ ...e, sources: e.sources.filter((_, k) => k !== at) }));
}

export function setNote(doc: SourcesDoc, index: number, at: number, note: string): SourcesDoc {
  return withEntry(doc, index, (e) => ({ ...e, sources: e.sources.map((s, k) => (k === at ? { ...s, note } : s)) }));
}

/** « C'est la bonne image »: the new image becomes the one the sources are attached to. */
export function acceptImage(doc: SourcesDoc, index: number, key: FigureKey): SourcesDoc {
  return withEntry(doc, index, (e) => ({ ...e, empreinte: key.hash }));
}

/** A suggestion answered « Non ». */
export function dismissSuggestion(doc: SourcesDoc, key: FigureKey, match: Match | undefined, path: string): SourcesDoc {
  const { doc: d, index } = entryFor(doc, key, match);
  return withEntry(d, index, (e) => (e.ecartees.includes(path) ? e : { ...e, ecartees: [...e.ecartees, path] }));
}

/** Entries of figures no longer in the Word file (removed, or changed beyond recognition). */
export function orphanEntries(doc: SourcesDoc, matches: readonly Match[]): number[] {
  const seen = new Set(matches.map((m) => m.entry));
  return doc.entries.flatMap((e, i) => (!seen.has(i) && e.sources.length ? [i] : []));
}

export function forgetEntry(doc: SourcesDoc, index: number): SourcesDoc {
  return { ...doc, entries: doc.entries.filter((_, i) => i !== index) };
}

// ---- Links to OneDrive and SharePoint ---------------------------------------------------------------

export type LinkCheck =
  | { ok: true; url: string; app: OfficeApp | null; name: string; known: boolean; warning: string }
  | { ok: false; message: string };

const KNOWN_HOSTS = /^(?:1drv\.ms|onedrive\.live\.com|(?:[a-z0-9-]+\.)*sharepoint\.com|(?:[a-z0-9-]+\.)*sharepoint\.(?:de|cn)|d\.docs\.live\.net)$/i;
const SHORT_KIND: Record<string, OfficeApp | "dossier" | "pdf" | null> = { x: "excel", p: "powerpoint", w: "word", f: "dossier", b: "pdf", i: null, u: null, v: null, t: null, o: null };
const FILE_IN = /([^/\\?#&=]+\.(?:xlsx|xlsm|xlsb|xls|csv|pptx|pptm|ppt|docx|docm|doc|pdf))(?:$|[?#&/])/i;

/** The application of a link from the « App » parameter OneDrive adds (`app=Excel`). */
function appParam(u: URL): OfficeApp | null {
  const v = (u.searchParams.get("app") ?? "").toLowerCase();
  if (v === "excel") return "excel";
  if (v === "powerpoint") return "powerpoint";
  if (v === "word") return "word";
  return null;
}

/**
 * A link pasted from OneDrive or SharePoint (« Partager → Copier le lien »): https only; the file's
 * application and name when the link says them; another https site is accepted with a warning.
 */
export function checkOfficeLink(input: string): LinkCheck {
  const text = input.trim();
  if (!text) return { ok: false, message: "Colle le lien du fichier (dans OneDrive : Partager → Copier le lien)." };
  if (/^[a-z]:[\\/]/i.test(text) || text.startsWith("\\\\") || /^file:/i.test(text))
    return { ok: false, message: "C'est un chemin sur le PC, pas un lien : choisis « Fichier du PC », ou copie le lien depuis OneDrive (Partager → Copier le lien)." };
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return { ok: false, message: "Ce n'est pas un lien valable." };
  }
  if (u.protocol !== "https:") return { ok: false, message: "Le lien doit commencer par https:// (les liens OneDrive et SharePoint le font)." };
  if (u.username || u.password) return { ok: false, message: "Ce lien contient un identifiant et un mot de passe : copie plutôt le lien de partage de OneDrive." };
  const host = u.hostname.toLowerCase();
  const known = KNOWN_HOSTS.test(host);
  let app: OfficeApp | null = null;
  let warning = "";
  let path = u.pathname;
  try {
    path = decodeURIComponent(u.pathname);
  } catch {
    // keep it encoded
  }
  // 1drv.ms/x/s!… and SharePoint /:x:/r/… say what the file is.
  const short = host === "1drv.ms" ? /^\/([a-z])\//i.exec(path)?.[1] : /^\/:([a-z]):\//i.exec(path)?.[1];
  const kind = short ? SHORT_KIND[short.toLowerCase()] : undefined;
  if (kind === "dossier") warning = "Ce lien mène à un dossier, pas à un fichier : ouvre le fichier dans OneDrive et copie son lien.";
  else if (kind === "pdf") app = "autre";
  else if (kind) app = kind;
  app ??= appParam(u);
  // The file name, in the path or in a parameter (`file=Essais.xlsx`, `sourcedoc`, `id=…/Essais.xlsx`).
  let name = "";
  const params = [...u.searchParams.values()].map((v) => v.replace(/\\/g, "/"));
  for (const where of [path, ...params]) {
    const m = FILE_IN.exec(where);
    if (m) {
      name = m[1]!;
      break;
    }
  }
  if (name) {
    const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
    const byName: OfficeApp = /^(xlsx|xlsm|xlsb|xls|csv)$/.test(ext) ? "excel" : /^(pptx|pptm|ppt)$/.test(ext) ? "powerpoint" : /^(docx|docm|doc)$/.test(ext) ? "word" : "autre";
    if (!app || app === "autre") app = byName;
  }
  if (!known && !warning) warning = "Ce n'est pas un lien OneDrive ou SharePoint : il s'ouvrira dans le navigateur, sans doute pas dans Excel ou PowerPoint.";
  return { ok: true, url: u.href, app, name, known, warning };
}

/** `ms-excel:ofe|u|https://…`: opens the file in the desktop application on Windows (Office URI schemes). */
export function officeUri(app: OfficeApp, url: string): string | null {
  const scheme = app === "excel" ? "ms-excel" : app === "powerpoint" ? "ms-powerpoint" : app === "word" ? "ms-word" : null;
  if (!scheme || !/^https:\/\//i.test(url)) return null;
  return `${scheme}:ofe|u|${url}`;
}

export const APP_NAME: Record<OfficeApp, string> = { excel: "Excel", powerpoint: "PowerPoint", word: "Word", autre: "fichier" };

// ---- Files of the PC ------------------------------------------------------------------------------

/** « essais:serie-a/E3.opj » → root and path; a path written by hand (« D:\Essais\E3.opj ») keeps no root. */
export function parseLocalPath(text: string): { root: string; path: string } | { written: string } | null {
  const t = text.trim();
  if (!t) return null;
  if (/^[a-z]:[\\/]/i.test(t) || t.startsWith("\\\\") || t.startsWith("/")) return { written: t };
  const m = /^([A-Za-z0-9_.-]+):(.+)$/.exec(t.replace(/\\/g, "/"));
  if (m && m[2]!.replace(/^\/+/, "")) return { root: m[1]!, path: m[2]!.replace(/^\/+/, "") };
  return { written: t };
}

// ---- What a source says ---------------------------------------------------------------------------

const fileOf = (p: string) => p.slice(p.replace(/\\/g, "/").lastIndexOf("/") + 1);

/** « Script Python : courbe_maitresse.py »: one line for `legendes.txt` and the lists. */
export function sourceLabel(s: FigureSource): string {
  const note = s.note.trim() ? ` (${s.note.trim()})` : "";
  switch (s.type) {
    case "script":
      return `Script Python du Carnet : ${s.chemin}${note}`;
    case "figure":
      return `Figure du Carnet : ${s.chemin}${note}`;
    case "office":
      return `${s.appli === "autre" ? "Fichier OneDrive" : APP_NAME[s.appli]} : ${s.nom ? `${s.nom} — ` : ""}${s.lien}${note}`;
    case "fichier":
      return `Fichier du PC : ${s.chemin}${note}`;
  }
}

/** The small badge on a thumbnail: « Python », « Excel », « PowerPoint », « Fichier ». */
export function sourceBadge(s: FigureSource): string {
  if (s.type === "script" || s.type === "figure") return "Python";
  if (s.type === "office") return s.appli === "autre" ? "OneDrive" : APP_NAME[s.appli];
  return /\.(opj|opju)$/i.test(s.chemin) ? "Origin" : /\.svg$/i.test(s.chemin) ? "Inkscape" : /\.(xlsx|xlsm|xls|csv)$/i.test(s.chemin) ? "Excel" : "Fichier";
}

export const sourceName = (s: FigureSource) => (s.type === "office" ? s.nom || APP_NAME[s.appli] : fileOf(s.chemin));

// ---- Suggestions -----------------------------------------------------------------------------------

export interface FigureCandidate {
  /** Path of the figure's SVG in the repository. */
  path: string;
  titre: string;
  /** Script that made it, « » when not known. */
  script: string;
}

/**
 * A figure of the Carnet whose title matches the caption (word overlap): at least two words in
 * common and half the words of the shorter of the two. Null when nothing matches well enough.
 */
export function suggestFigure(caption: string, candidates: readonly FigureCandidate[], exclude: ReadonlySet<string>): { candidate: FigureCandidate; score: number } | null {
  const text = captionText(caption);
  const cap = words(text);
  if (cap.size < 2) return null;
  let best: { candidate: FigureCandidate; score: number } | null = null;
  for (const c of candidates) {
    if (exclude.has(c.path) || (c.script && exclude.has(c.script))) continue;
    const t = words(c.titre);
    let common = 0;
    for (const w of t) if (cap.has(w)) common++;
    if (common < 2) continue;
    const score = common / Math.min(cap.size, t.size);
    if (score >= 0.5 && (!best || score > best.score)) best = { candidate: c, score };
  }
  return best;
}

/** Every figure saved in the repository (campaign galleries, then figures/). */
export function carnetFigures(ws: FileLister): CampaignFigure[] {
  return [...campaigns(ws).campaigns.flatMap((c) => campaignFigures(ws, c.slug)), ...figuresIn(ws, FREE_FIGURES_DIR)];
}

export const candidatesOf = (figs: readonly CampaignFigure[]): FigureCandidate[] => figs.map((f) => ({ path: f.path, titre: f.info?.titre || f.name.replace(/[-_]+/g, " "), script: f.info?.script ?? "" }));

/** The campaign of a figure or script path (« serie-a »), null for figures/ and scripts/. */
export const campaignOf = (path: string) => new RegExp(`^${CAMPAIGNS_DIR}/([^/]+)/`).exec(path)?.[1] ?? null;

// ---- Out of date --------------------------------------------------------------------------------------

/** « 2026-12-10T17:12:40 » (local time, as carnet.figure writes it) → ms, 0 when not a date. */
export function recordTime(date: string): number {
  if (!date) return 0;
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(date) ? date : date.replace(" ", "T"));
  return Number.isFinite(t) ? t : 0;
}

/**
 * The image in the Word file is older than what its script makes now: the script (or its figure)
 * was run again after the Word file was last saved (two minutes allowed).
 */
export function olderThanSource(wordDate: number, sourceDates: readonly number[]): boolean {
  if (!(wordDate > 0)) return false;
  return sourceDates.some((d) => d > wordDate + 120_000);
}

/**
 * When what a source makes was last made: the newest figure of a script (its record, written by
 * carnet.figure or « Enregistrer la figure »), the date of a Carnet figure. The repository keeps
 * no other date that holds from one device to the other. Nothing for links and files of the PC.
 */
export function sourceDates(ws: FileLister, s: FigureSource): number[] {
  if (s.type === "script") return figuresOfScript(ws, s.chemin).map((f) => recordTime(f.info?.date ?? ""));
  if (s.type === "figure") {
    const dir = s.chemin.slice(0, s.chemin.lastIndexOf("/"));
    const f = figuresIn(ws, dir).find((x) => x.path === s.chemin);
    return f?.info ? [recordTime(f.info.date)] : [];
  }
  return [];
}

// ---- The overview --------------------------------------------------------------------------------------

/** « 12 figures · 9 avec leur source · 3 sans ». */
export function sourcesSummary(withSources: number, total: number): string {
  const s = (n: number) => (n > 1 ? "s" : "");
  if (!total) return "Aucune figure";
  const head = `${total} figure${s(total)}`;
  if (!withSources) return `${head} · aucune avec sa source`;
  if (withSources === total) return `${head} · toutes avec leur source`;
  return `${head} · ${withSources} avec leur source · ${total - withSources} sans`;
}
