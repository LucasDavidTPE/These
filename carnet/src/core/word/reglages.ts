/*
 * Réglages par défaut de la lecture et de la fusion, sortis de inventaire.ts et fusion.ts : le plan
 * (plan.ts) les lit sans tirer tout le code de lecture des .docx dans le chargement initial du Carnet.
 */

export interface ReglagesLecture {
  /** Identifiants de style des consignes (texte bleu à supprimer avant le dépôt). */
  consignes: string[];
  /** Style des mini-sommaires de chapitre (tapés à la main). */
  miniSommaires: string[];
  /** Les consignes qui commencent par ce texte sont des passages « à rédiger ». */
  debutARediger: string;
}

export const LECTURE_PAR_DEFAUT: ReglagesLecture = { consignes: ["Consigne"], miniSommaires: ["SommaireChapitre"], debutARediger: "À rédiger" };

export interface NettoyageFusion {
  /** Blocs d'assemblage retirés : un titre (début de texte) et les consignes qui le suivent. */
  toujours: string[];
  /** Styles des consignes qui suivent un titre retiré (elles partent avec lui). */
  consignes: string[];
  /** Styles des mini-sommaires qui suivent un titre retiré (ils partent avec lui). */
  miniSommaires: string[];
}

export const NETTOYAGE_PAR_DEFAUT: NettoyageFusion = {
  toujours: ["Procédure de fusion", "Instructions d'assemblage", "Références du chapitre"],
  consignes: ["Consigne"],
  miniSommaires: ["SommaireChapitre"],
};
