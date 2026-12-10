/**
 * The state-of-the-art draft as a Word document (.docx), to paste into the manuscript: one
 * « Titre 1 » per theme, the paragraphs with readable citations, then the references cited.
 * Built-in style names (Title, heading 1, heading 2, Bibliography) so that Word maps them to the
 * manuscript's own styles when pasting. Deterministic: same input and date, same bytes.
 */
import { zipSync, strToU8 } from "fflate";
import { citedReferences, draftText, type Paragraph, type Reference } from "./library";
import { linksAsText, MATH } from "./markdown";
import { OMML_NS, ommlXml } from "./omml";

export interface Run {
  text: string;
  italic?: boolean;
  bold?: boolean;
  /** `text` is a TeX formula, written as a Word equation (alone on its line when `display`). */
  math?: boolean;
  display?: boolean;
}

export interface Block {
  kind: "title" | "h1" | "h2" | "p" | "li" | "ref" | "note" | "row";
  runs: Run[];
  /** A table row (`row`): one list of runs per cell; consecutive rows make one table. */
  cells?: Run[][];
}

/** **bold**, *italic*, _italic_ and formulas ($…$, $$…$$) in a paragraph typed or dictated in the Carnet. */
export function inlineRuns(source: string): Run[] {
  // Links between notes become their text (callers that know the notes resolve them first).
  const text = linksAsText(source);
  const out: Run[] = [];
  let last = 0;
  for (const m of text.matchAll(new RegExp(String.raw`\\\$|` + MATH, "g"))) {
    if (m[0] === "\\$") continue;
    if (m.index > last) out.push(...styledRuns(text.slice(last, m.index)));
    out.push(m[1] ? { text: m[1].slice(2, -2).trim(), math: true, display: true } : { text: m[0].slice(1, -1), math: true });
    last = m.index + m[0].length;
  }
  if (last < text.length || !out.length) out.push(...styledRuns(text.slice(last)));
  return out.map((r) => (r.math ? r : { ...r, text: r.text.replace(/\\\$/g, "$") })).filter((r, _, all) => r.text || all.length === 1);
}

