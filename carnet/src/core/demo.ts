/**
 * Demonstration data (`?demo` in the address): a plausible week of thesis, relative to today.
 * Lives in a separate local database, never sent anywhere.
 */
import { dayTitle, mondayOf, shiftDay } from "./dates";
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

  return [
    note(d(-2), ["- [x] Lancer l'essai E4 (−10 °C)", "- [x] Sauvegarder les exports WaveMatrix", "- [ ] Relire la section 2.3"], "Essai E4 : rupture à −24,1 °C, cohérent avec E3."),
    note(d(-1), ["- [ ] Relire la section 2.3", "- [ ] Préparer les figures σ(T) pour la réunion", "- [x] Répondre au mail du STAC"], "Idée : comparer la pente de la partie linéaire avec le module à 10 Hz.\n\nRéf. à retrouver : thèse de Pham sur le TSRST."),
    { path: `boite/${d(0)}-081200.md`, content: "Vérifier l'étalonnage du capteur de température de l'enceinte" },
    { path: `boite/${d(-1)}-183045.md`, content: "Paragraphe état de l'art : le TSRST mesure la contrainte thermique induite en empêchant le retrait — à relier à l'AASHTO TP10." },
    ...items.map((i) => ({ path: itemPath(i.id), content: itemJson(i) })),
  ];
}
