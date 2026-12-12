/**
 * Views of the reading notes kept under a name (« Chapitre 2 — calage »): the filters, the grouping
 * and the display, written as the query of the Notes page, so that a view is also a link. In
 * `bibliotheque/vues-notes.json`, the same on every device.
 */
import { stableJson } from "../store/files";

export const SAVED_VIEWS_PATH = "bibliotheque/vues-notes.json";

export interface SavedView {
  nom: string;
  /** Query of `#/notes?…`. */
  requete: string;
}

export interface NotesState {
  text: string;
  colors: readonly string[];
  tags: readonly string[];
  untagged: boolean;
  axis: number | null;
  refs: readonly string[];
  withNote: boolean;
  /** Only the references cited in this manuscript (its folder name). */
  cited?: string;
  by: string;
  view: string;
  matrixBy: string;
  excerpts: boolean;
  /** Only the passages not found in their PDF. */
  unfound?: boolean;
}

/** Only what differs from the plain page, in a stable order. */
export function notesQuery(s: NotesState): string {
  const q = new URLSearchParams();
  if (s.text.trim()) q.set("q", s.text.trim());
  for (const c of s.colors) q.append("couleur", c);
  for (const t of s.tags) q.append("etiquette", t);
  if (s.untagged) q.append("etiquette", "aucune");
  if (s.axis) q.set("axe", String(s.axis));
  for (const r of s.refs) q.append("ref", r);
  if (s.cited) q.set("citees", s.cited);
  if (s.withNote) q.set("commentaire", "1");
  if (s.unfound) q.set("introuvables", "1");
  if (s.by !== "reference") q.set("par", s.by);
  if (s.view !== "liste") q.set("vue", s.view);
  if (s.view === "tableau" && s.matrixBy !== "etiquette") q.set("colonnes", s.matrixBy);
  if (s.view === "tableau" && s.excerpts) q.set("cases", "extraits");
  return q.toString();
}

export function parseSavedViews(text: string | null): SavedView[] {
  try {
    const o = text ? (JSON.parse(text) as unknown) : null;
    const list = o && typeof o === "object" && Array.isArray((o as { vues?: unknown }).vues) ? (o as { vues: unknown[] }).vues : [];
    const out: SavedView[] = [];
    for (const v of list) {
      if (!v || typeof v !== "object") continue;
      const { nom, requete } = v as Record<string, unknown>;
      if (typeof nom === "string" && nom.trim() && typeof requete === "string" && !out.some((x) => x.nom === nom.trim())) out.push({ nom: nom.trim(), requete });
    }
    return out;
  } catch {
    return [];
  }
}

export const savedViewsJson = (vues: readonly SavedView[]) => stableJson({ vues: vues.map((v) => ({ nom: v.nom, requete: v.requete })) });

/** A view kept: a view of the same name is replaced where it was, a new one goes at the end. */
export function keepView(list: readonly SavedView[], nom: string, requete: string): SavedView[] {
  const n = nom.trim().slice(0, 60);
  if (!n) return [...list];
  return list.some((v) => v.nom === n) ? list.map((v) => (v.nom === n ? { nom: n, requete } : v)) : [...list, { nom: n, requete }];
}

export const dropView = (list: readonly SavedView[], nom: string): SavedView[] => list.filter((v) => v.nom !== nom);