function styledRuns(text: string): Run[] {
  const out: Run[] = [];
  const re = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*|(?<![\p{L}\d])_(?!\s)(.+?)_(?![\p{L}\d])/gu;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else out.push({ text: (m[2] ?? m[3])!, italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.length ? out : [{ text: "" }];
}

export function referenceRuns(r: Reference): Run[] {
  return [
    { text: `${r.auteurs || "?"} (${r.annee ?? "s.d."}). ${r.titre}.` },
    ...(r.support ? [{ text: " " }, { text: r.support, italic: true }, { text: "." }] : []),
    ...(r.doi ? [{ text: ` https://doi.org/${r.doi}` }] : []),
  ];
}

/** Blocks of the draft: themes in the given order, one list of references at the end. */
export function stateOfArtBlocks(groups: readonly (readonly [string, readonly Paragraph[]])[], refs: ReadonlyMap<string, Reference>, title: string, note: string): Block[] {
  const used = new Set<string>();
  const blocks: Block[] = [{ kind: "title", runs: [{ text: title }] }];
  if (note) blocks.push({ kind: "note", runs: [{ text: note, italic: true }] });
  for (const [theme, ps] of groups) {
    blocks.push({ kind: "h1", runs: [{ text: theme }] });
    for (const p of ps) {
      // A blank line starts a new Word paragraph; a single line break is a space.
      for (const part of draftText(p, refs, used).split(/\n\s*\n/)) {
        const text = part.replace(/\s*\n\s*/g, " ").trim();
        if (text) blocks.push({ kind: "p", runs: inlineRuns(text) });
      }
    }
  }
  const cited = citedReferences(used, refs);
  if (cited.length) {
    blocks.push({ kind: "h1", runs: [{ text: "Références" }] });
    for (const r of cited) blocks.push({ kind: "ref", runs: referenceRuns(r) });
  }
  return blocks;
}

// ---- WordprocessingML ---------------------------------------------------------------------

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Only the characters XML 1.0 allows (no control characters but tab and line breaks).
    .replace(/[^\t\n\r\u0020-\ufffd]/g, "");

const STYLE: Record<Block["kind"], string | null> = { title: "Title", h1: "Heading1", h2: "Heading2", p: null, li: "ListParagraph", ref: "Bibliography", note: null, row: null };

/** Width of the text on an A4 page with the margins below, in twentieths of a point. */
const TEXT_WIDTH = 9072;

/** Consecutive rows as one table without borders: a narrow first column (symbols), the rest shared. */
function tableXml(rows: readonly Block[]): string {
  const n = Math.max(1, ...rows.map((r) => r.cells?.length ?? 0));
  const first = n === 1 ? TEXT_WIDTH : 1500;
  const last = n === 3 ? 1500 : 0;
  const widths = Array.from({ length: n }, (_, k) => (k === 0 ? first : k === n - 1 && last ? last : Math.floor((TEXT_WIDTH - first - last) / Math.max(1, n - (last ? 2 : 1)))));
  const cell = (runs: readonly Run[], w: number, header: boolean) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${header ? '<w:tcBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="808080"/></w:tcBorders>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="40"/><w:jc w:val="left"/></w:pPr>${runs
      .filter((r) => r.text)
      .map(runXml)
      .join("")}</w:p></w:tc>`;
  const body = rows
    .map((r, i) => {
      const header = i === 0 && (r.cells ?? []).every((c) => c.every((x) => x.bold));
      return `<w:tr>${header ? '<w:trPr><w:tblHeader/></w:trPr>' : ""}${widths.map((w, k) => cell(r.cells?.[k] ?? [], w, header)).join("")}</w:tr>`;
    })
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="113" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${body}</w:tbl>`;
}

/** The body: paragraphs, and tables for the runs of rows (Word wants a paragraph after a table). */
function bodyXml(blocks: readonly Block[]): string {
  let out = "";
  for (let i = 0; i < blocks.length; ) {
    if (blocks[i]!.kind !== "row") {
      out += blockXml(blocks[i]!);
      i++;
      continue;
    }
    let j = i;
    while (j < blocks.length && blocks[j]!.kind === "row") j++;
    out += tableXml(blocks.slice(i, j));
    if (j === blocks.length || blocks[j]!.kind === "row") out += "<w:p/>";
    i = j;
  }
  return out;
}

function runXml(r: Run): string {
  if (r.math) return ommlXml(r.text);
  const props = `${r.bold ? "<w:b/>" : ""}${r.italic ? "<w:i/>" : ""}`;
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`;
}

function blockXml(b: Block): string {
  const style = STYLE[b.kind];
  // A formula alone in its paragraph is centred on its own line, as in the manuscript.
  const only = b.runs.filter((r) => r.text.trim());
  if (only.length === 1 && only[0]!.math && (only[0]!.display || b.kind === "p")) return `<w:p>${ommlXml(only[0]!.text, true)}</w:p>`;
  // A bullet without a numbering part: the character, then a tab to the hanging indent.
  const bullet = b.kind === "li" ? '<w:r><w:t xml:space="preserve">•</w:t></w:r><w:r><w:tab/></w:r>' : "";
  return `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${bullet}${b.runs
    .filter((r) => r.text)
    .map(runXml)
    .join("")}</w:p>`;
}

const W = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ${OMML_NS}`;
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const STYLES = `${XML}<w:styles ${W}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="both"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/><w:jc w:val="left"/></w:pPr><w:rPr><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:tabs><w:tab w:val="left" w:pos="567"/></w:tabs><w:spacing w:after="60"/><w:ind w:left="567" w:hanging="283"/><w:jc w:val="left"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Bibliography"><w:name w:val="Bibliography"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="567" w:hanging="567"/><w:jc w:val="left"/></w:pPr></w:style>
</w:styles>`;

/** The .docx file of the blocks; `created` is an ISO date-time (document properties). */
export function docxFromBlocks(blocks: readonly Block[], title: string, created: string): Uint8Array {
  const body = bodyXml(blocks);
  const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
  const files: Record<string, string> = {
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "word/document.xml": `${XML}<w:document ${W}><w:body>${body}${sect}</w:body></w:document>`,
    "word/styles.xml": STYLES,
    "docProps/core.xml": `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>Carnet</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${esc(created)}</dcterms:created></cp:coreProperties>`,
  };
  const mtime = new Date(created);
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [strToU8(v), { mtime: Number.isNaN(mtime.getTime()) ? new Date(2000, 0, 1) : mtime }]])), { level: 6 });
}
