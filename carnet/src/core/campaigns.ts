/**
 * Test campaigns, as in the old app: one folder per campaign,
 *
 *   campagnes/<slug>/campagne.json            the record
 *   campagnes/<slug>/essais/<Essai>/essai.json one specimen
 *   campagnes/<slug>/notes/<YYYY-MM-DD>_<titre>.md  the log book
 *
 * plus, new in the Carnet, the Python scripts and the figures they produce:
 *
 *   campagnes/<slug>/scripts/<nom>.py
 *   campagnes/<slug>/figures/<nom>.svg + <nom>.json (script, line, date, data used)
 *
 * written by `carnet.figure(...)` (python/carnet.py) on the PC.
 */
import { memo } from "./memo";
import { stableJson } from "./store/files";
import { slugify } from "./text";

export { slugify };

export const CAMPAIGNS_DIR = "campagnes";
export const MARKER_PATH = ".carnet.json";
export const PYTHON_TOOL_PATH = "carnet.py";

export const CAMPAIGN_TYPES = [
  ["module-complexe", "Module complexe", "#2f5f8a"],
  ["tsrst", "TSRST", "#b0602c"],
  ["fluage", "Fluage", "#6b4fa0"],
  ["fatigue", "Fatigue", "#a8326e"],
  ["autre", "Autre", "#777777"],
] as const;
export const CAMPAIGN_STATUSES = ["en cours", "terminé", "en pause", "abandonné", "prévu"] as const;

export interface Campaign {
  slug: string;
  titre: string;
  type: string;
  statut: string;
  materiau: string;
  /** Raw data reference « racine:chemin ». */
  donnees: string;
  notes: string;
  prevu: { debut: string; fin: string };
}

export interface Trial {
  nom: string;
  /** « AAAA-MM-JJ HH:MM:SS », as the machine log of the old app writes it. */
  debut: string;
  fin: string;
  etat: string;
  /** « valide », « ecarte » (left out of the averages) or empty (not judged yet). */
  validite: string;
  /** Why it is left out (or any reservation). */
  motif: string;
  notes: string;
  eprouvette: string;
  /** Part of the specimen sheet (« fiche ») of the old app. */
  fiche: { vides: number | null; vieillissement: string; fabrication: string };
}

export const VALIDITIES = [
  ["", "à juger"],
  ["valide", "valide"],
  ["ecarte", "écarté"],
] as const;

export const trialPath = (slug: string, nom: string) => `${CAMPAIGNS_DIR}/${slug}/essais/${nom}/essai.json`;

/** A trial name usable as a folder name (letters, digits, - and _). */
export const trialName = (s: string) =>
  s
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** E1, E2… after the highest « E<n> » (or after the highest trailing number of the names). */
export function nextTrialName(names: readonly string[]): string {
  let max = 0;
  let prefix = "E";
  for (const n of names) {
    const m = /^(.*?)(\d+)$/.exec(n);
    if (m && Number(m[2]) >= max) {
      max = Number(m[2]);
      prefix = m[1] || "E";
    }
  }
  return `${prefix}${max + 1}`;
}

/** « AAAA-MM-JJ HH:MM:SS » in local time, as in the machine logs. */
export function machineTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export type TrialPatch = Partial<Pick<Trial, "debut" | "fin" | "etat" | "validite" | "motif" | "notes" | "eprouvette">> & { fiche?: Partial<Trial["fiche"]> };

/** Changes the given fields, keeps the others (regressions, temperature channel, the rest of the sheet…). */
export function patchTrial(text: string | null, patch: TrialPatch): string {
  const raw: Record<string, unknown> = text ? { ...o(JSON.parse(text)) } : {};
  const { fiche, ...fields } = patch;
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) raw[k] = v;
  if (fiche) raw.fiche = { ...o(raw.fiche), ...Object.fromEntries(Object.entries(fiche).filter(([, v]) => v !== undefined)) };
  return stableJson(raw);
}

export interface CampaignNote {
  path: string;
  /** YYYY-MM-DD, from the file name. */
  date: string;
  titre: string;
  text: string;
}

export interface FigureInfo {
  titre: string;
  script: string;
  ligne: number | null;
  date: string;
  poste: string;
  donnees: string[];
  commande: string;
}

export interface CampaignFigure {
  path: string;
  name: string;
  info: FigureInfo | null;
}

/** What the views need from the workspace. */
export interface FileLister {
  read(path: string): string | null;
  list(prefix: string): { path: string; content: string }[];
}

const t = (v: unknown) => (typeof v === "string" ? v : "");
const o = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function typeOf(id: string): { label: string; color: string } {
  const x = CAMPAIGN_TYPES.find(([i]) => i === id) ?? CAMPAIGN_TYPES[4];
  return { label: x[1], color: x[2] };
}

