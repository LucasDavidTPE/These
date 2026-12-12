/**
 * « Quoi de neuf » (as in the old app): what each version added, in one sentence, with where to
 * try it. After an update, Today shows what is new since the last version seen on this device.
 */
export interface News {
  version: string;
  title: string;
  detail: string;
  /** Hash route to try it. */
  href?: string;
}

/** Newest first. */
export const NEWS: readonly News[] = [
  {
    version: "0.86.1",
    title: "Python lit tes fichiers Excel",
    detail: "pd.read_excel marche maintenant dans le Carnet, pour les .xlsx comme pour les vieux .xls : la petite bibliothèque nécessaire (openpyxl) n'est chargée que pour les scripts qui lisent un Excel, puis marche hors connexion.",
    href: "#/python",
  },
  {
    version: "0.86.0",
    title: "L'aide de Python dans le Carnet",
    detail:
      "Onglet « Aide » sur la page Python : ce que fait chaque fonction de carnet, avec un exemple à insérer d'un clic, et « Bien démarrer ». Dans l'éditeur, le code est en couleurs ; Ctrl+Espace (ou un point) propose les noms, les paramètres s'affichent en tapant « ( », F1 ou le survol montre la documentation de numpy, pandas, matplotlib… Les erreurs de syntaxe sont signalées avant d'exécuter.",
    href: "#/python/aide",
  },
  {
    version: "0.85.0",
    title: "Les passages introuvables, retrouvés ou rangés au même endroit",
    detail:
      "Le Carnet retrouve maintenant tes passages même avec un mot changé, une faute d'OCR, un appel de note au milieu, deux colonnes mêlées ou une citation sur deux pages : chaque PDF est revérifié une fois à sa prochaine ouverture. Ceux qu'il ne trouve toujours pas sont tous dans Notes de lecture → « Introuvables dans le PDF », chacun avec sa raison (mots proches p. 12, page scannée, absent…). De là : « C'est ici » sur les mots proches, « Placer à la main » en sélectionnant le texte, ou « Laisser tel quel ». « Vérifier tous mes PDF » les passe tous en revue.",
    href: "#/notes?introuvables=1",
  },
  {
    version: "0.84.0",
    title: "Supprimer, et remettre",
    detail:
      "Manuscrits, campagnes, références, notes du jour, demandes, pistes… : « Supprimer… » en bas de leur page (et la corbeille au bout de chaque ligne dans la liste des manuscrits). Le Carnet te dit ce qui part et ce qui y renvoie encore ; « Annuler » juste après, ou « Remettre » depuis À régler → Supprimés récemment, même sans dépôt relié. Tes PDF et fichiers Word ne sont jamais touchés.",
    href: "#/manuscrits",
  },
  {
    version: "0.83.2",
    title: "Rendez-vous heure par heure, type des articles, notes des articles cités",
    detail:
      "La Semaine s'ouvre heure par heure : clique sur une heure libre (ou, sur PC, glisse la souris sur le créneau) pour noter un rendez-vous, avec son lieu et sa durée ; « Tâche » et « Concentration » sont dans la même fenêtre. Sur chaque fiche de Lectures, deux champs facultatifs : le type (article de revue, de conférence, chapitre, thèse…) et le classement (Q1, A*, B…), affichés en pastilles, avec des filtres et un ordre « Classement ». Et dans Notes, le filtre « Citées dans » ne garde que les articles cités dans ton manuscrit, dans l'ordre de citation : ouvre la première note au pupitre, puis J et K.",
    href: "#/semaine",
  },
  {
    version: "0.83.1",
    title: "Le logo ouvre et referme le menu",
    detail: "Un clic sur le logo « Carnet », en haut du menu de gauche, le réduit aux icônes ou le déploie (comme Ctrl+B) : plus besoin de chercher le bouton « Réduire » en bas.",
  },
  {
    version: "0.83.0",
    title: "D'où vient chaque figure du manuscrit",
    detail:
      "Dans l'onglet Figures du manuscrit, « Source… » rattache à chaque figure le fichier d'où elle vient : un script Python du Carnet (Ouvrir, Relancer), une figure du Carnet, un classeur Excel ou une présentation PowerPoint sur OneDrive (colle son lien : « Ouvrir dans Excel » ouvre le fichier d'origine sur ton PC), ou un fichier de ton PC. La source suit sa figure d'une version du Word à l'autre, même renumérotée. Les graphiques Excel collés dans Word apparaissent enfin, avec leurs données à télécharger ; le Carnet te propose la figure de campagne qui ressemble à une légende et te prévient quand une figure est plus ancienne que son script. Ton fichier Word n'est jamais modifié.",
    href: "#/manuscrits",
  },
  {
    version: "0.82.0",
    title: "Les PDF scannés deviennent lisibles",
    detail:
      "Un vieil article scanné ? Le lecteur te le dit et propose « Reconnaître le texte (OCR) » : tout se fait sur ton appareil, rien n'est envoyé. Ensuite tu peux y chercher (Ctrl+F), sélectionner, surligner et citer comme dans un PDF normal, et le retrouver avec la recherche. « Enregistrer le PDF avec son texte » te donne une copie aux mêmes pages, avec le texte, pour Edge, Zotero et le téléphone : tes surlignages restent à leur place. Et les scans en noir et blanc qui restaient blancs s'affichent enfin.",
    href: "#/lectures",
  },
  {
    version: "0.81.0",
    title: "Python dans le Carnet",
    detail:
      "Écris et exécute tes scripts Python directement dans le Carnet (numpy, pandas, matplotlib, scipy) : la sortie, les erreurs à leur ligne et les figures s'affichent à côté du code. Le même script marche dans VS Code. Les données sont lues dans les dossiers de ce PC (ou les fichiers choisis sur le téléphone), jamais envoyées. « Enregistrer la figure » la range dans la campagne avec son script ; depuis la figure, « Relancer » la refait. Environ 27 Mo au premier lancement, puis hors connexion.",
    href: "#/python",
  },
  {
    version: "0.80.0",
    title: "La bibliographie de tes manuscrits, et tous ses PDF d'un coup",
    detail:
      "Le Carnet lit les citations Zotero (et Mendeley) de ton fichier Word et les retrouve dans ta bibliothèque : sur la page du manuscrit, « Bibliographie » liste les références citées dans l'ordre du texte, celles qui manquent à Lectures (« Ajouter » d'un clic) et celles dont le PDF est sur l'appareil. Sur la fiche d'une référence, « Citée dans… » marque à la main un article cité sans Zotero ; dans Lectures, le filtre « Citées dans » montre toute la bibliographie d'un manuscrit. « Télécharger les PDF » fait une archive .zip rangée : 001 - Auteur Année - Titre.pdf…, la bibliographie en BibTeX et RIS, et MANQUANTS.txt pour les PDF à retrouver.",
    href: "#/manuscrits",
  },
  {
    version: "0.79.0",
    title: "Le PDF et les figures du manuscrit",
    detail:
      "Sur la page d'un manuscrit, « Le document » : le PDF exporté de Word (à côté du fichier, même nom ou le plus récent), avec recherche, zoom et « Ouvrir à part », et un avertissement s'il est plus ancien que le Word. Onglet Figures : chaque image du Word avec sa légende et sa résolution à la taille imprimée (moins de 300 dpi signalé), à télécharger une à une ou toutes en .zip avec un fichier des légendes, comme le demandent les journaux. Sur le téléphone, choisis le PDF ou le Word une fois : il reste sur l'appareil.",
    href: "#/manuscrits",
  },
  {
    version: "0.78.0",
    title: "Confronter les articles, et garder la comparaison",
    detail:
      "Lectures → Confronter : choisis une étiquette (#protocole) ou une hypothèse, chaque article a sa colonne avec ses passages dans leurs pages. « Garder » la nomme et la retrouve sur tous tes appareils, avec ce que tu en retiens ; cite-la avec [[CMP-001]] ou verse-la à une hypothèse. Sur le pupitre, « Garder » fait de même avec les pages côte à côte.",
    href: "#/confronter",
  },
  {
    version: "0.77.0",
    title: "Le pupitre pendant que tu écris",
    detail:
      "Le pupitre s'ouvre aussi depuis le plan de rédaction, l'état de l'art (un paragraphe s'écrit sur place, ses sources à côté), la fiche d'une référence et la recherche. Tape [[ et un mot d'un passage surligné pour lier ce passage précis, et survole un passage cité (appui long sur le téléphone) pour voir sa page sans rien ouvrir.",
    href: "#/etat-de-l-art",
  },
  {
    version: "0.76.0",
    title: "Le pupitre, pour travailler sur place",
    detail:
      "Sur la page montrée par le pupitre, E (ou « Modifier ») change la note, ses étiquettes et sa couleur, ou la verse à une hypothèse ; sélectionne une phrase pour la surligner sans aller au lecteur. Le menu de gauche se réduit pendant le pupitre (Ctrl+B partout). Et tes surlignages qui tombaient à côté du texte sont remis sur leurs mots à la première ouverture du PDF.",
    href: "#/notes",
  },
  {
    version: "0.75.0",
    title: "Le pupitre : tes notes dans leur page",
    detail:
      "Dans Notes de lecture, une note s'ouvre dans sa page du PDF à côté de la liste, passage surligné. J et K passent à la suivante, « Comparer » garde une page et ouvre la suivante à côté (jusqu'à trois), et le lecteur te ramène à la même liste. Sur une hypothèse, « Confronter » met côte à côte un article pour et un contre.",
    href: "#/notes",
  },
  {
    version: "0.74.0",
    title: "Tes questions et tes hypothèses",
    detail:
      "Le fil rouge de la thèse : tes questions de recherche, et pour chaque hypothèse les pièces pour et contre — un passage surligné, une figure d'essai, une référence, un jour du journal. Verse une note de lecture d'un clic depuis le lecteur, change l'état avec sa raison, et sors l'ensemble dans Word pour ton directeur.",
    href: "#/questions",
  },
  {
    version: "0.73.0",
    title: "Des liens entre tes notes",
    detail:
      "Tape [[ dans n'importe quelle note : le Carnet propose tes références, tes jours, tes notations, tes campagnes et tes pistes, Entrée crée le lien. Survole-le pour un aperçu, et chaque référence ou jour cité montre « Cité dans » : tous les endroits qui pointent vers lui.",
    href: "#/",
  },
  {
    version: "0.72.0",
    title: "Le lexique de ta thèse",
    detail:
      "Le Carnet lit les symboles de toutes tes formules : chaque notation dit où elle est écrite, « À définir » liste celles qui n'ont pas encore de nom. Survole ou touche une formule de tes notes pour relire ses notations, et sors la liste des notations du manuscrit dans Word, en vraies équations.",
    href: "#/lexique",
  },
  {
    version: "0.71.0",
    title: "Des formules dans tes notes",
    detail:
      "Écris $|E^*|$ ou $\\varphi$ dans une phrase, ou $$…$$ seul sur une ligne pour une formule centrée : le journal, l'état de l'art, les notes de lecture et le carnet de bord les dessinent, avec un aperçu pendant que tu tapes. Dans les exports Word, elles deviennent de vraies équations, modifiables.",
    href: "#/etat-de-l-art",
  },
  {
    version: "0.70.0",
    title: "Ta thèse en 2026",
    detail:
      "Ton année en cartes : jours de travail, plus longue série, ton jour favori, heures de concentration, articles lus et annotés, mots écrits, essais, jalons franchis. Fais défiler, les chiffres montent ; et garde-la sur une image à partager.",
    href: "#/annee",
  },
  {
    version: "0.69.0",
    title: "Planifier la semaine heure par heure",
    detail:
      "Semaine → « Heures » : la grille de la semaine avec tes rendez-vous et ceux d'Outlook. Glisse une tâche ou une session de concentration sur une heure (ou touche une heure libre sur le téléphone) pour lui réserver un moment ; tire le bord bas d'un bloc pour l'allonger. Un bloc de concentration se lance d'un clic au bon moment.",
    href: "#/semaine",
  },
  {
    version: "0.68.0",
    title: "Fermer la journée",
    detail:
      "Le soir, « Fermer la journée » (sur Aujourd'hui à partir de 16 h, ou l'icône lune) : ce que tu as fait, un sort pour chaque tâche restante (demain, plus tard dans la Boîte, abandon, ou fait finalement), un mot sur la journée, un regard sur demain et la première chose à faire. Le lendemain commence propre ; le vendredi, la suite va à lundi.",
    href: "#/soir",
  },
  {
    version: "0.67.0",
    title: "Un nouveau look : « Atelier »",
    detail:
      "Papier crème, menu vert forêt, accent terracotta et titres à empattements. Aujourd'hui s'ouvre sur un accueil avec ta journée en un coup d'œil (tâches, rendez-vous, concentration, prochaine échéance) ; chaque famille de pages a sa couleur dans le menu, dans « Plus » et sur le tableau de bord. Nouvelle icône de l'appli aussi.",
    href: "#/",
  },
  {
    version: "0.66.1",
    title: "Ne plus perdre le lien avec ton dépôt",
    detail:
      "Effacer les données du navigateur faisait oublier le jeton GitHub (tes données, elles, restent dans le dépôt). Le navigateur peut maintenant garder le jeton dans son gestionnaire de mots de passe, et « Reprendre mon carnet », dans les Réglages, relie tout d'un clic après un effacement.",
    href: "#/reglages",
  },
  {
    version: "0.66.0",
    title: "La concentration dans le journal, et une interface peaufinée",
    detail:
      "Chaque session de concentration terminée est notée dans la note du jour avec son sujet (une tâche du jour, d'un clic sur l'icône minuteur de la tâche) : elle suit sur tous tes appareils, et le temps apparaît par tâche, dans le Journal et dans le Bilan. Et partout : la Semaine montre les périodes en barres, le Journal tient en lignes compactes par mois avec un filtre, les Lectures ont leurs pastilles, le menu tient sur un portable.",
    href: "#/concentration",
  },
  {
    version: "0.65.0",
    title: "Une vraie barre de recherche dans les PDF",
    detail:
      "Dans le lecteur, Ctrl+F (ou la loupe) ouvre une barre sous les outils : les résultats arrivent pendant la frappe, chaque occurrence est surlignée dans les pages et la courante amenée à l'écran, avec « 3 / 27 ». Entrée pour la suivante, Maj+Entrée pour la précédente, « Liste » pour voir tous les passages avec leur contexte, Échap pour fermer. Accents et majuscules ne comptent pas.",
    href: "#/lectures",
  },
  {
    version: "0.64.0",
    title: "Un minuteur de concentration",
    detail:
      "Page « Concentration » : des sessions de travail façon Pomodoro, avec pause et grande pause toutes les N sessions. Durées réglables (ou 25/5, 50/10, 90/20 en un clic), enchaînement automatique au choix, son et notification à la fin de chaque phase. Le temps restant reste visible dans le menu et le titre de l'onglet ; barre d'espace pour démarrer ou mettre en pause.",
    href: "#/concentration",
  },
  {
    version: "0.62.0",
    title: "TSRST : pesées, couleurs et Excel",
    detail:
      "Chaque éprouvette a deux pesées datées : une première, puis à J-1 de l'essai — c'est celle-ci qui compte pour les graphes et la synthèse ; le tableau montre la variation. « Modifier » change pesées, date ou notes sans recoller les mesures. Chaque éprouvette a sa nuance de la couleur de sa formulation. « Télécharger en Excel » donne la synthèse, les éprouvettes et les courbes, pour la campagne ou une formulation.",
    href: "#/campagnes",
  },
  {
    version: "0.61.0",
    title: "Les résultats des essais TSRST",
    detail:
      "Dans une campagne de type TSRST : crée tes formulations, puis ajoute chaque éprouvette (date, masses, et le tableau de la machine collé depuis Excel). Température et contrainte de rupture, température de transition, pente et vitesse de refroidissement se calculent ; σ(T), σ(t), T(t) et les résultats selon les masses se tracent pour toutes les formulations, avec la synthèse moyenne ± écart-type.",
    href: "#/campagnes",
  },
  {
    version: "0.60.2",
    title: "Lire confortablement sur le portable",
    detail:
      "Dans le lecteur, sur un petit écran, le menu se réduit à ses icônes : le PDF gagne toute la place (« Réduire le menu », en bas, pour choisir toi-même). Le panneau des notes s'élargit ou se réduit en tirant son bord gauche. Cliquer sur une note ou sur son passage amène au surlignage, au milieu de l'écran, et le fait clignoter.",
    href: "#/lectures",
  },
  {
    version: "0.60.1",
    title: "Les raccourcis se taisent quand tu écris",
    detail:
      "Les raccourcis du Carnet (n, /, ?, chiffres, flèches…) ne se déclenchent plus pendant une saisie, ni pendant un accent en cours (^, ¨). Dans le lecteur, les flèches sur la couleur d'une note changent la couleur sans tourner la page. Échap dans un texte en cours le garde : un second Échap ferme la fenêtre.",
  },
  {
    version: "0.60.0",
    title: "Les manuscrits, lus dans ton fichier Word",
    detail:
      "Manuscrits : choisis le dossier de ta thèse (ou d'un article) une fois par PC. Le Carnet lit le plan dans les titres de Word, compte les mots, les « à rédiger » et les commentaires chapitre par chapitre, et relit tout seul le fichier quand tu reviens d'avoir écrit. Un objectif par chapitre, et ce que tu as écrit en 7 jours.",
    href: "#/manuscrits",
  },
  {
    version: "0.59.1",
    title: "Un message clair quand le navigateur ne peut pas ouvrir de dossier",
    detail: "Importer des PDF dit maintenant quel navigateur bloque (Firefox, Brave, Safari…) et quoi faire : ouvrir le Carnet dans Edge ou Chrome sur ce PC.",
    href: "#/import-pdf",
  },
  {
    version: "0.59.0",
    title: "Des passages lus par une IA",
    detail:
      "Notes → « Passages d'une IA » : copie les consignes, donne-les à une IA avec tes PDF, et importe sa réponse. Chaque passage devient un surlignage de la bonne couleur, retrouvé et placé dans le PDF, avec sa remarque et ses étiquettes.",
    href: "#/notes",
  },
  {
    version: "0.58.0",
    title: "Importer tous tes PDF",
    detail:
      "Lectures → « Importer des PDF » : choisis ton dossier OneDrive. Chaque PDF est relié à sa référence (nom, clé, DOI, titre), les autres deviennent des références remplies depuis le PDF, et Crossref complète sur un clic. Ensuite « Ouvrir le PDF » marche d'un clic.",
    href: "#/import-pdf",
  },
  {
    version: "0.57.2",
    title: "Des couleurs qu'on peut lire",
    detail: "Sur une note, la couleur choisie affiche son nom (« Méthode ») ; survoler une autre couleur, ou appuyer dessus sur iPad et téléphone, montre le sien avant de cliquer.",
    href: "#/notes",
  },
  {
    version: "0.57.1",
    title: "Les notes déjà dans le plan",
    detail: "Dans le lecteur et dans Notes, une note rangée dans le plan de rédaction porte le numéro de sa partie (« plan 1.2 ») : on voit ce qui est déjà utilisé.",
    href: "#/notes",
  },
  {
    version: "0.57.0",
    title: "Les lectures dans l'ordre voulu",
    detail: "Lectures : à côté du filtre, l'ordre de la liste — priorité (comme avant), annotées récemment, les plus annotées, année ou auteur. Le choix est gardé sur l'appareil.",
    href: "#/lectures?etagere=toutes",
  },
  {
    version: "0.56.1",
    title: "La référence dans ton plan",
    detail: "Sur la fiche d'une référence annotée, « Dans ton plan » dit sous quelles parties du plan de rédaction ses notes sont rangées.",
    href: "#/lectures",
  },
  {
    version: "0.56.0",
    title: "Garder une vue de tes notes",
    detail:
      "Dans Notes, après avoir choisi des filtres, un regroupement ou le tableau : « + Garder cette vue » et un nom. La vue (★) se retrouve d'un clic en haut de la page, sur tous tes appareils.",
    href: "#/notes",
  },
  {
    version: "0.55.0",
    title: "La carte de tes étiquettes",
    detail:
      "Notes → « Carte » : tes étiquettes en bulles, reliées quand elles vont sur les mêmes notes. Les thèmes qui vont ensemble se rapprochent, ceux lus à part restent au bord. Un clic montre les notes.",
    href: "#/notes?vue=carte",
  },
  {
    version: "0.54.0",
    title: "Que lire pour cette partie ?",
    detail: "Dans le plan de rédaction, la partie choisie propose les références pas encore lues qui parlent de la même chose (titre, apport, mots de tes notes).",
    href: "#/plan",
  },
  {
    version: "0.53.1",
    title: "Ranger une note pendant la lecture",
    detail: "Sur une note ouverte (lecteur, Notes, Trier), « → Plan… » la range dans une partie du plan de rédaction, sans quitter le PDF.",
    href: "#/plan",
  },
  {
    version: "0.53.0",
    title: "Le plan de rédaction",
    detail:
      "Lectures → Plan : le plan de ton chapitre, et tes notes rangées sous chaque partie dans l'ordre du texte (un clic, ou glisser sur PC). Colle un plan existant ou pars de tes étiquettes. « Word » en fait le squelette du brouillon, citations comprises.",
    href: "#/plan",
  },
  {
    version: "0.52.0",
    title: "Trier ses notes une à une",
    detail:
      "Notes → « Trier » : chaque note sans étiquette s'affiche en grand, avec les étiquettes qui lui vont sous les touches 1 à 9 ; Entrée passe à la suivante. Une pile de notes se range en quelques minutes, au clavier ou au doigt.",
    href: "#/notes?vue=trier",
  },
  {
    version: "0.51.1",
    title: "Citer un passage dans Word",
    detail: "« Copier » (sélection dans le lecteur, ou une note) donne « passage » (Bernard & Moreau, 2017, p. 4) : collé dans Word, le passage est en italique.",
    href: "#/notes",
  },
  {
    version: "0.51.0",
    title: "Le plan du PDF",
    detail: "Dans le lecteur, « Plan » : le sommaire du PDF quand il en a un, et toutes les pages en miniature avec les couleurs de tes notes. Un toucher y va.",
    href: "#/lectures",
  },
  {
    version: "0.50.1",
    title: "Lectures filtrées par étiquette",
    detail: "Le filtre des Lectures trouve aussi une référence par les étiquettes de ses notes (« calage ») et par ce qu'elle apporte.",
    href: "#/lectures",
  },
  {
    version: "0.50.0",
    title: "Chercher dans tous tes PDF",
    detail:
      "Dans la Recherche, « Chercher … dans le texte des PDF de cet appareil » : chaque PDF qui contient les mots, avec les passages ; un passage ouvre le PDF à la page, la recherche déjà faite. Le texte de chaque PDF est lu une fois puis gardé sur l'appareil.",
    href: "#/recherche",
  },
  {
    version: "0.49.0",
    title: "Le surligneur au doigt",
    detail:
      "Sur le téléphone ou la tablette, l'outil « Surligneur » du lecteur : glisse le doigt sur le texte, la sélection suit (mots entiers), puis choisis la couleur. Sans la sélection du téléphone, souvent capricieuse sur un PDF.",
    href: "#/lectures",
  },
  {
    version: "0.48.0",
    title: "Les références proches",
    detail:
      "Sur une référence annotée, « Proches par tes notes » : les articles qui partagent tes étiquettes (les plus rares comptent plus) ou les mêmes mots peu courants. De quoi retrouver qui parle de la même chose.",
    href: "#/lectures",
  },
  {
    version: "0.47.0",
    title: "Tes couleurs, tes mots",
    detail:
      "Réglages → Couleurs des notes de lecture : donne à chaque couleur le sens que tu utilises déjà (« Définition », « Protocole »…). Le lecteur, les notes, le tableau et les exports suivent.",
    href: "#/reglages",
  },
  {
    version: "0.46.0",
    title: "Étiquettes suggérées, notes à relire",
    detail:
      "Une note ouverte propose les étiquettes qui lui vont (mots du passage, notes voisines ou proches par le sens) : un clic suffit. Aujourd'hui, la carte « À lire » ressort une ancienne note à relire et reprend les lectures en cours à la bonne page.",
    href: "#/",
  },
  {
    version: "0.45.1",
    title: "Le lecteur au clavier",
    detail: "Dans le lecteur sur PC, « ? » montre tous les raccourcis. Ctrl+F cherche dans tout le PDF (même les pages pas encore affichées), + et − règlent la taille.",
  },
  {
    version: "0.45.0",
    title: "Sommaire du PDF, et reprendre la lecture",
    detail:
      "Dans le lecteur, « Sommaire » liste les parties du PDF (avec le nombre de tes notes dans chacune) et suit ta lecture. Sur la référence, « Reprendre p. 12 / 30 » rouvre le PDF là où tu t'es arrêté sur cet appareil.",
    href: "#/lectures",
  },
  {
    version: "0.44.0",
    title: "La grille de lecture",
    detail:
      "Notes → Tableau → « Extraits » : chaque case montre les passages et tes remarques (un clic ouvre le PDF à cet endroit). « Excel » enregistre la grille entière, une ligne par référence, pour la synthèse ou la réunion.",
    href: "#/notes?vue=tableau&cases=extraits",
  },
  {
    version: "0.43.1",
    title: "Lire le soir, et au clavier",
    detail: "Dans le lecteur, « Nuit » assombrit les pages du PDF (couleurs des surlignages gardées). J et K passent d'une note à la suivante ou à la précédente, dans l'ordre de lecture.",
    href: "#/notes",
  },
  {
    version: "0.43.0",
    title: "De la lecture à l'écriture",
    detail: "L'État de l'art liste les passages surlignés « À citer » pas encore repris, avec « → Paragraphe ». Le Bilan de la semaine compte les passages annotés et reprend tes remarques.",
    href: "#/etat-de-l-art",
  },
  {
    version: "0.42.1",
    title: "Figures en image, aller à une page",
    detail:
      "Dans le lecteur, une zone encadrée → « Copier l'image » : la figure, nette, à coller dans une présentation. Le numéro de page se tape pour y aller. Les longs PDF restent légers sur le téléphone.",
    href: "#/notes",
  },
  {
    version: "0.42.0",
    title: "Le tableau de la littérature",
    detail:
      "Notes → Tableau : une ligne par référence, une colonne par étiquette (ou couleur), le nombre de notes dans chaque case. On voit qui parle de quoi, et les trous ; une case ouvre ses notes.",
    href: "#/notes?vue=tableau",
  },
  {
    version: "0.41.0",
    title: "Tes anciens surlignages, et les étiquettes en lot",
    detail:
      "Un PDF déjà annoté dans Acrobat, Zotero ou Edge : le lecteur propose de reprendre ses surlignages et commentaires (couleur la plus proche). Dans Notes : étiqueter d'un coup toutes les notes affichées, renommer ou fusionner une étiquette. Les notes sont aussi dans la Recherche.",
    href: "#/notes",
  },
  {
    version: "0.40.0",
    title: "Lire et annoter les PDF",
    detail:
      "Sur une référence, « Lire et annoter » : sélectionne un passage, choisis sa couleur (à retenir, méthode, résultat, limite, à citer), écris ta remarque, étiquette-le. Toutes les notes se trient dans Lectures → Notes, partent vers la fiche de lecture, l'état de l'art ou Word. Le PDF reste sur l'appareil.",
    href: "#/notes",
  },
  {
    version: "0.39.0",
    title: "Les PDF sur kDrive, depuis le téléphone",
    detail: "Sur une référence, colle le lien kDrive de son PDF : « PDF (kDrive) » l'ouvre partout, téléphone compris. Le Carnet signale un lien de partage public.",
    href: "#/lectures",
  },
  { version: "0.38.0", title: "Recherche par genre", detail: "Sous la recherche : Journal, Référence, Planning, Figure… avec leur nombre ; un clic ne garde que ce genre.", href: "#/recherche" },
  {
    version: "0.37.0",
    title: "Tâches récurrentes",
    detail: "Réglages → Tâches récurrentes : ce qui revient certains jours (« sauvegarder les exports », le vendredi) s'ajoute tout seul à la note du jour.",
    href: "#/reglages",
  },
  {
    version: "0.36.0",
    title: "Figures : d'une à l'autre, et en SVG",
    detail: "Une figure ouverte : flèches ← → pour passer aux autres de la campagne, « Télécharger (SVG) » pour l'insérer dans Word ou une présentation.",
    href: "#/campagnes",
  },
  {
    version: "0.35.0",
    title: "Ce qu'apporte chaque référence",
    detail:
      "La fiche d'une référence montre ce qu'elle apporte, comment l'obtenir et ses « voir aussi » en liens (repris du classeur) ; l'apport est aussi sur la fiche imprimée et dans la recherche.",
    href: "#/lectures",
  },
  { version: "0.34.0", title: "Lectures par axe", detail: "Sous le filtre des Lectures, un axe de la thèse ne montre que ses références (avec leur nombre).", href: "#/lectures" },
  {
    version: "0.33.0",
    title: "L'objectif du mois",
    detail: "En haut des Lectures : l'objectif du mois du plan de lecture (ce qu'il faut savoir expliquer, ce qu'il faut demander), repris du classeur ; l'axe de la thèse sur chaque référence.",
    href: "#/lectures",
  },
  {
    version: "0.32.0",
    title: "Imprimer la semaine",
    detail: "Semaine → « Imprimer » : les sept jours sur une page A4 paysage, à afficher ou compléter à la main. Le bilan et le rapport s'impriment aussi, sans les menus.",
    href: "#/semaine",
  },
  {
    version: "0.31.0",
    title: "Le rythme de rédaction",
    detail: "Sous la courbe : combien de mots par jour ouvré pour atteindre l'objectif à la fin de la rédaction prévue au planning.",
    href: "#/tableau",
  },
  {
    version: "0.30.0",
    title: "Déplacer dans la semaine",
    detail: "Sur le PC, glisser un élément de la Semaine sur un autre jour ; partout, « −1 jour », « +1 jour », « +1 semaine » dans sa fiche.",
    href: "#/semaine",
  },
  {
    version: "0.29.0",
    title: "Copier une référence, écrire une demande",
    detail: "Sur une référence : « Copier la référence » (ligne complète) ou « BibTeX ». Sur une demande de document : « Écrire le mail », un brouillon prêt à adresser.",
    href: "#/demandes",
  },
  {
    version: "0.28.0",
    title: "D'une capture à une référence",
    detail: "Dans la Boîte, une capture avec un lien ou un DOI → « Référence » : la fiche se crée avec le titre, le lien et le DOI.",
    href: "#/boite",
  },
  {
    version: "0.27.0",
    title: "Partager vers le Carnet",
    detail:
      "Sur Android, « Partager » depuis le navigateur ou une autre appli → Carnet : la capture s'ouvre avec le titre et le lien. Appui long sur l'icône : Capturer, Aujourd'hui, Lectures, Semaine.",
  },
  {
    version: "0.26.1",
    title: "L'analyse croisée du classeur",
    detail: "Le texte d'analyse croisée de l'ancien classeur s'affiche dans l'État de l'art, une fois le classeur importé.",
    href: "#/etat-de-l-art",
  },
  {
    version: "0.26.0",
    title: "Le classeur Excel de bibliographie",
    detail: "Réglages → Reprendre les données : le classeur se lit directement (références, demandes, pistes, paramètres), sans écraser ce qui a changé depuis.",
    href: "#/reglages",
  },
  { version: "0.25.0", title: "Quoi de neuf", detail: "Après chaque mise à jour, ce qui a changé s'affiche ici, une fois ; tout l'historique est dans Réglages → Nouveautés.", href: "#/reglages" },
  { version: "0.24.0", title: "Comptes rendus de réunion", detail: "Dans les notes d'un rendez-vous, une action par ligne (« → … ») : un geste les ajoute aux tâches du jour.", href: "#/semaine" },
  { version: "0.23.0", title: "Rapport d'avancement", detail: "Pour le comité de suivi ou le directeur : la période tirée de tes notes, en Word, avec la frise en annexe.", href: "#/rapport" },
  { version: "0.22.1", title: "Rapide avec beaucoup de données", detail: "Journal par mois et recherche instantanée, même avec trois ans de notes." },
  {
    version: "0.22.0",
    title: "Les scripts Python tiennent le carnet",
    detail: "carnet.essai(…) et carnet.note(…) : la fiche d'un essai et le carnet de bord se remplissent depuis le script.",
    href: "#/campagnes",
  },
  { version: "0.21.0", title: "Courbe de rédaction", detail: "Les mots écrits au fil des analyses, face à l'objectif.", href: "#/tableau" },
  { version: "0.20.0", title: "Conflits réglés d'un geste", detail: "Une note changée sur deux appareils : comparer ligne à ligne, fusionner, ou garder l'autre version.", href: "#/a-regler" },
  { version: "0.19.0", title: "Versions précédentes et corbeille", detail: "« Versions » sur une note ou une référence ; les fichiers supprimés récemment se remettent (À régler)." },
  { version: "0.18.0", title: "Essais au labo", detail: "Ajouter un essai, « Démarré », « Terminé », valide ou écarté, depuis le téléphone.", href: "#/campagnes" },
  { version: "0.17.0", title: "Une année de travail", detail: "Un carré par jour sur le tableau de bord, plus foncé quand tu as fait plus.", href: "#/tableau" },
  { version: "0.16.0", title: "« Aller à… » (Ctrl+K)", detail: "Sur le PC, quelques lettres pour ouvrir une page, une référence, une campagne ou une date." },
  { version: "0.15.0", title: "Zotero", detail: "Ajouter des références depuis un export Zotero sans doublon, envoyer la bibliothèque vers Zotero (RIS) ou LaTeX (BibTeX).", href: "#/zotero" },
  { version: "0.14.1", title: "Hors connexion complet", detail: "Toutes les pages s'ouvrent sans réseau, même celles jamais visitées." },
  { version: "0.14.0", title: "État de l'art dans Word", detail: "Tes paragraphes par thème, citations et références, en .docx.", href: "#/etat-de-l-art" },
  {
    version: "0.13.0",
    title: "Fiches de lecture imprimées",
    detail: "Une page à agrafer sur l'article ; son code QR ouvre la référence sur le téléphone pour photographier tes notes.",
    href: "#/lectures",
  },
  { version: "0.12.0", title: "Frise de la thèse", detail: "Toute la thèse sur une frise, comme le Gantt de l'ancienne appli ; glisser pour déplacer.", href: "#/frise" },
  { version: "0.11.0", title: "Pistes", detail: "Les sujets que la bibliographie ne couvre pas encore.", href: "#/pistes" },
];

/** Compares « 0.14.2 » and « 0.9.0 » numerically. */
export function compareVersions(a: string, b: string): number {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** What is new after `seen` (nothing on a first use: the « Bien démarrer » card is there for that). */
export function newsSince(seen: string | null, current: string, news: readonly News[] = NEWS): News[] {
  if (!seen) return [];
  return news.filter((n) => compareVersions(n.version, seen) > 0 && compareVersions(n.version, current) <= 0);
}
