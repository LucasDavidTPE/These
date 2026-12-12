/**
 * References from Zotero: a file exported from Zotero (BibTeX, RIS or CSL JSON) read into the
 * old app's reference fields, and matched against the library with the rules of the old
 * duplicate check (same DOI, or same title and first author): what is already there is not
 * added twice. The other way (library → Zotero) is the old app's RIS export (./exports).
 */
import { makeKey, nextReferenceId, referencePath } from "../library";
import { stableJson } from "../store/files";
import { normalize } from "../text";

export interface ImportedReference {
  cle: string;
  titre: string;
  /** « Nom, P.; Nom, P. » as in the old workbook. */
  auteurs: string;
  annee: number | null;
  typeRis: string;
  support: string;
  volume: string;
  numero: string;
  pages: string;
  editeur: string;
  doi: string;
  url: string;
}

const empty = (): ImportedReference => ({ cle: "", titre: "", auteurs: "", annee: null, typeRis: "", support: "", volume: "", numero: "", pages: "", editeur: "", doi: "", url: "" });

// ---- Names -------------------------------------------------------------------------------------

/** « Jean-Pierre » → « J.-P. », « James W. » → « J. W. ». */
export function initials(given: string): string {
  return given
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      w
        .split("-")
        .map((p) => (p ? `${[...p][0]!.toUpperCase()}.` : ""))
        .join("-"),
    )
    .join(" ");
}

/** One author as « Nom, P. » (organisations kept as they are). */
export function authorName(family: string, given: string): string {
  const f = family.trim();
  const g = initials(given);
  return f && g ? `${f}, ${g}` : f || g;
}

/** « Last, First » or « First Last » (BibTeX, RIS) → « Last, F. ». */
export function personName(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  if (!t) return "";
  if (t.includes(",")) {
    const [family, ...rest] = t.split(",");
    return authorName(family!, rest.join(" "));
  }
  const words = t.split(" ");
  if (words.length === 1) return t;
  // « Hervé Di Benedetto »: particles (lower case, or known ones) belong to the family name.
  let i = words.length - 1;
  while (i > 1 && /^(de|di|da|del|della|van|von|der|den|du|des|le|la|ter|ten)$/i.test(words[i - 1]!)) i--;
  return authorName(words.slice(i).join(" "), words.slice(0, i).join(" "));
}

// ---- BibTeX ------------------------------------------------------------------------------------

const COMBINING: Record<string, string> = { "'": "́", "`": "̀", "^": "̂", '"': "̈", "~": "̃", "=": "̄", ".": "̇", u: "̆", v: "̌", H: "̋", c: "̧", k: "̨", r: "̊" };
const LETTERS: Record<string, string> = { o: "ø", O: "Ø", ae: "æ", AE: "Æ", oe: "œ", OE: "Œ", ss: "ß", l: "ł", L: "Ł", aa: "å", AA: "Å", i: "ı", j: "ȷ" };

