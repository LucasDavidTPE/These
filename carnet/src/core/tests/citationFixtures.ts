/** Word files with citations (Zotero, Mendeley), for the tests. */
import { strToU8, zipSync } from "fflate";

export const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const STYLES = `<w:styles ${NS}><w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/></w:style></w:styles>`;

export function docx(body: string, extra: Record<string, string> = {}): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document ${NS}><w:body>${body}</w:body></w:document>`),
    "word/styles.xml": strToU8(STYLES),
  };
  for (const [n, c] of Object.entries(extra)) files[n] = strToU8(c);
  return zipSync(files);
}

const esc = (s: string, quotes = true) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, quotes ? "&quot;" : '"');

/** A field as Word writes it: its instruction cut into runs of `size` characters (as Zotero leaves it). */
export function field(instr: string, shown: string, size = 37, quotes = true): string {
  const runs: string[] = [];
  for (let i = 0; i < instr.length; i += size) runs.push(`<w:r><w:instrText xml:space="preserve">${esc(instr.slice(i, i + size), quotes)}</w:instrText></w:r>`);
  return `<w:r><w:fldChar w:fldCharType="begin"/></w:r>${runs.join("")}<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${esc(shown)}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
}

export const p = (inner: string, style = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${inner}</w:p>`;
export const t = (s: string) => `<w:r><w:t xml:space="preserve">${esc(s)}</w:t></w:r>`;

type Item = { uri?: string; data?: Record<string, unknown> };
export const zotero = (items: Item[]) =>
  `ADDIN ZOTERO_ITEM CSL_CITATION ${JSON.stringify({
    citationID: "a1b2c3",
    properties: { formattedCitation: "(…)", plainCitation: "(…)", noteIndex: 0 },
    citationItems: items.map((it, i) => ({ id: 100 + i, uris: it.uri ? [it.uri] : [], itemData: it.data ? { id: 100 + i, type: "article-journal", ...it.data } : undefined })),
    schema: "https://github.com/citation-style-language/schema/raw/master/csl-citation.json",
  })}`;

export const BERNARD = {
  uri: "http://zotero.org/users/1/items/AAAA1111",
  data: {
    title: "A unified model for the linear behaviour of a family of materials",
    author: [
      { family: "Bernard", given: "Claire" },
      { family: "Moreau", given: "Louis" },
    ],
    issued: { "date-parts": [["2017", 3]] },
    "container-title": "Journal of Materials Studies",
    DOI: "10.1234/JMS.2017.001",
  },
};
export const MARTIN = {
  uri: "http://zotero.org/users/1/items/BBBB2222",
  data: { title: "From small samples to <i>full-scale</i> structures: a review", author: [{ family: "Martin", given: "Anne" }], issued: { "date-parts": [[2019]] } },
};
export const UNKNOWN = {
  uri: "http://zotero.org/users/1/items/CCCC3333",
  data: { title: "A study not in the library", author: [{ family: "Nobody", given: "N." }], issued: { "date-parts": [[2005]] }, DOI: "10.9999/xyz" },
};

