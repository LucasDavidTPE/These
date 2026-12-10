/**
 * Leads (old app, sheet « Pistes non couvertes » of the workbook): a subject the bibliography does
 * not cover yet, what was noticed, what to do next, and the reference found once it is.
 * `bibliotheque/pistes/PIS-001.json`, read as they are, other fields kept when writing.
 */
import { stableJson } from "./store/files";

export const LEADS_DIR = "bibliotheque/pistes";
export const LEAD_STATUSES = ["À chercher", "En cours", "Trouvé", "Abandonné"] as const;

export interface Lead {
  id: string;
  sujet: string;
  axe: number | null;
  constat: string;
  suite: string;
  statut: string;
  referenceTrouvee: string;
}

const txt = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export const leadPath = (id: string) => `${LEADS_DIR}/${id}.json`;

/** Same reading as the old app's `lirePiste`. */
export function parseLead(id: string, text: string): Lead {
  const b = obj(JSON.parse(text));
  return { id, sujet: txt(b.sujet), axe: num(b.axe), constat: txt(b.constat), suite: txt(b.suite), statut: txt(b.statut) || "À chercher", referenceTrouvee: txt(b.referenceTrouvee) };
}

export function patchLead(_id: string, text: string | null, patch: Partial<Omit<Lead, "id">>): string {
  const raw: Record<string, unknown> = text ? { ...obj(JSON.parse(text)) } : {};
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) raw[k] = v;
  return stableJson(raw);
}

/** Next number, three digits as in the old app (PIS-001). */
export function nextLeadId(ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) {
    const m = /^PIS-(\d{3,})$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `PIS-${String(max + 1).padStart(3, "0")}`;
}

export const isOpenLead = (l: Pick<Lead, "statut">) => l.statut === "À chercher" || l.statut === "En cours";

/** Open leads first (in progress, then to search), by axis, then by subject. */
export function sortLeads(leads: readonly Lead[]): Lead[] {
  const rank = (s: string) => LEAD_STATUSES.indexOf(s as (typeof LEAD_STATUSES)[number]);
  const order = (l: Lead) => (l.statut === "En cours" ? 0 : l.statut === "À chercher" ? 1 : rank(l.statut) < 0 ? 2 : rank(l.statut) + 1);
  return [...leads].sort((a, b) => order(a) - order(b) || (a.axe ?? 99) - (b.axe ?? 99) || a.sujet.localeCompare(b.sujet, "fr"));
}

/**
 * The library reference a lead points to: `referenceTrouvee` is free text in the old workbook,
 * often the citation key, sometimes « Auteur (année) » or the BIB number.
 */
export function matchReference<R extends { id: string; cle: string }>(text: string, refs: readonly R[]): R | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  return (
    refs.find((r) => r.id.toLowerCase() === t || (r.cle && r.cle.toLowerCase() === t)) ??
    refs.find((r) => r.cle && new RegExp(`\\b${r.cle.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)) ??
    null
  );
}
