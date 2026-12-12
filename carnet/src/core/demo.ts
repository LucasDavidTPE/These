/**
 * Demonstration data (`?demo` in the address): a plausible week of thesis, relative to today.
 * Lives in a separate local database, never sent anywhere.
 */
import { dayTitle, mondayOf, shiftDay } from "./dates";
import { comparisonPath, patchComparison } from "./annotations/comparisons";
import { PLAN_PATH, planJson } from "./annotations/plan";
import { SAVED_VIEWS_PATH, savedViewsJson } from "./annotations/savedViews";
import { campaignPath, noteContent, patchCampaign, scriptTemplate } from "./campaigns";
import { paragraphContent, patchReference, referencePath } from "./library";
import { annotationsJson, annotationsPath, type Annotation, type Box } from "./annotations/model";
import { biblioPath, manualJson, manualPath } from "./manuscriptBiblio";
import { planPath, progressPath, statePath, stateJson, versionRecord, versionsDir } from "./manuscripts";
import { stableJson } from "./store/files";
import { COULEURS_FORMULATIONS, essaiTsrstContent, essaiTsrstPath, formulationContent, formulationPath, reduire, reglagesContent, reglagesPath, resultats, veilleDe, type Mesures } from "./tsrst";
import { manuscriptRoot, sectionKey, type SectionStats } from "./manuscriptFile";
import { ecrireManuscrit, manuscritVide } from "./word/plan";
import { emptyItem, itemJson, itemPath, type PlanningItem } from "./planning";
import { IGNORED_PATH, ignoredJson, notationPath, patchNotation, type Notation } from "./lexicon";
import { patchResearch, researchPath, type Hypothesis, type Piece, type Question, type StatusChange } from "./research";
import { DEMO_FIGURE_SVG, DEMO_SCRIPT, DEMO_SCRIPT_PATH } from "./pythonDemo";

