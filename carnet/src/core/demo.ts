/**
 * Demonstration data (`?demo` in the address): a plausible week of thesis, relative to today.
 * Lives in a separate local database, never sent anywhere.
 */
import { dayTitle, mondayOf, shiftDay } from "./dates";
import { paragraphContent, patchReference, referencePath } from "./library";
import { emptyItem, itemJson, itemPath, type PlanningItem } from "./planning";

export function demoFiles(today: string): { path: string; content: string }[] {
  const monday = mondayOf(today);
  const d = (n: number) => shiftDay(today, n);
  const w = (n: number) => shiftDay(monday, n);

  const note = (day: string, todo: string[], notes: string) => ({
    path: `journal/${day}.md`,
    content: [`# ${dayTitle(day)}`, "", "## À faire", ...todo, "", "## Notes", "", notes, ""].join("\n"),
  });

  const items: PlanningItem[] = [
    emptyItem("PH-0001", w(0), { titre: "Campagne TSRST — série 2", categorie: "essais", fin: w(11), avancement: 40, notes: "Éprouvettes E5 à E10, enceinte climatique du LGCB." }),
    emptyItem("PH-0002", w(2), { titre: "Point avec le directeur", categorie: "reunion", heureDebut: "10:00", heureFin: "11:00", notes: "Apporter les courbes σ(T) des essais 3 et 4." }),
    emptyItem("PH-0003", w(3), { titre: "Lecture : Di Benedetto et al. (2004)", categorie: "biblio", heureDebut: "14:00", heureFin: "15:30" }),
    emptyItem("PH-0004", w(9), { titre: "Rendu du résumé de congrès", categorie: "congres", fin: "" }),
    emptyItem("PH-0005", w(4), { titre: "Séminaire doctorants", categorie: "formation", heureDebut: "13:30", heureFin: "15:00" }),
    emptyItem("PH-0006", w(0), { titre: "Rédaction chapitre 2", categorie: "redaction", fin: w(25), avancement: 15 }),
  ];

  const refs: [string, Record<string, unknown>][] = [
    ["BIB-001", { cle: "Olard2003", titre: "General 2S2P1D model and relation between the linear viscoelastic behaviours of bituminous binders and mixes", auteurs: "Olard, F.; Di Benedetto, H.", annee: 2003, support: "Road Materials and Pavement Design", doi: "10.1080/14680629.2003.9689948", priorite: "INCONTOURNABLE", mois: 1, statut: "Lu", dateLecture: d(-6), verification: "Vérifié" }],
    ["BIB-002", { cle: "DiBenedetto2004", titre: "Linear viscoelastic behaviour of bituminous materials: from binders to mixes", auteurs: "Di Benedetto, H.; Olard, F.; Sauzéat, C.; Delaporte, B.", annee: 2004, support: "Road Materials and Pavement Design", priorite: "INCONTOURNABLE", mois: 1, statut: "En cours", verification: "Vérifié" }],
    ["BIB-003", { cle: "Pham2015", titre: "Thermal stress restrained specimen test and complex modulus of bituminous mixtures", auteurs: "Pham, N. H.; Sauzéat, C.; Di Benedetto, H.", annee: 2015, support: "Construction and Building Materials", priorite: "Important", mois: 2, statut: "À lire", verification: "Partiel", accesDocument: "PDF libre" }],
    ["BIB-004", { cle: "White2018", titre: "Airfield pavement design: a review of current practice", auteurs: "White, G.", annee: 2018, support: "International Journal of Pavement Engineering", priorite: "A consulter", mois: 4, statut: "À lire", verification: "Vérifié" }],
  ];

  return [
    ...refs.map(([id, r]) => ({ path: referencePath(id), content: patchReference(id, null, r) })),
    {
      path: `bibliotheque/paragraphes/BIB-001-${d(-6)}-170000.md`,
      content: paragraphContent({ reference: "BIB-001", theme: "Modélisation viscoélastique", date: d(-6), text: "Le modèle 2S2P1D décrit avec un seul jeu de paramètres le comportement viscoélastique linéaire des liants et des enrobés, la courbe maîtresse de l'enrobé se déduisant de celle du liant. [@BIB-001]" }),
    },
    note(d(-2), ["- [x] Lancer l'essai E4 (−10 °C)", "- [x] Sauvegarder les exports WaveMatrix", "- [ ] Relire la section 2.3"], "Essai E4 : rupture à −24,1 °C, cohérent avec E3."),
    note(d(-1), ["- [ ] Relire la section 2.3", "- [ ] Préparer les figures σ(T) pour la réunion", "- [x] Répondre au mail du STAC"], "Idée : comparer la pente de la partie linéaire avec le module à 10 Hz.\n\nRéf. à retrouver : thèse de Pham sur le TSRST."),
    { path: `boite/${d(0)}-081200.md`, content: "Vérifier l'étalonnage du capteur de température de l'enceinte" },
    { path: `boite/${d(-1)}-183045.md`, content: "Paragraphe état de l'art : le TSRST mesure la contrainte thermique induite en empêchant le retrait — à relier à l'AASHTO TP10." },
    ...items.map((i) => ({ path: itemPath(i.id), content: itemJson(i) })),
  ];
}