/** LaTeX accents and escapes → Unicode; braces removed. */
export function fromLatex(s: string): string {
  // Escaped braces are text: kept aside while grouping braces are removed.
  const OPEN = "";
  const CLOSE = "";
  return s
    .replace(/\\\{/g, OPEN)
    .replace(/\\\}/g, CLOSE)
    .replace(/\\(['`^"~=.])\s*(?:\{\s*(\\?[A-Za-z])\s*\}|(\\?[A-Za-z]))/g, (_, a: string, l1?: string, l2?: string) => `${(l1 ?? l2)!.replace(/^\\([ij])$/, "$1")}${COMBINING[a]}`)
    .replace(/\\([uvHckr])\s*\{\s*(\\?[A-Za-z])\s*\}/g, (_, a: string, l: string) => `${l.replace("\\", "")}${COMBINING[a]}`)
    .replace(/\\([uvHckr]) ([A-Za-z])/g, (_, a: string, l: string) => `${l}${COMBINING[a]}`)
    .replace(/\\(ae|AE|oe|OE|ss|aa|AA|o|O|l|L|i|j)(?![A-Za-z])\s?/g, (_, n: string) => LETTERS[n]!)
    .replace(/\\textendash\b\s?|--/g, "–")
    .replace(/\\textemdash\b\s?/g, "—")
    .replace(/(?<!\\)~/g, " ")
    .replace(/\\textasciitilde\{\}/g, "~")
    .replace(/\\textbackslash\{\}/g, "\\")
    .replace(/\\([&%$#_])/g, "$1")
    .replace(/\\(?:textit|emph|textbf|textsc|mathrm|text)\s*\{/g, "{")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replaceAll(OPEN, "{")
    .replaceAll(CLOSE, "}")
    .normalize("NFC");
}

/** A cursor over a BibTeX text. */
class Reader {
  i = 0;
  constructor(readonly s: string) {}
  get done() {
    return this.i >= this.s.length;
  }
  get c() {
    return this.s[this.i];
  }
  skip(chars = /[\s,]/) {
    while (!this.done && chars.test(this.s[this.i]!)) this.i++;
  }
  /** At « { » or « ( »: the text up to the matching closing one (backslash escapes skipped). */
  group(): string {
    const open = this.s[this.i]!;
    const close = open === "(" ? ")" : "}";
    const start = ++this.i;
    let depth = 1;
    for (; !this.done; this.i++) {
      const c = this.s[this.i];
      if (c === "\\") this.i++;
      else if (c === "{" || c === open) depth++;
      else if (c === "}" || c === close) {
        depth--;
        if (depth === 0) return this.s.slice(start, this.i++);
      }
    }
    return this.s.slice(start);
  }
  /** At « " »: up to the closing quote outside braces. */
  quoted(): string {
    const start = ++this.i;
    let depth = 0;
    for (; !this.done; this.i++) {
      const c = this.s[this.i];
      if (c === "\\") this.i++;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === '"' && depth === 0) return this.s.slice(start, this.i++);
    }
    return this.s.slice(start);
  }
  /** A field value: braces, quotes, numbers or @string names, joined with « # ». */
  value(strings: ReadonlyMap<string, string>): string {
    const parts: string[] = [];
    for (;;) {
      this.skip(/\s/);
      if (this.c === "{") parts.push(this.group());
      else if (this.c === '"') parts.push(this.quoted());
      else {
        const w = /^[^\s,#})]*/.exec(this.s.slice(this.i))![0];
        this.i += w.length;
        parts.push(/^\d+$/.test(w) ? w : (strings.get(w.toLowerCase()) ?? w));
      }
      this.skip(/\s/);
      if (this.c !== "#") return parts.join("");
      this.i++;
    }
  }
}

/** BibTeX entries: type, key and raw fields (values still in LaTeX). */
export function bibtexEntries(text: string): { type: string; key: string; fields: Map<string, string> }[] {
  const out: { type: string; key: string; fields: Map<string, string> }[] = [];
  const strings = new Map<string, string>();
  const r = new Reader(text);
  while (!r.done) {
    const at = text.indexOf("@", r.i);
    if (at < 0) break;
    r.i = at + 1;
    const m = /^([A-Za-z]+)\s*([{(])/.exec(text.slice(r.i));
    if (!m) continue;
    const type = m[1]!.toLowerCase();
    r.i += m[0].length - 1;
    const body = new Reader(r.group());
    if (type === "comment" || type === "preamble") continue;
    let key = "";
    if (type !== "string") {
      const k = /^\s*([^,\s]*)\s*,?/.exec(body.s)!;
      key = k[1]!;
      body.i = k[0].length;
    }
    const fields = new Map<string, string>();
    for (;;) {
      body.skip();
      const f = /^([A-Za-z][\w:.+-]*)\s*=\s*/.exec(body.s.slice(body.i));
      if (!f) break;
      body.i += f[0].length;
      const v = body.value(strings);
      if (type === "string") strings.set(f[1]!.toLowerCase(), v);
      else fields.set(f[1]!.toLowerCase(), v);
    }
    if (type !== "string") out.push({ type, key, fields });
  }
  return out;
}

const BIBTEX_TYPES: Record<string, string> = {
  article: "JOUR",
  inproceedings: "CONF",
  conference: "CONF",
  proceedings: "CONF",
  incollection: "CHAP",
  inbook: "CHAP",
  book: "BOOK",
  phdthesis: "THES",
  mastersthesis: "THES",
  thesis: "THES",
  techreport: "RPRT",
  report: "RPRT",
  manual: "COMP",
  standard: "STAND",
  online: "ELEC",
  misc: "GEN",
};

export const year = (s: string): number | null => {
  const m = /\b(1[5-9]\d\d|2\d\d\d)\b/.exec(s);
  return m ? Number(m[1]) : null;
};
export const bareDoi = (s: string) =>
  s
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "");

export function parseBibtex(text: string): ImportedReference[] {
  return bibtexEntries(text).map(({ type, key, fields }) => {
    const g = (k: string) => fromLatex(fields.get(k) ?? "");
    const r = empty();
    r.cle = key;
    r.titre = g("title");
    r.auteurs = (fields.get("author") ?? fields.get("editor") ?? "")
      .split(/\s+and\s+/i)
      .map((a) => personName(fromLatex(a)))
      .filter(Boolean)
      .join("; ");
    r.annee = year(fields.get("year") ?? fields.get("date") ?? "");
    r.typeRis = BIBTEX_TYPES[type] ?? "GEN";
    r.support = g("journal") || g("journaltitle") || g("booktitle") || g("series") || g("howpublished");
    r.volume = g("volume");
    r.numero = g("number") || g("issue");
    r.pages = g("pages").replace(/\s*[-–]+\s*/, "-");
    r.editeur = g("publisher") || g("school") || g("institution") || g("organization");
    r.doi = bareDoi(g("doi"));
    r.url = g("url");
    return r;
  });
}

// ---- RIS ---------------------------------------------------------------------------------------

export function parseRis(text: string): ImportedReference[] {
  const out: ImportedReference[] = [];
  let tags: [string, string][] = [];
  const flush = () => {
    if (!tags.length) return;
    const all = (t: string) => tags.filter(([k]) => k === t).map(([, v]) => v);
    const one = (...ts: string[]) => ts.map((t) => all(t)[0] ?? "").find(Boolean) ?? "";
    const r = empty();
    r.typeRis = one("TY") || "GEN";
    r.cle = one("ID");
    r.titre = one("TI", "T1", "CT");
    r.auteurs = [...all("AU"), ...all("A1")].map(personName).filter(Boolean).join("; ");
    r.annee = year(one("PY", "Y1", "DA"));
    r.support = one("T2", "JO", "JF", "JA", "BT", "T3");
    r.volume = one("VL");
    r.numero = one("IS", "CP");
    const sp = one("SP");
    const ep = one("EP");
    r.pages = sp && ep ? `${sp}-${ep}` : sp;
    r.editeur = one("PB");
    r.doi = bareDoi(one("DO"));
    r.url = one("UR");
    out.push(r);
    tags = [];
  };
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$/.exec(line);
    if (!m) {
      // Continuation of the previous value.
      if (tags.length && line.trim()) tags[tags.length - 1]![1] += ` ${line.trim()}`;
      continue;
    }
    if (m[1] === "ER") flush();
    else tags.push([m[1]!, m[2]!.trim()]);
  }
  flush();
  return out;
}

// ---- CSL JSON ----------------------------------------------------------------------------------

const CSL_TYPES: Record<string, string> = {
  "article-journal": "JOUR",
  "paper-conference": "CONF",
  chapter: "CHAP",
  book: "BOOK",
  thesis: "THES",
  report: "RPRT",
  standard: "STAND",
  webpage: "ELEC",
  software: "COMP",
};

/** One CSL JSON item (a Zotero export, or the `itemData` of a citation in a Word file). */
export function fromCslItem(o: Record<string, unknown>): ImportedReference {
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim() : typeof o[k] === "number" ? String(o[k]) : "");
  const r = empty();
  // Zotero's « id » is often the item's address: a key only if it looks like one.
  r.cle = [s("citation-key"), s("citationKey"), s("id")].find((k) => /^[\p{L}\w:.+-]+$/u.test(k) && !/^https?:/.test(k)) ?? "";
  r.titre = s("title");
  const people = Array.isArray(o.author) ? o.author : Array.isArray(o.editor) ? o.editor : [];
  r.auteurs = people
    .map((p) => {
      const a = (typeof p === "object" && p !== null ? p : {}) as Record<string, unknown>;
      const t = (k: string) => (typeof a[k] === "string" ? (a[k] as string) : "");
      return t("literal") || authorName(`${t("non-dropping-particle") ? `${t("non-dropping-particle")} ` : ""}${t("family")}`, t("given"));
    })
    .filter(Boolean)
    .join("; ");
  const issued = (typeof o.issued === "object" && o.issued !== null ? o.issued : undefined) as { "date-parts"?: unknown; raw?: unknown; literal?: unknown } | undefined;
  const parts = Array.isArray(issued?.["date-parts"]) ? (issued["date-parts"] as unknown[]) : [];
  const first = Array.isArray(parts[0]) ? (parts[0] as unknown[])[0] : undefined;
  const raw = typeof issued?.raw === "string" ? issued.raw : typeof issued?.literal === "string" ? issued.literal : "";
  r.annee = typeof first === "number" ? first : typeof first === "string" ? year(first) : year(raw);
  r.typeRis = CSL_TYPES[s("type")] ?? "GEN";
  r.support = s("container-title") || s("collection-title");
  r.volume = s("volume");
  r.numero = s("issue");
  r.pages = s("page").replace(/\s*[-–]+\s*/, "-");
  r.editeur = s("publisher");
  r.doi = bareDoi(s("DOI"));
  r.url = s("URL");
  return r;
}

export function parseCslJson(text: string): ImportedReference[] {
  const data = JSON.parse(text) as unknown;
  const items = Array.isArray(data) ? data : typeof data === "object" && data !== null && Array.isArray((data as { items?: unknown }).items) ? (data as { items: unknown[] }).items : [];
  return items.flatMap((x) => (typeof x === "object" && x !== null && !Array.isArray(x) ? [fromCslItem(x as Record<string, unknown>)] : []));
}

/** Reads a Zotero export whatever its format (by content, then by name). */
export function parseBibliography(name: string, text: string): ImportedReference[] {
  const t = text.replace(/^\uFEFF/, "").trimStart();
  if (t.startsWith("[") || t.startsWith("{")) return parseCslJson(t);
  if (/^TY {2}- /m.test(t) || /\.ris$/i.test(name)) return parseRis(t);
  if (/@\w+\s*[{(]/.test(t) || /\.bib$/i.test(name)) return parseBibtex(t);
  throw new Error("Format non reconnu : exporter depuis Zotero en BibTeX, RIS ou CSL JSON.");
}

// ---- Matching ----------------------------------------------------------------------------------

/** Same keys as the old duplicate check (./doublons): DOI, title of more than 12 characters + first author. */
export const doiKey = (doi: string) =>
  doi
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
export const titleKey = (titre: string, auteurs: string) =>
  titre.length > 12
    ? `${normalize(titre)
        .replace(/[^a-z0-9]+/g, " ")
        .trim()} — ${normalize(auteurs.split(/[;,]/)[0] ?? "")}`
    : "";

export interface ImportPlan {
  add: ImportedReference[];
  already: { ref: ImportedReference; id: string; reason: "DOI" | "titre" }[];
}

export function planImport(incoming: readonly ImportedReference[], library: readonly { id: string; doi: string; titre: string; auteurs: string }[]): ImportPlan {
  const byDoi = new Map<string, string>();
  const byTitle = new Map<string, string>();
  for (const r of library) {
    const d = doiKey(r.doi);
    const t = titleKey(r.titre, r.auteurs);
    if (d && !byDoi.has(d)) byDoi.set(d, r.id);
    if (t && !byTitle.has(t)) byTitle.set(t, r.id);
  }
  const plan: ImportPlan = { add: [], already: [] };
  for (const ref of incoming) {
    if (!ref.titre && !ref.doi) continue;
    const d = doiKey(ref.doi);
    const t = titleKey(ref.titre, ref.auteurs);
    const hit = (d && byDoi.get(d)) || (t && byTitle.get(t));
    if (hit) {
      plan.already.push({ ref, id: hit, reason: d && byDoi.get(d) ? "DOI" : "titre" });
      continue;
    }
    plan.add.push(ref);
    // Twice in the file: added once.
    if (d) byDoi.set(d, "(nouvelle)");
    if (t) byTitle.set(t, "(nouvelle)");
  }
  plan.already = plan.already.filter((a) => a.id !== "(nouvelle)");
  return plan;
}

/**
 * Files of the references to add (old app's format, « dansZotero » set): numbers after the
 * library's, the file's citation key kept unless already taken (then one is made, as for a new
 * reference). One write for all of them.
 */
export function newReferenceFiles(add: readonly ImportedReference[], library: readonly { id: string; cle: string }[], priorite: string): { path: string; content: string; id: string }[] {
  const ids = library.map((r) => r.id);
  const keys = new Set(library.map((r) => r.cle.toLowerCase()));
  return add.map((r) => {
    const id = nextReferenceId(ids);
    ids.push(id);
    const free = (k: string) => !!k && !keys.has(k.toLowerCase());
    const cle = free(r.cle) ? r.cle : makeKey(r.auteurs, r.annee, (k) => keys.has(k.toLowerCase()));
    keys.add(cle.toLowerCase());
    const raw: Record<string, unknown> = {
      id,
      cle,
      titre: r.titre,
      auteurs: r.auteurs,
      annee: r.annee,
      typeRis: r.typeRis,
      support: r.support,
      volume: r.volume,
      numero: r.numero,
      pages: r.pages,
      editeur: r.editeur,
      doi: r.doi,
      url: r.url,
      priorite,
      statut: "À lire",
      dansZotero: true,
    };
    for (const [k, v] of Object.entries(raw)) if (v === "" || v === null) delete raw[k];
    return { id, path: referencePath(id), content: stableJson(raw) };
  });
}
