/**
 * The fields of a reference file that the ported exports and duplicate check read, read as the
 * old app's `lireReference` does (modules/bibliotheque/core/modele.ts). The Carnet keeps every
 * other field of the file untouched.
 */
export interface ExportableReference {
  cle: string;
  titre: string;
  auteurs: string;
  annee: number | null;
  typeRis: string;
  support: string;
  volume: string;
  numero: string;
  pages: string;
  editeur: string;
  doi: string;
  identifiant: string;
  axe: number | null;
  priorite: string;
  mois: number | null;
  url: string;
  contribution: string;
  fichierPdf: string;
}

export interface ExportParameters {
  axes: { numero: number; intitule: string }[];
}

const txt = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const objet = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function readExportable(text: string): ExportableReference {
  const b = objet(JSON.parse(text));
  const t = (k: string) => txt(b[k]);
  return {
    cle: t("cle"),
    titre: t("titre"),
    auteurs: t("auteurs"),
    annee: num(b.annee),
    typeRis: t("typeRis"),
    support: t("support"),
    volume: t("volume"),
    numero: t("numero"),
    pages: t("pages"),
    editeur: t("editeur"),
    doi: t("doi"),
    identifiant: t("identifiant"),
    axe: num(b.axe),
    priorite: t("priorite"),
    mois: num(b.mois),
    url: t("url"),
    contribution: t("contribution"),
    fichierPdf: t("fichierPdf"),
  };
}

/** Thesis axes of the old app's parameters file (`axes: [{ numero, intitule }]`). */
export function readAxes(text: string | null): ExportParameters {
  let b: Record<string, unknown> = {};
  try {
    b = objet(text ? JSON.parse(text) : null);
  } catch {
    // unreadable parameters: no axes
  }
  return {
    axes: Array.isArray(b.axes)
      ? b.axes
          .map(objet)
          .filter((a) => typeof a.numero === "number")
          .map((a) => ({ numero: a.numero as number, intitule: txt(a.intitule) }))
      : [],
  };
}
