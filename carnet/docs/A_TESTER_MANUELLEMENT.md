# À tester à la main

Ce que les tests automatiques ne peuvent pas vérifier : les vrais appareils, le vrai GitHub.

## Mise en route (une fois)
- [ ] Le site est en ligne : `https://lucasdavidtpe.github.io/These-versions/` s'ouvre
      (sinon : voir `README.md`, « Publier »).
- [ ] `…/These-versions/?demo` montre une semaine de démonstration.
- [ ] Créer le dépôt privé et un jeton (guide dans Réglages) ; « Relier » : « À jour » s'affiche.
- [ ] Un dépôt **public** est refusé avec une explication ; un jeton sans écriture aussi.
- [ ] Sur github.com, le dépôt contient `.carnet.json` après le premier envoi.

## Reprise de l'ancienne appli (PC)
- [ ] Réglages → « Choisir le dossier Espace… » → le dossier `Espace` dans OneDrive : le décompte
      (journal, planning, bibliothèque…) est plausible, les PDF et Word sont ignorés.
- [ ] « Importer » : les notes du journal, les éléments du planning apparaissent ; sur github.com,
      un ou quelques commits « Carnet : … ».
- [ ] Relancer l'import : « 0 nouveaux », tout est identique.
- [ ] L'ancienne appli ouvre encore le même espace sans erreur (le Carnet n'y a rien écrit).

## Installation
- [ ] PC (Edge) : menu ⋯ → Applications → Installer ; fenêtre à part, icône dans le menu Démarrer.
- [ ] Téléphone : « Sur l'écran d'accueil » (iPhone) / « Installer l'application » (Android) ;
      s'ouvre en plein écran, icône correcte.
- [ ] Relier aussi le téléphone (un jeton à lui).

## Synchronisation entre appareils
- [ ] Cocher une tâche sur le téléphone → sur le PC, revenir sur l'appli : elle est cochée
      (en quelques secondes, ou en cliquant sur l'état de synchro).
- [ ] Hors connexion (mode avion) : capturer une idée, cocher une tâche ; « Hors ligne · 2 en
      attente » ; au retour du réseau, tout part, le PC le voit.
- [ ] Conflit : mode avion sur les deux appareils, modifier les notes du même jour des deux côtés,
      réseau : « À régler » montre la copie, « Comparer » montre les deux versions, rien n'est perdu.
- [ ] L'appli s'ouvre hors connexion (après une première visite en ligne).

## Planning et Outlook
- [ ] Créer une période, un rendez-vous, une échéance ; les retrouver dans Semaine, Aujourd'hui,
      Échéances ; modifier ; supprimer (le fichier va dans `planning/.supprimes/`).
- [ ] « Ajouter à Outlook » sur le PC : Outlook sur le web s'ouvre sur l'évènement déjà rempli, à la
      bonne heure ; un clic sur Enregistrer suffit (compte école ou personnel : Réglages).
- [ ] Même chose sur le téléphone (navigateur ou appli Outlook) ; « .ics » reste possible pour un
      autre calendrier.

## Bibliothèque
- [ ] Après l'import : Lectures montre tes références, l'étagère « À lire » dans le même ordre que
      le tableau de bord de l'ancienne appli (score), les états (en retard, ce mois-ci) identiques.
- [ ] Passer une référence en « Lu » : la date du jour est notée ; sur github.com, le fichier
      `BIB-…json` n'a changé que sur `statut` et `dateLecture`.
- [ ] Sur le téléphone : « Ajouter des photos » ouvre l'appareil photo ; deux pages photographiées
      apparaissent en vignettes ; sur le PC, elles s'affichent après synchronisation (téléchargées
      à ce moment-là).
- [ ] Dicter un paragraphe pour l'état de l'art ; il apparaît dans État de l'art sous son thème ;
      « Copier le brouillon » puis coller dans Word : citations lisibles, références à la fin.
- [ ] PC : Réglages → Fichiers sur ce PC → choisir le dossier `Espace` ; « Ouvrir le PDF » d'une
      référence qui a un PDF l'ouvre dans un onglet. Au redémarrage d'Edge, l'accès est redemandé
      d'un clic.
- [ ] Une photo HEIC choisie sur le PC donne un message clair (pas de plantage).

## Manuscrits (PC)
- [ ] Réglages → Dossiers sur ce PC : choisir « espace » (le dossier Espace) et « onedrive » (le
      dossier OneDrive) si le plan en utilise.
- [ ] Manuscrits → la thèse → « Analyser les fichiers Word » : mots, « à rédiger », commentaires
      identiques à ceux de l'ancienne appli pour chaque partie.
- [ ] « Générer le document » : le .docx s'ouvre dans Word **sans message de réparation**, avec les
      mêmes titres, sections et en-têtes que celui de l'ancienne appli.
- [ ] « Enregistrer une version » d'un chapitre : la copie apparaît dans
      `Espace\manuscrits\<projet>\versions\<partie>\` ; « Ouvrir » la rouvre ; sur le téléphone,
      la version apparaît dans la liste.
- [ ] Modifier le chapitre dans Word, réanalyser : « modifié depuis la dernière version ».
- [ ] « Ajouter des parties… » avec un .docx du dossier OneDrive : la source est `onedrive:…`.
- [ ] « + Retour reçu » avec un vrai Word relu par ton directeur : mêmes remarques que dans Word
      (commentaires, modifications suivies), partie reconnue ; avec un PDF annoté (Acrobat,
      Edge) : notes et surlignages relevés.
- [ ] Sur le téléphone, passer une remarque en « Traitée » ; le PC la voit traitée.

## Campagnes et scripts Python (PC)
- [ ] Une campagne → « Installer carnet.py » ; cloner le dépôt de données dans VS Code ; indiquer
      son dossier dans Réglages → Scripts Python.
- [ ] `python carnet.py racine essais "E:\"` (clé USB des essais) ; `python carnet.py verifier`.
- [ ] « Nouveau script » dans la campagne ; dans VS Code, Synchroniser, compléter le script avec un
      vrai fichier d'essai, le lancer : la figure apparaît dans `figures/`, `carnet.envoyer()` la
      pousse ; dans le Carnet (PC puis téléphone), elle apparaît dans la campagne.
- [ ] Fiche de la figure → « Ouvrir le script dans VS Code » ouvre le script à la ligne de
      `carnet.figure`.
- [ ] Clé USB débranchée : le script s'arrête avec « la clé USB est-elle branchée ? ».
- [ ] Ajouter une note au carnet de bord depuis le téléphone (dictée) ; elle apparaît sur le PC.

## Agenda Outlook
- [ ] Réglages → Agenda Outlook : publier le calendrier, secret `OUTLOOK_ICS`, fichier
      `agenda.yml`, *Run workflow* : le job est vert et `agenda/outlook.ics` apparaît dans le dépôt.
- [ ] Après synchronisation, les réunions du jour apparaissent dans Aujourd'hui et la Semaine,
      aux bonnes heures (vérifier une réunion récurrente et une réunion déplacée).
- [ ] Relancer *Run workflow* sans changer l'agenda : pas de nouveau commit.

## Demandes de documents
- [ ] Lectures → Demandes : les demandes de l'ancienne appli, mêmes dates limites et relances que
      dans son onglet Demandes ; « Envoyée aujourd'hui » ; le rappel disparaît d'Aujourd'hui.

## Pistes
- [ ] Lectures → Pistes : les pistes non couvertes de l'ancienne appli (sujet, axe, constat,
      suite) ; statut modifiable ; « Trouvé : ajouter la référence » crée la référence et la relie.
- [ ] Recherche : une piste ou une demande se retrouve par un mot de son constat ou de son document.

## Sauvegarde et séances de lecture
- [ ] Réglages → Sauvegarde : le .zip s'ouvre dans l'Explorateur, mêmes dossiers que le dépôt.
- [ ] Fiche d'une référence → « Planifier une séance de lecture » : la séance apparaît dans la
      Semaine ; « Ajouter à Outlook » depuis la séance.

## Tableau de bord
- [ ] Avec tes vraies données : taux de lecture, retards et plan mois par mois identiques au
      tableau de bord de l'ancienne appli ; la « prochaine action » est la même.

## Bilan de la semaine
- [ ] Vendredi soir : Bilan de la semaine reprend bien ce qui a été fait (tâches, lectures, essais,
      rédaction) ; « Écrire un mail » ouvre ta messagerie avec le texte ; « Garder » crée
      `bilans/AAAA-Sxx.md` dans le dépôt.

## Divers
- [ ] Touche `n` (capturer) et `/` (rechercher) sur le PC.
- [ ] Dicter une capture avec le micro du clavier du téléphone.
- [ ] Thème sombre (réglage du système, puis Réglages → Thème).
- [ ] Après une mise à jour publiée, l'appli installée montre la nouvelle version (numéro en bas des
      Réglages) dès la réouverture en ligne.

## Frise de la thèse
- [ ] Frise (menu de gauche, ou Plus sur le téléphone) : les phases, tâches et jalons du planning de
      l'ancienne appli, groupés par catégorie, comme dans son Gantt ; ligne « aujourd'hui ».
- [ ] Échelle semaines / mois / trimestres / thèse ; au changement, « aujourd'hui » revient à gauche.
- [ ] PC : glisser une barre la déplace, son bord droit l'allonge ; un clic ouvre l'élément. Sur le
      téléphone, pas de glisser (le doigt fait défiler) : toucher ouvre l'élément.
