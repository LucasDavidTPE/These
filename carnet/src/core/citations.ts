/**
 * The citations of a Word file, as Zotero, Mendeley or EndNote leave them: a field per citation,
 * whose instruction carries the cited works (`w:instrText`, often cut into many runs; joined per
 * field by `word/ooxml`).
 *
 *   ADDIN ZOTERO_ITEM CSL_CITATION {"citationItems":[{"uris":[…],"itemData":{CSL JSON}}],…}
 *   ADDIN CSL_CITATION {…same shape…}                      (Mendeley)
 *   ADDIN ZOTERO_BIBL {"uncited":[[uri]],…} CSL_BIBLIOGRAPHY  (the bibliography of Zotero)
 *   ADDIN EN.CITE <EndNote><Cite>…<record>…</record></Cite></EndNote>
 *
 * Pure: a field that cannot be read (cut JSON, data kept elsewhere) is counted, never thrown.
 */
import { bareDoi, fromCslItem, personName, type ImportedReference } from "./biblio/zotero";
import { decoder, lireDocument, lireStyles, ouvrirDocx, type Paquet, type Styles } from "./word/ooxml";
import { plainTitle, titleWords } from "./titles";

export { plainTitle, titleWords };

/** A work cited in the document (once, however many times it is cited), in the order of its first citation. */
export interface CitedWork extends ImportedReference {
  /** Times cited. */
  n: number;
  /** Address of the item in Zotero or Mendeley (`endnote:12` for EndNote), to recognise it again. */
  uri: string;
}

export type CitationTool = "zotero" | "mendeley" | "endnote" | "";

export interface DocCitations {
  works: CitedWork[];
  /** Citation fields read. */
  fields: number;
  /** Citation fields that could not be read. */
  unreadable: number;
  /** Works added to the Zotero bibliography without being cited (only their address is in the file). */
  uncited: number;
  /** A Zotero (or Mendeley) bibliography is in the document. */
  bibliography: boolean;
  tool: CitationTool;
}

const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : []);

/** The JSON of a field: from its first « { » to its last « } » (Zotero adds nothing after it, Mendeley a space). */
function jsonOf(instr: string): unknown {
  const a = instr.indexOf("{");
  const b = instr.lastIndexOf("}");
  if (a < 0 || b < a) return undefined;
  try {
    return JSON.parse(instr.slice(a, b + 1));
  } catch {
    return undefined;
  }
}

