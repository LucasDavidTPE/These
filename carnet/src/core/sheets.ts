/**
 * Printed reading sheet: one A4 page to staple on the printed article, with the reference, the
 * reading-note headings to fill by hand, and a QR code that opens the reference in the Carnet on
 * the phone, at the photos (to photograph the annotated pages after reading).
 */
import { FICHE_FIELDS, citation, monthLabel, type LibraryParameters, type Reference } from "./library";
import { mediumDay } from "./dates";

export interface ReadingSheet {
  id: string;
  title: string;
  heading: string;
  details: string[];
  /** What the reference brings (old workbook), to read with it in mind. */
  summary: string;
  link: string;
  fields: { label: string; text: string }[];
  footer: string;
}

/** The link of the QR code: the site's address (without the current page) + the reference. */
export function sheetLink(siteAddress: string, id: string): string {
  return `${siteAddress.replace(/[#?].*$/, "")}#/lectures/${encodeURIComponent(id)}?photos=1`;
}

export function readingSheet(r: Reference, params: LibraryParameters, today: string, siteAddress: string): ReadingSheet {
  const authors = r.auteurs
    .split(";")
    .map((a) => a.trim())
    .filter(Boolean);
  return {
    id: r.id,
    title: r.titre || r.cle || r.id,
    heading: (r.auteurs.trim() ? citation(r) : "") || r.cle || r.id,
    details: [
      authors.length > 6 ? `${authors.slice(0, 6).join(" ; ")} et al.` : authors.join(" ; "),
      [r.support, r.annee].filter(Boolean).join(", "),
      r.doi ? `doi:${r.doi}` : "",
      [r.priorite, r.mois ? `plan de lecture : ${monthLabel(r.mois, params)}` : ""].filter(Boolean).join(" · "),
    ].filter(Boolean),
    summary: r.contribution,
    link: sheetLink(siteAddress, r.id),
    fields: FICHE_FIELDS.map(([k, label]) => ({ label, text: r.fiche[k] })),
    footer: `${r.id}${r.cle ? ` · ${r.cle}` : ""} · imprimé le ${mediumDay(today)}`,
  };
}