- [ ] « Télécharger (SVG) » : le fichier s'ouvre dans un navigateur ou Inkscape, même rendu que
      l'export de l'ancienne appli.
- [ ] Jauge : part du planning écoulée, jours restants, prochain jalon.

## Fiches de lecture imprimées
- [ ] Une référence → « Imprimer la fiche » : aperçu sur papier, « Imprimer » donne une page A4
      (référence, code QR, Objectif / Méthode / Résultats / Limites / Pour la thèse avec des lignes
      pour écrire à la main ; ce qui est déjà rempli est rappelé en italique).
- [ ] Lectures, étagère « À lire » ou « En cours » → « Imprimer les fiches de lecture (n) » : une page
      par référence de la liste (filtrer la liste pour en imprimer moins).
- [ ] Scanner le code QR avec le téléphone : le Carnet s'ouvre sur la référence, à « Pages
      annotées » (encadré) ; « Ajouter des photos » ouvre l'appareil photo.
- [ ] Imprimer depuis le téléphone ou l'iPad (l'aperçu reste ouvert, « Fermer » pour revenir).

## État de l'art dans Word
- [ ] État de l'art → « Tout en Word » : un .docx avec un titre par thème (style Titre 1), les
      paragraphes (citations lisibles, **gras** et *italique* gardés), les références citées à la
      fin. S'ouvre dans Word ; coller dans le manuscrit reprend ses styles.
- [ ] « Word » sur un thème : ce thème seul.

## Hors connexion (0.14.1)
- [ ] Ouvrir le Carnet une fois connecté, puis en mode avion : toutes les pages s'ouvrent, même
      celles jamais visitées (Manuscrits, export Word…). Seul le lecteur de PDF (retours annotés)
      demande le réseau la première fois.
- [ ] Après une mise à jour du site, un onglet resté ouvert se recharge seul s'il lui manque un
      fichier de l'ancienne version.

## Zotero
- [ ] Lectures → Zotero → « Choisir le fichier exporté » avec un export de Zotero (BibTeX, RIS ou CSL
      JSON) : les références nouvelles sont listées (cochées), celles déjà présentes (même DOI, ou
      même titre et premier auteur) sont mises à part ; « Ajouter » les crée sur l'étagère « À lire ».
