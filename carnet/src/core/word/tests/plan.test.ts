import { describe, expect, it } from "vitest";
import {
  ajouterParties,
  deplacerPartie,
  libelleGenre,
  libelleType,
  dossierSorties,
  ecrireManuscrit,
  FUSION_PAR_DEFAUT,
  genreProbable,
  idPartie,
  idProjet,
  lireManuscrit,
  manuscritVide,
  modifierPartie,
  nomLisible,
  nomSortie,
  ordreFusion,
  ordreNaturel,
  retirerPartie,
} from "../plan";
import { dossierVersions } from "../versions";

describe("plan d'un manuscrit", () => {
  it("noms, genres, identifiants", () => {
    expect(nomLisible("01_Chapitre1_Etat_de_l_art.docx")).toBe("Chapitre1 Etat de l art");
    expect(nomLisible("00_Document_maitre.docx")).toBe("Document maitre");
    expect(genreProbable("00_Document_maitre.docx")).toBe("liminaire");
    expect(genreProbable("09_Annexes.docx")).toBe("annexe");
    expect(genreProbable("10_Bibliographie.docx")).toBe("bibliographie");
    expect(genreProbable("04_Chapitre4_Code_semi-analytique.docx")).toBe("chapitre");
    expect(idPartie("01_Chapitre1_Etat_de_l_art.docx", new Set())).toBe("chapitre1-etat-de-l-art");
    expect(idPartie("a.docx", new Set(["a"]))).toBe("a-2");
    expect(idProjet("Thèse L. David")).toBe("these-l-david");
    expect(dossierVersions("these", "chapitre1")).toBe("manuscrits/these/versions/chapitre1");
  });

  it("tri naturel : 2 avant 10", () => {
    expect(["10_x.docx", "2_x.docx", "01_x.docx"].sort(ordreNaturel)).toEqual(["01_x.docx", "2_x.docx", "10_x.docx"]);
  });

  it("ajout (sans doublon), modification, déplacement, retrait", () => {
    let m = manuscritVide("Thèse");
    m = ajouterParties(m, [
      { fichier: "00_Introduction_generale.docx", source: "recherche:These/00_Introduction_generale.docx" },
      { fichier: "01_Chapitre1.docx", source: "espace:manuscrits/these/01_Chapitre1.docx" },
    ]);
    m = ajouterParties(m, [{ fichier: "00_Introduction_generale.docx", source: "RECHERCHE:these/00_introduction_generale.docx" }]);
    expect(m.parties.map((p) => p.id)).toEqual(["introduction-generale", "chapitre1"]);
    expect(m.parties[0]).toMatchObject({ genre: "chapitre", statut: "squelette", objectifMots: null, nom: "Introduction generale" });
    m = modifierPartie(m, "chapitre1", { statut: "redaction", objectifMots: 12000 });
    expect(m.parties[1]).toMatchObject({ statut: "redaction", objectifMots: 12000 });
    m = deplacerPartie(m, "chapitre1", -1);
    expect(m.parties.map((p) => p.id)).toEqual(["chapitre1", "introduction-generale"]);
    expect(deplacerPartie(m, "chapitre1", -1)).toBe(m);
    expect(retirerPartie(m, "chapitre1").parties.map((p) => p.id)).toEqual(["introduction-generale"]);
  });

  it("ordre de la fusion : le document maître d'abord, sorties nommées d'après le titre", () => {
    let m = manuscritVide("Thèse L. David");
    m = ajouterParties(m, [
      { fichier: "01_Chapitre1.docx", source: "x:01.docx" },
      { fichier: "00_Document_maitre.docx", source: "x:00.docx" },
      { fichier: "09_Annexes.docx", source: "x:09.docx" },
    ]);
    expect(ordreFusion(m).map((p) => p.id)).toEqual(["document-maitre", "chapitre1", "annexes"]);
    expect(ordreFusion({ ...m, parties: m.parties.slice(0, 1) }).map((p) => p.id)).toEqual(["chapitre1"]);
    expect(nomSortie(m)).toBe("these-l-david.docx");
    expect(nomSortie({ ...m, titre: "…" })).toBe("document.docx");
    expect(dossierSorties("these")).toBe("manuscrits/these/sorties");
  });

  it("types de document : thèse par défaut, article et rapport nommés autrement", () => {
    expect(lireManuscrit({ titre: "Ancien plan" }).type).toBe("these");
    expect(lireManuscrit({ type: "bateau" }).type).toBe("these");
    const a = lireManuscrit(JSON.parse(ecrireManuscrit(manuscritVide("Article Prony", "article"))));
    expect(a.type).toBe("article");
    expect(libelleType(a.type)).toBe("Article");
    expect(libelleGenre("these", "chapitre")).toBe("Chapitre");
    expect(libelleGenre("article", "chapitre")).toBe("Section");
    expect(libelleGenre("rapport", "liminaire")).toBe("Titre et résumé");
    // les anciens plans portaient « propre » dans le nettoyage : ignoré
    expect(lireManuscrit({ fusion: { nettoyage: { propre: ["X"] } } }).fusion.nettoyage).not.toHaveProperty("propre");
  });

  it("lecture tolérante et écriture stable", () => {
    expect(lireManuscrit(null)).toEqual(manuscritVide("Manuscrit"));
    const m = lireManuscrit({
      titre: "T",
      parties: [{ id: "a", source: "x:a.docx", genre: "inconnu", statut: "fige", objectifMots: 5000.4 }, { id: "a", source: "x:b.docx" }, { id: "", source: "x:c.docx" }, { id: "d" }, 3],
      lecture: { consignes: ["Note"], miniSommaires: [] },
    });
    expect(m.parties).toEqual([{ id: "a", nom: "a", source: "x:a.docx", genre: "chapitre", statut: "fige", objectifMots: 5000 }]);
    expect(m.lecture).toEqual({ consignes: ["Note"], miniSommaires: ["SommaireChapitre"], debutARediger: "À rédiger" });
    expect(m.fusion).toEqual(FUSION_PAR_DEFAUT);
    expect(lireManuscrit({ fusion: { saut: "oddPage", nettoyage: { toujours: ["X"] } } }).fusion).toEqual({
      saut: "oddPage",
      nettoyage: { ...FUSION_PAR_DEFAUT.nettoyage, toujours: ["X"] },
    });
    expect(lireManuscrit(JSON.parse(ecrireManuscrit(m)))).toEqual(m);
  });
});