/** The works of a CSL citation (Zotero, Mendeley); null if the field cannot be read. */
function cslWorks(instr: string): { work: ImportedReference; uri: string }[] | null {
  const data = obj(jsonOf(instr));
  if (!data || !Array.isArray(data.citationItems)) return null;
  const out: { work: ImportedReference; uri: string }[] = [];
  for (const it of data.citationItems) {
    const item = obj(it);
    if (!item) continue;
    const uri = [...strings(item.uris), ...strings(item.uri)][0] ?? "";
    const d = obj(item.itemData);
    const work = d ? fromCslItem(d) : fromCslItem({});
    // Only a real citation key (Better BibTeX): Zotero's numbers and Mendeley's « ITEM-1 » are not keys.
    work.cle = d && typeof (d["citation-key"] ?? d.citationKey) === "string" ? String(d["citation-key"] ?? d.citationKey).trim() : "";
    work.titre = plainTitle(work.titre);
    if (!work.doi && /doi\.org\//i.test(work.url)) work.doi = bareDoi(work.url);
    if (work.titre || work.doi || uri) out.push({ work, uri });
  }
  return out;
}

const inner = (xml: string, tag: string) => new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(xml)?.[1] ?? "";
const text = (xml: string) =>
  decoder(xml.replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

/** The works of an EndNote citation (when its data is in the field, not in `EN.CITE.DATA`). */
function endnoteWorks(instr: string): { work: ImportedReference; uri: string }[] | null {
  const cites = [...instr.matchAll(/<Cite\b[^>]*>([\s\S]*?)<\/Cite>/gi)].map((m) => m[1]!);
  if (!cites.length) return null;
  return cites.flatMap((c) => {
    const work = fromCslItem({});
    const titles = inner(c, "titles");
    work.titre = text(inner(titles, "title"));
    work.support = text(inner(titles, "secondary-title"));
    work.auteurs = [...inner(c, "authors").matchAll(/<author\b[^>]*>([\s\S]*?)<\/author>/gi)]
      .map((m) => personName(text(m[1]!)))
      .filter((a, i, all) => a && all.indexOf(a) === i)
      .join("; ");
    const y = /\b(1[5-9]\d\d|2\d\d\d)\b/.exec(text(inner(inner(c, "dates"), "year")) || text(inner(c, "Year")));
    work.annee = y ? Number(y[1]) : null;
    work.doi = bareDoi(text(inner(c, "electronic-resource-num")));
    const rec = text(inner(c, "RecNum"));
    return work.titre || work.doi ? [{ work, uri: rec ? `endnote:${rec}` : "" }] : [];
  });
}

const KIND = /^\s*(?:ADDIN\s+)?(ZOTERO_ITEM|CSL_CITATION|ZOTERO_BIBL|Mendeley\s+Bibliography|EN\.CITE\.DATA|EN\.CITE)\b/i;

/**
 * The works cited by a list of field instructions, in the order of the document: each work
 * once, with the number of times it is cited.
 */
export function citationsOfFields(fields: readonly string[]): DocCitations {
  const out: DocCitations = { works: [], fields: 0, unreadable: 0, uncited: 0, bibliography: false, tool: "" };
  const byUri = new Map<string, CitedWork>();
  const byDoi = new Map<string, CitedWork>();
  const byTitle = new Map<string, CitedWork>();
  const uncited: string[][] = [];
  const tools = new Set<CitationTool>();
  const add = ({ work, uri }: { work: ImportedReference; uri: string }) => {
    const d = work.doi.toLowerCase();
    const t = titleWords(work.titre);
    const tk = t ? `${t}|${work.annee ?? ""}` : "";
    const known = (uri && byUri.get(uri)) || (d && byDoi.get(d)) || (tk && byTitle.get(tk)) || null;
    if (known) {
      known.n++;
      // A later citation may carry what the first one lacked (an old field without its data).
      for (const k of ["titre", "auteurs", "doi", "support", "url"] as const) if (!known[k] && work[k]) known[k] = work[k];
      if (known.annee === null && work.annee !== null) known.annee = work.annee;
    }
    const w = known ?? { ...work, n: 1, uri };
    if (!known) out.works.push(w);
    if (uri) byUri.set(uri, w);
    if (w.doi) byDoi.set(w.doi.toLowerCase(), w);
    const wt = titleWords(w.titre);
    if (wt) byTitle.set(`${wt}|${w.annee ?? ""}`, w);
  };

  for (const f of fields) {
    const m = KIND.exec(f);
    if (!m) continue;
    const kind = m[1]!.toUpperCase().replace(/\s+/g, " ");
    if (kind === "ZOTERO_BIBL" || kind === "MENDELEY BIBLIOGRAPHY") {
      out.bibliography = true;
      const b = obj(jsonOf(f));
      if (b && Array.isArray(b.uncited)) for (const u of b.uncited) uncited.push(strings(u));
      continue;
    }
    out.fields++;
    if (kind === "EN.CITE.DATA") {
      // The data of a long EndNote citation is kept in binary form (`w:fldData`): not read.
      out.unreadable++;
      tools.add("endnote");
      continue;
    }
    const tool: CitationTool = kind === "EN.CITE" ? "endnote" : kind === "ZOTERO_ITEM" ? "zotero" : "mendeley";
    const works = tool === "endnote" ? endnoteWorks(f) : cslWorks(f);
    if (!works) {
      out.unreadable++;
      continue;
    }
    tools.add(tool);
    for (const w of works) add(w);
  }
  out.uncited = uncited.filter((uris) => uris.length && !uris.some((u) => byUri.has(u))).length;
  out.tool = tools.has("zotero") ? "zotero" : tools.has("mendeley") ? "mendeley" : tools.has("endnote") ? "endnote" : "";
  return out;
}

/** The citations of a Word file: its text, then its footnotes and endnotes (citations in notes). */
export function citationsOfPackage(paquet: Paquet, styles: Styles, body?: { paragraphes: { champs: string[] }[] }): DocCitations {
  return citationsOfFields(fieldsOfPackage(paquet, styles, body));
}

/** The field instructions of a Word file (text, footnotes, endnotes), in order. */
export function fieldsOfPackage(paquet: Paquet, styles: Styles, body?: { paragraphes: { champs: string[] }[] }): string[] {
  const fields: string[] = [];
  const parts = [body ?? lireDocument(paquet.fichiers["word/document.xml"] ?? "", styles)];
  for (const name of ["word/footnotes.xml", "word/endnotes.xml"]) {
    const xml = paquet.fichiers[name];
    if (xml && /instrText/.test(xml)) parts.push(lireDocument(xml, styles));
  }
  for (const d of parts) for (const p of d.paragraphes) fields.push(...p.champs);
  return fields;
}

/** The field instructions of a Word file given as bytes (a part of a manuscript in several files). */
export function fieldsOfDocx(bytes: Uint8Array): string[] {
  const paquet = ouvrirDocx(bytes);
  return fieldsOfPackage(paquet, lireStyles(paquet.fichiers["word/styles.xml"]));
}
