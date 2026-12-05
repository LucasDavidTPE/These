import { FICHE_FIELDS, type FicheField } from "../library";

/** An empty reading sheet (tests). */
export const emptyFiche = () => Object.fromEntries(FICHE_FIELDS.map(([k]) => [k, ""])) as Record<FicheField, string>;
