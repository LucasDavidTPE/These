# Carnet — cahier des charges

Version 0.1 — 28/11/2026. Décisions prises avec Lucas le 28/11/2026.

## 1. Objectif

L'appli Windows « Thèse » faisait beaucoup, mais seulement sur le PC où elle était installée. Le
Carnet garde le **strict minimum pour travailler au jour le jour** et marche **partout** : les deux
PC, le téléphone, la tablette, en ligne comme hors connexion. Il sert à répondre vite à trois
questions : *qu'est-ce que je fais aujourd'hui ? où j'en suis ? où est ce truc ?*

## 2. Décisions

| Sujet | Décision |
|---|---|
| Forme | Application web installable (PWA) : une adresse, « Installer » dans Edge sur le PC, « Sur l'écran d'accueil » sur le téléphone. Pas d'installeur, mises à jour automatiques. |
| Données légères | Dépôt GitHub **privé** (refusé s'il est public), fichiers texte, un par objet, historique de chaque modification. |
| Formats | Ceux de l'ancienne appli (journal `journal/AAAA-MM-JJ.md`, planning `planning/PH-0001.json`, bibliothèque `bibliotheque/references/BIB-001.json`…) : ses données se reprennent telles quelles, l'ancienne appli peut encore les lire. |
| Gros fichiers | PDF, Word, données brutes, images : dans un dossier synchronisé (kDrive avec l'offre étudiante Infomaniak, ou OneDrive), **jamais** dans le dépôt. Sur le PC, le Carnet y accède directement (accès au dossier donné une fois) — à partir de la phase C2. |
| Agenda | Outlook reste l'agenda. Niveau 1 (fait) : « Ajouter à Outlook » ouvre Outlook sur le web sur l'évènement déjà rempli (compte école ou personnel ; fichier .ics en secours). Niveau 2 (C5) : afficher le calendrier Outlook publié. Niveau 3 (synchro dans les deux sens) : seulement si l'école autorise l'accès d'une appli au calendrier. |
| Gardé | Journal, Planning (semaine, échéances), Bibliothèque, Manuscrits **avec la fusion Word**, Campagnes refaites autour des scripts Python (graphes SVG). |
| Retiré du Carnet | Figures / atelier COMSOL, Traitement 2S2P1D, ChaussSpec, Numériseur, Présentations, Gantt : outils ponctuels, ils restent dans l'ancienne appli. |
| Formules | TeX entre `$…$` (dans la ligne) ou `$$…$$` (seul sur une ou plusieurs lignes), choisi par Lucas le 10/12/2026. Dessinées par **KaTeX** (dépendance ajoutée pour cela : écrire un moteur de formules n'aurait pas de sens), chargé seulement quand un texte affiché contient une formule ; polices woff2 dans l'appli, donc hors connexion. Les fichiers gardent le TeX tel quel. |
| Réseau | `api.github.com`, une fois le dépôt relié par l'utilisateur ; `api.crossref.org` seulement sur un clic (« Compléter avec Crossref », accord du 05/12/2026). Politique CSP du site : aucune autre destination possible. |

## 3. Architecture

```
carnet/
├─ src/core/          TypeScript pur, testé sous Node
│  ├─ store/          fichiers, cache local, dépôt distant (GitHub), synchronisation
│  ├─ journal.ts      notes du jour et tâches
│  ├─ planning.ts     éléments du planning, échéances
│  ├─ inbox.ts        captures rapides
│  ├─ views.ts        ce que montrent les pages, calculé depuis les fichiers
│  ├─ search.ts       recherche globale
│  ├─ ics.ts          export vers Outlook
│  ├─ importer.ts     reprise de l'espace de l'ancienne appli
│  └─ markdown.ts     petit Markdown, sans HTML injecté
├─ src/platform/      navigateur : IndexedDB, réglages de l'appareil, PWA, téléchargement
├─ src/ui/            React : coquille, pages, composants
└─ public/            icônes, manifeste, service worker (cache hors ligne de l'appli)
```

### 3.1 Stockage et synchronisation (`src/core/store`)

- **Tout vit dans le cache local** (IndexedDB) : l'appli marche entièrement hors connexion ; le dépôt
  n'est qu'un point de rencontre entre appareils.
- Chaque fichier garde le SHA git de sa version distante à la dernière synchro (`base`) et un drapeau
  « modifié ici » (`dirty`).
- **Synchronisation = récupérer puis envoyer.** Récupérer coûte une requête quand rien n'a changé
  (la tête de la branche) ; sinon seuls les fichiers modifiés sont téléchargés (comparaison des SHA).
  Envoyer : toutes les modifications en attente en **un seul commit** (API Git Data), par paquets de
  300 fichiers au plus. Si un autre appareil a envoyé entre-temps, on récupère et on recommence.
- **Conflit** (même fichier modifié sur deux appareils) : la version de cet appareil est gardée,
  l'autre est rangée dans `.conflits/<date>/<chemin>` et signalée dans « À régler ». Rien n'est perdu.
  Une modification l'emporte sur une suppression.
- Déclencheurs : 2,5 s après une modification, au retour sur l'appli, au retour du réseau, toutes
  les 2 minutes.
- Un dépôt vide est initialisé (`.carnet.json`). Relier l'appareil à un autre dépôt renvoie tout.
- Réglages de l'appareil (dépôt, jeton, nom de l'appareil, thème) : `localStorage`, jamais envoyés.
  Un jeton *fine-grained* par appareil, limité au dépôt du carnet, permission « Contents » seule.
  Effacer les données du navigateur l'oublie : une fois relié, le Carnet le propose au gestionnaire
  de mots de passe du navigateur (`PasswordCredential`, navigateurs Chromium), et « Reprendre mon
  carnet » le reprend d'un clic. Le stockage est demandé persistant (`navigator.storage.persist`).

### 3.2 Formats

| Chemin | Contenu |
|---|---|
| `journal/2026-11-28.md` | `# samedi 28 novembre 2026`, `## À faire` (tâches `- [ ]`), `## Notes` |
| `planning/PH-0001.json` | élément : titre, catégorie, début, fin (vide = échéance), heures, avancement, notes, actif |
| `planning/categories.json` | catégories (sinon les catégories par défaut) |
| `planning/.supprimes/` | éléments du planning supprimés (jamais effacés ; voir aussi 3.3) |
| `boite/2026-11-28-143005.md` | une capture |
| `.conflits/<date>/<chemin>` | autre version d'un fichier modifié sur deux appareils |
| `bibliotheque/references/BIB-001.json` | une référence (format de l'ancienne appli ; le Carnet ne modifie que statut, date de lecture, priorité, mois, type, classement, commentaire, fiche) |
| `bibliotheque/demandes/DEM-001.json` | une demande de document (format de l'ancienne appli) |
| `bibliotheque/parametres.json` | plan de lecture (début, nombre de mois, barème) |
| `bibliotheque/photos/BIB-001/2026-11-28-143005.jpg` | une page annotée (JPEG ≤ 1600 px) |
| `bibliotheque/annotations/BIB-001.json` | les notes de lecture sur le PDF d'une référence (voir 4 bis) ; le PDF n'est jamais dans le dépôt |
| `bibliotheque/couleurs-notes.json` | les noms donnés aux cinq couleurs des notes de lecture (Réglages) |
| `bibliotheque/paragraphes/BIB-001-2026-11-28-143005.md` | un paragraphe d'état de l'art (en-tête `reference`, `theme`, `date`, puis le texte) |
| `campagnes/<slug>/campagne.json` | une campagne (format de l'ancienne appli ; le Carnet ne modifie que le statut) |
| `campagnes/<slug>/notes/2026-11-28_titre.md` | une note du carnet de bord (`# Titre` puis le texte) |
| `campagnes/<slug>/scripts/<nom>.py` | un script Python de la campagne |
| `scripts/<nom>.py` | un script Python sans campagne (page Python, 0.81.0) ; ses figures dans `figures/` |
| `campagnes/<slug>/figures/<nom>.svg` + `.json` | une figure et sa fiche (script, ligne, date, poste, données) |
| `manuscrits/<projet>/manuscrit.json` | le plan d'un document (format de l'ancienne appli) |
| `manuscrits/<projet>/etat.json` | résumé de la dernière analyse des fichiers Word (par partie) |
| `manuscrits/<projet>/bibliographie.json` | les œuvres citées dans le fichier Word (Zotero, Mendeley, EndNote), dans l'ordre de citation (0.80.0) |
| `manuscrits/<projet>/bibliographie-main.json` | références marquées à la main : `{ ajoutees, retirees }` (0.80.0) |
| `manuscrits/<projet>/figures-sources.json` | la source de chaque figure du fichier Word : `{ version, figures: [{ empreinte, legende, partie, media, numero, sources: [{ type, chemin \| lien, appli, nom, note, ajoute }], ecartees }] }` (0.83.0) |
| `manuscrits/<projet>/versions/<partie>/<date>_<note>.json` | fiche d'une version ; la copie `.docx` est dans le dossier « espace » du PC |
| `agenda/outlook.ics` | copie de l'agenda Outlook publié (écrite par la tâche `agenda`, lue seulement) |
| `.github/workflows/agenda.yml` | la tâche qui relève l'agenda (ajoutée à la main, voir Réglages) |
| `manuscrits/<projet>/retours/<id>/retour.json` | un retour reçu et ses remarques (format de l'ancienne appli) ; le fichier reçu est dans le dossier « espace » |
| `bilans/2026-S48.md` | un bilan de la semaine gardé (Markdown) |
| `lexique/LEX-001.json` | une notation du lexique ; `lexique/ignores.json` : les symboles et sigles mis de côté |
| `questions/QUE-001.json`, `questions/HYP-001.json` | une question de recherche ; une hypothèse, avec ses pièces pour et contre et l'historique de son état |
| `carnet.py` | l'outil Python, à la racine du dépôt |
| `.carnet.json` | marque du dépôt (l'outil Python s'en sert pour trouver la racine) |
| `.supprimes/journal.json` | `{ suppressions: [{ id, date, poste, genre, cle, titre, fichiers: [{ chemin, blob? , copie? }] }] }` : une ligne par suppression, la plus récente en tête, 60 au plus (fusion par union) |
| `.supprimes/<date>/<chemin>` | fichier supprimé hors historique (pas de dépôt relié, ou modification pas encore envoyée) |

### 3.3 Supprimer (0.84.0, demande de Lucas du 12/12/2026)

Tout objet se supprime depuis sa page ou sa fenêtre : « Supprimer… » discret en bas (style
danger, jamais à côté de l'action principale), puis une fenêtre de confirmation (`Dialog`, plus de
`window.confirm`) ; un manuscrit se supprime aussi depuis la liste des Manuscrits (corbeille au
bout de la ligne). Le calcul est dans `src/core/deletion.ts` (`deletionPlan`) :
- **Ce qui part** : les fichiers de l'objet (un dossier = tous ses fichiers). Manuscrit : tout
  `manuscrits/<projet>/` (plan, état, bibliographie, sources des figures, versions, retours).
  Campagne : tout `campagnes/<slug>/` (notes, essais, scripts, figures). Référence : sa fiche,
  ses notes de lecture (`annotations/`) et ses photos. Aussi : note du jour, demande, piste,
  bilan gardé, retour, version, note d'essai, essai, figure, comparaison, question, hypothèse,
  notation, capture, photo, paragraphe, éprouvette, copie d'un conflit.
- **Ce qui reste** : ce qui y renvoie ailleurs (paragraphes d'état de l'art, pièces d'hypothèses,
  comparaisons, bibliographies de manuscrits, sources de figures, pistes, demandes, liens `[[…]]`)
  est seulement listé (« ces liens resteront, mais mèneront à une référence supprimée »). Les
  pages qui suivent un tel lien affichent « supprimée » et « Remettre » au lieu de planter. Les
  gros fichiers jamais dans le dépôt (PDF gardé sur l'appareil, texte reconnu, Word) ne sont pas
  touchés ; pour une référence, une case « Oublier aussi le PDF gardé sur cet appareil ».
- **Comment** : un fichier déjà dans l'historique du dépôt (relié, envoyé, pas modifié depuis) est
  supprimé du dépôt (`ws.remove`), son SHA de blob noté au journal ; sinon (démonstration, pas de
  dépôt, modification pas encore envoyée) il est copié dans `.supprimes/<date>/<chemin>` avant
  d'être supprimé. Ainsi rien n'est perdu, avec ou sans dépôt, et le dépôt ne garde pas en double
  ce que git garde déjà. Une ligne de `.supprimes/journal.json` regroupe les fichiers d'une même
  suppression.
- **Remettre** : juste après, un message « … supprimé » avec « Annuler » (12 s) remet tout d'un
  coup, même hors connexion. Plus tard : À régler → Supprimés récemment, une ligne par suppression
  (« Manuscrit « Thèse » — 14 fichiers ») et « Remettre » (copie remise, ou blob relu dans
  l'historique, d'un autre appareil aussi). Un fichier recréé entre-temps n'est pas écrasé : la
  version remise prend le suffixe `-remis`. Les anciennes corbeilles (`planning/.supprimes/`,
  `…/scripts/.supprimes/`) gardent leur fonctionnement et sont listées au même endroit.

## 4. Pages (phase C1)

Apparence « Atelier » (0.67.0, choisie sur maquettes) : papier crème, menu vert forêt, accent
terracotta, titres en Fraunces et texte en Manrope (polices libres OFL, hébergées dans le site :
la CSP n'autorise aucune autre origine), une teinte par famille de pages (le temps, la lecture,
l'écriture, les essais, le suivi). Thème sombre « forêt de nuit » avec les mêmes repères.

- **Aujourd'hui** : tâches du jour (cocher, modifier, supprimer, ajouter), éléments du planning du
  jour, échéances des 30 prochains jours, notes (Markdown), captures à trier. La note du jour est
  créée à la première modification et reprend les tâches non faites de la dernière note ; la note
  précédente n'est pas modifiée. Navigation jour par jour.
- **Semaine** : sept jours ; périodes et échéances en haut de chaque jour, rendez-vous ensuite ;
  créer, modifier, supprimer ; « Ajouter à Outlook ».
- **Échéances** : échéances et fins de périodes des douze prochains mois ; tout le planning en liste.
- **Journal** : les jours notés, avec tâches ouvertes et début des notes.
- **Capturer** (bouton +, touche `n`) et **Boîte** : noter en quelques secondes (taper ou dicter),
  trier ensuite en tâche du jour ou en note du jour.
- **Recherche** (touche `/`) : journal, planning, captures ; sans accents ni majuscules.
- **Réglages** : relier le dépôt (guide pas à pas), nom de l'appareil, thème, installer l'appli,
  reprendre les données de l'ancienne appli, délier l'appareil.
- **À régler** : conflits (comparer, supprimer la copie), fichiers illisibles, supprimés récemment
  (voir 3.3).
- **Concentration** (08/12/2026, demande de Lucas) : minuteur façon Pomodoro, sessions de
  concentration, pauses et grande pause réglables (préréglages 25/5, 50/10, 90/20), enchaînement
  automatique au choix ; son et notification en fin de phase ; temps restant dans le menu, la barre
  du haut du téléphone et le titre de l'onglet. Le minuteur en cours est propre à l'appareil
  (localStorage) ; le temps est calculé depuis l'heure de fin, juste même après une mise en veille.
  Chaque session terminée est écrite dans la note du jour où elle a commencé, section
  `## Concentration`, une ligne `- 14:05 · 50 min · sujet` (10/12/2026) : synchronisée avec le
  journal, lisible par l'ancienne appli (Markdown libre). Sujet = une tâche du jour ou un texte libre ;
  bouton minuteur sur chaque tâche d'« Aujourd'hui » ; temps par tâche, par jour (Journal) et par
  semaine (Bilan, section « Temps de concentration »).
- **Semaine en heures** (10/12/2026, choisi par Lucas) : la Semaine a deux vues, « Agenda » et
  « Heures » (retenue par appareil). « Heures » : grille 8 h–19 h (élargie aux rendez-vous), 7 jours
  sur PC, un jour à la fois sur le téléphone ; rendez-vous du planning et d'Outlook côte à côte ;
  « À placer » liste les tâches ouvertes des notes de la semaine (d'aujourd'hui à dimanche) et une
  session de concentration. Glisser (PC) ou toucher une heure libre (partout) crée un **bloc** :
  un élément du planning à heures (format de l'ancienne appli) marqué
  `lien: { module: "bloc", id: "tache" | "concentration" }`, que la Frise ignore. Une tâche bloquée
  un autre jour (aujourd'hui ou plus tard) passe dans la note de ce jour. Les blocs et rendez-vous se
  déplacent par glisser et s'allongent par leur bord bas (pas de 15 min) ; un bloc de concentration
  du jour a un bouton « Démarrer » (Semaine et Aujourd'hui). Depuis le 12/12/2026 (demandé par
  Lucas), « Heures » est la vue par défaut, et une heure libre crée d'abord un **rendez-vous** (quoi,
  où, catégorie, durée) : un élément du planning à heures ordinaire, sans `lien`, que la Frise et
  l'ancienne appli montrent. Sur PC, glisser la souris sur une colonne choisit le créneau (pas de
  15 min) ; un clic ouvre à la demi-heure. « Tâche » et « Concentration » restent dans la même fenêtre.
- **Fermer la journée** (`#/soir`, 10/12/2026, choisi par Lucas) : rituel du soir en quatre temps,
  proposé sur Aujourd'hui à partir de 16 h. Ce qui a été fait (tâches cochées, concentration) ; un
  sort pour chaque tâche restante : le prochain jour ouvré (« Demain », ou « Lundi » le vendredi),
  « Plus tard » (une capture dans la Boîte), « Abandon » ou « Fait » ; un mot sur la journée (dans
  `## Notes`) ; un regard sur le prochain jour ouvré (planning, Outlook, échéances à 3 jours, tâches)
  et la première chose à faire. Les tâches déplacées quittent la note du jour ; la trace reste dans
  une section `## Fermeture` (`- Reporté : …`, `- Dans la boîte : …`, `- Abandonné : …`). La note du
  jour ouvré suivant est créée tout de suite, avec ses tâches récurrentes.
- **Ta thèse cette année** (`#/annee`, `#/annee/AAAA`, 10/12/2026, choisi par Lucas) : rétrospective
  de l'année en cartes qui se dévoilent au défilement (chiffres qui montent, sauf mouvement réduit) :
  jours actifs et barres par mois, plus longue série (les week-ends sans activité ne la cassent pas)
  et jour de la semaine favori, concentration (total, sessions, trois sujets), lectures (références
  lues dans l'année, passages annotés, lecture la plus annotée), écriture (mots gagnés par manuscrit,
  paragraphes d'état de l'art), laboratoire (notes de carnet de bord, figures), jalons franchis.
  Tout est lu dans les fichiers existants, rien n'est écrit. « Télécharger l'image » : une affiche
  1080 × 1350 (SVG dessiné par `src/core/yearReview.ts`, polices de l'appli intégrées, converti en
  PNG dans le navigateur). Lien depuis le Tableau de bord, Plus et Ctrl+K.
- **Formules** (0.71.0) : `$|E^*|$`, `$\varphi$` dans une phrase ; `$$…$$` seul sur sa ligne (ou
  `$$` puis la formule sur plusieurs lignes puis `$$`) pour une formule centrée. Un prix (« 5 $ »,
  « $5 ») reste du texte, `\$` écrit un dollar, le code entre accents graves n'est pas lu.
  Dessinées dans tout le Markdown affiché (notes du jour, paragraphes et analyses de l'état de l'art,
  Boîte, carnet de bord des campagnes) et dans les notes des passages (lecteur, Notes de lecture,
  état de l'art, plan de rédaction). Aperçu sous la zone de saisie dès qu'une formule y est
  (journal, paragraphe, note d'un passage, fiche de lecture, carnet de bord). Une erreur de TeX
  s'affiche en rouge avec sa raison, jamais un plantage. Copier une formule copie son TeX. Dans les
  exports Word (état de l'art, plan de rédaction, notes), elles deviennent de **vraies équations
  Word** (Office Math, `src/core/omml.ts`) : indices, fractions, racines, lettres grecques et
  symboles, sommes et intégrales, accents, `\left…\right`, `|x|`, `\text`, `\mathrm`, fonctions,
  `aligned`, `cases`, matrices ; une commande inconnue garde son nom en texte.
- **Lexique et notations** (0.72.0, `#/lexique`) : la liste des notations de la thèse, une
  notation par fichier `lexique/LEX-001.json` (`symbole` en TeX, `nom`, `definition` en Markdown
  avec formules, `unite`, `genre` facultatif, `references` (numéros BIB), `variantes`). Rangées
  comme une nomenclature : symboles latins, grecs, indices et exposants (ordre de l'alphabet puis
  des indices), sigles, termes. Le Carnet lit les symboles de **toutes les formules** des notes
  (`src/core/tex.ts` : `T_{ref}`, `T_\text{ref}` et `T_\mathrm{ref}` sont une seule notation ; `|E^*|`
  renvoie à `E^*`) et les sigles et termes du texte (`src/core/lexiconUsage.ts`) : chaque notation
  dit combien de fois et où elle est écrite, avec la phrase autour ; « À définir » liste les
  symboles écrits mais pas définis (les plus utilisés d'abord) et les sigles vus au moins deux fois.
  « Définir » ouvre la fiche pré-remplie, « Ignorer » les range dans `lexique/ignores.json`
  (réversible). Doublons signalés. Dans les notes, une formule montre ses notations au survol
  (bulle d'aide) et au clic (bulle avec nom, unité, début de la définition, lien vers le lexique ;
  les symboles inconnus y sont proposés à définir) ; un sigle ou un terme défini est souligné en
  pointillé. Export « Word » : la liste des notations du manuscrit, un tableau par groupe
  (Symbole | Signification | Unité), symboles et unités en équations Word ; et en Markdown.
  Notations dans la recherche, Ctrl+K, le menu (sous Manuscrits) et Plus.
- **Liens entre les notes** (0.73.0) : `[[cible]]` ou `[[cible|texte affiché]]` dans n'importe
  quelle note (journal, état de l'art, fiches, notes de lecture, carnet de bord, plan, Boîte,
  notes du planning). Cibles (`src/core/links.ts`) : une référence (`BIB-001` ou sa clé), un jour
  (`2026-12-08`), une notation (`LEX-003` ou son symbole TeX), une campagne (son dossier), une
  piste (`PIS-001`), une demande (`DEM-001`), un élément du planning. Le texte reste lisible tel
  quel dans le dépôt. Affichage : un lien coloré selon le genre, qui ouvre la cible (une piste ou
  une demande est mise en avant dans sa page, `?p=` / `?d=`) ; au survol sur PC, un aperçu (genre,
  titre, début du contenu, « cité n fois ») ; un lien vers rien est barré en rouge avec sa cible.
  Saisie : `[[` dans une zone de texte ouvre une liste de propositions sous le curseur (au-dessus
  s'il manque de place) : vide, aujourd'hui et hier puis les références et notations ; « hier »,
  « demain »… donnent le jour ; ↑ ↓, Entrée ou Tab, Échap ; Ctrl+Z annule l'insertion. Chaque
  référence, jour et campagne a une section « Cité dans » (les endroits qui la citent, avec la
  phrase autour ; pour une référence, les citations `[@…]` comptent aussi) ; une piste ou une
  demande affiche « Cité n fois » ; une notation compte ses liens avec ses usages. Exports Word :
  `[[BIB-001]]` devient la citation (Auteur, année) dans le brouillon, les autres liens leur texte.
- **Questions de recherche et hypothèses** (0.74.0) : le fil rouge de la thèse (`src/core/research.ts`).
  Une question par fichier `questions/QUE-001.json` (`titre`, `detail`, `statut` Ouverte / Répondue
  / Mise de côté, `reponse`, `ordre`) ; une hypothèse par fichier `questions/HYP-001.json`
  (`question`, `enonce`, `test` : comment la tester, `statut` À tester / En test / Étayée / Nuancée
  / Réfutée / Abandonnée, `ordre`, `pieces`, `historique`). Numérotation d'affichage Q1, H1.2
  (ordre des questions puis des hypothèses), jamais écrite dans les fichiers. Une **pièce** :
  `{id, cible, sens: pour | contre | neutre, note, date}` ; la cible est une note de lecture
  (`BIB-001/<id de la note>`, avec son passage et sa couleur), une figure de campagne (chemin du
  `.svg`, vignette), ou toute cible de lien `[[…]]` (référence, jour, campagne, notation, piste,
  demande) ; sans cible, une remarque libre (`titre`, `lien` facultatif). Une cible compte une
  seule fois par hypothèse. Page `#/questions` : bilan des états, questions avec leurs hypothèses
  (balance pour / contre), ↑ ↓ pour l'ordre, export Word (vraies équations) et Markdown pour le
  directeur ou le comité de suivi. Page `#/questions/HYP-001` : état (un changement demande
  « pourquoi ? » et va dans l'historique ; une suggestion quand la balance penche, « n pour, aucune
  contre : Étayée ? »), comment la tester, trois colonnes Pour / Contre / À voir (glisser une pièce
  d'une colonne à l'autre, note modifiable, retirer), « Mentionnée dans tes notes » : les
  endroits qui écrivent `[[HYP-001]]`, à classer d'un clic. Ailleurs : « → Hypothèse » sur chaque
  note de lecture (lecteur et Notes de lecture, avec « H1.1 + » quand elle est déjà au dossier),
  sur les figures, et une barre sur les références, campagnes et jours ; `[[HYP-001]]` et
  `[[QUE-001]]` sont des cibles de liens ; questions et hypothèses dans la recherche et Ctrl+K ;
  tuile du Tableau de bord ; section « Questions de recherche » du Bilan (états changés, pièces
  ajoutées). Une question ou une hypothèse supprimée se remet comme le reste (3.3).
- **Démonstration** : `?demo` dans l'adresse, base locale séparée, rien n'est envoyé.

## 4 bis. Bibliothèque (phase C2)

- **Lectures** : étagères « À lire » (classée par le score de l'ancien classeur : priorité, mois du
  plan, retard, TFE, vérification, PDF libre), « En cours », « Lues » (les plus récentes d'abord),
  « Toutes » ; filtre par auteur, titre, clé. État (en retard, ce mois-ci…) et temps estimé.
- **Type et classement** (12/12/2026, demandé par Lucas), facultatifs : le type (article de revue,
  de conférence, chapitre, livre, thèse, rapport, norme…) est le champ `typeRis` déjà écrit par les
  imports Zotero et Crossref (code RIS, repris par les exports) ; le classement est un texte libre
  `classement` (suggestions Q1–Q4, A*, A+, A, B, C, « Non classée »). Pastilles dans Lectures
  (« conf. », « Q1 »…), filtres par type et par groupe de classement (Q1 · A* · A+, Q2 · A…), ordre
  « Classement ».
- **Notes des articles cités** (12/12/2026, demandé par Lucas) : dans Notes de lecture, le filtre
  « Citées dans » (un manuscrit dont la bibliographie est connue) ne garde que les notes des articles
  qu'il cite ; regroupées par référence, dans l'ordre de première citation, et le pupitre les suit
  dans cet ordre (J, K). Dans la requête : `citees=<projet>` (aussi dans les vues enregistrées).
  Depuis Lectures filtrée « Citées dans », le lien « Leurs notes au pupitre ».
- **Fiche** : statut (« Lu » note la date du jour), priorité, mois du plan, type, classement ; doi.org, lien, Scholar ;
  « Ouvrir le PDF » sur le PC (le fichier est cherché dans `bibliotheque/pdf/`, `pdf/` puis à la
  racine du dossier choisi dans Réglages → Fichiers sur ce PC) ; paragraphes pour l'état de l'art ;
  photos des pages annotées ; commentaire et fiche de lecture enregistrés en quittant le champ.
- **Importer des PDF** (`#/import-pdf`, 0.58.0, PC avec Edge ou Chrome) : un dossier choisi est
  parcouru (sous-dossiers compris). Chaque PDF est relié à une référence, dans cet ordre : le
  fichier que la référence nomme déjà, le même nom de fichier ailleurs (chemin mis à jour), son
  numéro ou sa clé dans le nom (`BIB-020_…`, `Olard2003…`), le même DOI, un titre semblable
  (mots communs ≥ 0,85). Une référence n'a qu'un PDF : les autres copies sont des doublons. Les
  autres PDF deviennent de nouvelles références remplies avec ce que dit le PDF (propriétés et
  XMP quand ils sont plausibles, sinon la plus grande ligne de la première page et les noms qui
  suivent, l'année du ©, le DOI du texte, à défaut le nom du fichier) ; ce qui est deviné est
  encadré en pointillé. « Compléter avec Crossref » (sur clic) envoie le DOI, ou le titre, le
  premier auteur et l'année. `fichierPdf` garde la forme de l'ancienne appli (nom dans
  `bibliotheque/pdf/`, ou chemin dans « espace ») ; un dossier hors « espace » devient la racine
  « pdf » (`pdf:Articles/x.pdf`), à choisir une fois par PC (Réglages → Fichiers sur ce PC).
- **Passages d'une IA** (Notes, 0.59.0) : « Copier les consignes » donne à une IA le format
  `carnet-lecture/1` (`lectures[]` : `fichier`, `reference`, `passages[]` : `page`, `texte` exact,
  `couleur`, `note`, `etiquettes`), le sens des couleurs (avec les noms donnés dans Réglages), les
  étiquettes en usage et la liste des références avec leur PDF. Sa réponse (fichier ou texte collé,
  clés françaises ou anglaises, dans des balises ```json ou non) devient des notes de lecture
  d'identifiant stable (réimporter n'ajoute rien ; une note supprimée ne revient pas). Le placement
  sur la page vient du texte, avec la même recherche que les surlignages vérifiés (ci-dessous :
  mots changés, OCR, deux pages, « […] ») ; une remarque sans passage est épinglée dans la marge.
  Une citation introuvable reste dans la liste, sans surlignage, et va dans les « Introuvables
  dans le PDF ». Copie des consignes : `docs/CONSIGNES_IA_LECTURE.md` (vérifiée par un test).
- **État de l'art** : les paragraphes par thème ; « Copier le brouillon » donne le Markdown du thème,
  `[@BIB-020]` remplacé par « Olard & Di Benedetto (2003) », références listées à la fin.
- **Photos** : réduites sur l'appareil (1600 px, JPEG 0,8) ; un appareil ne télécharge une photo que
  lorsqu'il l'affiche, puis la garde (synchronisation légère).

- **Lire et annoter** (`#/lire/BIB-001`, ajouté en 0.40) : le PDF lu par pdf.js (chargé à la
  demande), choisi sur l'appareil ou pris dans le dossier « espace », puis gardé sur l'appareil
  (stockage du navigateur, jamais synchronisé). Notes : surlignage (passage sélectionné), zone
  (cadre), note épinglée ; cinq couleurs à sens fixe (jaune « À retenir », vert « Méthode », bleu
  « Résultat », rose « Limite, critique », violet « À citer ») ; remarque et étiquettes.
  Fichier `bibliotheque/annotations/BIB-001.json` :
  `{ reference, pdf: { empreinte, pages }, annotations: [{ id, type, page, couleur, texte, note,
  etiquettes, zones: [[x, y, l, h]…], cree, modifie }], supprimees: [id…] }` — positions en
  fractions de la page (0 à 1, origine en haut à gauche), `empreinte` de pdf.js pour prévenir si un
  autre PDF est ouvert, `supprimees` pour qu'une fusion ne ramène pas une note supprimée. Modifié
  sur deux appareils : fusionné à la synchronisation (union par id, la plus récente gagne).
  Les notes déjà dans un PDF (Acrobat, Zotero…) peuvent être reprises, une fois. Sommaire tiré des
  signets du PDF ; page atteinte, zoom et mode nuit retenus sur l'appareil seulement (localStorage).
  Recherche dans le texte de tous les PDF gardés sur l'appareil (texte extrait gardé à côté).
- **PDF scannés : reconnaître le texte** (0.82.0, `src/core/annotations/ocr.ts`,
  `src/platform/ocr.ts`, `ocrStore.ts`, `pdf-copy.ts`, `src/ui/components/reader/OcrNotice.tsx`) :
  une page a du texte si le calque du PDF compte au moins 40 lettres ou chiffres (une ligne
  « Downloaded from… » sur un scan ne compte pas). Au moins 30 % des pages sans texte : « Ce PDF
  est une image (un scan) » en haut du lecteur ; moins : « La page n n'a pas de texte (scannée ?) ».
  Langue proposée d'après le titre (français / anglais / les deux), retenue sur l'appareil.
  « Reconnaître le texte (OCR) » : Tesseract compilé en WebAssembly (tesseract.js 7, Apache-2.0,
  moteur LSTM seul, données `4.0.0_best_int` : moteur 2,9 Mo, `eng` 2,9 Mo, `fra` 0,7 Mo),
  servi par le site lui-même sous `ocr/<version>/` (copié de `node_modules` à la construction,
  jamais d'un CDN), téléchargé au premier clic seulement puis gardé par le service worker dans le
  cache `moteur-ocr` (conservé d'une version de l'appli à l'autre ; jamais préchargé pour tous).
  Page par page, dans un Web Worker : la page dessinée à environ 2000 px de large (1700 sur le
  téléphone, 7 Mpx au plus), « Reconnaissance du texte : page 3 / 12 », barre d'avancement,
  « Arrêter » (les pages lues restent). Les mots lus (boîtes en fractions de la page affichée)
  sont gardés **sur l'appareil seulement** (IndexedDB `carnet-ocr`, clé : l'empreinte pdf.js du
  PDF ; jamais dans le dépôt ; « l'oublier » ou « l'oublier ici » les effacent). Ils deviennent le
  contenu texte de la page comme pdf.js le donne (un morceau par mot et par espace, à la hauteur
  de sa ligne, placé en unités PDF par l'inverse de la matrice d'affichage : pages tournées et
  boîtes décalées comprises) : calque de sélection, surlignage et note, Ctrl+F, citations,
  vérification des surlignages, aperçus du pupitre, recherche dans le texte de tous les PDF. Une
  page qui a son propre texte garde le sien. « Enregistrer le PDF avec son texte » : une copie
  (`… (texte reconnu).pdf`) faite par pdf-lib (MIT, chargé pour cela seulement) — pages
  inchangées (images, tailles, contenu d'origine entouré de q … Q), le texte ajouté dans un flux à
  part, invisible (mode de rendu 3), chaque mot étiré à sa boîte (police Helvetica WinAnsi aux
  lettres toutes de même largeur) ; son /ID garde l'empreinte du scan : le Carnet la reconnaît
  comme le même PDF (ni avis de scan ni avertissement). Copie OCR faite ailleurs (Acrobat…) et
  même nombre de pages : « C'est le même article, avec son texte » sur l'avertissement retient
  la nouvelle empreinte. PDF protégé : message, pas de copie. Le lecteur dessine aussi les images
  des scans (JBIG2, CCITT, JPEG 2000, couleurs ICC : décodeurs de pdf.js servis sous `pdf-wasm/`,
  chargés à l'usage) ; avant 0.82.0, ces pages restaient blanches. La démonstration a un scan
  (`public/demo/Fournier1988.pdf`, deux pages CCITT G4 à 150 dpi, `scripts/demo-pdf-scan.py`).
  Noms des couleurs : `bibliotheque/couleurs-notes.json` (`{ "jaune": "Définition" }`, seuls les noms
  changés) ; la rubrique de la fiche reste liée à la couleur.
- **Notes de lecture** (`#/notes`) : toutes les notes ; filtres couleur, étiquette, axe, référence,
  texte ; regroupées ou en tableau références × étiquettes (nombres ou extraits, export CSV pour
  Excel) ; « Trier » : les notes sans étiquette une à une (touches 1–9 pour les étiquettes
  proposées, Entrée pour la suivante) ; « Carte » des étiquettes (reliées par les notes communes) ;
  vues enregistrées (`bibliotheque/vues-notes.json` : `{ vues: [{ nom, requete }] }`, la requête de
  `#/notes`) ;
  étiquettes en lot ; vers la fiche de lecture (couleur → rubrique), un paragraphe d'état
  de l'art, Markdown, Word.
- **Pupitre** (0.75.0) : voir une note dans sa page sans quitter la liste
  (`src/core/annotations/pupitre.ts`, `src/ui/components/pupitre/`). « Dans sa page » (ou un clic
  sur la note, sur un PC large ≥ 1100 px en vue liste) ouvre la page du PDF, le passage surligné
  et amené au tiers haut, la note et ses étiquettes au-dessus : à côté de la liste sur un PC large,
  par-dessus ailleurs (un onglet par page sur le téléphone). J / K (et ‹ ›) : note suivante ou
  précédente de la liste filtrée, marquée dans la liste qui défile avec elle. « Comparer » (C) garde
  la page : la suivante s'ouvre à côté, jusqu'à 3 pages ; 1–3 pour passer de l'une à l'autre. Zoom
  (100 à 200 %), « Toute la largeur » (la liste se replie). Un autre surlignage de la page cliqué
  prend la place. Lien vers le lecteur avec retour « ← Notes » (ou « ← Hypothèse ») : la liste
  revient avec ses filtres (gardés dans l'adresse), sa position et le pupitre. Échap ferme ; les
  pages restent pour la fois suivante (bouton « Pupitre »). Propre à l'appareil
  (`carnet.pupitre` dans le navigateur) ; depuis 0.77.0, un seul pupitre pour toute l'appli,
  rattaché à la page où il a été ouvert (il ne la suit pas sur une autre page).
  Page d'une hypothèse : un clic sur une pièce note de lecture l'ouvre dans sa page ;
  « Confronter » met côte à côte la première pièce « pour » (gardée) et une « contre » d'un autre
  article. Grille en extraits : un extrait ouvre le pupitre (Ctrl+clic : le lecteur). Sans PDF sur
  l'appareil : le passage cité et « Choisir le PDF… ». La démonstration a un second PDF
  (`public/demo/Martin2019.pdf`, `scripts/demo-pdf-martin.py`).
- **Pupitre : travailler sur place** (0.76.0) : sans aller au lecteur. « Modifier » (ou E) sur la
  page montrée : la note, ses étiquettes (suggérées, celles de la bibliothèque), sa couleur, « →
  Hypothèse » et le plan de rédaction ; enregistrée en quittant le champ ou par Ctrl+Entrée, Échap
  abandonne. Sélectionner du texte sur la page : une barre de couleurs (« Surligner », « + note »
  pour écrire tout de suite, « Copier » avec la citation) ; la note créée prend la place sur la
  page, la référence « À lire » passe « En cours » comme dans le lecteur.
- **Menu réduit avec le pupitre** (0.76.0) : à côté de la liste sur un PC, le pupitre réduit le
  menu de gauche à ses icônes ; il revient à la fermeture. Ctrl+B (et le bouton du menu, ou un clic sur le logo « Carnet ») le
  déploie ou le réduit partout ; le choix fait pendant le pupitre est gardé à part
  (`carnet.menu.pupitre`, à côté de `carnet.menu`).
- **Surlignages vérifiés sur le texte du PDF** (0.76.0, recherche refaite en 0.85.0,
  `src/core/annotations/anchors.ts` et `match.ts`) : une note surlignée garde ses rectangles
  (fractions de page) ; s'ils ont été mesurés sur un calque texte décalé (polices d'un autre
  appareil, calcul d'une ancienne version), ils tombent à côté du passage. À la première ouverture
  d'un PDF dans le lecteur ou le pupitre (une fois par empreinte et par version du calcul,
  `carnet.ancrage` dans le navigateur ; la version 2 fait tout revérifier une fois), le Carnet
  compare chaque citation au texte du PDF : lettres et chiffres seuls, sans accents ni ligatures
  (fi, fl, œ, æ, ß), et les confusions d'OCR i/l/1 et o/0 tenues pour égales. Les lettres sous les
  rectangles couvrent la citation (≥ 80 % en commun) : rien ne bouge. Sinon la citation est
  cherchée, à l'identique puis **à peu près** : des morceaux de 8 lettres de la citation
  repérés dans le texte proposent des fenêtres, chacune notée par les lettres en commun (plus
  longue sous-suite commune) rapportées à la plus longue de la citation et de la fenêtre ;
  acceptée à 85 % (95 % pour la page dite et ses voisines, avant de chercher partout ; à égalité
  à 2 points près, la plus proche de la page dite, puis des anciens rectangles). Un mot changé par
  l'IA, des fautes d'OCR, un appel de note ou un numéro de figure au milieu passent ; une phrase
  ressemblante ailleurs, des mots courants dans un autre ordre, un passage absent ne passent pas
  (tests). Une citation à cheval sur deux pages est surlignée sur celle qui en a le plus (le
  message le dit) ; « … », « [...] », « (…) » et les crochets coupent la citation en morceaux
  cherchés dans l'ordre ; une page à deux colonnes dont le texte sort mêlé est relue colonne
  par colonne (ou ligne par ligne d'après la position). Quand l'IA a donné les numéros imprimés
  plutôt que ceux du PDF, le décalage le plus fréquent (au moins deux notes d'accord, la
  majorité) est appliqué à la page dite. Citation de 3 à 7 lettres : seulement si elle est une
  seule fois sur sa page. Les rectangles suivent les lignes (exposants dans leur ligne), mot
  entier aux bords d'une correspondance approchée. 300 pages et 285 notes : environ une seconde.
  Les notes déplacées sont écrites une seule fois (celles changées entre-temps sont gardées) ; un
  message dit combien, « Voir » montre la première, « Annuler » remet tout. Tout bien placé et le
  PDF changé (même article, autre fichier) : la nouvelle empreinte est retenue. « vérifier les
  surlignages » au bas du lecteur relance la vérification.
- **Passages introuvables dans le PDF** (0.85.0, `src/core/annotations/unfound.ts`,
  `src/platform/unfound.ts`) : chaque citation non retrouvée reçoit une raison, calculée par le
  cœur : « mots proches trouvés p. 12 (78 %) » (la meilleure fenêtre entre 60 et 85 %, avec ses
  mots et ses rectangles), « page au-delà de la fin du PDF (il a n pages) », « page sans texte
  (scan) », « citation trop courte pour être vérifiée », « absent du PDF ». Gardée **sur
  l'appareil** (`carnet.introuvables` : par référence, empreinte du PDF, version du calcul ; par
  note, une empreinte de la citation et des rectangles — une note changée depuis sort de la
  liste), jamais dans le dépôt, puisque le PDF est propre à l'appareil. Notes de lecture : filtre
  « Introuvables dans le PDF (n) » (aussi `#/notes?introuvables=1`), compte dans l'en-tête et dans
  le sous-menu Lectures, badge « introuvable » sur la carte, « Vérifier tous mes PDF » (les PDF
  gardés sur l'appareil, un par un sans figer la page, « Vérification : 12 / 40 PDF », « Arrêter »).
  Le lien du panneau des notes du lecteur et du pupitre mène à cette liste. Pour chaque passage :
  « Voir les mots proches » (lecteur à la page, mots en pointillés ; « C'est ici » y place le
  surlignage), « Placer à la main » (lecteur sur la page de la note ; la sélection donne « Placer
  ici »), « Chercher dans le PDF » (recherche du lecteur avec trois mots distinctifs),
  « Laisser tel quel » (sort de la liste, sur cet appareil : traduction, résumé…). Placer prend
  par défaut les mots du PDF comme citation (case « Prendre les mots du PDF comme citation » ;
  l'ancienne reste dans l'historique git) ; case décochée, la citation reste et la note est
  laissée telle quelle, pour ne pas revenir dans la liste. Au pupitre, « Voir les mots proches »
  montre les mots sur la page de la note, et « Suivant » parcourt la liste filtrée.
- **Le pupitre en écrivant** (0.77.0, `src/core/annotations/cited.ts`) : le pupitre s'ouvre là où
  l'on écrit, pas seulement dans Notes de lecture. Chaque page donne sa suite de notes (J / K) :
  le **plan de rédaction** (les notes placées, dans l'ordre du plan ; une note du plan → le
  pupitre, la note montrée entourée dans le plan ; avec le pupitre ouvert, le plan passe sur une
  colonne), l'**état de l'art** (les sources d'un paragraphe), la **fiche d'une référence** (ses
  notes), la **recherche** (les notes trouvées, la liste reste). Ctrl+clic : le lecteur, dont le
  bouton ← ramène à la page de départ. Le pupitre n'est à côté de la page que sur un écran large
  (≥ 1 100 px) ; plus étroit (et sur le téléphone), par-dessus.
- **Sources d'un paragraphe de l'état de l'art** : les notes qu'il cite, dans l'ordre du texte —
  une citation entre « » qui reprend les premiers mots d'une note de la référence du paragraphe
  ou d'une référence citée `[@BIB-…]` (lettres et chiffres seuls, au moins 12), un lien de
  passage —, puis les autres notes de ces références (page, puis haut de page). Sous le
  paragraphe : une pastille par source citée (« Martin et al. (2019), p. 7 »), « + n autres
  notes ». Cliquer le paragraphe l'ouvre **sur place** (plus de fenêtre) ; sur un écran large,
  ses sources s'ouvrent au pupitre à côté. Ctrl+Entrée enregistre, Échap abandonne (avec
  confirmation s'il a changé). « → Paragraphe » d'un passage à citer ouvre l'éditeur en haut,
  le passage au pupitre.
- **Liens vers un passage** `[[BIB-001/<id>]]` (0.77.0) : `[[` propose aussi les notes de lecture
  (« Passage », après les autres), Entrée écrit le lien ; il s'affiche « Auteurs (année), p. N »
  et l'ouvre au pupitre sur la page où il est écrit (Ctrl+clic : le lecteur). Compté dans « Cité
  dans » de la référence ; pas proposé comme pièce d'une hypothèse (la note l'est déjà). Le
  brouillon Word le rend comme une citation.
- **Aperçu d'un passage** (0.77.0) : survoler (PC, 350 ms) un lien de passage, une pastille de
  source, une note du plan ou de la recherche montre une carte : la référence, la page autour du
  passage (le PDF gardé sur l'appareil, ou celui de la démonstration), surligné comme au lecteur,
  la note. Le cadre prend les lignes entières de la colonne du passage (calque texte de la page),
  au plus 62 % de la largeur de la page pour rester lisible : les lignes coupées s'estompent sur
  le bord. Sur le téléphone, un appui long (450 ms) ; le toucher qui suit n'ouvre pas le lien ;
  toucher ailleurs ferme la carte. Sans PDF : la citation.
- **Confronter** (0.78.0, `#/confronter`, `src/core/annotations/comparisons.ts`) : les articles sur
  un même point, une colonne chacun. Un **thème** : une étiquette des notes de lecture
  (`?etiquette=protocole`, casse, accents et « # » ignorés) ou une hypothèse (`?hypothese=HYP-004`,
  les notes de lecture parmi ses pièces, avec leur côté pour / contre / à voir). Les articles par
  année (puis nom), les passages par page puis du haut ; chaque passage montre sa page autour de
  lui (comme l'aperçu, en plus large : la colonne entière jusqu'à 86 % de la page), sa note, ses
  étiquettes (une étiquette → son thème). Un clic : le pupitre (J / K parcourent les passages
  confrontés) ; Ctrl+clic : le lecteur. « Au pupitre » met le premier passage de chaque article
  côte à côte (trois au plus). Sur le téléphone, une colonne par écran, on glisse de l'une à
  l'autre. Entrées : Lectures → Confronter (étiquettes partagées par plusieurs articles d'abord,
  hypothèses avec des notes), « Confronter #… » quand une étiquette est choisie dans Notes de
  lecture, « Par article » sur une hypothèse, Ctrl+K.
- **Comparaisons gardées** (0.78.0) : « Garder » (sur un thème, ou sur le pupitre dès deux pages)
  donne un nom (proposé : le thème et les auteurs, « protocole : Bernard / Martin ») et écrit
  `comparaisons/CMP-001.json` : `titre`, `notes` (les clés `BIB-…/id`, dans l'ordre), `theme`
  (`etiquette` ou `hypothese`), `retenu` (« Ce que j'en retiens », Markdown), `creee`,
  `modifiee` ; les autres champs sont gardés. Retrouvée sur tous les appareils
  (`#/confronter?comparaison=CMP-001`) : renommer, retirer un passage (la note reste), « Ce que
  j'en retiens » (Ctrl+Entrée), les passages du thème étiquetés depuis (« Ajouter »), « →
  Hypothèse » (une pièce comme une autre), retirer (historique du dépôt). Liée avec `[[CMP-001]]`
  (proposée en tapant, aperçu : passages, articles, ce qu'on en retient) ; la fiche d'une
  référence dit « Comparée dans : … ».
- **Fenêtres** (0.78.0) : à l'ouverture, le curseur va dans le premier champ (avant : le bouton
  « Fermer » du titre, qu'Entrée pressait).
- **Bibliographie d'un manuscrit** (0.80.0, `src/core/citations.ts`, `src/core/manuscriptBiblio.ts`) :
  à chaque lecture du fichier Word, le Carnet relève ses citations — champs
  `ADDIN ZOTERO_ITEM CSL_CITATION {…}` (instruction recollée d'un bout à l'autre du champ, texte,
  notes de bas de page et de fin), Mendeley (`ADDIN CSL_CITATION`), EndNote (`ADDIN EN.CITE`, sauf
  les données gardées à part, comptées « illisibles ») ; un champ abîmé est compté, jamais bloquant.
  Les œuvres citées, dans l'ordre de leur première citation, vont dans
  `manuscrits/<projet>/bibliographie.json` (écrit seulement si elles ont changé) ; les marques à la
  main dans `manuscrits/<projet>/bibliographie-main.json` (`{ ajoutees, retirees }`). La
  correspondance avec la bibliothèque se fait à l'affichage (une référence ajoutée est retrouvée
  aussitôt, téléphone compris) : même DOI ; sinon même titre (lettres et chiffres) et année à un an
  près (titre court : même premier auteur et même année) ; sinon même clé ; sinon un titre qui
  commence l'autre (sous-titre omis), même premier auteur et même année. Page du manuscrit :
  section « Bibliographie » (références citées dans l'ordre, nombre de citations, « PDF ici »,
  « ajoutée à la main », « Pas dans ta bibliothèque » avec « Ajouter » / « Tout ajouter » : la
  référence est créée avec ce que dit la citation, statut « Lu »). Fiche d'une référence :
  « Citée dans : » et « Citée dans… » (cocher un manuscrit qui la cite sans Zotero ; décocher une
  citation du fichier Word la retire). Lectures : puces « Citées dans » (adresse
  `#/lectures?etagere=toutes&citees=<projet>`, ordre de citation), badge « citée » sur les lignes.
- **Archive des PDF** (0.80.0, `src/core/pdfArchive.ts`) : « Télécharger les PDF » (bibliographie
  d'un manuscrit, ou la liste de Lectures telle qu'elle est filtrée) dit d'abord ce qui est sur
  l'appareil (« 23 PDF sur 27 ; 4 manquants : … ») — copie gardée par le lecteur, dossier du PC
  (accès demandé au clic), PDF de la démonstration —, propose l'ordre de citation ou alphabétique,
  puis fait un .zip : `001 - Auteur Année - Titre court.pdf` (noms sûrs pour Windows, 120
  caractères au plus ; le numéro d'un PDF manquant reste libre), `bibliographie.bib`,
  `bibliographie.ris` (ligne `L1` vers le PDF de l'archive), `MANQUANTS.txt` (les PDF à retrouver
  avec leur DOI, et les citations absentes de la bibliothèque). Les PDF y sont rangés tels quels,
  un à un ; nom de l'archive sans accents (`PDF - These - 2026-12-12.zip`). Rien ne part sur
  Internet.

- **Plan de rédaction** (`#/plan`) : le plan d'un chapitre (parties sur 3 niveaux, numérotées),
  les notes rangées sous chaque partie dans l'ordre du texte (clic depuis le panneau, glisser sur
  PC, feuille au téléphone), une note pouvant aller dans plusieurs parties. Créé en collant un plan
  (« 1.2 », « ## » ou retraits) ou à partir des étiquettes. Fichier `bibliotheque/plan-de-redaction.json`
  (`{ titre, sections: [{ id, titre, niveau, texte, notes: ["BIB-003/<id de la note>"] }] }`) ;
  une note effacée est sautée. Export Word (titres numérotés, passages en italique avec leur
  citation, remarques, références) et Markdown.

## 4 ter. Campagnes et scripts Python (phase C4)

Les scripts tournent sur le PC, dans le dépôt de données cloné (VS Code ou autre) ; le Carnet ne
lance rien lui-même. Le lien entre les deux est l'outil `carnet.py` :

- `carnet.donnees("essais:tsrst/E3/E3.csv")` : chemin du fichier sur ce PC, d'après les racines
  déclarées une fois par PC (`python carnet.py racine essais "E:\"`, fichier
  `~/.carnet/racines.json`, jamais dans le dépôt). Message clair si la racine est inconnue ou si la
  clé n'est pas branchée.
- `carnet.figure(fig, "nom", titre=…)` : SVG dans `campagnes/<slug>/figures/` (la campagne est celle
  du script), métadonnées dans le SVG et fiche `.json` à côté ; avertit si le SVG dépasse 2 Mo.
- `carnet.envoyer()` : `git add` des figures et du script, commit, `pull --rebase`, `push`.

Dans le Carnet : galerie par campagne (figures blanches dans les deux thèmes, comme sur papier),
fiche de la figure, lien `vscode://file/<dossier du dépôt>/<script>:<ligne>`, commande pour
relancer. « Nouveau script » écrit un modèle ; « Installer carnet.py » met l'outil à jour.

**Python dans le Carnet (0.81.0, accord de Lucas du 11/12/2026).** Page « Python » (menu,
Ctrl+K « python », téléphone : Plus → Python) : les scripts du dépôt (`campagnes/<slug>/scripts/`
et, hors campagne, `scripts/<nom>.py` ; supprimer = `…/.supprimes/`, renommer garde le lien des
figures), un éditeur (numéros de ligne, Tab = 4 espaces, retrait gardé après « : », Ctrl+Entrée
exécute, enregistré tout seul après 1 s), la sortie (print, erreurs en rouge), l'erreur à sa ligne
(« Ligne 12 — NameError : … », la ligne marquée, la pile cliquable, une aide pour les erreurs
courantes), les figures.

- **Moteur** : Pyodide (`pyodide` 314.0.8, Python 3.14) dans un worker, servi **par le site
  lui-même** (`public/pyodide/<version>/`, la CSP n'autorise aucun CDN) : le cœur vient du paquet
  npm, numpy, pandas, matplotlib, scipy et leurs dépendances de l'archive de la version sur GitHub,
  vérifiés par leur sha256, plus openpyxl et et-xmlfile (roues PyPI épinglées, pour
  `pd.read_excel`, chargées seulement si le script lit un Excel) (`scripts/pyodide-assets.mjs`, lancé par `npm run build`, archive gardée
  dans `.cache/pyodide/` et par le cache de la CI ; ni l'un ni l'autre dans git). ≈ 45 Mo en tout,
  le plus gros fichier 14 Mo (scipy). Seul ce que le script importe est téléchargé (≈ 27 Mo pour
  numpy + matplotlib), au premier « Exécuter », avec la progression ; ensuite dans le cache
  `carnet-pyodide-<version>` (jamais téléchargé à l'installation, gardé d'une mise à jour du
  Carnet à l'autre) : hors connexion. Le worker ne peut rien demander d'autre que le site.
  Plus lent que Python sur le PC (quelques secondes au démarrage), bien pour les figures.
- **Arrêter** : GitHub Pages n'envoie pas les en-têtes qu'il faudrait (COOP/COEP) pour interrompre
  Python proprement : « Arrêter » termine le worker, le lancement suivant redémarre Python
  (quelques secondes, rien à retélécharger, les données copiées sont à recopier). Garde-fou : arrêt
  au bout de 10 minutes.
- **Le même script que dans VS Code** : le dépôt est copié dans `/depot` (les scripts, `carnet.py`,
  `.carnet.json`) ; le script tourne comme `python campagnes/…/s.py` (`__file__`, dossier courant,
  modules voisins relus à chaque lancement), avec le vrai `carnet.py` et trois différences
  (`python/carnet_lanceur.py`, testé par `npm run test:python`) : `carnet.donnees("racine:chemin")`
  donne `/donnees/<racine>/<chemin>` ; `carnet.envoyer()` n'a rien à faire ; `plt.show()` montre
  les figures dans la page (moteur AGG, SVG). Ce que `carnet.figure`, `carnet.note`,
  `carnet.essai` écrivent va dans le dépôt comme après `carnet.envoyer()` ; les autres fichiers
  écrits se téléchargent, ils ne vont pas dans le dépôt.
- **Données** : rien n'est monté en entier (`mountNativeFS` de Pyodide lirait tout le dossier en
  mémoire : impossible pour une clé d'essais). Les fichiers nommés dans le script
  (`carnet.donnees("…")`, `"/donnees/…"`) sont copiés avant ; un fichier demandé en cours de route
  arrête le script, est copié et le script repart du début (jusqu'à 20 fois). PC (Edge, Chrome) :
  la racine est un dossier choisi une fois (Réglages → Dossiers sur ce PC, ou sur la page),
  lu seulement. Téléphone : on choisit les fichiers ; un fichier est pris pour la référence qui
  porte son nom. Au plus 150 Mo par fichier, 400 Mo en tout (« Arrêter » vide).
- **Figures liées à leur script** : « Enregistrer la figure » range le SVG dans la galerie de la
  campagne du script (`campagnes/<slug>/figures/`, sinon `figures/`), avec la fiche de
  `carnet.figure` (script, ligne du `plt.show()`, date, poste, données, empreinte) plus
  `lanceur: "Carnet"` et `capture` (son rang dans le lancement). Depuis une figure (campagne ou
  page Python) : « Ouvrir le script », « Relancer » (exécute et remplace la figure : celle de
  `carnet.figure`, ou celle de même rang ; l'ancienne reste dans « Versions », l'historique git).
  Démonstration : `campagnes/serie-a/scripts/courbe_maitresse.py` (courbe maîtresse de |E*|).
- **L'aide (0.86.0)** : un onglet « Aide » à droite du code (bouton « Aide », et page à part
  `#/python/aide`, Ctrl+K « aide python », lisible sur le téléphone) : les fonctions publiques de
  `carnet` — signature, explication, exemple (« Insérer » au curseur, « Copier »), « Dans le
  Carnet : … » —, « Bien démarrer » (en-tête des scripts, données, figures, enregistrer, VS Code,
  l'éditeur, les limites) et les liens vers la documentation officielle de Python, numpy,
  pandas, matplotlib et scipy (navigation, aucune requête). Tout est lu dans `carnet.py` (ses
  docstrings, en français, avec un « Exemple :: ») et dans `carnet_lanceur.py` (les docstrings
  « Dans le Carnet : … » de ce qu'il remplace), sans Python ; un test échoue si une fonction
  publique de `carnet.py` n'a pas son explication et son exemple (`src/core/pythonDocs.ts`).
- **L'éditeur comme un IDE** : le code est coloré (zone de saisie transparente sur une copie
  colorée aux mêmes mesures ; tokeniseur `src/core/pyTokens.ts`). Propositions (Ctrl+Espace,
  d'elles-mêmes après « . », « Proposer » sur le téléphone ; ↑ ↓ Entrée Tab Échap, souris,
  toucher), paramètres de l'appel en cours (le paramètre tapé en gras), documentation au survol
  et F1 (« ? Doc »). Pour `carnet` : sa documentation, sans Python. Pour le reste (numpy, pandas,
  matplotlib, scipy, bibliothèque standard, noms du script) : **jedi** (paquet de Pyodide, avec
  parso, ≈ 1,7 Mo, servis par le site), dans le worker de Python, seulement une fois Python
  chargé (ou sur Ctrl+Espace / F1 si Python est déjà sur l'appareil) ; les paquets importés ne
  sont chargés pour jedi que s'ils sont déjà sur l'appareil ; les variables du dernier lancement
  du script l'aident (`ax.`, `df.`). Une demande à la fois, la plus récente de chaque sorte ;
  au-delà de 1,5 s, les propositions simples (mots-clés, fonctions de Python, noms du script)
  sont montrées et celles de jedi arrivent ensuite ; rien pendant qu'un script tourne. Après
  chaque lancement, jedi se prépare en tâche de fond. Erreur de syntaxe vérifiée par Python
  (`compile`, rien n'est exécuté) une seconde après la dernière frappe : ligne marquée dans la
  marge, message sous le code (`python/carnet_aide.py`).

## 4 quater. Manuscrits (phase C3)

Les fichiers Word restent dans leurs dossiers synchronisés ; le Carnet ne les modifie jamais. Une
partie est désignée par sa source `racine:chemin` (format de l'ancienne appli) ; sur chaque PC, une
racine est un dossier choisi une fois (Réglages → Dossiers sur ce PC), lu et écrit par l'API d'accès
aux fichiers d'Edge et Chrome. Sur le téléphone : plan, statuts, objectifs, dernier état analysé,
versions ; analyse, versions et fusion se font sur le PC.

**Un seul fichier Word (05/12/2026).** Lucas écrit la thèse, et chaque article, dans un seul
`.docx`. Un tel manuscrit porte `fichier` (`manuscrit-<projet>:Nom.docx`) dans `manuscrit.json` :
son dossier est choisi une fois par PC (racine `manuscrit-<projet>`), le fichier y est retrouvé
par son nom. Le plan est lu dans les titres (Titre 1, 2, 3 ; le plus haut niveau employé fait les
chapitres), chaque section a ses mots, « à rédiger », commentaires, modifications suivies,
figures, tableaux, citations (`src/core/manuscriptFile.ts`). Le fichier est relu à l'ouverture de
la page et à chaque retour sur le Carnet, seulement s'il a changé (date et taille) ; le résultat va
dans `etat.json` → `document`, les mots de chaque chapitre dans `progression.json` →
`chapitres`. Objectifs par chapitre : `objectifs` (clé du titre sans numéro ni accents). Les
nouveaux documents se créent dans le Carnet (« Nouveau document… »). Les anciens manuscrits à
plusieurs parties gardent leur page (analyse, versions, fusion) et proposent « Passer à un seul
fichier ». Envois, versions lisibles et retours rattachés au document : voir la ROADMAP
(« Manuscrits, refonte »).

**Le PDF et les figures du manuscrit (0.79.0).** Sur la page d'un manuscrit à un seul fichier,
« Le document » a deux onglets (le dernier choisi est gardé sur l'appareil ; rien n'est lu avant le
premier clic) :

- **PDF** : le PDF exporté de Word, cherché dans le dossier du manuscrit — celui qui porte le nom du
  Word (`These.pdf` pour `These.docx`), sinon le plus récent du dossier. Affiché par pdf.js dans un
  cadre (pages dessinées près de la vue seulement), numéro de page, zoom, recherche dans le texte
  (Entrée, Maj+Entrée), « Ouvrir à part » (le lecteur du navigateur, pour imprimer). « PDF plus
  ancien que le Word : réexporte-le » quand il date d'avant le dernier enregistrement du Word
  (deux minutes de marge). Relu au retour sur le Carnet, seulement s'il a changé. Sans accès au
  dossier (téléphone, Firefox) : « Choisir le PDF… », gardé sur l'appareil (Cache Storage,
  `manuscrit-sur-cet-appareil`), « Remplacer… », « Oublier le PDF ».
- **Figures** (`src/core/manuscriptFigures.ts`) : chaque image du Word dans l'ordre du texte
  (`a:blip r:embed` des `w:drawing`, `v:imagedata` des anciennes images, via
  `word/_rels/document.xml.rels` ; la copie `mc:Fallback` et les images supprimées en suivi des
  modifications sont ignorées), avec sa légende : le paragraphe en style Légende (ou hérité), ou
  qui commence par « Figure N » / « Fig. N », ou qui porte un champ `SEQ Figure` (son texte
  recollé d'un run à l'autre ; un champ pas encore mis à jour est numéroté à la suite), cherché
  sous l'image, ou au-dessus si le document met ses légendes au-dessus (majorité). Les légendes
  de tableaux ne sont pas prises ; les tableaux ne sont pas des figures. Plusieurs images sous
  une légende : sous-figures a, b (ou les lettres « (a) » écrites dessous). Une image utilisée
  deux fois : une seule figure, ses deux légendes. Taille dans le document (`wp:extent`, en cm),
  taille de l'image en pixels (PNG, JPEG, GIF, BMP, WebP ; recadrage Word compris) et résolution
  à cette taille : « 180 dpi à la taille imprimée (journaux : 300) » en dessous de 300. EMF, WMF,
  SVG (avec l'aperçu PNG que Word garde à côté) : « vectoriel ». Pas comptés (et dits) : les
  équations en image (objets Equation / MathType), les graphiques Word dont la partie manque, les
  images liées.
  Vignettes, « Télécharger » une à une, la figure en grand (← → pour passer), « Tout en .zip »
  (`Figure 01 - <début de la légende>.png`, noms permis par Windows, extension d'origine, images
  stockées telles quelles) avec `legendes.txt` (toutes les légendes, UTF-8, comme les journaux
  les demandent), « Légendes (.txt) » seul. Les images sans légende (logo de la page de titre…)
  sont mises de côté quand d'autres ont une légende (case pour les ajouter). Un fichier abîmé,
  protégé ou au format .doc : un message clair. Sans accès au dossier : « Choisir le fichier
  Word… », gardé sur l'appareil. Rien de tout cela ne va dans le dépôt. Démonstration :
  `public/demo/These_demonstration.docx` et `.pdf` (fictifs, `scripts/demo-manuscrit.py`).

**La source de chaque figure (0.83.0).** Sur chaque figure (vignette et vue en grand),
« Source… » rattache le fichier d'où elle vient, avec une note courte ; une figure peut en avoir
plusieurs (`src/core/figureSources.ts`, fichier `manuscrits/<projet>/figures-sources.json`, champs
inconnus gardés, réécrit seulement quand quelque chose change ; retirer une source = historique
git) :

- **Script Python du Carnet** (`campagnes/<slug>/scripts/*.py`, `scripts/*.py`) : « Ouvrir le
  script » (`#/python?script=…`), « Relancer » (`&executer=1` : la page Python l'exécute aussitôt ;
  « Enregistrer la figure » comme d'habitude).
- **Figure du Carnet** (SVG et fiche de `carnet.figure`) : « Voir la figure » (sa fiche, son
  « Relancer », son script vient avec).
- **Lien OneDrive / SharePoint** d'un Excel ou d'un PowerPoint (« Partager → Copier le lien ») :
  https seulement ; `1drv.ms`, `onedrive.live.com`, `*.sharepoint.com` reconnus, un autre site
  accepté avec un avertissement ; Excel, PowerPoint ou Word déduit du lien (`1drv.ms/x/`,
  `/:p:/`, `app=Excel`, nom du fichier), sinon demandé. « Ouvrir dans Excel » / « dans
  PowerPoint » : un lien `ms-excel:ofe|u|<lien>` / `ms-powerpoint:ofe|u|<lien>` (schémas d'URI
  d'Office) qui ouvre l'application de bureau sur le fichier d'origine ; « Ouvrir dans le
  navigateur » : le lien https dans un nouvel onglet (l'application sur le téléphone). Ce sont
  des navigations, jamais des requêtes : le Carnet ne lit rien chez OneDrive.
- **Fichier du PC** (Origin, Inkscape, un CSV…) : `racine:chemin` dans un dossier de Réglages →
  Dossiers sur ce PC (choisi par « Choisir le fichier… », ou écrit), « Copier le chemin »,
  « Télécharger une copie » si le dossier est ouvert sur ce PC. Un site ne peut pas ouvrir un
  fichier du disque dans son application : c'est dit.

Une figure est retrouvée d'une version du Word à l'autre, même renumérotée : par l'empreinte de
son image (FNV-1a), puis par sa légende sans numéro (normalisée, avec sa lettre de sous-figure),
puis par le nom de l'image dans le Word si les légendes ne se contredisent pas. Retrouvée sans son
image : « Image changée depuis » jusqu'à « C'est bien la même figure ». La légende, le nom et le
numéro gardés suivent la figure ; celles qui ne sont plus dans le Word gardent leurs sources
(« Oublier »).

Ce que le Carnet trouve seul : les **graphiques Excel collés dans Word** (`word/charts/chartN.xml`,
pas des images) sont des figures, dessinées par le Carnet d'après les valeurs que Word garde
(aperçu, pas une image à imprimer) ; « Graphique Excel — données incluses » et « Données » donne le
classeur gardé dans le Word (`word/embeddings/*.xlsx`, via les relations du graphique) ; un
graphique lié dit le chemin de son classeur. Une image qui montre un objet incorporé (OLE :
`.xlsx`, `.pptx`, `.bin`) : « Télécharger l'objet ». Une figure qu'aucun script du Carnet n'a
encore : la figure du Carnet dont le titre partage le plus de mots avec la légende (au moins deux,
et la moitié des mots du plus court) est proposée, « Rattacher » d'un clic, « Non » retenu
(`ecartees`). **« Plus ancienne que son script »** : le script (sa figure la plus récente, d'après
les fiches) ou la figure du Carnet date de plus de deux minutes après le dernier enregistrement du
Word — le dépôt ne garde pas d'autre date sûre d'un appareil à l'autre. Le bilan « 12 figures · 9
avec leur source · 3 sans », un filtre (toutes, avec, sans), un badge par sorte de source sur la
vignette ; `legendes.txt` (et le .zip) liste les sources sous chaque légende ; le .zip donne le
classeur d'un graphique. Le Carnet ne modifie jamais le Word : une figure relancée se remplace à
la main dans Word. Démonstration : figure 1 (suggestion), 3 (PowerPoint), 4 (graphique Excel et
son lien OneDrive), 5 (script `sigma_t.py`, plus ancienne que lui).

Le code de lecture et de fusion est celui de l'ancienne appli (`src/core/word/`, identifiants en
français conservés), testé avec le même manuscrit d'exemple ; il n'est chargé qu'à l'ouverture d'un
manuscrit.

## 4 quinquies. Agenda Outlook (phase C5)

Un navigateur ne peut pas lire directement le lien de publication d'Outlook ; une tâche GitHub du
dépôt de données le recopie dans `agenda/outlook.ics` (sans les lignes `DTSTAMP`, pour ne créer un
commit que si l'agenda a changé). Le jeton du Carnet n'a pas le droit d'écrire un workflow : le
fichier s'ajoute à la main, une fois. Les évènements sont affichés en lecture seule ; un horaire avec
fuseau (TZID) est lu comme heure locale, ce qui suppose l'agenda et l'appareil dans le même fuseau.

## 5. Reprise de l'ancienne appli

« Réglages → Reprendre les données » : choisir le dossier `Espace` (dans OneDrive). Sont copiés les
fichiers `.md`, `.json`, `.txt`, `.toml` de moins de 1 Mo des dossiers `journal`, `planning`,
`bibliotheque`, `manuscrits`, `campagnes`, `etudes`, `cartes` et `espace.json`, sauf les dossiers
cachés et `pdf`, `apercus`, `images`, `sorties`, `donnees`, `figures`. L'ancien dossier n'est pas
modifié. Relançable : les fichiers identiques sont ignorés, les fichiers différents ne sont
remplacés que sur demande.

## 6. Publication

Site statique construit par GitHub Actions (`.github/workflows/carnet.yml`) et publié sur la branche
`gh-pages` du dépôt public `LucasDavidTPE/These-versions` (le code reste dans le dépôt privé ; le
site ne contient aucune donnée). Adresse : `https://lucasdavidtpe.github.io/These-versions/`.