- [ ] « Pour Zotero (.ris) » : Zotero → Fichier → Importer… reprend toutes les références (mêmes
      champs que la macro ExporterRIS de l'ancien classeur). « BibTeX (.bib) » pour LaTeX.
- [ ] Doublons : une copie d'une référence (même clé, DOI ou titre) y apparaît.

## Aller à… (Ctrl+K, sur PC)
- [ ] Ctrl+K (⌘K sur Mac) n'importe où, ou « Aller à… » en haut du menu : taper quelques lettres
      (« frise », « olard », « tsrst », « réglages »), flèches, Entrée. Une date (« 12/03 ») mène au
      jour ou à sa semaine. Échap ferme.

## Une année de travail (tableau de bord)
- [ ] Tableau de bord → « Une année de travail » : un carré par jour, plus foncé quand plus de choses
      ont été faites (tâches cochées, notes, lectures finies, paragraphes, notes d'essai, figures,
      versions) ; survoler un carré dit quoi, cliquer ouvre le jour. Série de jours ouvrés d'affilée
      (les week-ends sans rien ne la cassent pas). Sur le téléphone, on voit d'abord les semaines récentes.

## Essais au labo (téléphone)
- [ ] Une campagne → Essais → « + Essai » : nom proposé (E5 après E4), éprouvette, validité, état,
      vides, fabrication, vieillissement, notes ; « Démarré maintenant » coché par défaut.
- [ ] « Démarré » / « Terminé » sur un essai : l'heure est notée au format des journaux de la machine.
- [ ] Toucher un essai : validité (à juger / valide / écarté + motif) ; les champs que le Carnet ne
      montre pas (droites de régression, voie de température, reste de la fiche) restent intacts
      dans l'ancienne appli.
- [ ] Bilan de la semaine : les essais lancés dans la semaine apparaissent sous « Essais ».

## Historique (dépôt relié)
- [ ] Une note du jour → « Versions » : les envois de cette note (date, appareil) ; en ouvrir une,
      « Remettre cette version » (la version actuelle reste dans l'historique). Pareil sur une
      référence (« Versions » à côté de « Imprimer la fiche »).
- [ ] À régler (ou Réglages → Sauvegarde → « fichiers supprimés récemment ») → « Chercher dans les 30
      derniers envois » : ce qui a été supprimé (capture, note, référence…) ; « Remettre ».

## Deux versions d'un même fichier (À régler)
- [ ] Modifier la même note du jour sur le PC et le téléphone sans réseau, puis reconnecter les deux :
      « À régler » montre la copie ; « Comparer » surligne les lignes différentes ; « Fusionner »
      réunit les tâches (cochées si cochées sur l'un) et les deux textes ; « Garder l'autre version »
      remplace la version gardée.

## Courbe de rédaction (tableau de bord)
- [ ] Analyser un manuscrit plusieurs jours de suite : Tableau de bord → Rédaction montre la courbe
      des mots écrits (un point par jour d'analyse) sous la ligne d'objectif ; survoler un point
      donne la date, les mots et le pourcentage de l'objectif.

## Scripts Python qui tiennent le carnet
- [ ] Campagne → « Mettre à jour carnet.py » (nouvelle version), synchroniser dans VS Code.
- [ ] Dans un script : `carnet.essai("E3", etat="…", validite="valide")` et
      `carnet.note("Dépouillement E3", "…")`, puis `carnet.envoyer()` : la fiche de l'essai et la
      note datée apparaissent dans la campagne (PC et téléphone). Un champ inconnu est refusé avec
      la liste des champs possibles.

## Avec beaucoup de données
- [ ] Ouvrir le site avec `?demo=grand` sur le téléphone (trois ans de données fictives) : pages
      fluides ; Journal par mois avec « Jours plus anciens » ; la recherche répond dès la première
      lettre.

## Rapport d'avancement (comité de suivi)
- [ ] Tableau de bord → « Rapport d'avancement » : la période commence au dernier comité de suivi du
      planning (sinon il y a un an) ; aperçu : où en est la thèse, lectures, essais (écartés et
      motifs), rédaction (mots, versions), congrès et réunions, six mois à venir.
- [ ] « Télécharger en Word » : titres et listes à puces dans Word ; compléter « Difficultés ».
      « Frise (SVG) » pour l'annexe.

## Compte rendu de réunion
- [ ] Un rendez-vous (Semaine ou Aujourd'hui) → « Notes / compte rendu » : écrire, une action par
      ligne (« → … », « - [ ] … », « TODO … », « Action : … ») ; « Ajouter N actions aux tâches
      d'aujourd'hui » : elles arrivent dans la note du jour avec « — réunion du … », une seule fois.

## Quoi de neuf
- [ ] Sur un appareil déjà utilisé : Aujourd'hui montre « Quoi de neuf dans le Carnet » (cinq
      nouveautés, « Voir les autres », un lien « Essayer » chacune) ; « Vu » le fait disparaître.
      Réglages → Nouveautés : tout l'historique.

## Classeur Excel de bibliographie
- [ ] Réglages → Reprendre les données de l'ancienne appli → « Choisir le classeur (.xlsx) » avec
      Biblio_These_…_MAITRE.xlsx : résumé (179 références, demandes, corrections, pistes…) ;
      « Importer » ; Lectures montre les références avec le plan de lecture du classeur.
- [ ] Le refaire plus tard : seuls les nouveaux fichiers sont ajoutés ; ceux qui ont changé depuis ne
      sont remplacés que si la case est cochée.

## Partager vers le Carnet (Android) et raccourcis de l'icône
- [ ] Appli installée sur Android : dans le navigateur, un article → « Partager » → Carnet : la
      capture s'ouvre avec le titre et le lien ; « Enregistrer » la range dans la Boîte.
- [ ] Appui long sur l'icône du Carnet : « Capturer » ouvre directement la capture ; « Aujourd'hui »,
      « Lectures », « Semaine ». (iPhone : pas de partage vers une appli web, raccourcis absents.)
- [ ] Boîte : une capture qui contient un lien ou un DOI → « → Référence » : nouvelle référence
      pré-remplie (titre, lien, DOI) ; la capture quitte la Boîte une fois la référence créée.

## Copier une référence, écrire une demande
- [ ] Une référence → « Copier la référence » : la ligne complète (auteurs, année, titre, revue,
      DOI) dans le presse-papiers ; « BibTeX » : l'entrée BibTeX (même clé que l'export).
- [ ] Demandes → « Écrire le mail » sur une demande à envoyer : la messagerie s'ouvre avec l'objet
      et un brouillon (document, qui le cite, pourquoi) à adresser et adapter.

## Déplacer dans la semaine
- [ ] PC : Semaine → glisser un rendez-vous ou une période sur un autre jour (le jour visé
      s'entoure) ; une période garde sa durée.
- [ ] Téléphone : toucher un élément → « −1 jour », « +1 jour », « +1 semaine », puis Enregistrer.
- [ ] Tableau de bord → Rédaction : sous la courbe, « N mots par jour ouvré » pour finir à la fin de la
      dernière période « Rédaction » du planning (rien si l'objectif est atteint ou sans période).

## Imprimer
- [ ] Semaine → « Imprimer » : une page A4 paysage, sept colonnes, sans menus ni boutons.
- [ ] Bilan de la semaine et Rapport d'avancement → « Imprimer » : le texte seul, noir sur blanc.

## Objectif du mois et axes
- [ ] Après l'import du classeur : Lectures montre « Objectif du mois N » (titre ; en dépliant : à la
      fin du mois, à demander). Une référence affiche son axe (« Axe 3 — … »).
- [ ] Lectures : sous le filtre, les axes de la thèse (avec le nombre de références) ; en choisir un
      ne garde que ses références, sur chaque étagère.
- [ ] Une référence importée du classeur : « Ce qu'elle apporte », « Voir aussi » (les citations
      reconnues sont des liens), « Pour l'obtenir » ; l'apport est aussi sur la fiche imprimée, et la
      recherche trouve une référence par un mot de son apport.

## Figures
- [ ] Une campagne → une figure : ← → (ou les flèches du bas) passent aux autres figures ;
      « Télécharger (SVG) » : le fichier s'insère dans Word (Insertion → Images) en restant net.

## Tâches récurrentes
- [ ] Réglages → Tâches récurrentes : ajouter « Sauvegarder les exports », vendredi seulement ; le
      vendredi suivant, la note du jour la contient (avec les tâches non faites de la veille, sans
      doublon). Une note déjà commencée n'est pas modifiée.

## Recherche par genre
- [ ] Recherche : sous le champ, les genres trouvés avec leur nombre (Journal, Référence,
      Planning…) ; en choisir un ne garde que ses résultats.

## PDF sur kDrive
- [ ] Dans kDrive (site web, connecté), ouvrir le PDF d'une référence et copier l'adresse de la page.
      Dans le Carnet, la référence → « PDF sur kDrive » → coller, sortir du champ.
- [ ] Sur le téléphone : « PDF (kDrive) » en haut de la fiche ouvre kDrive sur ce PDF (connexion
      kDrive demandée la première fois). Sur le PC, « Ouvrir le PDF » ouvre toujours le fichier local.
- [ ] Coller un lien de partage public (« Partager » dans kDrive) : le Carnet prévient en rouge.

## Lire et annoter les PDF

1. PC : Lectures → une référence → **Lire et annoter** → « Ouvrir … depuis le dossier » (ou
   « Choisir le PDF… »). Les pages s'affichent ; la deuxième fois, le PDF s'ouvre tout seul.
2. Sélectionner une phrase : la barre de couleurs apparaît sous la sélection. Cliquer une couleur
   (ou taper 1 à 5) : le passage est surligné et sa carte s'ouvre à droite ; écrire une remarque,
   des étiquettes (virgules), changer la couleur. « + note » (ou N) surligne et met le curseur dans
   la remarque. Ctrl+Z annule ; Suppr supprime la note choisie.
3. Outil **Zone** : encadrer une figure. Outil **Note** : cliquer pour épingler une remarque.
4. Loupe : chercher un mot dans le PDF, cliquer un résultat pour y aller. Zoom − / + ; le
   pourcentage remet à la largeur.
5. Téléphone / iPad : télécharger le PDF depuis kDrive, puis « Choisir le PDF… » ; sélectionner
   un passage : la barre de couleurs est en bas de l'écran. « Notes » ouvre le tiroir des notes.
6. Ouvrir un autre PDF que celui annoté (autre édition) : un avertissement le signale.
7. Lectures → **Notes** : filtrer par couleur, étiquette, axe ; regrouper par étiquette ; chercher
   un mot sans accent ; cliquer une note pour la modifier, « Voir dans le PDF », « → Paragraphe
   d'état de l'art » ; Copier (Markdown) et Word.
8. « Remplir la fiche de lecture » (Notes ou fiche de la référence) : ouvrir la fiche de lecture,
   chaque couleur est dans sa rubrique ; recommencer n'ajoute rien en double.
9. Annoter le même PDF sur deux appareils hors connexion, puis synchroniser les deux : toutes les
   notes sont là, rien dans « À régler ».
10. Un PDF déjà surligné dans Acrobat ou Zotero : l'ouvrir dans le lecteur → « Ce PDF contient
    N notes… » → « Les reprendre » : surlignages (avec leur texte), commentaires et cadres arrivent
    dans les notes. Rouvrir : plus de proposition. « Non merci » ne la montre plus sur cet appareil.
11. Notes → filtrer (ex. « module ») → « Étiqueter ces N notes… » → ajouter « module complexe ».
    Choisir une seule étiquette → « Renommer » ; donner le nom d'une étiquette existante → « Fusionner ».
12. Recherche : un mot d'un passage surligné → résultat « Note de lecture » → ouvre le PDF à la note.
13. Notes → **Tableau** : une ligne par référence, une colonne par étiquette ; « Couleurs » pour les
    colonnes par couleur. Cliquer une case : la liste de ses notes. Téléphone : le tableau défile
    de côté, la première colonne reste visible.
14. Lecteur : une zone encadrée → « Copier l'image » → coller dans PowerPoint ou Word. Taper un
    numéro de page en haut → Entrée. Faire défiler un long PDF sur le téléphone : pas de plantage.
15. État de l'art : « Passages à citer » liste les surlignages violets ; « → Paragraphe » → enregistrer :
    le passage disparaît de la liste. Bilan de la semaine : ligne « N passages annotés » et remarques.
16. Lecteur : « Nuit » → pages sombres, surlignages lisibles ; recharger : le mode est gardé.
    Taper J plusieurs fois : la note suivante s'ouvre et la page défile ; K revient en arrière.
17. Notes → Tableau → **Extraits** : les passages dans les cases ; un passage ouvre le PDF à la note.
    « Excel » → ouvrir le fichier dans Excel : accents corrects, une colonne par étiquette, les
    retours à la ligne dans les cases.
18. Un vrai article (avec signets) dans le lecteur → « Plan » : les parties, un clic y va ; la
    partie lue est surlignée en faisant défiler. Revenir sur la référence : « Reprendre p. N ».
19. Lecteur sur PC : « ? » → la liste des raccourcis. Ctrl+F → la barre de recherche du PDF (pas celle
    du navigateur) ; un mot de la dernière page est trouvé. + et − : zoom.
20. Ouvrir une note dans le lecteur ou dans Notes : sous les étiquettes, « Suggérées : + … » ;
    un clic ajoute l'étiquette. Les suggestions ont-elles du sens sur tes vraies notes ?
21. Aujourd'hui → carte « À lire » : « À relire » montre une ancienne note (change chaque jour) ;
    une lecture en cours ouverte sur ce PC indique « reprendre p. N ».
22. Réglages → Couleurs des notes de lecture : renommer le jaune (« Définition ») → le lecteur, la
    page Notes, le Tableau (Couleurs) et l'export Word l'utilisent ; sur le téléphone aussi après synchro.
23. Une référence annotée → « Proches par tes notes » : les références proposées ont-elles un
    vrai lien avec elle ? (étiquettes communes entre parenthèses)
24. **Téléphone ou tablette**, lecteur → « Surligneur » : glisser le doigt sur une ligne, puis sur
    deux lignes → la sélection suit, mots entiers ; choisir une couleur. Toucher un surlignage
    existant le choisit. Revenir à « Texte » pour faire défiler normalement.
25. Ouvrir trois ou quatre vrais PDF dans le lecteur (ils restent sur l'appareil), puis Recherche →
    un mot technique → « Chercher … dans le texte des N PDF » : les PDF qui le contiennent, les
    passages ; un passage ouvre le PDF à la bonne page. Deuxième recherche : immédiate.
26. Un PDF sans signets → « Plan » : les pages en miniature, avec des pastilles aux couleurs des
    notes ; une miniature mène à sa page. Un PDF de 200 pages : le panneau reste fluide.
27. Lecteur : sélectionner un passage → « Copier », coller dans Word → « passage » en italique,
    suivi de (Bernard & Moreau, 2017, p. N). Même chose avec « Copier » d'une note dans Notes
    (la remarque suit après un tiret). Coller dans le Bloc-notes : le même texte, sans mise en forme.
28. Notes → « Trier » (démo : 2 notes sans étiquette) : la note en grand ; touche 1 → l'étiquette
    proposée s'allume, « 1 étiquetée » ; Entrée → la suivante ; taper une étiquette, Entrée ; à la
    fin « Tout est passé ✓ » → « Voir le tableau ». Au téléphone : mêmes gestes au doigt. Le
    filtre « Sans étiquette » montre ce qui reste à trier.
29. Lectures → **Plan** (démo : un chapitre déjà commencé) : choisir une partie, « → 1.1 » sur une
    note du panneau → elle s'y range ; sur PC, glisser une note du panneau sur une partie, puis
    sur une autre note (elle se place avant). ↑ ↓ ← → sur une partie (elle bouge avec ses
    sous-parties) ; « Déplacer… » sur une note. « Word » → titres numérotés, passages en italique
    avec (Auteur, année, p. N), remarques, références à la fin.
30. Plan vide (vraies données) : coller un plan copié de Word (« 1 », « 1.1 »…) → les parties ;
    ou « Plan à partir des étiquettes ». Au téléphone : « + Ranger des notes ici » ouvre la feuille.
31. Dans le lecteur, ouvrir une note → « → Plan… » → une partie : la liste affiche « Plan : 1.2 ✓ »,
    et la note est dans le plan. « Retirer de 1.2 » l'enlève.
32. Plan → choisir une partie : « À lire pour cette partie : … » (démo : partie 1 → Dubois et al.).
    Avec tes vraies références : les propositions ont-elles du sens ? (sinon, noter des exemples)
33. Notes → « Carte » : survoler une étiquette allume ses voisines ; un clic → la liste filtrée sur
    elle. Au téléphone, la carte défile de côté. Avec tes vraies étiquettes : les groupes ont-ils du sens ?
34. Notes → choisir #calage et « Tableau » → « + Garder cette vue » → un nom → Entrée : la vue ★
    apparaît en haut. Revenir sur Notes, cliquer la vue → mêmes filtres et même affichage. Sur
    l'autre appareil (après synchronisation) : la vue y est. « × » l'oublie.
35. Lectures → Bernard & Moreau : « Dans ton plan : 1 … · 1.1 … » avec le nombre de notes ; un lien
    mène au plan.
36. Lectures → « Toutes » → ordre « Les plus annotées » : Bernard & Moreau en tête ; « Année » : les
    plus récentes d'abord ; « Auteur » : alphabétique. Recharger : l'ordre choisi est gardé.
37. Lecteur (Bernard & Moreau) : les notes rangées dans le plan affichent « plan 1.1 · p. 1 ».
38. Lecteur : ouvrir une note. La couleur choisie est une pastille avec son nom et une coche ; survoler
    une autre couleur affiche son nom dans une bulle ; un clic l'ouvre avec une petite animation. Au
    clavier, ← → changent la couleur. Sélectionner un passage : survoler une couleur de la barre affiche
    « Méthode 2 » sous la barre (sur iPad ou téléphone, en appuyant). Vérifier en thème sombre.
39. **Importer des PDF** (PC, Edge ou Chrome) : Lectures → « Importer des PDF » → « Choisir le
    dossier… » → ton dossier de PDF dans OneDrive. Attendre la lecture (barre de progression,
    « Arrêter » possible). Vérifier les onglets : « À relier » (la référence proposée et pourquoi),
    « Nouvelles » (titre, auteurs, année, DOI lus dans le PDF ; pointillés = deviné, à vérifier ;
    un clic sur le nom ouvre le PDF), « Doublons », « Illisibles ». « Compléter avec Crossref » :
    « Crossref ✓ », revue, volume et pages ajoutés. « Importer » → message de fin. Ouvrir une
    référence importée : « Ouvrir le PDF » et « Lire et annoter » → « Ouvrir … depuis le dossier »
    l'ouvrent. Sur l'autre PC : Réglages → Fichiers sur ce PC → « pdf » → le même dossier, puis
    « Ouvrir le PDF ».
40. **Passages d'une IA** : Notes → « Passages d'une IA… » → « Copier les consignes » ; les coller
    dans Claude (ou ChatGPT) avec un ou deux PDF de la bibliothèque, et demander le fichier. Coller
    sa réponse → « Lire la réponse » : chaque PDF face à sa référence (à choisir à la main si
    « introuvable »), le nombre de passages, les erreurs éventuelles. « Importer » → le message dit
    combien sont placés. Ouvrir la référence dans le lecteur : les passages sont surlignés au bon
    endroit, avec leur couleur, leur remarque et leurs étiquettes ; une remarque seule est une
    épingle dans la marge. Réimporter la même réponse : « Importer » reste grisé (rien de nouveau).

41. **Lire sur le portable** (écran 1366 × 768, ou zoom Windows 125–150 %) : ouvrir une référence
    dans le lecteur → le menu de gauche n'a plus que ses icônes, le PDF prend la place. « Réduire
    le menu » (en bas du menu) le déploie ou le réduit, sur toutes les pages, et s'en souvient sur
    ce PC. Sur le grand écran du bureau, le menu reste déployé.
42. **Aller au passage d'une note** : dans le panneau des notes, cliquer sur une note ou sur le
    texte cité → le PDF défile jusqu'au surlignage, placé au milieu de l'écran, qui clignote trois
    fois. Pareil depuis Notes → « Lire » d'une note. Tirer le bord gauche du panneau des notes :
    il s'élargit ou se réduit ; double-clic sur ce bord : largeur par défaut ; rouvrir le lecteur
    garde la largeur choisie.
43. **TSRST** : une campagne de type TSRST → « Résultats TSRST ». Ajouter 4 formulations, puis
    « + » sur l'une : date, masses, et dans Excel sélectionner le tableau de la machine **avec sa
    ligne d'en-tête** (Temps (h) … Contrainte (MPa)), Ctrl+C, clic dans le cadre « Mesures »,
    Ctrl+V → le nombre de lignes et les résultats s'affichent aussitôt (même pour un gros
    fichier) ; les comparer à ton dépouillement Excel (température et contrainte de rupture).
    Un .txt / .csv / .xlsx exporté marche aussi. Enregistrer → la courbe apparaît sur σ(T), σ(t),
    T(t) ; « Selon les masses » trace le résultat choisi en fonction de la masse choisie.
    Écarter une éprouvette : elle sort des moyennes et passe en pointillés. Les champs de masse
    se règlent en bas de la section. « Télécharger le graphe (SVG) » s'ouvre dans Inkscape/Word.
44. **TSRST, pesées et Excel** : « Modifier » sur une éprouvette → « Première pesée » (date et
    masses) et « Pesée à J-1 » (date proposée la veille de l'essai, qui suit la date d'essai tant
    qu'on ne la change pas). Enregistrer : le tableau montre la masse J-1 et la variation en % ;
    « Selon les masses » utilise la J-1 (la première à défaut). Sur σ(T), chaque éprouvette a sa
    nuance de la couleur de la formulation. « Télécharger la campagne en Excel » puis « Excel »
    sur une formulation : ouvrir dans Excel → feuilles Synthèse, Éprouvettes (pesées, variation,
    résultats), une feuille de courbes par formulation ; première ligne en gras et figée.
45. **Manuscrit en un seul fichier** (PC, Edge, Chrome ou Brave avec l'accès aux dossiers) :
    Manuscrits → « Nouveau document… » (ou, sur la thèse reprise de l'ancienne appli, « Passer à
    un seul fichier… ») → « Choisir le dossier du manuscrit… » → le dossier kDrive/OneDrive de la
    thèse. Le plan apparaît : un bloc par chapitre (Titre 1), ses sections (Titre 2) et
    sous-sections (Titre 3) en dépliant ; les mots, les « à rédiger », les commentaires de Word.
    Vérifier que les totaux ressemblent à ceux de Word (Révision → Statistiques ; le Carnet ne
    compte pas les consignes). Saisir un objectif sur un chapitre : la jauge et le total en tête
    de page suivent. Écrire quelques phrases dans Word, enregistrer, revenir sur le Carnet : le
    chapitre est relu tout seul (heure « lu le » mise à jour). Le lendemain, Edge redemande
    l'accès : « Relire le fichier ». Sur l'autre PC : même dossier à choisir une fois ; sur le
    téléphone : le dernier état lu, en lecture seule. Après une semaine : « +N en 7 jours ».
46. **Raccourcis pendant l'écriture** : dans une note du lecteur, taper « n », « 1 », « j », « ? »,
    « / », un accent (ê, ë) et les flèches : tout va dans le texte, rien d'autre ne se passe. Sur
    la couleur d'une note, les flèches changent la couleur sans tourner la page. Capture (« n ») :
    écrire, Échap → le texte reste ; Échap encore → la fenêtre se ferme.
47. **Concentration** (PC puis téléphone) : menu → « Concentration » → « Démarrer » ; accepter les
    notifications quand le navigateur les demande. Le temps défile dans le menu (à côté de
    « Concentration ») et dans le titre de l'onglet ; aller sur une autre page, il continue. Régler
    la concentration sur 1 min, « Recommencer », « Démarrer », passer sur une autre fenêtre : à la
    fin, un son et une notification « Session terminée » ; « Aujourd'hui : 1 session ». La pause
    suit (ne démarre seule qu'avec « Enchaîner tout seul »). Fermer le portable 10 minutes pendant
    une session de 25 : à la réouverture, le temps restant est juste. Sur le téléphone : la pastille
    du temps apparaît en haut ; écran éteint, pas de son (attendu), le temps se remet à l'heure au
    retour. Brave : vérifier que la notification passe (sinon, autoriser le site dans ses réglages).
48. **Barre de recherche du lecteur** (PC, sur un vrai article) : Ctrl+F (ou la loupe) → la barre
    s'ouvre sous les outils. Taper un mot : le compte « 1 / N » apparaît pendant la frappe, chaque
    occurrence est surlignée en jaune dans les pages, la courante en orange et amenée à l'écran.
    Entrée → la suivante (même sur une autre page), Maj+Entrée → la précédente. Vérifier que le
    surlignage tombe exactement sur le mot (sinon, noter le PDF). Un mot accentué tapé sans accent
    est trouvé. « Liste » → les passages avec le texte autour ; un clic y mène. Échap ferme tout.
    Sur le téléphone : la loupe, puis « Rechercher » du clavier passe au suivant.
49. **Concentration dans le journal** (PC puis téléphone) : « Aujourd'hui » → survoler une tâche →
    icône minuteur : la page Concentration s'ouvre, la session démarre avec la tâche pour sujet.
    Régler 1 min pour l'essai. À la fin : la session apparaît sous le cadran (« Aujourd'hui »,
    heure de début, durée, sujet), la tâche porte un badge « 1 min » et « Aujourd'hui » affiche
    « 1 session de concentration ». « Toute la note » : la ligne est dans `## Concentration`. Sur le
    téléphone, après synchronisation : la même session. Journal : « ⏱ 1 min » sur la ligne du jour ;
    Bilan : section « Temps de concentration ». Ouvrir le Carnet dans deux onglets pendant une
    session : une seule ligne écrite.
50. **Semaine** (PC) : une période de plusieurs jours (« Rédaction chapitre 2 ») est une seule barre
    au-dessus des jours, en pointe à gauche ou à droite si elle déborde de la semaine ; cliquer
    l'ouvre ; la glisser d'un jour la décale d'un jour (en la prenant n'importe où). Téléphone : la
    liste « Périodes de la semaine » en tête, avec leurs dates ; les jours ne les répètent plus.
51. **Journal** : une ligne par jour, groupée par mois ; taper un mot dans « Filtrer » ; « Avec
    notes », « Tâches ouvertes » ; « Aller au mois… » sur un mois ancien → la page y descend. Un
    1er du mois s'écrit « 1er » (titre de la note du jour aussi).
52. **Petits plus** : menu du PC sur un portable (écran de 768 à 800 px de haut) → tout tient, bas
    compris ; Lectures → les pastilles Références, Notes, Plan, Demandes… ; Notes sur le téléphone
    → « Filtres (n) » déplie les couleurs et étiquettes ; Réglages → les pastilles mènent aux
    sections ; Frise → l'étiquette « auj. » ; lecteur sur le téléphone → titre lisible en première
    ligne, outils en dessous ; Campagne TSRST → éprouvettes groupées par formulation, statut en haut
    à droite.

53. **Données du navigateur effacées** (PC, Edge ou Brave) : Réglages → « Garder le jeton dans le
    navigateur » → accepter l'enregistrement proposé. Effacer les données du site (cookies et
    données de site), rouvrir le Carnet → Réglages → « Reprendre mon carnet » → choisir le
    compte → tout revient du dépôt (journal, tâches, notes). Sans jeton enregistré, le message
    dit de le coller ou d'en créer un nouveau.

54. **Nouveau look « Atelier »** (PC et téléphone, thème clair puis sombre) : Aujourd'hui s'ouvre
    sur la carte verte « Bonjour / Bonsoir » avec la date et les pastilles (tâches, rendez-vous,
    concentration, prochaine échéance) ; menu vert, icônes colorées par famille ; sur le
    téléphone, Plus → trois groupes ; Tableau de bord → tuiles avec icône et jauge. Les titres
    sont à empattements, même hors connexion (polices dans l'appli). Après réinstallation, la
    nouvelle icône (carnet crème, marque-page terracotta) apparaît sur l'écran d'accueil.

55. **Fermer la journée** (le soir, après 16 h) : Aujourd'hui → « Fermer la journée » (ou l'icône
    lune) → les tâches cochées et le temps de concentration ; pour chaque tâche restante choisir
    Demain / Plus tard / Abandon / Fait ; écrire un mot ; noter « la première chose à faire » →
    « Fermer la journée » → « Bonne soirée ». Vérifier : demain (lundi si on est vendredi) a les
    tâches reportées et la première chose ; la Boîte a les « Plus tard » ; la note du jour garde le
    mot et une section « Fermeture » ; Aujourd'hui affiche « Journée fermée ».

56. **Semaine en heures** (PC) : Semaine → « Heures » → glisser « Relire… » de « À placer » sur
    vendredi 10 h → un bloc vert d'une heure ; la tâche part dans la note de vendredi. Glisser la
    « Session de concentration » sur une heure d'aujourd'hui → bloc terracotta rayé avec ▶ ; ▶ lance
    le minuteur sur ce sujet. Tirer le bas d'un bloc → il s'allonge par quarts d'heure ; le glisser
    sur un autre jour → il se déplace. Cliquer sur une heure vide → choisir une tâche, une durée.
    Téléphone : une rangée de jours, toucher une heure libre → même choix. La Frise n'affiche pas
    les blocs ; la vue choisie est retenue.

57. **Ta thèse cette année** (PC puis téléphone) : Tableau de bord → « Ta thèse en 2026 » (ou
    Plus → « Ta thèse cette année ») → les cartes montent une à une en faisant défiler, les chiffres
    comptent jusqu'à leur valeur. Vérifier qu'ils sont justes : jours de travail (Journal), plus
    longue série, heures de concentration, articles lus, mots écrits. « Télécharger l'image » →
    un PNG à partager, avec les bonnes polices. Les pastilles d'années mènent aux années passées.

58. **Formules** (PC puis téléphone, hors connexion ensuite) : Aujourd'hui → Notes → « Écrire » →
    taper `Module $|E^*| = 12\,400$ MPa, phase $\varphi$` puis, sur une ligne seule,
    `$$\log a_T = -\frac{C_1 (T-T_\mathrm{ref})}{C_2 + T - T_\mathrm{ref}}$$` → l'aperçu les dessine
    pendant la frappe ; « Enregistrer » → dessinées dans la note. « 5 $ » reste du texte. Une faute
    (`$\frac{a$`) s'affiche en rouge sans rien casser. Même chose dans un paragraphe de l'état de
    l'art et la note d'un passage du lecteur. État de l'art → « Tout en Word » → ouvrir dans Word :
    les formules sont des équations (clic dessus → onglet Équation), centrées quand elles sont
    seules sur leur ligne. Couper le réseau, recharger : les formules s'affichent encore.

59. **Lexique** (PC puis téléphone) : menu → « Lexique » (téléphone : Plus → « Lexique et
    notations »). Onglet « À définir » : les symboles de tes formules pas encore définis, les plus
    utilisés d'abord, avec la phrase où ils sont écrits ; « Définir » → la fiche s'ouvre avec le
    symbole dessiné, taper un nom, une unité (`MPa`, `rad\,s^{-1}`), « Enregistrer » → il quitte la
    liste et rejoint son groupe. « Ignorer » sur un autre → « Mis de côté », « Reprendre » le remet.
    Onglet « Notations » : le compteur « 2× » déplie les endroits où elle est écrite. Dans une note
    du journal qui contient `$T_\mathrm{ref}$` : survol → nom et unité ; clic → la bulle, lien vers
    le lexique ; Échap la ferme. Un sigle défini (`WLF`) est souligné en pointillé dans les notes.
    « Word » → ouvrir dans Word : un tableau par groupe, symboles et unités en équations, rien de
    coupé. Sur un portable (1366 × 768), tout le menu de gauche tient sans défiler.

60. **Liens entre les notes** (PC puis téléphone) : dans la note du jour, « Écrire », taper `[[` →
    une liste s'ouvre sous le curseur (aujourd'hui, hier, tes références…). Taper `bern` (ou le
    début d'un auteur à toi) → ↓ ↑ pour choisir, Entrée → `[[BIB-…]]` est écrit ; Ctrl+Z l'annule.
    Essayer aussi `[[hier`, `[[serie` (une campagne), `[[PIS` (une piste). « Enregistrer » : chaque
    lien est coloré, un clic ouvre la référence, le jour, la campagne ou la piste (mise en avant).
    Sur PC, laisser la souris sur un lien → un aperçu ; il reste ouvert si on passe dessus. Taper
    `[[n'importe quoi]]` → barré en rouge. Ouvrir la référence citée : section « Cité dans » avec
    la phrase autour ; même chose sur le jour cité. Sur le téléphone, la liste tient au-dessus du
    clavier. Un export Word de l'état de l'art avec `[[BIB-001]]` → la citation (Auteur, année).
61. **Questions et hypothèses** (PC puis téléphone) : menu « Questions » (téléphone : Plus →
    Questions de recherche). « + Question » : écrire ta première question, « Enregistrer ». Sous
    elle, « + Hypothèse » : un énoncé (essayer une formule `$\sigma(T)$`) et comment la tester →
    la page de l'hypothèse s'ouvre. « + Ajouter une pièce » : chercher un mot d'une de tes notes
    de lecture, la choisir, « Pour », une phrase, « Ajouter pour ». Recommencer « Contre » avec
    une référence, puis « Une remarque » (une réunion). Glisser une pièce de « Pour » à « À voir »
    (PC) ; changer son côté avec les boutons (téléphone). Cliquer « Étayée » → « pourquoi ? » →
    « Changer l'état » : la ligne apparaît dans l'historique. Ouvrir une note de lecture dans le
    lecteur : « → Hypothèse » → choisir H1.1 « Pour » ; la note affiche « H1.1 + ». Dans la note
    du jour, écrire `[[HYP` → choisir l'hypothèse, enregistrer : elle apparaît dans
    « Mentionnée dans tes notes », à classer d'un clic. « Word » sur la page des questions :
    le document s'ouvre avec questions, hypothèses, état, pièces et formules. Tableau de bord :
    tuile « hypothèses tranchées » ; Bilan : section « Questions de recherche ».
62. **Pupitre** (PC large puis téléphone) : Notes de lecture, vue « Liste ». Cliquer une note →
    sa page s'ouvre à droite, le passage surligné vers le haut, la note au-dessus. J, J → les notes
    suivantes, la liste défile avec elles (la note montrée est entourée). Sur une note à garder :
    C (ou « Comparer ») → J → la note suivante s'ouvre à côté ; « 1 » / « 2 » passent de l'une à
    l'autre. « + » grossit les pages ; l'icône « agrandir » prend toute la largeur. Icône livre →
    le lecteur s'ouvre sur la note ; « ← Notes » en haut → retour à la même liste (mêmes filtres,
    même endroit) avec les deux pages. Échap ferme ; le bouton « Pupitre » en bas le rouvre.
    Sur une page d'hypothèse avec des pièces pour et contre : « Confronter » → deux articles côte
    à côte. Téléphone : une note → « Dans sa page » → la page par-dessus la liste ; avec deux pages,
    des onglets en haut ; ‹ › passent d'une note à l'autre. Une référence dont le PDF n'est pas sur
    l'appareil : la citation et « Choisir le PDF… ».
63. **Pupitre, sur place** (PC) : Notes de lecture, cliquer une note → le menu de gauche se réduit
    à ses icônes. Ctrl+B → il se déploie, Ctrl+B → il se réduit ; un clic sur le logo « Carnet » en haut du menu fait de même. Sur la page : E (ou « Modifier »)
    → écrire « test », changer la couleur, Ctrl+Entrée → la note est changée dans la liste aussi.
    « → Hypothèse » dans l'éditeur → la fenêtre s'ouvre au-dessus, Échap la ferme sans fermer
    l'éditeur. Sélectionner une phrase sur la page → une barre de couleurs → une couleur : une
    nouvelle note dans la liste, montrée sur la page ; « + note » → l'éditeur s'ouvre tout de
    suite. Échap ferme le pupitre → le menu revient. Téléphone : « Modifier » sur la page, écrire,
    « OK ».
64. **Surlignages remis sur leur texte** : ouvrir dans le lecteur un article où des surlignages
    tombaient à côté du passage (sur le téléphone ou l'autre PC surtout) → à la première ouverture,
    un message « n surlignages replacés sur le texte cité » ; « Voir » montre le premier, sur ses
    mots. « Annuler » les remet où ils étaient. Rouvrir l'article : plus de message. Au bas du
    lecteur, « vérifier les surlignages » → « tous sur leur texte » (ou le nombre replacé). Un PDF
    scanné : « une page sans texte (PDF scanné ?) », rien ne bouge.
65. **Le pupitre en écrivant** (PC large) : Plan de rédaction, cliquer le lien d'une note placée →
    sa page s'ouvre à droite, le plan passe sur une colonne, la note est entourée ; J → la note
    suivante du plan. État de l'art : sous un paragraphe, « Sources : » et des pastilles ; cliquer
    le paragraphe → il s'ouvre sur place, ses sources au pupitre à côté ; écrire, Ctrl+Entrée →
    enregistré. « → Paragraphe » sur un passage à citer → l'éditeur en haut, le passage à droite.
    Sur la fiche d'une référence, une note → le pupitre ; dans Recherche, une note trouvée → le
    pupitre, la liste reste. Ctrl+clic sur une note du plan → le lecteur ; « ← Plan » → retour.
66. **Liens vers un passage et aperçu** (PC puis téléphone) : dans la note du jour, taper
    `[[` puis un mot d'un passage surligné → « Passage » proposé → Entrée → le lien s'écrit
    `[[BIB-…/…]]` ; enregistrer : il s'affiche « Auteurs (année), p. N ». Survoler le lien → une
    carte montre la page autour du passage, surligné ; le texte reste lisible, les lignes coupées
    s'estompent au bord. Cliquer → le pupitre s'ouvre sur ce passage. Même survol sur une pastille
    de l'état de l'art. Téléphone : appui long sur le lien → la carte ; toucher ailleurs → elle se
    ferme ; un toucher court → le pupitre par-dessus.
67. **Confronter par thème** (PC puis téléphone) : Lectures → Confronter → une étiquette partagée
    par deux articles (#protocole) → une colonne par article, chaque passage dans sa page. Un clic
    sur un passage → le pupitre ; J → le passage suivant. « Au pupitre » → les deux articles côte à
    côte. Dans Notes de lecture, choisir une étiquette → « Confronter #… ». Sur une hypothèse avec
    des notes : « Par article » → les colonnes, avec « Pour » / « Contre ». Téléphone : glisser
    d'une colonne à l'autre.
68. **Comparaisons gardées** : sur un thème, « Garder » → le nom proposé → Entrée → la comparaison
    s'ouvre. « Écrire » sous « Ce que j'en retiens », Ctrl+Entrée. Retirer un passage (×), renommer.
    Ajouter une note de lecture avec la même étiquette → la comparaison propose « Ajouter ». Au
    pupitre avec deux pages : « Garder » en haut. Sur l'autre PC ou le téléphone : la comparaison
    est là. Dans une note, `[[CMP` → la comparaison proposée ; survol → son aperçu. « →
    Hypothèse » sur la comparaison → elle apparaît dans les pièces de l'hypothèse. La fiche d'un
    article comparé : « Comparée dans : … ».
69. **PDF du manuscrit** (PC, Edge) : dans Word, Fichier → Exporter → Créer un PDF à côté du
    `.docx`. Manuscrits → la thèse → « Le document » → PDF : le PDF s'affiche, « / N » pages ;
    ‹ › et le numéro de page changent de page ; − / + zooment ; taper un mot dans « Chercher dans
    le PDF » → « 1 / n », le mot surligné, Entrée → le suivant. « Ouvrir à part » → le PDF dans un
    nouvel onglet. Écrire dans Word et enregistrer, revenir au Carnet → « PDF plus ancien que le
    Word : réexporte-le » ; réexporter, revenir → le message part. Renommer le PDF autrement → le
    plus récent du dossier est pris. Téléphone : « Choisir le PDF… » → il s'affiche ; recharger
    la page → il revient sans le rechoisir ; « Oublier le PDF » → il part.
70. **Figures du manuscrit** (PC) : onglet Figures → une vignette par image du Word, dans l'ordre,
    « Figure N » et la légende ; une image trop petite pour sa taille dans le Word → « … dpi à la
    taille imprimée (journaux : 300) » ; un schéma collé en EMF ou SVG → « vectoriel ». Une image
    utilisée deux fois n'apparaît qu'une fois, avec ses deux légendes. Cliquer une vignette → en
    grand, ← → passent à la suivante. « Télécharger » → le fichier d'origine. « Tout en .zip » →
    ouvrir le zip dans l'Explorateur Windows : `Figure 01 - ….png`… (accents corrects) et
    `legendes.txt` (lisible dans le Bloc-notes, une légende par paragraphe). Un logo de page de
    titre sans légende n'y est pas, sauf case cochée. Un .doc ou un Word protégé par mot de passe
    → un message clair. Téléphone : « Choisir le fichier Word… » → les figures.
71. **Bibliographie d'un manuscrit** (PC, un manuscrit cité avec Zotero) : ouvrir la page du
    manuscrit → section « Bibliographie » : les références citées dans l'ordre du texte, « cité
    n fois », « PDF ici » pour celles dont le PDF est sur ce PC. Comparer le nombre à la
    bibliographie de Word. « Pas dans ta bibliothèque » : les citations introuvables ; « Ajouter »
    → la référence apparaît dans la liste au-dessus (statut « Lu »). Ajouter une citation dans
    Word, enregistrer, revenir sur le Carnet → elle apparaît. Une citation dans une note de bas de
    page aussi. Sur le téléphone : la même liste (sans relire le fichier).
72. **Citée dans…** : sur la fiche d'une référence citée → « Citée dans : » et le manuscrit ;
    « Citée dans… » → décocher → elle quitte la bibliographie du manuscrit (« Retirées à la
    main ») ; recocher → elle revient. Une référence citée sans Zotero : cocher le manuscrit → elle
    apparaît, « ajoutée à la main ». Lectures → puce « Citées dans : Thèse » → les références
    citées, dans l'ordre de citation, badge « citée » ; la puce à nouveau → le filtre s'enlève.
73. **Archive des PDF** (PC puis téléphone) : page du manuscrit → « Télécharger les PDF » → « n PDF
    sur N » et les manquants ; si le dossier « espace » ou « pdf » attend ton accord, « Autoriser
    et chercher à nouveau ». Choisir « Ordre alphabétique », télécharger → ouvrir le .zip dans
    l'Explorateur : `001 - Auteur Année - Titre.pdf`… (accents lisibles), `bibliographie.bib`,
    `bibliographie.ris`, `MANQUANTS.txt` (s'ouvre dans le Bloc-notes, accents corrects, DOI).
    Importer `bibliographie.ris` dans Zotero (collection vide) : regarder si les PDF sont joints.
    Depuis Lectures, filtrer puis « Télécharger les PDF (n) » → la liste filtrée. Un gros manuscrit
    (100 références et plus) : l'avancement s'affiche, le navigateur ne se fige pas.
74. **Python dans le Carnet** (PC, Edge ou Chrome, connecté) : Ctrl+K « python » → la page, le
    script de la campagne ouvert. « Exécuter » → « Téléchargement de Python… x / y Mo (une seule
    fois) », puis la sortie et les figures. Relancer : quelques secondes, sans téléchargement.
    Couper le réseau (mode avion), recharger, « Exécuter » → ça marche hors connexion.
    « Enregistrer la figure » → elle apparaît dans la galerie de la campagne ; l'ouvrir →
    « Ouvrir le script », « Relancer » (la figure est remplacée, « Versions » montre l'ancienne).
    Un script `while True: pass` → « Arrêter » → « Arrêté », le lancement suivant marche.
    Une erreur (`print(1/0)`) → « Ligne n — ZeroDivisionError », la ligne marquée en rouge, un clic
    sur « ligne n » y amène le curseur. Un vrai script de campagne avec
    `carnet.donnees("essais:…")` : « Choisir le dossier « essais »… » → la clé USB → il tourne,
    `pd.read_csv` lit le fichier ; le même script dans VS Code donne la même figure.
75. **Python sur le téléphone** : Plus → Python → « Exécuter » le script de la démonstration
    (≈ 27 Mo la première fois, en Wi-Fi) → la sortie s'affiche, la page y descend. Un script qui
    lit `carnet.donnees("essais:…/E3.csv")` → « Choisir E3.csv… » → le fichier → le script
    repart et se termine.

76. **PDF scanné : reconnaître le texte** (PC, Edge) : `?demo` → Lectures → Fournier (1988) → Lire
    → « Ce PDF est une image (un scan) », langue « Français ». Sur un vrai scan à toi (un vieil
    article photocopié) : choisir le PDF → la même annonce ; les pages s'affichent (avant 0.82.0,
    un scan en noir et blanc pouvait rester blanc). « Reconnaître le texte (OCR) » → « Préparation
    du moteur… » la première fois, puis « page 1 / n », la barre avance, la page reste lisible et
    défile pendant ce temps. Noter le temps par page. « Arrêter » au milieu → « Reconnaissance
    arrêtée » ; relancer → seules les pages restantes sont lues.
77. **Le texte reconnu comme un vrai texte** : Ctrl+F → un mot de la page → surligné au bon
    endroit, « 1 / n », Entrée pour le suivant. Sélectionner une phrase → « Surligner » → le
    surlignage tombe sur les mots de l'image ; « + note » ; « Copier » → coller dans Word : la
    citation avec la référence. Recherche du Carnet (« dans le texte des PDF de cet appareil ») →
    le scan est trouvé. Fermer l'onglet, rouvrir le PDF : le texte est toujours là (rien à
    refaire), sans connexion aussi. « l'oublier » → l'annonce revient (essayer « Anglais » ou « Les
    deux » sur un article en anglais).
78. **Hors connexion** : après une première reconnaissance, couper le Wi-Fi, recharger, ouvrir un
    autre scan → « Reconnaître le texte » marche (le moteur est gardé). Mettre à jour le Carnet
    (nouvelle version) puis refaire : le moteur n'est pas retéléchargé.
79. **Enregistrer le PDF avec son texte** (PC) : après la reconnaissance → « Enregistrer le PDF
    avec son texte » → « … (texte reconnu).pdf » téléchargé. L'ouvrir dans Edge : identique au
    scan à l'œil, mais Ctrl+F y trouve les mots et la sélection marche ; le mettre dans Zotero →
    recherche plein texte. Remplacer le scan par la copie dans le dossier OneDrive / kDrive, puis
    « l'oublier ici » et rouvrir le PDF depuis le dossier → pas d'annonce de scan, pas
    d'avertissement « Ce PDF n'est pas celui qui a été annoté », les surlignages à leur place.
80. **Copie OCR faite ailleurs** : un scan annoté dans le Carnet, passé par l'OCR d'Acrobat, ouvert
    à sa place → « Ce PDF n'est pas celui qui a été annoté » avec « C'est le même article, avec son
    texte » → l'avertissement disparaît et ne revient pas. Téléphone (largeur 393 px) : l'annonce,
    la langue et le bouton tiennent sans défiler de côté ; la reconnaissance marche (plus lente).
81. **Source d'une figure : Excel sur OneDrive** (PC Windows avec Office, Edge) : dans OneDrive,
    sur un classeur Excel → Partager → Copier le lien. Page du manuscrit → Figures → « Source… »
    sur une figure → Lien OneDrive → coller → « s'ouvre dans Excel » → Ajouter. « Ouvrir dans
    Excel » → Edge demande d'ouvrir Excel (cocher « Toujours autoriser ») → **Excel de bureau**
    s'ouvre sur le classeur d'origine (pas une copie), modifiable, enregistré dans OneDrive. Si
    Excel dit qu'il ne trouve pas le fichier avec un lien court `1drv.ms`, noter le message et
    essayer « Ouvrir dans le navigateur » puis « Ouvrir dans l'application de bureau ».
82. **Source d'une figure : PowerPoint** : idem avec une présentation (lien OneDrive, et un lien
    SharePoint de l'école `…-my.sharepoint.com/:p:/…`) → « Ouvrir dans PowerPoint » ouvre
    PowerPoint de bureau sur la bonne présentation. Sur un PC sans Office : le clic ne fait rien
    de grave (Edge dit qu'aucune application ne sait ouvrir le lien).
83. **Sur le téléphone** : la même figure → la vue en grand → « Ouvrir dans le navigateur » →
    l'application Excel (ou PowerPoint) du téléphone s'ouvre sur le fichier, ou OneDrive dans
    le navigateur ; « Ouvrir dans Excel » ouvre aussi l'application si elle est installée.
84. **Script Python et figure du Carnet** (PC, connecté) : « Source… » → Script Python →
    un script d'une campagne → Ajouter → « Ouvrir le script » ouvre la page Python sur lui ;
    « Relancer » l'exécute tout de suite. « Enregistrer la figure » → retour à la page du
    manuscrit → la figure porte « Plus ancienne que son script » tant que le Word n'a pas été
    réenregistré avec la nouvelle image (le Carnet ne touche jamais au Word). Une figure du
    Carnet rattachée → « Voir la figure » → sa fiche, son « Relancer ».
85. **Une figure garde sa source d'une version à l'autre** : ajouter une figure avant celle
    qui a une source dans le Word (les numéros changent), enregistrer → la source suit sa figure.
    Changer sa légende → toujours rattachée. Remplacer l'image en gardant la légende → toujours
    rattachée, badge « Image changée depuis » → « Source… » → « C'est bien la même figure » → le
    badge part. Supprimer la figure → « 1 figure d'une version précédente n'y est plus » avec ses
    sources, « Oublier ».
86. **Graphique Excel collé dans Word** : coller un graphique Excel dans le Word (collage normal,
    « Utiliser le thème de destination et incorporer le classeur »), enregistrer → onglet
    Figures : une vignette redessinée, « Graphique Excel », « Données » télécharge le classeur
    (.xlsx) qui s'ouvre dans Excel avec les valeurs. Un graphique collé « avec liaison » : « lié à
    un classeur » et le chemin du classeur. Un objet Excel incorporé (Collage spécial → Objet
    Microsoft Excel) → « Objet Excel » et « Télécharger l'objet ».
87. **Fichier du PC** (Edge) : « Source… » → Fichier du PC → « Choisir le fichier… » → un .opju
    dans un dossier déjà choisi dans Réglages → Dossiers sur ce PC → `racine:chemin` ; Ajouter →
    badge « Origin », « Copier le chemin » colle dans l'Explorateur, « Télécharger une copie »
    donne le fichier. Un fichier hors des dossiers choisis : le message le dit.
88. **Suggestion et bilan** : une figure du Word faite par un script du Carnet (même titre que la
    figure du Carnet) → « Faite avec Python ? Ressemble à « … » » → « Rattacher » d'un clic ;
    « Non » ne la repropose plus (aussi sur l'autre PC après synchro). Le bilan « n figures · x
    avec leur source · y sans » et le filtre ; « Tout en .zip » → `legendes.txt` liste les
    sources sous chaque légende. Thème sombre et téléphone (393 px) : rien ne déborde.
89. **Rendez-vous dans la Semaine** : ouvrir Semaine → la vue « Heures » s'ouvre d'elle-même. Sur
    PC, glisser la souris de 10 h à 11 h 30 dans une colonne → la fenêtre propose 1 h 30 ; écrire
    « Réunion avec le directeur », lieu « bureau B12 », catégorie, « Ajouter le rendez-vous » → le
    bloc s'affiche de 10 h à 11 h 30, et aussi dans la Frise et l'ancienne appli (planning). Un
    simple clic sur 14 h → à 14 h, 1 h. Sur le téléphone : toucher une heure libre → même fenêtre.
    « Tâche » et « Concentration » marchent comme avant. Thème sombre : la sélection se voit.
90. **Type et classement d'une référence** : une fiche → Type « Article de conférence »,
    Classement « a* » → devient « A* » en quittant le champ. Lectures : pastilles « conf. » et
    « A* » ; filtre « Tous les types » → « Article de conférence » ; pastille « Q1 · A* · A+ » ;
    ordre « Classement (Q1, A* d'abord) ». Une référence importée de Zotero montre déjà son type.
    L'export BibTeX de cette référence est en `@inproceedings`.
91. **Notes des articles cités au pupitre** : Lectures → « Citées dans : Thèse » → « Leurs notes au
    pupitre » → Notes avec la pastille « Thèse » active, les articles dans l'ordre de citation du
    manuscrit. Cliquer la première note → le pupitre ; J passe aux suivantes, d'article en article,
    dans cet ordre. « Tout afficher » enlève le filtre ; recharger la page le garde (adresse).
92. **Supprimer un manuscrit** (PC, connecté) : page d'un manuscrit → tout en bas « Supprimer le
    manuscrit… » → la fenêtre dit ce qui part (le plan, n versions, la bibliographie…), ce qui y
    renvoie encore, et « Tu pourras le remettre depuis À régler → Supprimés récemment ». Le bouton
    rouge nomme le manuscrit. Confirmer → retour à la liste, le manuscrit n'y est plus, message
    avec « Annuler » → cliquer : il revient tel quel (versions, retours, sources des figures).
    Pareil depuis la liste des Manuscrits (la corbeille au bout de la ligne), au téléphone aussi :
    « Annuler » le remet dans la liste.
93. **Remettre plus tard, depuis l'autre PC** : supprimer à nouveau, attendre la synchro (sur
    GitHub, le dossier `manuscrits/<projet>/` a disparu, `.supprimes/journal.json` a une ligne, pas
    de copie en double). Sur l'autre PC (ou le téléphone) : À régler → Supprimés récemment →
    « Manuscrit « … » — n fichiers » → « Remettre » → tout revient, puis est renvoyé au dépôt.
94. **Une référence citée** : une référence citée dans un paragraphe d'état de l'art et une
    hypothèse → « Supprimer la référence… » → la fenêtre le dit (« Elle est citée dans… : ces liens
    resteront ») avec des liens ; « Oublier aussi le PDF gardé sur cet appareil » décoché par
    défaut. Confirmer → l'hypothèse montre la pièce « supprimée » avec « Remettre » ; un lien
    `[[BIB-…]]` dans une note mène à « (supprimé) » ; la page de la référence dit « Cette
    référence a été supprimée le … » avec « Remettre ». Rien ne plante. Le PDF du dossier
    OneDrive / kDrive n'est pas touché.
95. **Une campagne** : « Supprimer la campagne… » → ses notes, essais, scripts et figures partent
    ensemble ; une figure de manuscrit qui a un script de la campagne pour source est listée.
    Annuler, puis supprimer et remettre depuis Supprimés récemment.
96. **Le reste, en passant** : supprimer une note du jour (bas de la page du jour), une demande,
    une piste, un bilan gardé, un retour reçu, une version d'un manuscrit, une note d'essai, une
    figure → chacun va dans Supprimés récemment et revient. Un élément du planning et un script
    Python : la fenêtre du Carnet (plus la boîte du navigateur), « Annuler » marche aussi.
97. **Sans dépôt relié** (`?demo`, ou un appareil pas encore relié) : supprimer un manuscrit →
    À régler → Supprimés récemment le montre (« sans dépôt relié, ce qui est supprimé est rangé
    dans le dossier .supprimes ») → « Remettre » marche. Hors connexion (Wi-Fi coupé, connecté) :
    supprimer puis « Annuler » marche ; « Remettre » plus tard d'un fichier qui n'est plus que dans
    l'historique attend la connexion (le message le dit). Thème sombre et téléphone (393 px) : la
    fenêtre, son bouton rouge et le message tiennent sans déborder.

## Passages introuvables dans le PDF (0.85.0)

98. **Le vrai article** (PC, l'article Hansen 1989 avec ses 285 notes) : ouvrir son PDF → le
     calcul est refait une fois → le message dit combien de surlignages ont été replacés ; le
     lien « n passages introuvables dans le texte du PDF » du panneau des notes est plus court
     qu'avant (il en restait 9). Vérifier quelques notes replacées : le surlignage est bien sur
     leurs mots, aucune n'est partie sur une phrase voisine qui se ressemble.
99. **La liste** : cliquer le lien → Notes de lecture, filtre « Introuvables dans le PDF (n) »
     actif, chaque passage avec sa raison (« mots proches trouvés p. 12 (78 %) », « absent du
     PDF », « page sans texte (scan) »…) et le badge « introuvable ». Le compte est aussi dans
     l'en-tête des Notes et dans le sous-menu Lectures.
100. **Vérifier tous mes PDF** : bouton dans les Notes → « Vérification : 3 / 12 PDF » avance,
     la page reste utilisable ; « Arrêter » s'arrête au PDF en cours. Relancer → « 12 PDF
     vérifiés ». Avec `?demo` : 4 introuvables chez Martin et al. (2019).
101. **Voir les mots proches → C'est ici** : sur un passage « mots proches » → le lecteur s'ouvre
     sur la page, les mots du PDF en pointillés, la barre dit les deux versions → « C'est ici » →
     « Passage placé p. 5 », la note prend les mots du PDF ; « Annuler » remet tout. Décocher
     « Prendre les mots du PDF comme citation » avant : la citation reste, le passage ne revient
     pas dans la liste.
102. **Placer à la main** : sur un passage « absent du PDF » → le lecteur sur la page de la note,
     la barre « Placer à la main » ; sélectionner les bons mots → « Placer ici » → placé. Échap
     ou « Fermer » sort du mode sans rien changer.
103. **Chercher dans le PDF et Laisser tel quel** : « Chercher dans le PDF » ouvre la recherche du
     lecteur avec trois mots de la citation ; « Laisser tel quel » (une traduction, un résumé) :
     le passage sort de la liste, le compte baisse (sur cet appareil seulement).
104. **Au pupitre** : la liste filtrée, une note introuvable → « Voir les mots proches » montre
     les mots sur la page ; « C'est ici » ; « Suivant » (J) passe à l'introuvable suivant.
105. **Téléphone (393 px) et thème sombre** : la liste, les raisons et les boutons tiennent sans
     déborder ; la barre « C'est ici » / « Placer ici » laisse voir la page au-dessus ; la
     sélection au doigt puis « Placer ici » marche.
106. **Aide Python** (PC, thème clair puis sombre) : page Python → onglet « Aide » à droite du code
    (ou le bouton « Aide ») → les fonctions de `carnet`, chacune avec sa signature, son
    explication, « Dans le Carnet : … » et un exemple. Chercher « figure » → `carnet.figure` en
    premier. Placer le curseur sur une ligne vide du script → « Insérer » → l'exemple arrive là,
    au bon retrait (sur une ligne pleine : sur la ligne d'après). « Bien démarrer » et les liens
    numpy, pandas, matplotlib, scipy, Python s'ouvrent dans un nouvel onglet.
107. **L'aide à part** : Ctrl+K « aide python » → `#/python/aide`, lisible sur le téléphone
    (393 px, rien ne déborde), « Copier » un exemple puis le coller dans VS Code.
108. **Propositions sans Python** (avant tout « Exécuter », ou après « Arrêter ») : taper
    `carnet.` → la liste (donnees, figure, note…) avec la doc en français de celle choisie ; ↑ ↓,
    Entrée ou Tab la prend, Échap ferme ; la souris aussi. Ctrl+Espace sur `pri` → `print` ;
    les noms du script sont proposés. Tab sans liste ouverte : toujours 4 espaces ; Entrée garde
    le retrait. Dans une chaîne ou un commentaire : rien ne s'ouvre.
109. **Paramètres** : `carnet.figure(` → les paramètres au-dessus de la ligne, `fig` en gras ;
    `, ` → `nom` en gras ; `titre=` → `titre`. Échap les cache.
110. **Avec Python** : « Exécuter » un script avec `import numpy as np`, puis taper `np.lin` →
    `linspace` (la première fois, une à trois secondes : « Python cherche… » ; ensuite aussitôt),
    `np.linspace(` → ses paramètres ; F1 sur `linspace` → sa documentation (en anglais) et
    « Documentation en ligne » ; la souris posée sur `plt` → la bulle. Après exécution,
    `ax.set_x` propose `set_xlabel` (les variables du dernier lancement servent).
111. **Erreur avant d'exécuter** : avec Python chargé, écrire `if x` sans « : » → après une
    seconde, la ligne est marquée dans la marge (orange) et le message s'affiche sous le code.
112. **Coloration** : mots-clés, chaînes (aussi `f"…{x:.2f}"` et les triples guillemets sur
    plusieurs lignes), commentaires, nombres, `@décorateurs`, `carnet.figure` ; défiler
    verticalement et horizontalement (lignes longues) : les couleurs restent sous le texte, le
    curseur et la sélection tombent juste, numéros de ligne alignés. Sur le téléphone : pareil,
    « Proposer » et « ? Doc » sous le code remplacent Ctrl+Espace et F1, un toucher prend une
    proposition. Un script de 1 000 lignes : la frappe reste fluide.
113. **Lire un Excel dans Python** : un dossier du PC avec un `.xlsx` → script
     `pd.read_excel(carnet.donnees("python:abc.xlsx"))` → « Exécuter » : le tableau s'affiche
     (la première fois, « Téléchargement… » un peu plus long). Pareil hors connexion ensuite.