export const campaignPath = (slug: string) => `${CAMPAIGNS_DIR}/${slug}/campagne.json`;

export function parseCampaign(slug: string, text: string): Campaign {
  const b = o(JSON.parse(text));
  if (typeof b.titre !== "string") throw new Error("Champ « titre » manquant.");
  const p = o(b.prevu);
  return {
    slug,
    titre: b.titre,
    type: t(b.type) || "autre",
    statut: t(b.statut) || "en cours",
    materiau: t(b.materiau),
    donnees: t(b.donnees),
    notes: t(b.notes),
    prevu: { debut: t(p.debut), fin: t(p.fin) },
  };
}

/** Changes the given fields, keeps the others (machine, unknown fields) as they are. */
export function patchCampaign(text: string | null, patch: Partial<Omit<Campaign, "slug">>): string {
  const raw: Record<string, unknown> = text ? { ...o(JSON.parse(text)) } : {};
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) raw[k] = v;
  return stableJson(raw);
}

export interface Campaigns {
  campaigns: Campaign[];
  problems: { path: string; message: string }[];
}

export function campaigns(ws: FileLister): Campaigns {
  return memo(ws, "campaigns", () => {
    const out: Campaign[] = [];
    const problems: { path: string; message: string }[] = [];
    for (const r of ws.list(CAMPAIGNS_DIR)) {
      const m = /^campagnes\/([^/]+)\/campagne\.json$/.exec(r.path);
      if (!m) continue;
      try {
        out.push(parseCampaign(m[1]!, r.content));
      } catch (e) {
        problems.push({ path: r.path, message: e instanceof SyntaxError ? `JSON invalide : ${e.message}` : e instanceof Error ? e.message : String(e) });
      }
    }
    const order = (c: Campaign) => (c.statut === "en cours" ? 0 : c.statut === "prévu" ? 1 : c.statut === "en pause" ? 2 : 3);
    return { campaigns: out.sort((a, b) => order(a) - order(b) || a.titre.localeCompare(b.titre, "fr")), problems };
  });
}

export function trials(ws: FileLister, slug: string): Trial[] {
  const out: Trial[] = [];
  for (const r of ws.list(`${CAMPAIGNS_DIR}/${slug}/essais`)) {
    const m = /\/essais\/([^/]+)\/essai\.json$/.exec(r.path);
    if (!m) continue;
    try {
      const b = o(JSON.parse(r.content));
      const f = o(b.fiche);
      out.push({
        nom: m[1]!,
        debut: t(b.debut),
        fin: t(b.fin),
        etat: t(b.etat),
        validite: b.validite === "valide" || b.validite === "ecarte" ? b.validite : "",
        motif: t(b.motif),
        notes: t(b.notes),
        eprouvette: t(b.eprouvette),
        fiche: { vides: typeof f.vides === "number" && Number.isFinite(f.vides) ? f.vides : null, vieillissement: t(f.vieillissement), fabrication: t(f.fabrication) },
      });
    } catch {
      out.push({ nom: m[1]!, debut: "", fin: "", etat: "fichier illisible", validite: "", motif: "", notes: "", eprouvette: "", fiche: { vides: null, vieillissement: "", fabrication: "" } });
    }
  }
  // By start date, trials not started yet last, then by name (E2 before E10).
  return out.sort((a, b) => Number(!a.debut) - Number(!b.debut) || (a.debut < b.debut ? -1 : a.debut > b.debut ? 1 : 0) || a.nom.localeCompare(b.nom, "fr", { numeric: true }));
}

/** Real period of a campaign: first start to last end of its trials, else the planned dates. */
export function period(ts: readonly Trial[], c?: Campaign): { debut: string; fin: string } | null {
  const starts = ts
    .map((x) => x.debut)
    .filter(Boolean)
    .sort();
  const ends = ts
    .map((x) => x.fin || x.debut)
    .filter(Boolean)
    .sort();
  if (starts.length) return { debut: starts[0]!.slice(0, 10), fin: ends.at(-1)!.slice(0, 10) };
  if (c?.prevu.debut) return { debut: c.prevu.debut, fin: c.prevu.fin || c.prevu.debut };
  return null;
}

// ---- Log book ----------------------------------------------------------------------------

