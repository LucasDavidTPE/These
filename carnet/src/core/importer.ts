/**
 * Import from the old app's workspace (the « Espace » folder in OneDrive). Only the light text
 * files of the parts the Carnet uses are taken: notes, planning, bibliography records,
 * manuscript plans, campaign records. PDFs, Word files, raw data and images stay where they
 * are. The import can be run again: identical files are skipped.
 */
import { extension } from "./store/files";

/** Top-level folders (and files) of the old workspace that the Carnet uses. */
const KEPT_ROOTS = new Set(["journal", "planning", "bibliotheque", "manuscrits", "campagnes", "etudes", "cartes", "espace.json"]);
const KEPT_EXTENSIONS = new Set(["md", "json", "txt", "toml"]);
/** Folders never imported, at any depth. */
const SKIPPED_DIRS = new Set(["pdf", "apercus", "images", "sorties", "donnees", "figures", "node_modules", "__pycache__"]);
export const IMPORT_MAX_BYTES = 1024 * 1024;

export type SkipReason = "dossier" | "type" | "taille" | "cache";

/** Why a file of the old workspace is not imported, or null if it is. */
export function skipReason(path: string, size: number): SkipReason | null {
  const parts = path.split("/");
  if (!KEPT_ROOTS.has(parts[0]!)) return "dossier";
  // Hidden folders and files: .supprimes, .anciennes, locks, OneDrive temporary files.
  if (parts.some((p) => p.startsWith(".") || p.startsWith("~$"))) return "cache";
  if (parts.slice(0, -1).some((p) => SKIPPED_DIRS.has(p))) return "dossier";
  if (!KEPT_EXTENSIONS.has(extension(path))) return "type";
  if (size > IMPORT_MAX_BYTES) return "taille";
  return null;
}

/**
 * The folder chosen by the user may be the workspace itself (`Espace/journal/…`) or its parent
 * (`Thèse/Espace/journal/…`): strip everything before the first kept folder.
 */
export function relativeToWorkspace(pickedPath: string): string | null {
  const parts = pickedPath.replace(/\\/g, "/").split("/").filter(Boolean);
  // The workspace root is at most two levels below the chosen folder.
  for (let i = 0; i < Math.min(parts.length, 3); i++) {
    const p = parts[i]!;
    const last = i === parts.length - 1;
    if (last && p === "espace.json") return p;
    if (!last && p !== "espace.json" && KEPT_ROOTS.has(p)) return parts.slice(i).join("/");
  }
  return null;
}

export interface ImportCandidate {
  path: string;
  content: string;
}

export interface ImportPlan {
  added: ImportCandidate[];
  changed: ImportCandidate[];
  same: number;
}

const normalizeEol = (s: string) => s.replace(/\r\n?/g, "\n");

export function planImport(candidates: readonly ImportCandidate[], existing: (path: string) => string | null): ImportPlan {
  const plan: ImportPlan = { added: [], changed: [], same: 0 };
  for (const c of candidates) {
    const cur = existing(c.path);
    if (cur === null) plan.added.push(c);
    else if (normalizeEol(cur) === normalizeEol(c.content)) plan.same++;
    else plan.changed.push(c);
  }
  return plan;
}

/** Counts per top-level folder, for the preview (« journal : 42 »). */
export function countByRoot(paths: readonly string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const p of paths) {
    const root = p.split("/")[0]!;
    m.set(root, (m.get(root) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]);
}
