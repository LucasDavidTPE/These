/**
 * The kind of a reference (journal article, conference paper…) and the ranking of where it was
 * published (quartile Q1–Q4, CORE / HCERES A*–C). Both optional; the kind is kept as the RIS code
 * that the Zotero and Crossref imports already write (`typeRis`), so the exports stay right.
 */

export const KINDS: readonly (readonly [code: string, label: string, short: string])[] = [
  ["JOUR", "Article de revue", "revue"],
  ["CONF", "Article de conférence", "conf."],
  ["CHAP", "Chapitre d'ouvrage", "chapitre"],
  ["BOOK", "Livre", "livre"],
  ["THES", "Thèse", "thèse"],
  ["RPRT", "Rapport", "rapport"],
  ["STAND", "Norme", "norme"],
  ["COMP", "Logiciel", "logiciel"],
  ["GEN", "Autre", "autre"],
];

/** Codes the imports may write for the same kind (RIS has several for a conference paper). */
const ALIASES: Record<string, string> = { CPAPER: "CONF", PAPER: "CONF", EJOUR: "JOUR", MGZN: "JOUR", ECHAP: "CHAP", EBOOK: "BOOK", REPORT: "RPRT", STD: "STAND" };

export function kindCode(typeRis: string): string {
  const c = typeRis.trim().toUpperCase();
  return ALIASES[c] ?? c;
}

/** « Article de revue », or "" when the kind is not said (or unknown). */
export function kindLabel(typeRis: string): string {
  const c = kindCode(typeRis);
  return KINDS.find(([k]) => k === c)?.[1] ?? "";
}

/** The short form for a badge: « conf. ». */
export function kindShort(typeRis: string): string {
  const c = kindCode(typeRis);
  return KINDS.find(([k]) => k === c)?.[2] ?? "";
}

/** Rankings offered as suggestions; any other text is accepted as it is. */
export const RANKINGS: readonly (readonly [value: string, hint: string])[] = [
  ["Q1", "quartile 1 (SJR / JCR) : le quart supérieur"],
  ["Q2", "quartile 2"],
  ["Q3", "quartile 3"],
  ["Q4", "quartile 4"],
  ["A*", "CORE : conférence ou revue de premier plan"],
  ["A+", "HCERES / classement de l'école"],
  ["A", "rang A"],
  ["B", "rang B"],
  ["C", "rang C"],
  ["Non classée", "revue ou conférence sans classement"],
];

/** « q1 » → « Q1 », « a* » → « A* », « non classé » → « Non classée »; other text trimmed. */
export function normalizeRanking(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) return "";
  const up = t.toUpperCase();
  if (/^Q[1-4]$/.test(up)) return up;
  if (/^(A\*|A\+|A|B|C|D)$/.test(up)) return up;
  if (/^NON[ -]CLASS[ÉE]E?S?$/i.test(t) || /^NC$/i.test(t)) return "Non classée";
  return t;
}

/**
 * Rank for sorting, best first: Q1 / A* / A+ = 0, then Q2 / A, Q3 / B, Q4 / C, unknown text,
 * « Non classée », and "" last.
 */
export function rankingOrder(classement: string): number {
  const c = normalizeRanking(classement);
  if (!c) return 9;
  const table: Record<string, number> = { Q1: 0, "A*": 0, "A+": 0, Q2: 1, A: 1, Q3: 2, B: 2, Q4: 3, C: 3, D: 4 };
  if (c in table) return table[c]!;
  if (c === "Non classée") return 6;
  return 5;
}

/** Ranking group for a filter: « Q1 · A* · A+ », « Q2 · A »… the label of the group a ranking falls in. */
export const RANKING_GROUPS: readonly (readonly [order: number, label: string])[] = [
  [0, "Q1 · A* · A+"],
  [1, "Q2 · A"],
  [2, "Q3 · B"],
  [3, "Q4 · C"],
  [5, "Autre classement"],
  [6, "Non classée"],
];