export function campaignNotes(ws: FileLister, slug: string): CampaignNote[] {
  return ws
    .list(`${CAMPAIGNS_DIR}/${slug}/notes`)
    .filter((r) => r.path.endsWith(".md"))
    .map((r) => {
      const name = r.path.slice(r.path.lastIndexOf("/") + 1, -3);
      const date = /^\d{4}-\d{2}-\d{2}/.exec(name)?.[0] ?? "";
      const heading = /^#\s+(.+)\n?/.exec(r.content);
      return { path: r.path, date, titre: heading ? heading[1]!.trim() : name.slice(11).replace(/-/g, " ") || "Note", text: (heading ? r.content.slice(heading[0].length) : r.content).trim() };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.path.localeCompare(a.path));
}

export function notePath(slug: string, day: string, title: string, taken: (p: string) => boolean): string {
  const base = `${CAMPAIGNS_DIR}/${slug}/notes/${day}_${slugify(title) || "note"}`;
  if (!taken(`${base}.md`)) return `${base}.md`;
  for (let i = 2; ; i++) if (!taken(`${base}-${i}.md`)) return `${base}-${i}.md`;
}

export const noteContent = (title: string, text: string) => `# ${title.trim() || "Note"}\n\n${text.trim()}\n`;

// ---- Scripts and figures -----------------------------------------------------------------

function parseFigureInfo(text: string | null): FigureInfo | null {
  if (!text) return null;
  try {
    const b = o(JSON.parse(text));
    return {
      titre: t(b.titre),
      script: t(b.script),
      ligne: typeof b.ligne === "number" ? b.ligne : null,
      date: t(b.date),
      poste: t(b.poste),
      donnees: Array.isArray(b.donnees) ? b.donnees.filter((x): x is string => typeof x === "string") : [],
      commande: t(b.commande),
    };
  } catch {
    return null;
  }
}

/** Figures of a folder (`campagnes/<slug>/figures` or `figures`), newest first. */
export function figuresIn(ws: FileLister, dir: string): CampaignFigure[] {
  return ws
    .list(dir)
    .filter((r) => r.path.endsWith(".svg") && r.path.slice(dir.length + 1).indexOf("/") < 0)
    .map((r) => {
      const base = r.path.slice(0, -4);
      return { path: r.path, name: base.slice(base.lastIndexOf("/") + 1), info: parseFigureInfo(ws.read(`${base}.json`)) };
    })
    .sort((a, b) => (b.info?.date ?? "").localeCompare(a.info?.date ?? "") || a.name.localeCompare(b.name, "fr"));
}

export const campaignFigures = (ws: FileLister, slug: string) => figuresIn(ws, `${CAMPAIGNS_DIR}/${slug}/figures`);

export function campaignScripts(ws: FileLister, slug: string): string[] {
  return ws
    .list(`${CAMPAIGNS_DIR}/${slug}/scripts`)
    // Not the deleted ones (scripts/.supprimes/) nor those of subfolders.
    .filter((r) => r.path.endsWith(".py") && r.path.slice(`${CAMPAIGNS_DIR}/${slug}/scripts/`.length).indexOf("/") < 0)
    .map((r) => r.path);
}

export function scriptPath(slug: string, name: string): string {
  const base = slugify(name).replace(/-/g, "_") || "script";
  return `${CAMPAIGNS_DIR}/${slug}/scripts/${/^\d/.test(base) ? `s_${base}` : base}.py`;
}

/** A new script: finds the Carnet tool, reads data through a root, saves a figure, sends it. */
export function scriptTemplate(c: Pick<Campaign, "titre" | "donnees">, name: string): string {
  const data = c.donnees || "essais:dossier/essai.csv";
  return `"""${name} — campagne « ${c.titre} »."""

# --- Carnet : trouve l'outil à la racine du dépôt (ne pas modifier) ---
import sys, pathlib
sys.path.insert(0, str(next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".carnet.json").exists())))
import carnet
# -----------------------------------------------------------------------

import matplotlib.pyplot as plt

# Les données brutes restent sur la clé ou le disque : « racine:chemin »
# (une racine se déclare une fois par PC : python carnet.py racine essais "E:\\\\")
chemin = carnet.donnees(${JSON.stringify(data)})

fig, ax = plt.subplots(figsize=(6, 4))
# ... lire le fichier, calculer, tracer ...
ax.set_xlabel("x")
ax.set_ylabel("y")

carnet.figure(fig, ${JSON.stringify(slugify(name) || "figure")}, titre=${JSON.stringify(name)})
# carnet.essai("E3", etat="rupture à −24 °C", validite="valide")   # fiche de l'essai
# carnet.note("Dépouillement", "Ce que le script a trouvé…")        # carnet de bord
carnet.envoyer()  # figure, notes et essais apparaissent dans le Carnet (PC et téléphone)
`;
}

/** Opens a file of the local clone in VS Code, at a line (vscode:// link). */
export function vscodeLink(repoFolder: string, relPath: string, line?: number | null): string | null {
  const root = repoFolder.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  if (!root) return null;
  const path = `${root}/${relPath}`.replace(/^\/?/, "/").replace(/^\/([A-Za-z]:)/, "$1");
  const encoded = path
    .split("/")
    .map((s, i) => (i === 0 && /^[A-Za-z]:$/.test(s) ? s : encodeURIComponent(s)))
    .join("/");
  return `vscode://file/${encoded.replace(/^\//, "")}${line ? `:${line}` : ""}`;
}