export function demoFiles(today: string): { path: string; content: string }[] {
  const monday = mondayOf(today);
  const d = (n: number) => shiftDay(today, n);
  const w = (n: number) => shiftDay(monday, n);

  const note = (day: string, todo: string[], notes: string, focus: string[] = []) => ({
    path: `journal/${day}.md`,
    content: [`# ${dayTitle(day)}`, "", "## À faire", ...todo, "", "## Notes", "", notes, "", ...(focus.length ? ["## Concentration", ...focus, ""] : [])].join("\n"),
  });

  // Seven months of past working days (generic), for the activity calendar of the dashboard.
  const chores = [
    "Lire un article",
    "Avancer la rédaction",
    "Dépouiller un essai",
    "Mettre à jour le planning",
    "Préparer une figure",
    "Répondre aux mails",
    "Relire une section",
    "Calibrer le capteur",
  ];
  const history = Array.from({ length: 210 }, (_, k) => d(-(k + 3)))
    .filter((day, k) => {
      const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
      return day < shiftDay(monday, -7) && wd !== 0 && wd !== 6 && (k * 7919) % 10 > 1;
    })
    .map((day, k) => {
      const n = 1 + (((k * 2654435761) >>> 0) % 5);
      return note(
        day,
        Array.from({ length: n }, (_, i) => `- [x] ${chores[(k + i * 3) % chores.length]} (${day.slice(8)}/${day.slice(5, 7)})`),
        "",
      );
    });

  const items: PlanningItem[] = [
    emptyItem("PH-0001", w(0), { titre: "Campagne d'essais — série A", categorie: "essais", fin: w(11), avancement: 40, notes: "Éprouvettes E5 à E10, enceinte climatique du laboratoire." }),
    emptyItem("PH-0002", w(2), { titre: "Point avec le directeur", categorie: "reunion", heureDebut: "10:00", heureFin: "11:00", notes: "Apporter les courbes des essais 3 et 4." }),
    emptyItem("PH-0003", w(3), { titre: "Lecture : Martin et al. (2019)", categorie: "biblio", heureDebut: "14:00", heureFin: "15:30" }),
    emptyItem("PH-0004", w(9), { titre: "Rendu du résumé de congrès", categorie: "congres", fin: "" }),
    emptyItem("PH-0005", w(4), { titre: "Séminaire doctorants", categorie: "formation", heureDebut: "13:30", heureFin: "15:00" }),
    emptyItem("PH-0006", w(0), { titre: "Rédaction chapitre 2", categorie: "redaction", fin: w(25), avancement: 15 }),
    // The whole thesis, for the timeline.
    emptyItem("PH-0007", w(-420), { titre: "État de l'art", categorie: "biblio", fin: w(120), avancement: 70 }),
    emptyItem("PH-0008", w(-200), { titre: "Comité de suivi n° 1", categorie: "reunion", fin: "" }),
    emptyItem("PH-0009", w(-150), { titre: "Mise au point de l'essai", categorie: "essais", fin: w(-20), avancement: 100 }),
    emptyItem("PH-0010", w(-60), { titre: "Modélisation du comportement", categorie: "modelisation", fin: w(300), avancement: 20 }),
    emptyItem("PH-0011", w(60), { titre: "Campagne d'essais — série B", categorie: "essais", fin: w(180) }),
    emptyItem("PH-0012", w(165), { titre: "Comité de suivi n° 2", categorie: "reunion", fin: "" }),
    emptyItem("PH-0013", w(200), { titre: "Congrès international", categorie: "congres", fin: w(204) }),
    emptyItem("PH-0014", w(250), { titre: "Rédaction du manuscrit", categorie: "redaction", fin: w(620) }),
    emptyItem("PH-0015", w(680), { titre: "Soutenance", categorie: "reunion", fin: "" }),
  ];

  // Fictional references (the demo is public: nothing of a real thesis).
  const refs: [string, Record<string, unknown>][] = [
    [
      "BIB-001",
      {
        cle: "Bernard2017",
        fichierPdf: "Bernard2017.pdf",
        axe: 2,
        titre: "A unified model for the linear behaviour of a family of materials",
        auteurs: "Bernard, C.; Moreau, L.",
        annee: 2017,
        support: "Journal of Materials Studies",
        typeRis: "JOUR",
        classement: "Q1",
        priorite: "INCONTOURNABLE",
        mois: 1,
        statut: "Lu",
        dateLecture: d(-2),
        verification: "Vérifié",
      },
    ],
    [
      "BIB-002",
      {
        cle: "Martin2019",
        fichierPdf: "Martin2019.pdf",
        axe: 1,
        titre: "From small samples to full-scale structures: a review",
        auteurs: "Martin, A.; Bernard, C.; Petit, J.; Roux, S.",
        annee: 2019,
        support: "Journal of Materials Studies",
        typeRis: "JOUR",
        classement: "Q1",
        priorite: "INCONTOURNABLE",
        mois: 1,
        statut: "En cours",
        verification: "Vérifié",
      },
    ],
    [
      "BIB-003",
      {
        cle: "Dubois2021",
        axe: 3,
        contribution: "Montre que l'essai de retrait empêché donne la température de rupture à quelques degrés près, et propose un protocole court pour les enrobés aéronautiques.",
        voirAussi: "Martin et al. (2019) ; Bernard & Moreau (2017) ; Inconnu (2001)",
        commentObtenir: "PDF libre sur le site de la revue.",
        titre: "Restrained specimen tests at low temperature",
        auteurs: "Dubois, M.; Martin, A.; Leroy, P.",
        annee: 2021,
        support: "Experimental Mechanics Letters",
        typeRis: "CONF",
        classement: "A",
        priorite: "Important",
        mois: 2,
        statut: "À lire",
        verification: "Partiel",
        accesDocument: "PDF libre",
      },
    ],
    [
      "BIB-004",
      {
        cle: "Garcia2018",
        titre: "Design methods in practice: a survey",
        auteurs: "Garcia, E.",
        annee: 2018,
        support: "International Journal of Engineering Practice",
        typeRis: "JOUR",
        classement: "Q3",
        priorite: "A consulter",
        mois: 4,
        statut: "À lire",
        verification: "Vérifié",
      },
    ],
    [
      // An old article, scanned (public/demo/Fournier1988.pdf, scripts/demo-pdf-scan.py): images
      // only, to try the text recognition of the reader.
      "BIB-005",
      {
        cle: "Fournier1988",
        fichierPdf: "Fournier1988.pdf",
        axe: 3,
        titre: "Fissuration thermique des enrobés sur chaussées aéronautiques : observations de terrain",
        auteurs: "Fournier, P.",
        annee: 1988,
        support: "Bulletin de liaison des laboratoires routiers",
        typeRis: "JOUR",
        priorite: "A consulter",
        mois: 5,
        statut: "À lire",
        verification: "Partiel",
      },
    ],
  ];

  // A figure as carnet.figure would leave it: σ(T) of two tests.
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
  const camp = { titre: "Série A", type: "autre", statut: "en cours", materiau: "Matériau A", donnees: "essais:serie-a", notes: "", prevu: { debut: "", fin: "" } };
  const essai = (debut: string, fin: string, etat: string) => JSON.stringify({ eprouvette: "", debut, fin, etat, validite: "valide" }, null, 2) + "\n";

  // The thesis, written in one Word file: the summary of its last reading (visible on the phone).
  const these = { ...manuscritVide("Thèse (démonstration)"), fichier: `${manuscriptRoot("these")}:These_demonstration.docx`, objectifs: { "etat de l art": 12000, "cadre theorique": 10000 } };
  const sec = (niveau: number, numero: string, texte: string, mots: number, more: Partial<SectionStats> = {}): SectionStats => ({
    niveau,
    numero,
    texte,
    cle: sectionKey(texte),
    mots,
    aRediger: 0,
    commentaires: 0,
    modifications: 0,
    figures: 0,
    tableaux: 0,
    citations: 0,
    ...more,
  });
  const sections = [
    sec(1, "", "Chapitre 1 – État de l'art", 600, { citations: 4 }),
    sec(2, "1.1", "Contexte", 1700, { commentaires: 1, figures: 1, citations: 12 }),
    sec(2, "1.2", "Comportement à basse température", 1800, { aRediger: 2, figures: 2, tableaux: 1, citations: 9 }),
    sec(3, "1.2.1", "Essais de retrait empêché", 400, { modifications: 2 }),
    sec(2, "1.3", "Modèles", 370, { aRediger: 1 }),
    sec(1, "", "Chapitre 2 – Cadre théorique", 300),
    sec(2, "2.1", "Hypothèses", 910, { aRediger: 5, citations: 3 }),
    sec(1, "", "Chapitre 3 – Campagne d'essais", 0, { aRediger: 2 }),
  ];
  const sum = (k: keyof SectionStats) => sections.reduce((n, x) => n + (x[k] as number), 0);
  const etat = {
    date: `${d(-1)}T18:05:00+01:00`,
    poste: "PC-BUREAU",
    parties: {},
    erreurs: {},
    document: {
      fichier: "These_demonstration.docx",
      titre: "Chapitre 1 – État de l'art",
      empreinte: "00000000",
      taille: 482113,
      dateFichier: 0,
      modifie: `${d(-3)}T18:02:00Z`,
      sections,
      mots: sum("mots"),
      aRediger: sum("aRediger"),
      commentaires: sum("commentaires"),
      modifications: sum("modifications"),
      figures: sum("figures"),
      tableaux: sum("tableaux"),
      citations: sum("citations"),
    },
  };

  // A published Outlook calendar, as the scheduled copy leaves it in agenda/outlook.ics.
  const ics = (day: string) => day.replace(/-/g, "");
  const outlook = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:Microsoft Exchange Server 2010",
    "BEGIN:VEVENT",
    "UID:demo-labo",
    "SUMMARY:Réunion d'équipe",
    "LOCATION:Salle B12",
    `DTSTART;TZID=Romance Standard Time:${ics(w(0))}T093000`,
    `DTEND;TZID=Romance Standard Time:${ics(w(0))}T103000`,
    "RRULE:FREQ=WEEKLY;BYDAY=MO",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:demo-cours",
    "SUMMARY:TD de mécanique",
    `DTSTART;TZID=Romance Standard Time:${ics(today)}T140000`,
    `DTEND;TZID=Romance Standard Time:${ics(today)}T160000`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

  return [
    {
      path: "bibliotheque/demandes/DEM-001.json",
      content:
        JSON.stringify(
          {
            id: "DEM-001",
            cles: "Garcia2018",
            references: "Garcia (2018)",
            interlocuteur: "Bibliothèque universitaire",
            document: "Rapport technique cité par Garcia",
            pourquoi: "Chapitre 1",
            delaiMaxSemaines: 3,
            moisUsage: 2,
            dateEnvoi: "",
            statut: "À envoyer",
            commentaire: "",
          },
          null,
          2,
        ) + "\n",
    },
    {
      path: "bibliotheque/pistes/PIS-001.json",
      content:
        JSON.stringify(
          {
            sujet: "Vieillissement du liant sur piste aéronautique",
            axe: 1,
            constat: "Les références lues traitent des chaussées routières ; rien sur les plateformes peu circulées.",
            suite: "Chercher dans les rapports de l'administration de l'aviation civile.",
            statut: "En cours",
            referenceTrouvee: "",
          },
          null,
          2,
        ) + "\n",
    },
    {
      path: "bibliotheque/pistes/PIS-002.json",
      content:
        JSON.stringify(
          { sujet: "Effet du carburant sur l'enrobé", axe: 2, constat: "Cité par Garcia sans source.", suite: "Demander le rapport technique.", statut: "À chercher", referenceTrouvee: "" },
          null,
          2,
        ) + "\n",
    },
    {
      path: "bibliotheque/parametres.json",
      content: stableJson({
        axes: [
          { numero: 1, intitule: "Comportement des matériaux" },
          { numero: 2, intitule: "Modélisation" },
          { numero: 3, intitule: "Essais en laboratoire" },
        ],
        objectifs: Object.fromEntries(
          ["Cadrer le sujet", "Les modèles de comportement", "Les essais à basse température", "La fatigue", "Le calcul des structures", "Synthèse et plan du chapitre"].map((titre, i) => [
            String(i + 1),
            {
              titre,
              finDeMois: `Savoir expliquer, sources à l'appui, l'essentiel du thème « ${titre.toLowerCase()} ».`,
              aDemander: i === 1 ? "Le rapport technique cité par Garcia (voir Demandes)." : "",
            },
          ]),
        ),
      }),
    },
    { path: "agenda/outlook.ics", content: outlook },
    { path: planPath("these"), content: ecrireManuscrit(these) },
    { path: statePath("these"), content: stateJson(etat) },
    // Where the figures of the thesis come from (0.83.0): known by their caption until their image
    // is seen (manuscrits/<projet>/figures-sources.json, see core/figureSources.ts).
    {
      path: "manuscrits/these/figures-sources.json",
      content: stableJson({
        version: 1,
        figures: [
          {
            legende: "schema de l'essai de retrait empeche",
            partie: "",
            media: "word/media/image3.png",
            numero: "3",
            sources: [{ type: "office", lien: "https://1drv.ms/p/c/0d3m0c4rn37/schema-retrait-empeche", appli: "powerpoint", note: "diapo 4, exportée en SVG", ajoute: d(-9) }],
          },
          {
            legende: "module |e*| mesure a 10 hz en fonction de la temperature",
            partie: "",
            media: "word/charts/chart1.xml",
            numero: "4",
            sources: [{ type: "office", lien: "https://1drv.ms/x/c/0d3m0c4rn37/module-complexe-serie-a", appli: "excel", note: "onglet « 10 Hz »", ajoute: d(-9) }],
          },
          {
            legende: "contrainte thermique σ(t) des essais e3 et e4",
            partie: "",
            media: "word/media/image5.png",
            numero: "5",
            sources: [{ type: "script", chemin: "campagnes/serie-a/scripts/sigma_t.py", ajoute: d(-9) }],
          },
        ],
      }),
    },
    // The works its Zotero citations cite (as the last reading left them), and one marked by hand.
    {
      path: biblioPath("these"),
      content: stableJson({
        date: `${d(-1)}T18:05:00+01:00`,
        poste: "PC-BUREAU",
        fichier: "These_demonstration.docx",
        outil: "zotero",
        champs: 28,
        illisibles: 0,
        horsTexte: 0,
        oeuvres: [
          { titre: "From small samples to full-scale structures: a review", auteurs: "Martin, A.; Bernard, C.; Petit, J.; Roux, S.", annee: 2019, support: "Journal of Materials Studies", typeRis: "JOUR", n: 9, uri: "http://zotero.org/users/0/items/DEMO0002" },
          { titre: "A unified model for the linear behaviour of a family of materials", auteurs: "Bernard, C.; Moreau, L.", annee: 2017, support: "Journal of Materials Studies", typeRis: "JOUR", n: 12, uri: "http://zotero.org/users/0/items/DEMO0001" },
          { titre: "Restrained specimen tests at low temperature", auteurs: "Dubois, M.; Martin, A.; Leroy, P.", annee: 2021, support: "Experimental Mechanics Letters", typeRis: "JOUR", n: 4, uri: "http://zotero.org/users/0/items/DEMO0003" },
          { titre: "Thermal cracking of airfield pavements: a field survey", auteurs: "Lambert, R.; Nguyen, T.", annee: 2015, support: "Journal of Airfield Engineering", typeRis: "JOUR", doi: "10.5555/demo.2015.042", n: 2, uri: "http://zotero.org/users/0/items/DEMO0005" },
          { titre: "Standard test method for the complex modulus of bituminous mixtures", auteurs: "Comité de normalisation", annee: 2012, typeRis: "STAND", n: 1, uri: "http://zotero.org/users/0/items/DEMO0006" },
        ],
      }),
    },
    { path: manualPath("these"), content: manualJson({ ajoutees: ["BIB-004"], retirees: [] }) },
    // Sixteen weeks of analyses, for the writing progress of the dashboard.
    {
      path: progressPath("these"),
      content: stableJson({
        points: [0, 0, 350, 900, 900, 1400, 2100, 2300, 2300, 3000, 3650, 4100, 4400, 5200, 5600, 6080].map((mots, k) => ({
          date: d(-7 * (15 - k) - 1),
          mots,
          objectif: 22000,
          ...(k === 14 ? { chapitres: { "etat de l art": 4500, "cadre theorique": 1100 } } : k === 15 ? { chapitres: { "etat de l art": 4870, "cadre theorique": 1210, "campagne d essais": 0 } } : {}),
        })),
      }),
    },
    {
      path: `${versionsDir("these", "chapitre1-etat-de-l-art")}/${d(-8)}_1015_envoyee-au-directeur.json`,
      content: versionRecord({ date: `${d(-8)}T10:15:00+01:00`, poste: "PC-BUREAU", note: "Envoyée au directeur", taille: 48211, empreinte: "1a2b3c4d" }),
    },
    { path: campaignPath("serie-a"), content: patchCampaign(null, camp) },
    ...demoTsrst(d),
    { path: "campagnes/serie-a/essais/E3/essai.json", content: essai(`${d(-3)} 08:30:00`, `${d(-3)} 15:10:00`, "rupture à −24,1 °C") },
    { path: "campagnes/serie-a/essais/E4/essai.json", content: essai(`${d(-2)} 08:45:00`, `${d(-2)} 15:40:00`, "rupture à −23,6 °C") },
    { path: `campagnes/serie-a/notes/${d(-3)}_capteur-de-temperature.md`, content: noteContent("Capteur de température", "Le thermocouple de surface s'est décollé à −15 °C ; recollé avant E4.") },
    { path: "campagnes/serie-a/scripts/sigma_t.py", content: scriptTemplate(camp, "σ(T) des essais 3 et 4") },
    { path: "campagnes/serie-a/figures/sigma-t.svg", content: svg },
    {
      path: "campagnes/serie-a/figures/sigma-t.json",
      content:
        JSON.stringify(
          {
            titre: "σ(T), essais 3 et 4",
            script: "campagnes/serie-a/scripts/sigma_t.py",
            ligne: 21,
            date: `${d(-2)}T17:12:40`,
            poste: "PC-BUREAU",
            python: "3.12.4",
            donnees: ["essais:serie-a/E3/E3.steps.tracking.csv", "essais:serie-a/E4/E4.steps.tracking.csv"],
            commande: "python campagnes/serie-a/scripts/sigma_t.py",
          },
          null,
          2,
        ) + "\n",
    },
    // A second figure: the rupture temperatures (bars), to go from one figure to the other.
    {
      path: "campagnes/serie-a/figures/temperatures-rupture.svg",
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 300" font-family="sans-serif" font-size="12">
<rect width="460" height="300" fill="#fff"/>
<path d="M60 20V250H430" fill="none" stroke="#333"/>
<rect x="120" y="58" width="60" height="192" fill="#1f77b4"/><rect x="250" y="66" width="60" height="184" fill="#1f77b4"/>
<text x="150" y="270" text-anchor="middle">E3</text><text x="280" y="270" text-anchor="middle">E4</text>
<text x="150" y="50" text-anchor="middle">−24,1 °C</text><text x="280" y="58" text-anchor="middle">−23,6 °C</text>
<text x="20" y="140" transform="rotate(-90 20 140)" text-anchor="middle">T rupture (°C)</text>
</svg>
`,
    },
    {
      path: "campagnes/serie-a/figures/temperatures-rupture.json",
      content: stableJson({
        titre: "Températures de rupture, E3 et E4",
        script: "campagnes/serie-a/scripts/sigma_t.py",
        ligne: 34,
        date: `${d(-2)}T17:12:41`,
        poste: "PC-BUREAU",
        python: "3.12.4",
        donnees: ["essais:serie-a/E3/E3.steps.tracking.csv", "essais:serie-a/E4/E4.steps.tracking.csv"],
        commande: "python campagnes/serie-a/scripts/sigma_t.py",
      }),
    },
    // Python in the Carnet: a script to run at once (#/python), and the figure it made last time.
    { path: DEMO_SCRIPT_PATH, content: DEMO_SCRIPT },
    { path: "campagnes/serie-a/figures/courbe-maitresse.svg", content: DEMO_FIGURE_SVG },
    {
      path: "campagnes/serie-a/figures/courbe-maitresse.json",
      content: stableJson({
        titre: "Courbe maîtresse de |E*| à 15 °C",
        script: DEMO_SCRIPT_PATH,
        ligne: 55,
        date: `${d(-16)}T11:02:10`,
        poste: "PC-BUREAU",
        python: "3.14.2",
        donnees: [],
        commande: `python ${DEMO_SCRIPT_PATH}`,
        lanceur: "Carnet",
      }),
    },
    ...refs.map(([id, r]) => ({ path: referencePath(id), content: patchReference(id, null, r) })),
    ...demoNotes(d),
    {
      path: `bibliotheque/paragraphes/BIB-001-${d(-2)}-170000.md`,
      content: paragraphContent({
        reference: "BIB-001",
        theme: "Modélisation",
        date: d(-2),
        text: "Un seul jeu de paramètres décrit le comportement de toute une famille de matériaux, ce qui évite de recaler le modèle pour chaque formulation. [@BIB-001]\n\n$$E^*(i\\omega\\tau) = E_{00} + \\frac{E_0 - E_{00}}{1 + \\delta (i\\omega\\tau)^{-k} + (i\\omega\\tau)^{-h} + (i\\omega\\beta\\tau)^{-1}}$$",
      }),
    },
    {
      path: `bibliotheque/paragraphes/BIB-002-${d(-12)}-180000.md`,
      content: paragraphContent({
        reference: "BIB-002",
        theme: "Échelle des essais",
        date: d(-12),
        text: "Martin et al. relèvent que « Few studies compare both scales on the same material. » (p. 7). Sur la piste, le module recalculé était plus faible qu'en laboratoire ([[BIB-002/demo0010|p. 9]]) : les petites éprouvettes ne voient pas les conditions aux limites de la structure. [@BIB-002]",
      }),
    },
    ...history,
    note(
      d(-2),
      ["- [x] Lancer l'essai E4 (−10 °C)", "- [x] Sauvegarder les exports de la machine", "- [ ] Relire la section 2.3"],
      "Essai E4 : rupture à −24,1 °C, cohérent avec E3 : un point de plus pour [[HYP-001]].\n\nCalage WLF à refaire avec $T_\\mathrm{ref} = 10$ °C :\n\n$$\\log a_T = -\\frac{C_1 (T - T_\\mathrm{ref})}{C_2 + T - T_\\mathrm{ref}}$$",
      ["- 08:40 · 50 min · Lancer l'essai E4 (−10 °C)", "- 14:10 · 50 min · Relire la section 2.3"],
    ),
    note(
      d(-1),
      ["- [ ] Relire la section 2.3", "- [ ] Préparer les figures σ(T) pour la réunion", "- [x] Répondre au mail du partenaire"],
      `Idée : comparer la pente de la partie linéaire avec le module à 10 Hz, calé comme dans [[BIB-001]].\n\nRéf. à retrouver : la thèse citée par Dubois et al. (piste [[PIS-001]]), à relier aux essais [[serie-a]] du [[${d(-2)}]].`,
      ["- 09:05 · 50 min · Relire la section 2.3", "- 10:05 · 50 min · Relire la section 2.3", "- 15:30 · 25 min · Préparer les figures σ(T) pour la réunion"],
    ),
    { path: `boite/${d(0)}-081200.md`, content: "Vérifier l'étalonnage du capteur de température de l'enceinte" },
    { path: `boite/${d(-1)}-183045.md`, content: "Paragraphe état de l'art : l'essai à retrait empêché mesure la contrainte induite par le froid — à relier à la norme d'essai." },
    ...items.map((i) => ({ path: itemPath(i.id), content: itemJson(i) })),
    ...demoLexicon(),
    ...demoResearch(d),
  ];
}

/**
 * Two research questions and five hypotheses, their pieces taken from the demo reading notes,
 * references, figure and campaign; one more mention, `[[HYP-001]]` in a note, still to sort.
 */
function demoResearch(d: (n: number) => string): { path: string; content: string }[] {
  const q = (id: string, ordre: number, titre: string, detail: string) => ({
    path: researchPath(id),
    content: patchResearch<Question>(id, null, { titre, detail, statut: "Ouverte", reponse: "", ordre, creee: d(-70) }),
  });
  const piece = (id: string, cible: string, sens: Piece["sens"], note: string, day: number, extra: Partial<Piece> = {}): Piece => ({ id, cible, sens, note, date: d(day), ...extra });
  const change = (day: number, statut: string, note = ""): StatusChange => ({ date: d(day), statut, note });
  const h = (id: string, question: string, ordre: number, enonce: string, statut: string, test: string, pieces: Piece[], historique: StatusChange[]) => ({
    path: researchPath(id),
    content: patchResearch<Hypothesis>(id, null, { question, ordre, enonce, statut, test, pieces, historique, creee: historique[0]?.date ?? d(-70) }),
  });
  return [
    q(
      "QUE-001",
      1,
      "Les essais de laboratoire suffisent-ils à prédire la fissuration thermique d'une chaussée aéronautique ?",
      "Du module complexe mesuré sur éprouvette à la contrainte induite par le froid dans la structure, en hiver.",
    ),
    q("QUE-002", 2, "Comment transposer les résultats de l'éprouvette à la structure ?", "Conditions aux limites, échelle, vieillissement : ce qui change entre le laboratoire et la piste."),
    h(
      "HYP-001",
      "QUE-001",
      1,
      "Le modèle 2S2P1D calé sur les essais de module prédit la contrainte thermique $\\sigma(T)$ des essais TSRST à 10 % près.",
      "En test",
      "Caler 2S2P1D sur la série A ([[serie-a]]), en déduire $\\sigma(T)$ par la loi de comportement, comparer aux essais E3 et E4 jusqu'à la rupture.",
      [
        piece("p1", "BIB-001/demo0004", "pour", "Écart de 3,8 % sur la norme : l'ordre de grandeur visé.", -6),
        piece("p2", "campagnes/serie-a/figures/sigma-t.svg", "pour", "E3 et E4 se superposent jusqu'à −20 °C.", -2),
        piece("p3", "BIB-001/demo0006", "contre", "Deux éprouvettes par essai : la dispersion peut masquer l'erreur du modèle.", -5),
      ],
      [change(-62, "À tester"), change(-3, "En test", "premiers essais TSRST de la série A")],
    ),
    h(
      "HYP-002",
      "QUE-001",
      2,
      "La température de rupture TSRST dépend peu de la vitesse de refroidissement entre 5 et 10 °C/h.",
      "À tester",
      "Deux vitesses sur la série B, trois éprouvettes chacune.",
      [],
      [change(-40, "À tester")],
    ),
    h(
      "HYP-003",
      "QUE-001",
      3,
      "Deux hivers de trafic abaissent le module du liant de plus de 15 %.",
      "Étayée",
      "Carottages sur la piste après deux hivers, module comparé au laboratoire.",
      [
        piece("p1", "BIB-002/demo0010", "pour", "−20 % sur piste par rapport au laboratoire : au-delà du seuil.", -20),
        piece("p2", "BIB-002/demo0011", "pour", "Même protocole que nos carottages.", -20),
        piece("p3", "", "pour", "D'accord pour retenir 15 % comme seuil.", -9, { titre: "Réunion avec le directeur" }),
      ],
      [change(-65, "À tester"), change(-9, "Étayée", "deux études concordantes, seuil validé en réunion")],
    ),
    h(
      "HYP-004",
      "QUE-002",
      1,
      "Les conditions aux limites expliquent l'écart entre le module du laboratoire et le module rétrocalculé sur piste.",
      "Nuancée",
      "",
      [
        piece("p1", "BIB-002/demo0008", "pour", "Les petites éprouvettes ne voient pas les mêmes conditions aux limites.", -24),
        piece("p2", "BIB-003", "contre", "À déformation empêchée, l'écart persiste même quand les conditions aux limites sont maîtrisées.", -14),
        piece("p3", "BIB-002/demo0009", "neutre", "Peu d'études comparent les deux échelles : à vérifier avec nos essais.", -24),
        piece("p4", "BIB-001/demo0006", "contre", "Deux éprouvettes seulement : l'écart peut venir de la dispersion, pas des conditions aux limites.", -12),
      ],
      [change(-50, "À tester"), change(-12, "Nuancée", "vrai pour le module, pas pour la rupture")],
    ),
    h(
      "HYP-005",
      "QUE-002",
      2,
      "Un seul facteur d'échelle suffit pour tous les matériaux de la thèse.",
      "Réfutée",
      "",
      [
        piece("p1", "BIB-004", "contre", "Les méthodes de dimensionnement emploient un facteur différent par matériau.", -30),
        piece("p2", "serie-a", "contre", "La série A ne suit pas le facteur calé sur le BBSG.", -4),
      ],
      [change(-55, "À tester"), change(-4, "Réfutée")],
    ),
  ];
}

/** The notations of the demo formulas: most defined, `h` and `\beta` left to define, `i` set aside. */
function demoLexicon(): { path: string; content: string }[] {
  const n = (symbole: string, nom: string, unite = "", definition = "", references: string[] = [], genre: Notation["genre"] = "") => ({ symbole, nom, unite, definition, references, genre });
  const list = [
    n(
      "E^*",
      "module complexe",
      "MPa",
      "Rapport de l'amplitude de la contrainte $\\sigma_0$ à celle de la déformation $\\varepsilon_0$, sous sollicitation sinusoïdale. Sa norme $|E^*|$ est le module de rigidité.",
      ["BIB-001"],
    ),
    n("\\varphi", "angle de phase", "°", "Retard de la déformation sur la contrainte."),
    n("\\omega", "pulsation", "rad\\,s^{-1}", "$\\omega = 2\\pi f$."),
    n("\\tau", "temps caractéristique", "s", "Dépend de la température par le coefficient de translation : $\\tau(T) = a_T\\,\\tau_0$.", ["BIB-001"]),
    n("E_0", "module vitreux", "MPa", "Limite de $|E^*|$ aux hautes fréquences et basses températures.", ["BIB-001"]),
    n("E_{00}", "module statique", "MPa", "Limite de $|E^*|$ aux basses fréquences et hautes températures.", ["BIB-001"]),
    n("\\delta", "constante du modèle 2S2P1D", "", "Sans dimension.", ["BIB-001"]),
    n("k", "exposant de l'élément parabolique", "", "$0 < k < h < 1$.", ["BIB-001"]),
    n("a_T", "coefficient de translation", "", "Décale les isothermes pour former la courbe maîtresse."),
    n("C_1", "constante de la loi WLF", ""),
    n("C_2", "constante de la loi WLF", "°C"),
    n("T", "température", "°C"),
    n("T_\\mathrm{ref}", "température de référence", "°C", "Température de la courbe maîtresse."),
    n("2S2P1D", "2 Springs, 2 Parabolic elements, 1 Dashpot", "", "Modèle rhéologique du comportement viscoélastique linéaire des enrobés.", ["BIB-001"]),
    n(
      "courbe maîtresse",
      "courbe du module à une température de référence",
      "",
      "Obtenue en translatant les isothermes de $\\log a_T$ selon le principe d'équivalence temps-température.",
      [],
      "terme",
    ),
    n("\\sigma", "contrainte thermique", "MPa", "Contrainte induite par le refroidissement d'une éprouvette dont le retrait est empêché."),
    n("TSRST", "Thermal Stress Restrained Specimen Test", "", "Essai de retrait thermique empêché : l'éprouvette est refroidie à vitesse constante jusqu'à la rupture."),
  ];
  return [
    ...list.map((x, i) => {
      const id = `LEX-${String(i + 1).padStart(3, "0")}`;
      return { path: notationPath(id), content: patchNotation(null, x) };
    }),
    { path: IGNORED_PATH, content: ignoredJson(["i"]) },
  ];
}

/**
 * `?demo=grand`: three years of a thesis (generic), to measure the app on a full workspace —
 * about 1,000 journal days, 600 references, 400 planning items, 300 paragraphs, 10 campaigns.
 */
export function largeDemoFiles(today: string): { path: string; content: string }[] {
  const out: { path: string; content: string }[] = [];
  const d = (n: number) => shiftDay(today, n);
  let seed = 1;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const words = ["essai", "module", "fatigue", "enrobé", "liant", "température", "rupture", "modèle", "piste", "avion", "chargement", "viscoélastique", "mesure", "capteur", "rédaction"];
  const phrase = (n: number) => Array.from({ length: n }, () => words[Math.floor(rnd() * words.length)]).join(" ");
  for (let k = 3; k < 1100; k++) {
    const day = d(-k);
    const n = 2 + Math.floor(rnd() * 6);
    const todo = Array.from({ length: n }, (_, i) => `- [${rnd() < 0.7 ? "x" : " "}] ${phrase(4)} ${i}`);
    out.push({ path: `journal/${day}.md`, content: [`# ${dayTitle(day)}`, "", "## À faire", ...todo, "", "## Notes", "", phrase(40), ""].join("\n") });
  }
  for (let i = 100; i < 700; i++) {
    const id = `BIB-${String(i).padStart(3, "0")}`;
    out.push({
      path: `bibliotheque/references/${id}.json`,
      content: stableJson({
        id,
        cle: `Auteur${i}${2000 + (i % 25)}`,
        titre: phrase(8),
        auteurs: `Auteur${i}, A.; Second, B.`,
        annee: 2000 + (i % 25),
        support: "Journal of Pavement Studies",
        priorite: ["INCONTOURNABLE", "Important", "A consulter"][i % 3],
        mois: 1 + (i % 6),
        statut: ["À lire", "Lu", "Lu", "En cours"][i % 4],
        dateLecture: i % 4 ? d(-(i % 700)) : "",
        fiche: { objectif: phrase(12) },
      }),
    });
  }
  for (let i = 100; i < 500; i++) {
    const start = -800 + Math.floor(rnd() * 1000);
    out.push({
      path: itemPath(`PH-${String(i).padStart(4, "0")}`),
      content: itemJson(
        emptyItem(`PH-${String(i).padStart(4, "0")}`, d(start), {
          titre: phrase(3),
          categorie: ["biblio", "essais", "redaction", "reunion", "congres"][i % 5]!,
          fin: i % 4 ? d(start + Math.floor(rnd() * 40)) : "",
        }),
      ),
    });
  }
  for (let i = 0; i < 300; i++) {
    out.push({
      path: `bibliotheque/paragraphes/BIB-${String(100 + (i % 600)).padStart(3, "0")}-${d(-(i * 3))}-1000${String(i % 60).padStart(2, "0")}.md`,
      content: paragraphContent({
        reference: `BIB-${String(100 + (i % 600)).padStart(3, "0")}`,
        theme: ["Basse température", "Fatigue", "Modélisation", "Trafic aéronautique"][i % 4]!,
        date: d(-(i * 3)),
        text: phrase(50),
      }),
    });
  }
  for (let c = 0; c < 10; c++) {
    const slug = `campagne-${c}`;
    out.push({ path: campaignPath(slug), content: patchCampaign(null, { titre: `Campagne ${c}`, type: "tsrst", statut: c < 2 ? "en cours" : "terminé", materiau: "BBSG" }) });
    for (let t = 1; t <= 30; t++)
      out.push({ path: `campagnes/${slug}/essais/E${t}/essai.json`, content: stableJson({ debut: `${d(-(c * 60 + t))} 08:30:00`, etat: phrase(3), validite: t % 7 ? "valide" : "ecarte" }) });
    for (let n = 0; n < 20; n++) out.push({ path: `campagnes/${slug}/notes/${d(-(c * 60 + n))}_note-${n}.md`, content: noteContent(`Note ${n}`, phrase(30)) });
  }
  return out;
}

/**
 * Reading notes on the demonstration PDFs (`public/demo/Bernard2017.pdf` and `Martin2019.pdf`, made by
 * `scripts/demo-pdf.py` and `scripts/demo-pdf-martin.py`, whose output gives the boxes).
 */
function demoNotes(d: (n: number) => string): { path: string; content: string }[] {
  let n = 0;
  const note = (page: number, color: Annotation["color"], quote: string, boxes: Box[], extra: Partial<Annotation> = {}, day = -2): Annotation => ({
    id: `demo${String(++n).padStart(4, "0")}`,
    kind: "surlignage",
    page,
    color,
    quote,
    note: "",
    tags: [],
    boxes,
    created: `${d(day)}T10:${String(10 + n).padStart(2, "0")}:00Z`,
    modified: `${d(day)}T10:${String(10 + n).padStart(2, "0")}:00Z`,
    ...extra,
  });
  const bernard = [
    note(1, "jaune", "to give one model, with few constants, that holds over the whole range of the tests", [[0.2727, 0.3848, 0.5796, 0.0166]], { tags: ["modèle"] }),
    note(1, "vert", "The model combines two springs, two parabolic elements and one dashpot.", [[0.3197, 0.2269, 0.5301, 0.0166]], { tags: ["modèle", "rhéologie"] }),
    note(1, "vert", "The strain amplitude was kept below fifty microstrains", [[0.4779, 0.4692, 0.3865, 0.0166]], {
      note: "Même limite que dans nos essais E3–E4 : à citer dans le protocole.",
      tags: ["module complexe", "protocole"],
    }),
    note(2, "bleu", "is 3.8 percent", [[0.1458, 0.1342, 0.0945, 0.0166]], { note: "Écart moyen sur la norme : bon ordre de grandeur pour comparer avec nos calages.", tags: ["calage"] }),
    note(2, "bleu", "", [[0.1142, 0.1865, 0.7312, 0.2779]], {
      kind: "zone",
      note: "La courbe maîtresse type, à refaire avec nos données, translatée par $\\log a_T$ (WLF).",
      tags: ["courbe maîtresse"],
    }),
    note(2, "rose", "Only two specimens were tested per", [[0.5769, 0.5416, 0.2552, 0.0166]], { note: "Faible pour séparer dispersion et erreur du modèle.", tags: ["répétabilité", "protocole"] }),
    note(2, "violet", "Its constants are found from a standard series in a few minutes.", [[0.1703, 0.6664, 0.4448, 0.0166]], { tags: ["calage"] }, -1),
  ];
  const martin = [
    note(3, "jaune", "Small samples do not see the same boundary conditions as the structure.", [[0.1042, 0.101, 0.5095, 0.0166]], { tags: ["échelle", "protocole"] }, -24),
    note(7, "rose", "Few studies compare both scales on the same material.", [[0.1042, 0.101, 0.3865, 0.0166]], { note: "C'est exactement le trou que ma thèse vise.", tags: ["échelle", "piste"] }, -24),
    // Not sorted yet (Notes → Trier).
    note(9, "bleu", "The modulus back-calculated on the track was about 20 percent lower than in the laboratory.", [[0.1042, 0.101, 0.654, 0.0166]], {}, -30),
    note(11, "vert", "Specimens were cored from the track after two winters of traffic.", [[0.1042, 0.101, 0.458, 0.0166]], { note: "Comme nos carottages sur la piste." }, -30),
    // Passages read by an AI that are not in the text of the PDF (Notes → « Introuvables dans le PDF »,
    // after « Vérifier tous mes PDF »): its words changed (the words found near them, p. 5), absent
    // (to place by hand), a translation (to leave as it is), a page after the last one.
    note(5, "rose", "Fatigue lives measured in the laboratory are far shorter than the ones observed on roads.", [], { note: "Passage relevé automatiquement.", tags: ["fatigue"] }, -8),
    note(8, "bleu", "The thickness of each layer was checked by radar before the back-calculation.", [], { note: "Passage relevé automatiquement.", tags: ["rétrocalcul"] }, -8),
    note(10, "jaune", "Le vieillissement rend le matériau plus rigide et plus fragile près de la surface.", [], { note: "Ma traduction du passage.", tags: ["vieillissement"] }, -8),
    note(14, "vert", "Climate data were taken from the nearest weather station.", [], { note: "Passage relevé automatiquement.", tags: ["climat"] }, -8),
  ];
  return [
    { path: annotationsPath("BIB-001"), content: annotationsJson({ reference: "BIB-001", pdf: { fingerprint: "a17e864f1c5240f8c47ca4fae25958e7", pages: 2 }, annotations: bernard }) },
    { path: annotationsPath("BIB-002"), content: annotationsJson({ reference: "BIB-002", pdf: { fingerprint: "6c947c97d09ca54560372e899cc2757a", pages: 11 }, annotations: martin }) },
    {
      path: comparisonPath("CMP-001"),
      content: patchComparison("CMP-001", null, {
        titre: "Protocole : Bernard / Martin",
        notes: ["BIB-001/demo0003", "BIB-002/demo0008"],
        theme: { etiquette: "protocole" },
        retenu: "Bernard limite la déformation pour rester linéaire ; Martin montre que l'éprouvette ne voit pas les conditions de la structure. Les deux justifient nos essais E3–E4 **et** la planche [[BIB-002/demo0009|p. 7]].",
        creee: d(-3),
        modifiee: d(-3),
      }),
    },
    { path: SAVED_VIEWS_PATH, content: savedViewsJson([{ nom: "Limites des essais", requete: "couleur=rose&par=etiquette" }]) },
    {
      path: PLAN_PATH,
      content: planJson({
        titre: "Chapitre 1 — État de l'art",
        sections: [
          { id: "s1", titre: "Le comportement des enrobés", niveau: 1, texte: "Un matériau viscoélastique : ce que mesurent les essais de module.", notes: ["BIB-001/demo0001"] },
          { id: "s2", titre: "Le modèle 2S2P1D", niveau: 2, texte: "", notes: ["BIB-001/demo0002", "BIB-001/demo0004", "BIB-001/demo0007"] },
          { id: "s3", titre: "Les limites des essais", niveau: 2, texte: "", notes: ["BIB-001/demo0006", "BIB-002/demo0009"] },
          { id: "s4", titre: "Du laboratoire à la structure", niveau: 1, texte: "", notes: ["BIB-002/demo0008"] },
        ],
      }),
    },
  ];
}

/** A TSRST campaign: four formulations, three specimens each, synthetic but plausible curves. */
function demoTsrst(d: (n: number) => string): { path: string; content: string }[] {
  const slug = "tsrst-serie-b";
  const out = [
    {
      path: campaignPath(slug),
      content: patchCampaign(null, { titre: "TSRST — Série B", type: "tsrst", statut: "en cours", materiau: "BBSG 0/10", donnees: "essais:tsrst-b", notes: "", prevu: { debut: "", fin: "" } }),
    },
    { path: reglagesPath(slug), content: reglagesContent(["Masse sèche (g)", "Masse immergée (g)"]) },
  ];
  const formules: [string, number, number][] = [
    ["F1 — référence", -24, 0.16],
    ["F2 — 20 % agrégats d'enrobés", -21.5, 0.15],
    ["F3 — liant modifié SBS", -28, 0.13],
    ["F4 — 40 % agrégats d'enrobés", -18.5, 0.17],
  ];
  formules.forEach(([nom, tr, pente], k) => {
    const id = `f${k + 1}`;
    out.push({ path: formulationPath(slug, id), content: formulationContent({ nom, couleur: COULEURS_FORMULATIONS[k]!, notes: "" }) });
    for (let e = 1; e <= 3; e++) {
      const alea = Math.sin(k * 7 + e * 3);
      const rupture = tr + alea * 1.2;
      const transition = rupture + 22 + alea;
      const m: Mesures = { t: [], T: [], s: [], signe: 1, colonnes: { temps: "Temps (h)", temperature: "TEMP (°C)", contrainte: "Contrainte (MPa)" } };
      for (let i = 0; i <= 600; i++) {
        const h = i / 100;
        const T = 20 - 10 * h;
        if (T < rupture - 1.5) break;
        const coude = Math.log1p(Math.exp((transition - T) / 2)) * 2;
        const s = T < rupture ? 0.08 : 0.004 * (20 - T) + pente * coude;
        m.t.push(h);
        m.T.push(T);
        m.s.push(s);
      }
      const r = resultats(m);
      const masse = 2600 + k * 15 + alea * 8;
      out.push({
        path: essaiTsrstPath(slug, id, `E${e}`),
        content: essaiTsrstContent({
          date: d(-20 + k * 3 + e),
          pesees: {
            initiale: { date: d(-40), masses: { "Masse sèche (g)": Number((masse + 2.4).toFixed(1)), "Masse immergée (g)": Number(((masse + 2.4) * 0.585).toFixed(1)) } },
            veille: { date: veilleDe(d(-20 + k * 3 + e)), masses: { "Masse sèche (g)": Number(masse.toFixed(1)), "Masse immergée (g)": Number((masse * 0.585).toFixed(1)) } },
          },
          validite: k === 3 && e === 3 ? "ecarte" : "valide",
          notes: "",
          fichier: `E${e}.txt`,
          lignes: m.t.length * 60,
          resultats: r,
          courbe: reduire(m, r),
        }),
      });
    }
  });
  return out;
}
