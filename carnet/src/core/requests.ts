/**
 * Document requests (old app, sheet « Demandes » of the workbook): a document to ask someone for,
 * by a deadline computed from the month it is needed; then a follow-up date once sent.
 * `bibliotheque/demandes/DEM-001.json`, read as they are, other fields kept when writing.
 * Deadline, follow-up and alert are the old app's formulas, unchanged.
 */
import { stableJson } from "./store/files";
import type { LibraryParameters } from "./library";

export const REQUESTS_DIR = "bibliotheque/demandes";
export const REQUEST_STATUSES = ["À envoyer", "Envoyée", "Reçue", "Abandonnée"] as const;

export interface DocRequest {
  id: string;
  cles: string;
  references: string;
  interlocuteur: string;
  document: string;
  pourquoi: string;
  delaiMaxSemaines: number | null;
  moisUsage: number | null;
  dateEnvoi: string;
  statut: string;
  commentaire: string;
}

const txt = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export const requestPath = (id: string) => `${REQUESTS_DIR}/${id}.json`;

export function parseRequest(id: string, text: string): DocRequest {
  const b = obj(JSON.parse(text));
  return {
    id,
    cles: txt(b.cles),
    references: txt(b.references),
    interlocuteur: txt(b.interlocuteur),
    document: txt(b.document),
    pourquoi: txt(b.pourquoi),
    delaiMaxSemaines: num(b.delaiMaxSemaines),
    moisUsage: num(b.moisUsage),
    dateEnvoi: txt(b.dateEnvoi),
    statut: txt(b.statut) || "À envoyer",
    commentaire: txt(b.commentaire),
  };
}

export function patchRequest(id: string, text: string | null, patch: Partial<Omit<DocRequest, "id">>): string {
  const raw: Record<string, unknown> = text ? { ...obj(JSON.parse(text)) } : { id };
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) raw[k] = v;
  return stableJson("id" in raw ? raw : { id, ...raw });
}

export function nextRequestId(ids: Iterable<string>): string {
  let max = 0;
  for (const id of ids) {
    const m = /^DEM-(\d{3,})$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `DEM-${String(max + 1).padStart(3, "0")}`;
}

// ---- Formulas of the old app (calculs.ts), unchanged -----------------------------------

function split(date: string): [number, number, number] {
  const [a, m, j] = date.split("-").map(Number);
  return [a!, m!, j!];
}

function firstDayOfMonth(n: number, p: LibraryParameters): string {
  const [a0, m0] = split(p.debutPlan);
  return new Date(Date.UTC(a0, m0 - 1 + n - 1, 1)).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const [a, m, j] = split(date);
  return new Date(Date.UTC(a, m - 1, j + days)).toISOString().slice(0, 10);
}

/** Deadline to send the request. */
export function deadline(d: DocRequest, p: LibraryParameters): string {
  if (d.moisUsage === null || d.delaiMaxSemaines === null) return "";
  return addDays(firstDayOfMonth(d.moisUsage, p), -7 * d.delaiMaxSemaines);
}

/** Follow-up date once sent. */
export function followUp(d: DocRequest, p: LibraryParameters): string {
  return d.dateEnvoi ? addDays(d.dateEnvoi, p.delaiRelanceJours) : "";
}

export function requestAlert(d: DocRequest, p: LibraryParameters, today: string): string {
  if (!d.document) return "";
  if (d.statut === "Reçue" || d.statut === "Abandonnée") return "";
  if (!d.dateEnvoi) return today >= deadline(d, p) ? "ENVOYER MAINTENANT" : "À envoyer avant la date limite";
  return today >= followUp(d, p) ? "RELANCER" : "En attente";
}

/** Requests needing an action today: send now or follow up. */
export const isUrgent = (alert: string) => alert === "ENVOYER MAINTENANT" || alert === "RELANCER";

/** A draft email asking for the document (mailto link): subject and body in French, to adapt. */
export function requestMail(d: Pick<DocRequest, "document" | "references" | "pourquoi" | "interlocuteur">, signature = ""): string {
  const subject = `Demande de document : ${d.document}`;
  const body = [
    "Bonjour,",
    "",
    `Doctorant en génie civil (chaussées aéronautiques), je cherche à consulter le document suivant : ${d.document}${d.references ? ` (cité par ${d.references})` : ""}.`,
    d.pourquoi ? `Il me serait utile pour ${d.pourquoi.replace(/^./, (c) => c.toLowerCase())}.` : "",
    "",
    "Serait-il possible de m'en transmettre une copie, ou de m'indiquer comment me le procurer ?",
    "",
    "Avec mes remerciements,",
    signature,
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n")
    .trimEnd();
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
