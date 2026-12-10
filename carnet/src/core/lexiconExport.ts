/**
 * The lexicon as the list of notations of the manuscript: Word (tables, symbols and units as
 * equations) and Markdown. Loaded with the export only (it brings the Word writer).
 */
import type { Block, Run } from "./docx";
import { inlineRuns } from "./docx";
import { isSymbol, lexiconGroups, type Kind, type Notation } from "./lexicon";

const capital = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/** The heading of the first column. */
const head = (kind: Kind) => (isSymbol(kind) ? "Symbole" : kind === "terme" ? "Terme" : "Sigle");

function unitRuns(unit: string): Run[] {
  const u = unit.trim();
  if (!u) return [{ text: "–" }];
  // A unit with TeX (s^{-1}, \mu m) becomes an equation in upright letters; MPa or °C stay text.
  return /[\\^_{}]/.test(u) ? [{ text: `\\mathrm{${u}}`, math: true }] : [{ text: u }];
}

/** Word blocks: one heading per group, a table Symbol / Meaning / Unit (equations in Word). */
export function nomenclatureBlocks(list: readonly Notation[], title = "Liste des notations"): Block[] {
  const out: Block[] = [{ kind: "title", runs: [{ text: title }] }];
  for (const g of lexiconGroups(list)) {
    out.push({ kind: "h2", runs: [{ text: g.kind.label }] });
    const symbols = isSymbol(g.kind.id);
    out.push({ kind: "row", runs: [], cells: [[{ text: head(g.kind.id), bold: true }], [{ text: "Signification", bold: true }], ...(symbols ? [[{ text: "Unité", bold: true }]] : [])] });
    for (const n of g.notations) {
      const meaning: Run[] = [{ text: capital(n.nom.trim() || "—") }];
      if (n.definition.trim()) meaning.push({ text: /[.!?]$/.test(n.nom.trim()) ? " " : ". " }, ...inlineRuns(n.definition.trim().replace(/\s*\n\s*/g, " ")));
      out.push({
        kind: "row",
        runs: [],
        cells: [symbols ? [{ text: n.symbole.trim(), math: true }] : [{ text: n.symbole.trim(), bold: g.kind.id === "sigle" }], meaning, ...(symbols ? [unitRuns(n.unite)] : [])],
      });
    }
  }
  return out;
}

/** The same list in Markdown (tables, formulas between dollars). */
export function nomenclatureMarkdown(list: readonly Notation[], title = "Liste des notations"): string {
  const cell = (s: string) =>
    s
      .replace(/\|/g, "\\|")
      .replace(/\s*\n\s*/g, " ")
      .trim();
  const lines = [`# ${title}`, ""];
  for (const g of lexiconGroups(list)) {
    const symbols = isSymbol(g.kind.id);
    lines.push(`## ${g.kind.label}`, "", symbols ? "| Symbole | Signification | Unité |" : `| ${head(g.kind.id)} | Signification |`, symbols ? "|---|---|---|" : "|---|---|");
    for (const n of g.notations) {
      const meaning = cell([capital(n.nom.trim()), n.definition.trim()].filter(Boolean).join(". "));
      lines.push(symbols ? `| $${cell(n.symbole)}$ | ${meaning} | ${n.unite.trim() ? cell(n.unite) : "–"} |` : `| ${cell(n.symbole)} | ${meaning} |`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
