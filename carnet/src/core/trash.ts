/**
 * Files deleted recently (from the repository's history), that can be put back: the latest
 * deletion of each path, not the ones that exist again, nor the conflict copies already handled.
 */
import type { RemovedFile } from "./store/remote";
import { CONFLICTS_DIR } from "./store/workspace";

export function restorable(removed: readonly RemovedFile[], exists: (path: string) => boolean): RemovedFile[] {
  const seen = new Set<string>();
  const out: RemovedFile[] = [];
  for (const r of removed) {
    if (seen.has(r.path)) continue;
    seen.add(r.path);
    if (exists(r.path) || r.path.startsWith(`${CONFLICTS_DIR}/`)) continue;
    out.push(r);
  }
  return out;
}

/** What a path is, for the list (« Note du 28/11/2026 », « Référence BIB-012 »…). */
export function describePath(path: string): string {
  const day = (s: string) => s.split("-").reverse().join("/");
  let m = /^journal\/(\d{4}-\d{2}-\d{2})\.md$/.exec(path);
  if (m) return `Note du ${day(m[1]!)}`;
  m = /^bibliotheque\/references\/(BIB-\d+)\.json$/.exec(path);
  if (m) return `Référence ${m[1]}`;
  m = /^planning\/(PH-\d+)\.json$/.exec(path);
  if (m) return `Élément du planning ${m[1]}`;
  if (path.startsWith("bibliotheque/paragraphes/")) return "Paragraphe d'état de l'art";
  if (path.startsWith("bibliotheque/photos/")) return "Photo de pages annotées";
  if (path.startsWith("boite/")) return "Capture";
  m = /^lexique\/(LEX-\d+)\.json$/.exec(path);
  if (m) return `Notation ${m[1]}`;
  if (path === "lexique/ignores.json") return "Notations mises de côté";
  m = /^questions\/(QUE|HYP)-(\d+)\.json$/.exec(path);
  if (m) return `${m[1] === "QUE" ? "Question de recherche" : "Hypothèse"} ${m[1]}-${m[2]}`;
  m = /^campagnes\/([^/]+)\/notes\//.exec(path);
  if (m) return `Note d'essai (${m[1]})`;
  return path.slice(path.lastIndexOf("/") + 1);
}
