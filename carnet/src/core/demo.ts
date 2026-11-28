/**
 * Demonstration data (`?demo` in the address): a plausible week of thesis, relative to today.
 * Lives in a separate local database, never sent anywhere.
 */
import { dayTitle, mondayOf, shiftDay } from "./dates";
import { campaignPath, noteContent, patchCampaign, scriptTemplate } from "./campaigns";
import { paragraphContent, patchReference, referencePath } from "./library";
import { planPath, statePath, stateJson, versionRecord, versionsDir } from "./manuscripts";
import { ajouterParties, ecrireManuscrit, manuscritVide, modifierPartie } from "./word/plan";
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

  // A figure as carnet.figure would leave it: σ(T) of two TSRST tests.
  const curve = (k: number) =>
    Array.from({ length: 41 }, (_, i) => {
      const T = 10 - i;
      const sigma = Math.max(0, 0.004 * (12 - T) ** 2 * k);
      return `${(60 + i * 9).toFixed(1)},${(250 - sigma * 40).toFixed(1)}`;
    }).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 300" font-family="sans-serif" font-size="12">
<rect width="460" height="300" fill="#fff"/>
<path d="M60 20V250H430" fill="none" stroke="#333"/>
<polyline points="${curve(1)}" fill="none" stroke="#1f77b4" stroke-width="2"/>
<polyline points="${curve(0.9)}" fill="none" stroke="#ff7f0e" stroke-width="2"/>
<text x="245" y="285" text-anchor="middle">T (°C)</text>
<text x="18" y="135" transform="rotate(-90 18 135)" text-anchor="middle">σ (MPa)</text>
<text x="330" y="40" fill="#1f77b4">E3</text><text x="330" y="58" fill="#ff7f0e">E4</text>
</svg>
`;
  const camp = { titre: "TSRST série 2", type: "tsrst", statut: "en cours", materiau: "BBSG 0/10, 35/50", donnees: "essais:tsrst-serie-2", notes: "", prevu: { debut: "", fin: "" } };
  const essai = (debut: string, fin: string, etat: string) => JSON.stringify({ eprouvette: "", debut, fin, etat, validite: "valide" }, null, 2) + "\n";

  // A thesis plan as in the old app, with the summary of a past analysis (visible on the phone).
  let these = ajouterParties(manuscritVide("Thèse — chaussées aéronautiques"), [
    { fichier: "00_Document_maitre.docx", source: "espace:manuscrits/these/parties/00_Document_maitre.docx" },
    { fichier: "01_Chapitre1_Etat_de_l_art.docx", source: "espace:manuscrits/these/parties/01_Chapitre1_Etat_de_l_art.docx" },
    { fichier: "02_Chapitre2_Cadre_theorique.docx", source: "espace:manuscrits/these/parties/02_Chapitre2_Cadre_theorique.docx" },
  ]);
  these = modifierPartie(modifierPartie(these, "chapitre1-etat-de-l-art", { statut: "redaction", objectifMots: 12000 }), "chapitre2-cadre-theorique", { objectifMots: 10000 });
  const stats = (titre: string, mots: number, aRediger: number, commentaires: number, plan: string[]) => ({
    titre, mots, aRediger, consignes: aRediger + 1, commentaires, modifications: commentaires ? 2 : 0, figures: 3, tableaux: 1, citations: 14, empreinte: "00000000", modifie: `${d(-1)}T18:02:00Z`,
    plan: plan.map((t, i) => ({ niveau: i ? 2 : 1, numero: i ? `1.${i}` : "Chapitre 1", texte: t })),
  });
  const etat = {
    date: `${d(-1)}T18:05:00+01:00`, poste: "PC-BUREAU",
    parties: {
      "chapitre1-etat-de-l-art": stats("État de l'art", 4870, 3, 1, ["État de l'art", "Chaussées aéronautiques", "Comportement des enrobés à basse température", "Modèles viscoélastiques"]),
      "chapitre2-cadre-theorique": stats("Cadre théorique", 1210, 5, 0, ["Cadre théorique", "Viscoélasticité linéaire"]),
    },
    erreurs: {},
  };

  // A published Outlook calendar, as the scheduled copy leaves it in agenda/outlook.ics.
  const ics = (day: string) => day.replace(/-/g, "");
  const outlook = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:Microsoft Exchange Server 2010",
    "BEGIN:VEVENT", "UID:demo-labo", "SUMMARY:Réunion d'équipe LGCB", "LOCATION:Salle B12",
    `DTSTART;TZID=Romance Standard Time:${ics(w(0))}T093000`, `DTEND;TZID=Romance Standard Time:${ics(w(0))}T103000`,
    "RRULE:FREQ=WEEKLY;BYDAY=MO", "END:VEVENT",
    "BEGIN:VEVENT", "UID:demo-cours", "SUMMARY:TD Mécanique des chaussées",
    `DTSTART;TZID=Romance Standard Time:${ics(today)}T140000`, `DTEND;TZID=Romance Standard Time:${ics(today)}T160000`, "END:VEVENT",
    "END:VCALENDAR", "",
  ].join("\r\n");

  return [
    { path: "agenda/outlook.ics", content: outlook },
    { path: planPath("these"), content: ecrireManuscrit(these) },
    { path: statePath("these"), content: stateJson(etat) },
    { path: `${versionsDir("these", "chapitre1-etat-de-l-art")}/${d(-8)}_1015_envoyee-au-directeur.json`, content: versionRecord({ date: `${d(-8)}T10:15:00+01:00`, poste: "PC-BUREAU", note: "Envoyée au directeur", taille: 48211, empreinte: "1a2b3c4d" }) },
    { path: campaignPath("tsrst-serie-2"), content: patchCampaign(null, camp) },
    { path: "campagnes/tsrst-serie-2/essais/E3/essai.json", content: essai(`${d(-3)} 08:30:00`, `${d(-3)} 15:10:00`, "rupture à −24,1 °C") },
    { path: "campagnes/tsrst-serie-2/essais/E4/essai.json", content: essai(`${d(-2)} 08:45:00`, `${d(-2)} 15:40:00`, "rupture à −23,6 °C") },
    { path: `campagnes/tsrst-serie-2/notes/${d(-3)}_capteur-de-temperature.md`, content: noteContent("Capteur de température", "Le thermocouple de surface s'est décollé à −15 °C ; recollé avant E4.") },
    { path: "campagnes/tsrst-serie-2/scripts/sigma_t.py", content: scriptTemplate(camp, "σ(T) des essais 3 et 4") },
    { path: "campagnes/tsrst-serie-2/figures/sigma-t.svg", content: svg },
    {
      path: "campagnes/tsrst-serie-2/figures/sigma-t.json",
      content:
        JSON.stringify(
          { titre: "σ(T), essais 3 et 4", script: "campagnes/tsrst-serie-2/scripts/sigma_t.py", ligne: 21, date: `${d(-2)}T17:12:40`, poste: "PC-BUREAU", python: "3.12.4", donnees: ["essais:tsrst-serie-2/E3/E3.steps.tracking.csv", "essais:tsrst-serie-2/E4/E4.steps.tracking.csv"], commande: "python campagnes/tsrst-serie-2/scripts/sigma_t.py" },
          null,
          2,
        ) + "\n",
    },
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
