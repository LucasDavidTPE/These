/**
 * The pieces of evidence of the hypotheses: what each one is (a reading note with its passage, a
 * figure, a day…), what to propose when adding one, and the notes that mention a hypothesis with
 * `[[HYP-001]]` but are not counted yet.
 */
import { annotationsOf, libraryNotes } from "./annotations/library";
import { colorOf } from "./annotations/model";
import { campaignFigures, campaigns, type CampaignFigure } from "./campaigns";
import { citation } from "./library";
import { LINK_KINDS, linksTo, resolveLink, suggestLinks, type LinkKind } from "./links";
import { memo } from "./memo";
import { hypothesisOf, type Piece } from "./research";
import type { Place } from "./sources";
import { normalize } from "./text";
import { library, type Reader } from "./views";

export type PieceKind = LinkKind | "note" | "figure" | "libre";

export const PIECE_KINDS: Record<"note" | "figure" | "libre", { label: string; tone: string }> = {
  note: { label: "Note de lecture", tone: "lecture" },
  figure: { label: "Figure", tone: "essais" },
  libre: { label: "Remarque", tone: "pilotage" },
};

export const pieceKindLabel = (k: PieceKind) => (k in PIECE_KINDS ? PIECE_KINDS[k as keyof typeof PIECE_KINDS] : LINK_KINDS[k as LinkKind]);

/** What a piece shows. */
export interface PieceView {
  kind: PieceKind;
  title: string;
  href: string;
  /** A reading note: the passage highlighted, and what was noted then. */
  quote?: string;
  remark?: string;
  /** Colour of the reading note. */
  color?: string;
  /** A figure: the path of its SVG. */
  svg?: string;
  /** One more line (the title of a reference, the first line of a day…). */
  detail?: string;
  /** Its target is gone (a note deleted, a reference removed). */
  missing?: boolean;
}

const NOTE = /^(BIB-\d{3,})\/(.+)$/;

function allFigures(ws: Reader): CampaignFigure[] {
  return memo(ws, "allFigures", () => campaigns(ws).campaigns.flatMap((c) => campaignFigures(ws, c.slug)));
}

const figureTitle = (f: CampaignFigure) => f.info?.titre || f.name;
const figureHref = (path: string) => {
  const m = /^campagnes\/([^/]+)\/figures\//.exec(path);
  return m ? `#/campagnes/${m[1]}` : "#/campagnes";
};

/** What the target of a piece is, from its key. */
export function resolveTarget(ws: Reader, cible: string): PieceView | null {
  const m = NOTE.exec(cible);
  if (m) {
    const a = annotationsOf(ws, m[1]!).annotations.find((x) => x.id === m[2]);
    if (!a) return null;
    const r = library(ws).byId.get(m[1]!);
    return {
      kind: "note",
      title: `${r ? citation(r) || r.cle || r.id : m[1]}, p. ${a.page}`,
      href: `#/lire/${m[1]}?note=${a.id}`,
      ...(a.quote ? { quote: a.quote } : {}),
      ...(a.note ? { remark: a.note } : {}),
      color: colorOf(a.color)[2],
    };
  }
  if (cible.endsWith(".svg")) {
    const f = allFigures(ws).find((x) => x.path === cible);
    return f
      ? { kind: "figure", title: figureTitle(f), href: figureHref(cible), svg: cible, detail: f.info?.date ? `produite le ${f.info.date.slice(0, 10).split("-").reverse().join("/")}` : "" }
      : null;
  }
  const t = resolveLink(ws, cible);
  return t ? { kind: t.kind, title: t.title, href: t.href, detail: t.detail } : null;
}

/** What a piece shows: its target, or the remark itself. */
export function resolvePiece(ws: Reader, p: Piece): PieceView {
  if (!p.cible) return { kind: "libre", title: p.titre || "Remarque", href: p.lien ?? "" };
  return resolveTarget(ws, p.cible) ?? { kind: "libre", title: p.titre || p.cible, href: p.lien ?? "", missing: true };
}

// ---- Adding a piece -------------------------------------------------------------------------

export interface Candidate {
  cible: string;
  kind: PieceKind;
  title: string;
  detail: string;
}

const excerpt = (s: string, n = 110) => (s.length > n ? `${s.slice(0, n).replace(/\s\S*$/, "")}…` : s);

/**
 * What to propose for a new piece: reading notes and figures that match (the latest notes when
 * nothing is typed), then what a `[[link]]` can point to — not the questions and hypotheses.
 */
export function suggestEvidence(ws: Reader, query: string, today: string, limit = 12): Candidate[] {
  const q = normalize(query.trim());
  const words = q.split(/\s+/).filter(Boolean);
  const { byId } = library(ws);
  const out: Candidate[] = [];
  const notes = [...libraryNotes(ws)]
    .filter((n) => {
      if (!words.length) return true;
      const r = n.ref ?? byId.get(n.refId);
      const hay = normalize(`${n.a.quote} ${n.a.note} ${n.a.tags.join(" ")} ${r ? `${citation(r)} ${r.cle}` : n.refId}`);
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => b.a.modified.localeCompare(a.a.modified))
    .slice(0, words.length ? 5 : 4);
  for (const n of notes) {
    const r = n.ref ?? byId.get(n.refId);
    out.push({ cible: `${n.refId}/${n.a.id}`, kind: "note", title: `${r ? citation(r) || r.cle : n.refId}, p. ${n.a.page}`, detail: excerpt(n.a.quote || n.a.note || "Zone de la page") });
  }
  const figures = allFigures(ws)
    .filter((f) => !words.length || words.every((w) => normalize(`${figureTitle(f)} ${f.name} ${f.path}`).includes(w)))
    .slice(0, words.length ? 3 : 2);
  for (const f of figures) out.push({ cible: f.path, kind: "figure", title: figureTitle(f), detail: f.path.split("/")[1] ?? "" });
  for (const t of suggestLinks(ws, query, today, limit)) if (t.kind !== "hypothese" && t.kind !== "question" && t.kind !== "passage") out.push({ cible: t.key, kind: t.kind, title: t.title, detail: t.detail });
  return out.slice(0, limit);
}

// ---- Mentions --------------------------------------------------------------------------------

/** A piece is this place when it points to the same note, or (no page of its own) the same passage. */
const samePlace = (p: Piece, place: Place) => (place.key ? p.cible === place.key : !p.cible && p.lien === place.href && p.titre === place.label);

/** The notes that write `[[HYP-001]]` and are not among its pieces yet. */
export function mentionsToSort(ws: Reader, id: string): Place[] {
  const h = hypothesisOf(ws, id);
  const places = linksTo(ws, id);
  return h ? places.filter((place) => !h.pieces.some((p) => samePlace(p, place))) : places;
}

/** The piece a mention becomes: its note (or the passage, when it has no page of its own). */
export function pieceFromPlace(place: Place): Pick<Piece, "cible" | "note" | "titre" | "lien"> {
  return place.key ? { cible: place.key, note: place.context } : { cible: "", note: place.context, titre: place.label, lien: place.href };
}
