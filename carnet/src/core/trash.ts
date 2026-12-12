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
    // Conflict copies already handled, and the bins' own files (moved back, or the log).
    if (exists(r.path) || r.path.startsWith(`${CONFLICTS_DIR}/`) || r.path.startsWith(".supprimes/") || r.path.includes("/.supprimes/")) continue;
    out.push(r);
  }
  return out;
}

/** What a path is, for the list (« Note du 28/11/2026 », « Référence BIB-012 »…). */
export function describePath(path: string): string {
  const day = (s: string) => s.split("-").reverse().join("/");
  const file = path.slice(path.lastIndexOf("/") + 1);
  let m = /^\.supprimes\/[^/]+\/(.+)$/.exec(path);
  if (m) return describePath(m[1]!);
  m = /^journal\/(\d{4}-\d{2}-\d{2})\.md$/.exec(path);
  if (m) return `Note du ${day(m[1]!)}`;
  m = /^bibliotheque\/references\/(BIB-\d+)\.json$/.exec(path);
  if (m) return `Référence ${m[1]}`;
  m = /^bibliotheque\/annotations\/(BIB-\d+)\.json$/.exec(path);
  if (m) return `Notes de lecture de ${m[1]}`;
  m = /^bibliotheque\/photos\/(BIB-\d+)\//.exec(path);
  if (m) return `Photo de pages annotées (${m[1]})`;
  m = /^bibliotheque\/demandes\/(DEM-\d+)\.json$/.exec(path);
  if (m) return `Demande ${m[1]}`;
  m = /^bibliotheque\/pistes\/(PIS-\d+)\.json$/.exec(path);
  if (m) return `Piste ${m[1]}`;
  m = /^planning\/(?:\.supprimes\/)?(PH-\d+)\.json$/.exec(path);
  if (m) return `Élément du planning ${m[1]}`;
  if (path.startsWith("bibliotheque/paragraphes/")) return "Paragraphe d'état de l'art";
  if (path.startsWith("boite/")) return "Capture";
  m = /^lexique\/(LEX-\d+)\.json$/.exec(path);
  if (m) return `Notation ${m[1]}`;
  if (path === "lexique/ignores.json") return "Notations mises de côté";
  m = /^questions\/(QUE|HYP)-(\d+)\.json$/.exec(path);
  if (m) return `${m[1] === "QUE" ? "Question de recherche" : "Hypothèse"} ${m[1]}-${m[2]}`;
  m = /^comparaisons\/(CMP-\d+)\.json$/.exec(path);
  if (m) return `Comparaison ${m[1]}`;
  m = /^bilans\/(\d{4})-S(\d+)\.md$/.exec(path);
  if (m) return `Bilan de la semaine ${Number(m[2])} (${m[1]})`;
  m = /^manuscrits\/([^/]+)\/(.+)$/.exec(path);
  if (m) {
    const [, p, rest] = m as unknown as [string, string, string];
    if (rest === "manuscrit.json") return `Plan du manuscrit ${p}`;
    if (rest === "etat.json") return `Analyse du manuscrit ${p}`;
    if (/^bibliographie(-main)?\.json$/.test(rest)) return `Bibliographie du manuscrit ${p}`;
    if (rest === "figures-sources.json") return `Sources des figures du manuscrit ${p}`;
    if (rest === "progression.json") return `Mots écrits du manuscrit ${p}`;
    if (rest.startsWith("versions/")) return `Version ${file.replace(/\.json$/, "")} (${p})`;
    if (rest.startsWith("retours/")) return `Retour reçu (${p})`;
    return `${file} (manuscrit ${p})`;
  }
  m = /^campagnes\/([^/]+)\/(.+)$/.exec(path);
  if (m) {
    const [, c, rest] = m as unknown as [string, string, string];
    if (rest === "campagne.json") return `Campagne ${c}`;
    if (rest.startsWith("notes/")) return `Note d'essai (${c})`;
    if (/^essais\/[^/]+\/essai\.json$/.test(rest)) return `Essai ${rest.split("/")[1]} (${c})`;
    if (rest.startsWith("tsrst/")) return /\/essais\//.test(rest) ? `Éprouvette TSRST ${file.replace(/\.json$/, "")} (${c})` : `Réglages TSRST (${c})`;
    if (rest.startsWith("scripts/")) return `Script ${file} (${c})`;
    if (rest.startsWith("figures/")) return `Figure ${file.replace(/\.(svg|json)$/, "")} (${c})`;
    return `${file} (campagne ${c})`;
  }
  if (path.startsWith("scripts/")) return `Script ${file}`;
  if (path.startsWith("figures/")) return `Figure ${file.replace(/\.(svg|json)$/, "")}`;
  return file;
}
