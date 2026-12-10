/**
 * The bibliography workbook of the old app (« Biblio_These_…_MAITRE.xlsx ») read by the old
 * app's importer (./ancien, ported as is), written as the old app wrote it: one JSON file per
 * object, `{ id, ...valeur }`, the parameters and the written cross-analysis. Re-importable:
 * what changed since in the Carnet is only replaced on request.
 */
import { stableJson } from "../store/files";
import { importerClasseur } from "./ancien/import";

export interface WorkbookFile {
  path: string;
  content: string;
  /** « références », « demandes »… for the summary. */
  kind: string;
}

const DOSSIER = "bibliotheque";

export function workbookFiles(bytes: Uint8Array): WorkbookFile[] {
  const imp = importerClasseur(bytes);
  const obj = (dir: string, kind: string, list: { id: string; valeur: object }[]) =>
    list.map(({ id, valeur }) => ({ path: `${DOSSIER}/${dir}/${id}.json`, content: stableJson({ id, ...valeur }), kind }));
  return [
    { path: `${DOSSIER}/parametres.json`, content: stableJson(imp.parametres), kind: "paramètres" },
    { path: `${DOSSIER}/analyse/analyse-croisee.md`, content: imp.analyse, kind: "analyse croisée" },
    ...obj("references", "références", imp.references),
    ...obj("demandes", "demandes", imp.demandes),
    ...obj("corrections", "corrections", imp.corrections),
    ...obj("pistes", "pistes", imp.pistes),
  ];
}

export interface WorkbookPlan {
  added: WorkbookFile[];
  changed: WorkbookFile[];
  same: number;
}

/** What importing would do: new files, files that differ from the workspace (kept unless asked), identical ones. */
export function planWorkbook(files: readonly WorkbookFile[], read: (path: string) => string | null): WorkbookPlan {
  const plan: WorkbookPlan = { added: [], changed: [], same: 0 };
  for (const f of files) {
    const cur = read(f.path);
    if (cur === null) plan.added.push(f);
    else if (cur === f.content) plan.same++;
    else plan.changed.push(f);
  }
  return plan;
}

/** « 179 références, 12 demandes… » */
export function countByKind(files: readonly WorkbookFile[]): string {
  const m = new Map<string, number>();
  for (const f of files) m.set(f.kind, (m.get(f.kind) ?? 0) + 1);
  return [...m].map(([k, n]) => (k === "paramètres" || k === "analyse croisée" ? k : `${n} ${k}`)).join(", ");
}
