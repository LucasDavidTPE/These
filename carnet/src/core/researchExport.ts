/**
 * The research questions and hypotheses as a document for the director or the follow-up committee
 * (CSI): each question, its hypotheses with their state, how to test them, the pieces for and
 * against, and how the state changed. Word and Markdown. Loaded with the export only.
 */
import type { Block, Run } from "./docx";
import { inlineRuns } from "./docx";
import { dayTitle } from "./dates";
import { linkLabel } from "./links";
import { linksAsText } from "./markdown";
import { balance, HYPOTHESIS_STATUSES, research, SENS, SENS_LABEL, type Hypothesis, type Piece } from "./research";
import { pieceKindLabel, resolvePiece } from "./researchEvidence";
import type { Reader } from "./views";

const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();
const short = (day: string) => (day ? day.slice(0, 10).split("-").reverse().join("/") : "");

/** « 2 questions, 5 hypothèses : 2 étayées, 1 nuancée, 2 à tester. » */
export function researchSummary(ws: Reader): string {
  const { questions, hypotheses } = research(ws);
  const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;
  const counts = new Map<string, number>();
  for (const h of hypotheses) counts.set(h.statut, (counts.get(h.statut) ?? 0) + 1);
  const order = (x: string) => (HYPOTHESIS_STATUSES as readonly string[]).indexOf(x) + 1 || 99;
  const parts = [...counts].sort((a, b) => order(a[0]) - order(b[0])).map(([s, n]) => `${n} ${s.toLowerCase()}${n > 1 && /ée$/.test(s) ? "s" : ""}`);
  return `${plural(questions.length, "question")}, ${plural(hypotheses.length, "hypothèse")}${parts.length ? ` : ${parts.join(", ")}` : ""}.`;
}

/** « 2 pour, 1 contre » (nothing when there is no piece yet). */
export function balanceText(h: Pick<Hypothesis, "pieces">): string {
  const b = balance(h);
  return [b.pour && `${b.pour} pour`, b.contre && `${b.contre} contre`, b.neutre && `${b.neutre} à voir`].filter(Boolean).join(", ") || "aucune pièce encore";
}

/** One piece in a sentence: « Bernard & Moreau (2017), p. 1 (note de lecture) : « passage » — why. » */
function pieceText(ws: Reader, p: Piece, label: (t: string) => string | undefined): { source: string; quote: string; note: string } {
  const v = resolvePiece(ws, p);
  const kind = pieceKindLabel(v.kind).label.toLowerCase();
  return { source: `${v.title}${v.missing ? " (introuvable)" : ""} (${kind})`, quote: v.quote ? oneLine(v.quote).replace(/[\s.;:,]+$/, "") : "", note: oneLine(linksAsText(p.note, label)) };
}

function history(h: Hypothesis): string {
  return h.historique.map((c) => `${short(c.date)} : ${c.statut}${c.note ? ` (${oneLine(c.note)})` : ""}`).join(" → ");
}

/** Word blocks. */
export function researchBlocks(ws: Reader, today: string, title = "Questions de recherche et hypothèses"): Block[] {
  const { questions, byQuestion, numbers } = research(ws);
  const label = linkLabel(ws);
  const runs = (s: string): Run[] => inlineRuns(linksAsText(s, label));
  const out: Block[] = [
    { kind: "title", runs: [{ text: title }] },
    { kind: "note", runs: [{ text: `État au ${dayTitle(today)}. ${researchSummary(ws)}` }] },
  ];
  const groups = [...questions.map((q) => ({ q, list: byQuestion.get(q.id) ?? [] })), ...((byQuestion.get("") ?? []).length ? [{ q: null, list: byQuestion.get("")! }] : [])];
  for (const { q, list } of groups) {
    out.push({ kind: "h1", runs: q ? [{ text: `${numbers.get(q.id)}. ` }, ...runs(oneLine(q.titre))] : [{ text: "Hypothèses sans question" }] });
    if (q) {
      out.push({ kind: "p", runs: [{ text: "État : ", bold: true }, { text: q.statut }] });
      if (q.detail.trim()) out.push({ kind: "p", runs: runs(oneLine(q.detail)) });
      if (q.reponse.trim()) out.push({ kind: "p", runs: [{ text: "Réponse : ", bold: true }, ...runs(oneLine(q.reponse))] });
    }
    for (const h of list) {
      out.push({ kind: "h2", runs: [{ text: `${numbers.get(h.id)}. ` }, ...runs(oneLine(h.enonce))] });
      out.push({ kind: "p", runs: [{ text: "État : ", bold: true }, { text: `${h.statut} — ${balanceText(h)}` }] });
      if (h.test.trim()) out.push({ kind: "p", runs: [{ text: "Comment la tester : ", bold: true }, ...runs(oneLine(h.test))] });
      for (const s of SENS) {
        const pieces = h.pieces.filter((p) => p.sens === s);
        if (!pieces.length) continue;
        out.push({ kind: "p", runs: [{ text: `${SENS_LABEL[s]} (${pieces.length})`, bold: true }] });
        for (const p of pieces) {
          const t = pieceText(ws, p, label);
          const li: Run[] = [{ text: t.source }];
          if (t.quote) li.push({ text: " : « " }, { text: t.quote, italic: true }, { text: " »" });
          if (t.note) li.push({ text: t.quote ? ". " : " : " }, ...inlineRuns(t.note));
          out.push({ kind: "li", runs: li });
        }
      }
      if (h.historique.length) out.push({ kind: "note", runs: [{ text: `Historique : ${history(h)}` }] });
    }
  }
  return out;
}

/** The same document in Markdown. */
export function researchMarkdown(ws: Reader, today: string, title = "Questions de recherche et hypothèses"): string {
  const { questions, byQuestion, numbers } = research(ws);
  const label = linkLabel(ws);
  const md = (s: string) => oneLine(linksAsText(s, label));
  const lines = [`# ${title}`, "", `*État au ${dayTitle(today)}. ${researchSummary(ws)}*`, ""];
  const groups = [...questions.map((q) => ({ q, list: byQuestion.get(q.id) ?? [] })), ...((byQuestion.get("") ?? []).length ? [{ q: null, list: byQuestion.get("")! }] : [])];
  for (const { q, list } of groups) {
    lines.push(q ? `## ${numbers.get(q.id)}. ${md(q.titre)}` : "## Hypothèses sans question", "");
    if (q) {
      lines.push(`**État :** ${q.statut}`, "");
      if (q.detail.trim()) lines.push(md(q.detail), "");
      if (q.reponse.trim()) lines.push(`**Réponse :** ${md(q.reponse)}`, "");
    }
    for (const h of list) {
      lines.push(`### ${numbers.get(h.id)}. ${md(h.enonce)}`, "", `**État :** ${h.statut} — ${balanceText(h)}`, "");
      if (h.test.trim()) lines.push(`**Comment la tester :** ${md(h.test)}`, "");
      for (const s of SENS) {
        const pieces = h.pieces.filter((p) => p.sens === s);
        if (!pieces.length) continue;
        lines.push(`**${SENS_LABEL[s]} (${pieces.length})**`, "");
        for (const p of pieces) {
          const t = pieceText(ws, p, label);
          lines.push(`- ${t.source}${t.quote ? ` : « *${t.quote}* »` : ""}${t.note ? `${t.quote ? "." : " :"} ${t.note}` : ""}`);
        }
        lines.push("");
      }
      if (h.historique.length) lines.push(`*Historique : ${history(h)}*`, "");
    }
  }
  return lines.join("\n");
}
