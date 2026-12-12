# Feuille de route — Carnet

Une phase par session (ou petite série de sessions). Terminée quand les tests sont verts, le lint
et le typage propres, `A_TESTER_MANUELLEMENT.md` à jour, et le rendu vérifié (téléphone, PC, sombre).

## C1 — Socle et quotidien ✔ (0.1.0, 28/11/2026)
- [x] Projet `carnet/` séparé de l'ancienne appli (lint, typage, CI Windows ne le touchent pas)
- [x] Cache local (IndexedDB) + dépôt GitHub privé : synchronisation récupérer/envoyer, un commit
      par envoi, conflits rangés dans `.conflits/`, hors connexion, dépôt vide initialisé
- [x] Formats de l'ancienne appli : journal, planning (éléments, catégories, `.supprimes`)
- [x] Aujourd'hui, Semaine, Échéances, Journal, Capturer + Boîte, Recherche, Réglages, À régler
- [x] « Ajouter à Outlook » (.ics) sur un élément du planning
- [x] Reprise de l'espace de l'ancienne appli (fichiers texte légers, relançable)
- [x] Appli installable (manifeste, icônes, service worker), thème sombre, démonstration `?demo`
- [x] Politique CSP : le site ne parle qu'à GitHub
- [x] Workflow `carnet` : tests et construction à chaque push, publication sur demande
- [ ] Premier essai sur les vrais appareils (voir `A_TESTER_MANUELLEMENT.md`)

## C2 — Bibliothèque (lecture) ✔ (0.2.0)
- [x] Références reprises (`bibliotheque/references/BIB-*.json`) : étagères (à lire, en cours, lues,
      toutes), filtre, fiche ; statut, priorité, mois du plan, date de lecture ; les champs que le
      Carnet ne connaît pas sont gardés tels quels à l'écriture
- [x] Formules de l'ancienne appli (citation, état, score, temps, mois du plan) portées à
      l'identique : 0 écart sur 20 000 références tirées au hasard
- [x] « À lire » dans Aujourd'hui (en cours, puis les trois meilleurs scores)
- [x] Photos des pages annotées (téléphone : appareil photo), réduites à 1600 px ; téléchargées
      seulement quand on les affiche
- [x] Paragraphes pour l'état de l'art (tapés ou dictés), par thème ; brouillon par thème
      (citations lisibles, liste des références), copié ou téléchargé en Markdown
- [x] Nouvelle référence (clé, numéro BIB suivant) ; commentaire et fiche de lecture
- [x] PDF : sur le PC, dossier des fichiers choisi une fois (accès en lecture), « Ouvrir le PDF »
- [x] Zotero (0.15.0) : export RIS (macro ExporterRIS) et BibTeX de l'ancienne appli portés tels
      quels (0 écart sur 2 000 bibliothèques au hasard) ; contrôle des doublons ; import d'un export
      de Zotero (BibTeX, RIS, CSL JSON) sans doublon. Par fichier : l'envoi direct par l'API Zotero
      de l'ancienne appli n'est pas repris (le site ne parle qu'à GitHub)
- [x] Demandes de documents (0.7.0) : date limite d'envoi, relance, alerte (formules de l'ancienne
      appli, 0 écart sur 20 000 cas) ; « Envoyée aujourd'hui » ; rappel dans Aujourd'hui
- [x] Pistes de l'ancienne appli (0.11.0) : liste, statut, « Trouvé : ajouter la référence » qui crée
      la référence et la relie ; pistes et demandes dans la recherche

## C3 — Manuscrits ✔ (0.4.0)
- [x] Cœur Word de l'ancienne appli porté tel quel (`src/core/word/` : lecture .docx, inventaire,
      fusion, plan, versions) avec ses tests et son manuscrit d'exemple ; seuls les imports changent
- [x] Plans repris (`manuscrits/<projet>/manuscrit.json`) : ordre, genre, statut, objectif de mots,
      ajout de parties (fichiers choisis dans un dossier connu), retrait
- [x] Dossiers sur ce PC par racine (`espace`, `onedrive`, …), accès donné une fois (lecture et
      écriture) ; fichiers Word jamais modifiés
- [x] « Analyser les fichiers Word » : mots, « à rédiger », commentaires non résolus, modifications
      suivies, figures, citations Zotero, plan des titres ; résumé gardé dans `etat.json` (visible
      sur le téléphone)
- [x] Versions : copie datée du .docx dans le dossier « espace » (comme l'ancienne appli), fiche
      dans le dépôt ; « modifié depuis la dernière version » ; ouvrir une version
- [x] « Générer le document » : fusion (repères du document maître ou à la suite), rapport et
      avertissements, écrit dans `manuscrits/<projet>/sorties/` ; testé de bout en bout dans un
      navigateur sur le manuscrit d'exemple
- [x] Code Word chargé seulement à l'ouverture d'un manuscrit (115 Ko au lieu de 134 Ko au départ)
- [x] Retours reçus (0.8.0) : Word relu (commentaires, modifications suivies) ou PDF annoté (notes,
      surlignages) ; remarques relevées (code de l'ancienne appli et ses tests), partie reconnue
      d'après le nom du fichier, fichier copié dans le dossier « espace » ; chaque remarque à
      traiter / traitée / refusée avec une note, même depuis le téléphone ; compteur par partie ;
      pdf.js chargé seulement pour un PDF

## C4 — Campagnes et scripts Python ✔ (0.3.0)
- [x] Campagnes de l'ancienne appli reprises (`campagnes/<slug>/campagne.json`, essais, notes) ;
      statut modifiable (champs inconnus gardés) ; nouvelle campagne
- [x] Carnet de bord : notes datées (même format que l'ancienne appli), tapées ou dictées
- [x] Outil Python `carnet.py` (un fichier, sans dépendance) : `carnet.donnees("racine:chemin")`
      (racines par PC : clé USB, disque), `carnet.figure(fig, "nom")` (SVG + fiche : script, ligne,
      date, poste, données), `carnet.envoyer()` (git add/commit/push, ne fait jamais échouer le
      script) ; installé dans le dépôt d'un clic depuis le Carnet ; testé (unittest, matplotlib réel)
- [x] Galerie des figures d'une campagne, fiche de la figure, « Ouvrir le script dans VS Code » à
      la bonne ligne (dossier du dépôt indiqué dans Réglages), « Copier la commande »
- [x] « Nouveau script » : modèle prêt (outil trouvé, données par racine, figure, envoi)
- [x] Recherche : campagnes, notes d'essais, figures

## C5 — Outlook ✔ (0.5.0)
- [x] Lecture du calendrier publié (.ics) : récurrences (jour, semaine avec jours, mois, année ;
      intervalle, nombre, fin, exceptions), occurrences déplacées ou annulées, journées sur
      plusieurs jours, heures UTC ; testé sur un agenda au format Outlook
- [x] Relais : tâche GitHub dans le dépôt de données (secret `OUTLOOK_ICS`), toutes les 2 h en
      journée en semaine, commit seulement si l'agenda a changé ; guide et texte à copier dans
      Réglages → Agenda Outlook
- [x] Affichage en lecture seule dans Aujourd'hui et la Semaine (marqué « Outlook »)
- [ ] Synchro dans les deux sens (seulement si l'école autorise l'accès d'une appli au calendrier)

## Ajouts (0.6.0)
- [x] « Ajouter à Outlook » ouvre Outlook sur le web sur l'évènement pré-rempli (plus de fichier à
      importer) ; compte école ou personnel dans Réglages ; .ics en secours
- [x] « Planifier une séance de lecture » depuis une référence : rendez-vous « Lire … » au prochain
      quart d'heure (jamais le week-end), durée = temps de lecture estimé, lié à la fiche ; séances
      prévues affichées sur la fiche
- [x] Sauvegarde : tout le carnet en un .zip (mêmes dossiers que le dépôt), depuis Réglages
- [x] Démo générique et site non indexé par les moteurs de recherche

## Travail de nuit (28–29/11/2026)

**À lire ce matin.** Le Carnet est passé de 0.7 à 0.38 cette nuit ; tout est publié sur le site
(chaque envoi passe les tests, puis se publie tout seul). En bref :
- *Lectures* : fiches de lecture **imprimées avec code QR** (scanner après lecture → photos des
  pages annotées), **Zotero** dans les deux sens (fichier .ris/.bib/.json, sans doublon), pistes,
  le **classeur Excel** de bibliographie importé directement (avec l'**objectif du mois**, les
  **axes**, ce qu'**apporte** chaque référence et ses « voir aussi »), **état de l'art en Word**,
  références à copier, brouillon de mail pour les demandes.
- *Planning* : la **Frise** de toute la thèse (le Gantt de l'ancienne appli), « **Aller à…** » (Ctrl+K),
  **comptes rendus de réunion** dont les actions vont aux tâches du jour, éléments à **glisser**
  d'un jour à l'autre, semaine **imprimable** en A4 paysage.
- *Téléphone* : **partager** un article depuis le navigateur (Android) → capture → référence en
  deux gestes ; raccourcis de l'icône.
- *Labo* : les **essais** se notent depuis le téléphone (démarré, terminé, valide/écarté), ou
  depuis un script Python (`carnet.essai`, `carnet.note`).
- *Suivi* : bilan de la semaine pour le directeur, tableau de bord avec **une année de travail**
  jour par jour, la **courbe de rédaction** face à l'objectif avec le **rythme** à tenir, et le **rapport d'avancement
  pour le comité de suivi** en Word, tiré des notes.
- *Sûreté* : **versions précédentes** et **fichiers supprimés** à remettre, conflits entre appareils
  **fusionnés** d'un geste, **hors connexion complet**, rapide avec **trois ans de données** (mesuré),
  accessibilité vérifiée.
- *Vérifié* : 328 tests, et à chaque envoi un navigateur qui ouvre 23 pages sur téléphone et PC
  (clair/sombre, accessibilité), coupe le réseau, charge trois ans de données, et simule GitHub
  (historique, deux appareils en conflit, import du vrai classeur de bibliographie).

À essayer en premier : ouvrir le Carnet (la carte « Quoi de neuf » d'Aujourd'hui fait le tour), `?demo` sur le site, puis `docs/A_TESTER_MANUELLEMENT.md` (sections
du bas). Rien n'a été fusionné dans la branche principale (PR #21 ouverte, à ta décision).

- [x] Retours reçus sur les manuscrits (0.8.0)
- [x] « Bien démarrer » : les étapes de mise en route restantes, dans Aujourd'hui
- [x] Bilan de la semaine (0.9.0) : travail fait (tâches cochées, une seule fois), lectures,
      paragraphes, notes d'essais, figures, versions et retours, mots écrits, demandes envoyées,
      notes du journal, semaine prochaine ; texte à copier, mail pré-rempli, copie gardée dans
      `bilans/AAAA-Sxx.md`
- [x] Tableau de bord (0.10.0) : prochaine action, avancement de la rédaction, plan de lecture mois
      par mois avec la charge, campagnes, échéances à 3 mois ; formules du tableau de bord de
      l'ancien classeur (0 écart sur 2 000 bibliothèques tirées au hasard)
- [x] Solidité : synchronisation à trois appareils au hasard (40 scénarios : tous convergent, aucune
      écriture perdue) ; test dans un navigateur à chaque envoi (19 pages × téléphone et PC, sans
      erreur ; cocher, capturer, planifier, lire, garder le bilan) ; vues gardées en mémoire tant
      que rien ne change (une page qui se redessine ne relit plus les fichiers)
- [x] Pistes (0.11.0)
- [x] Frise (0.12.0) : le Gantt de l'ancienne appli porté tel quel (mise en page, export SVG, ses
      tests) ; glisser pour déplacer ou allonger sur PC ; jauge d'avancement et prochain jalon
- [x] Fiches de lecture imprimées (0.13.0) : une page A4 par référence à agrafer sur l'article,
      avec un code QR qui ouvre la référence sur le téléphone, aux photos des pages annotées ;
      une référence ou toute l'étagère. Code QR fait maison (pas de dépendance), identique module
      par module à la bibliothèque Python « qrcode » (56 cas), 300 liens au hasard tous relus
- [x] État de l'art dans Word (0.14.0) : tout ou un thème en .docx (Titre 1 par thème, paragraphes,
      références citées) ; relu par le lecteur Word de l'ancienne appli, python-docx et LibreOffice
- [x] Hors connexion complet (0.14.1) : le service worker est écrit à la construction avec la liste
      des fichiers de la version (téléchargés à l'installation : les pages jamais ouvertes marchent
      hors connexion), les caches des anciennes versions sont supprimés ; testé en CI (mode avion)
- [x] Démarrage plus léger (0.14.2) : pages peu fréquentes, fiches imprimées et données de
      démonstration chargées à l'ouverture ; fichier principal 433 → 332 Ko (137 → 105 Ko compressé)
- [x] Zotero (0.15.0) : voir C2
- [x] « Aller à… » (0.16.0) : Ctrl+K sur PC, pages, références, campagnes, notes… et dates
- [x] Une année de travail (0.17.0) : calendrier d'activité du tableau de bord, tiré des fichiers
- [x] Accessibilité (0.17.1) : toutes les pages passent les contrôles WCAG 2 A/AA d'axe-core, en
      thème clair et sombre, à chaque envoi (CI) ; contraste du gris discret relevé
- [x] Essais au labo (0.18.0) : ajouter un essai, « Démarré » / « Terminé », validité et motif,
      fiche de l'éprouvette, depuis le téléphone (format essai.json de l'ancienne appli, champs
      inconnus gardés) ; les essais de la semaine dans le bilan
- [x] Historique (0.19.0) : versions précédentes d'une note ou d'une référence, fichiers supprimés
      récemment, à remettre (lu dans l'historique GitHub, à la demande) ; testé dans un navigateur
      contre un GitHub simulé (synchronisation, version remise, fichier remis)
- [x] Deux appareils en conflit, testé dans un navigateur (0.19.0) : PC et téléphone changent la même
      note sans réseau ; au retour, une version gardée, l'autre rangée dans « À régler », rien perdu
- [x] Lire et annoter les PDF (0.40.0) : voir « Bibliothèque annotée » plus bas
- [x] PDF sur kDrive (0.39.0) : lien kDrive privé par référence, ouvert partout (téléphone compris) ;
      lien de partage public signalé. L'API kDrive n'accepte pas d'appels depuis le site (vérifié le
      29/11, même avec une application OAuth déclarée) : pas d'ouverture directe ni de liste des fichiers
- [x] Recherche par genre (0.38.0) : filtre des résultats par genre, avec leur nombre
- [x] Tâches récurrentes (0.37.0) : `journal/recurrentes.json`, ajoutées à la note d'un jour quand
      elle commence, les jours choisis
- [x] Figures (0.36.0) : passer d'une figure à l'autre, télécharger le SVG
- [x] Apport, voir aussi, accès (0.35.0) : champs du classeur montrés sur la fiche (plus de 80 % des
      « voir aussi » reliés à une référence sur le vrai classeur), sur la fiche imprimée, cherchables
- [x] Lectures par axe (0.34.0) : filtre par axe de la thèse sur les étagères
- [x] Objectif du mois (0.33.0) : objectifs du plan de lecture et axes de la thèse, repris des
      paramètres du classeur (vérifié sur le vrai classeur)
- [x] Imprimer (0.32.0) : la semaine en A4 paysage, le bilan et le rapport, sans les menus
- [x] Rythme de rédaction (0.31.0) : mots par jour ouvré pour atteindre l'objectif à la fin de la
      rédaction prévue au planning
- [x] Déplacer dans la semaine (0.30.0) : glisser un élément sur un autre jour (PC), boutons de
      décalage dans sa fiche (téléphone) ; règle de déplacement de l'ancienne appli
- [x] Copier une référence, écrire une demande (0.29.0) : ligne bibliographique ou BibTeX dans le
      presse-papiers ; brouillon de mail pour une demande de document
- [x] Capture → référence (0.28.0) : titre, lien et DOI repris d'une capture de la Boîte
- [x] Partager vers le Carnet (0.27.0) : cible de partage Android (titre, lien, texte → capture
      pré-remplie), raccourcis de l'icône (Capturer ouvre la capture)
- [x] Classeur Excel de bibliographie (0.26.0) : lu par l'importeur de l'ancienne appli porté tel
      quel (lecteur xlsx, modèle, import) ; testé sur le vrai classeur (179 références, citations
      identiques à celles calculées par Excel) ; réimport sans écraser ce qui a changé
- [x] Quoi de neuf (0.25.0) : après une mise à jour, les nouveautés depuis la dernière version vue
      sur l'appareil, sur Aujourd'hui (comme l'ancienne appli) ; historique dans les Réglages
- [x] Compte rendu de réunion (0.24.0) : les actions écrites dans les notes d'un rendez-vous vont
      aux tâches du jour d'un geste (une seule fois, avec la date de la réunion)
- [x] Rapport d'avancement (0.23.0) : pour le comité de suivi ou le directeur, la période (depuis
      le dernier comité du planning) tirée des notes, en Word (titres, listes) ; frise en annexe
- [x] Trois ans de données (0.22.1) : `?demo=grand` (1 100 jours de journal, 700 références,
      400 éléments de planning, 300 paragraphes, 10 campagnes) ; sur un téléphone lent (processeur
      ×4 plus lent), toutes les pages en moins de 0,3 s, sauf le Journal (0,8 s → 0,15 s : les jours
      anciens à la demande, par mois) et la première recherche (1 s → 0,06 s : index préparé une
      fois, quand l'appli est au repos) ; budget vérifié à chaque envoi
- [x] Scripts qui tiennent le carnet (0.22.0) : `carnet.essai(...)` (fiche de l'essai, champs inconnus
      gardés) et `carnet.note(...)` (note datée, même nom de fichier que dans le Carnet) dans
      `carnet.py` ; le modèle de script les montre
- [x] Courbe de rédaction (0.21.0) : mots écrits au fil des analyses (`progression.json`, un point
      par jour), face à l'objectif, sur le tableau de bord
- [x] Régler un conflit (0.20.0) : différences ligne à ligne, « Fusionner » pour une note du jour
      (tâches des deux, cochées si cochées sur l'un ; les deux textes), « Garder l'autre version »

## Questions en attente (posées le 28/11/2026)
1. Téléphone : iPhone ou Android ?
2. Outlook : la section « Publier un calendrier » existe-t-elle sur le compte de l'école ?
   (décide le niveau 2)
3. Python : dans quoi les scripts sont-ils lancés (VS Code, Spyder, Jupyter) ? Qu'est-ce qui
   coinçait dans l'ancien carnet de campagne ?
4. ~~« Souverain »~~ — **réglé le 29/11/2026** : le dépôt GitHub privé garde les données du Carnet
   (journal, références, planning, notes, figures) ; kDrive garde les fichiers lourds ou
   sensibles (PDF de la biblio, manuscrits Word, données brutes), en dehors du dépôt.
5. « Faire la vidéo » : voulait dire dicter ?
6. ~~Crossref~~ — **réglé le 05/12/2026** : Lucas est d'accord. Le site peut interroger
   `api.crossref.org`, seulement sur un clic (« Compléter avec Crossref » dans Importer des PDF).
7. ~~Manuscrits~~ — **réglé le 05/12/2026** : un manuscrit = un seul fichier Word (thèse comme
   articles), titres en styles Titre 1/2/3 ; plus de fusion de parties pour les nouveaux
   documents (voir « Manuscrits, refonte »).

## Bibliothèque annotée (nuit du 4 au 5 décembre)

Demande : « un truc où je puisse prendre des notes sur les PDF et ensuite pouvoir facilement tout
trier, intuitif au possible ».

- [x] Modèle des notes (`src/core/annotations/`) : un fichier par référence,
      `bibliotheque/annotations/BIB-xxx.json` (clés en français comme le reste) ; positions en
      fractions de page (indépendantes du zoom et de l'appareil) ; empreinte du PDF annoté pour
      prévenir si un autre PDF est ouvert ; notes supprimées retenues pour qu'une fusion ne les
      ramène pas. Le PDF ne va jamais dans le dépôt
- [x] Lecteur (`#/lire/BIB-xxx`) : pdf.js chargé à la demande, pages dessinées près de l'écran
      seulement, couche de texte pour sélectionner ; sélection → cinq couleurs à sens fixe (1 à 5 au
      clavier), « + note » (N), « Copier » avec la référence et la page ; outils Zone (encadrer une
      figure, un tableau) et Note (épingle) ; panneau des notes (filtre par couleur, commentaire,
      étiquettes avec suggestions, couleur, supprimer, Ctrl+Z) ; recherche dans le PDF ; zoom ;
      reprend à la page quittée ; sur le téléphone, panneau en tiroir et barre de couleurs en bas
- [x] Le PDF gardé sur l'appareil (stockage du navigateur) après la première ouverture : choisir
      le fichier (téléphone : téléchargé depuis kDrive) ou le prendre dans le dossier « espace » (PC)
- [x] Notes de lecture (`#/notes`) : toutes les notes de la bibliothèque, recherche sans accents,
      filtres couleur / étiquette / axe / avec commentaire / référence (compteurs justes), regroupées
      par référence, couleur, étiquette ou date ; modifiables sur place ; « Voir dans le PDF »,
      « → Paragraphe d'état de l'art », copier ; export Markdown et Word des notes affichées
- [x] « Remplir la fiche de lecture » : chaque couleur dans sa rubrique de la fiche de l'ancienne
      appli (sans doublon si on recommence)
- [x] Sur la fiche d'une référence : « Lire et annoter », ses notes (lisibles sans le PDF, sur le
      téléphone) ; nombre de notes dans les Lectures ; « Notes » dans Ctrl+K
- [x] Deux appareils qui annotent le même PDF hors ligne : les notes sont réunies à la
      synchronisation, sans copie de conflit (testé)
- [x] Démo : un article fictif écrit pour l'occasion (`public/demo/Bernard2017.pdf`, fait par
      `scripts/demo-pdf.py`, reproductible) et ses notes ; test navigateur : sélectionner, surligner,
      commenter, étiqueter, retrouver dans les notes, remplir la fiche ; accessibilité des 3 pages
- [x] Reprendre les notes déjà dans un PDF (0.41.0) : surlignages, soulignés, barrés, commentaires
      et cadres d'Acrobat, Zotero, Edge, Okular… lus par pdf.js, avec le texte surligné ; couleur la
      plus proche des cinq (rouge → « Limite ») ; proposé une fois par PDF, sans doublon si on
      recommence, une note supprimée ne revient pas (testé avec pdf.js et dans le navigateur)
- [x] Étiquettes en lot (0.41.0) : ajouter ou retirer une étiquette sur toutes les notes affichées,
      renommer une étiquette partout ou la fusionner dans une autre
- [x] Les notes de lecture dans la Recherche (genre « Note de lecture », ouvre le PDF à la note)
- [x] Tableau de la littérature (0.42.0) : références × étiquettes (ou couleurs), nombre de notes par
      case, intensité selon le nombre, case vide = trou ; une case, une colonne ou un total ouvre les
      notes correspondantes ; sur le téléphone, les filtres défilent en rangées
- [x] Lecteur (0.42.1) : « Copier l'image » d'une zone (figure nette, ≈ 1 600 px pour la largeur de
      page ; téléchargée si le presse-papiers refuse) ; numéro de page à taper ; les pages loin de
      l'écran libèrent leur image (un PDF de 300 pages ne remplit plus la mémoire du téléphone)
- [x] De la lecture à l'écriture (0.43.0) : « Passages à citer » dans l'État de l'art (notes violettes
      dont le passage n'est dans aucun paragraphe de la référence, accents et espaces ignorés),
      « → Paragraphe » prérempli ; le Bilan de la semaine compte les passages annotés par référence
      et reprend jusqu'à six remarques
- [x] Lecteur (0.43.1) : mode « Nuit » (pages inversées, retenu sur l'appareil) ; J / K pour aller
      d'une note à la suivante / précédente
- [x] Grille de lecture (0.44.0) : Tableau → « Extraits » (trois passages par case, couleur en marge,
      « + N autres » ouvre la case) ; « Excel » : CSV point-virgule avec BOM, une ligne par
      référence, les notes de chaque case en entier ; la colonne de contenu ne déborde plus de l'écran
- [x] Sommaire et reprise (0.45.0) : signets du PDF (trois niveaux, page et hauteur visée), la partie
      lue surlignée, le nombre de notes par partie ; « Reprendre p. N / total » sur la référence
      (page atteinte sur cet appareil) ; le PDF de démonstration a un sommaire (même empreinte)
- [x] Raccourcis du lecteur (0.45.1) : « ? » (aide, bouton sur PC), Ctrl+F et / → recherche dans le
      PDF, + / − → zoom
- [x] Étiquettes suggérées (0.46.0) : étiquette écrite dans le passage, étiquettes des notes qui
      partagent des mots rares (pondérés par leur rareté), celles des notes voisines du même PDF ;
      trois au plus, un clic les ajoute. Aujourd'hui : « À relire » (une note de plus de deux
      semaines, commentée, à citer ou critique ; une par jour) et « reprendre p. N » des lectures en cours
- [x] Noms des couleurs (0.47.0) : `bibliotheque/couleurs-notes.json` (seuls les noms changés),
      Réglages → Couleurs des notes de lecture ; lecteur, notes, tableau, recherche, Markdown, Word,
      fiche (la rubrique reste liée à la couleur)
- [x] Références proches (0.48.0) : sur la fiche, les références qui partagent des étiquettes
      (pondérées par leur rareté) et des mots rares des passages ; quatre au plus, étiquettes communes affichées
- [x] Surligneur au doigt (0.49.0, écrans tactiles) : la sélection suit le doigt (position du texte
      sous le doigt, sélection du navigateur bloquée), arrondie aux mots ; un toucher sans glisser
      choisit la note sous le doigt
- [x] Recherche dans le texte des PDF (0.50.0) : sur demande, dans les PDF gardés sur l'appareil
      (texte lu une fois puis gardé, effacé avec le PDF), accents et majuscules ignorés, coupures de
      ligne après un trait d'union recollées ; le lecteur s'ouvre à la page avec `?q=`
- [x] Filtre des Lectures (0.50.1) : aussi par les étiquettes des notes et l'apport de la référence
- [x] Plan du PDF (0.51.0) : « Plan » remplace « Sommaire » et existe pour tout PDF : sommaire s'il y
      en a un, puis les pages en miniature (dessinées en arrivant à l'écran, inversées en mode nuit)
      avec les couleurs des notes de chaque page
- [x] Citer un passage (0.51.1) : « Copier » donne « passage » (Auteurs, année, p. N), en texte et en
      HTML (passage en italique) pour Word
- [x] Trier les notes (0.52.0) : Notes → « Trier », les notes sans étiquette une à une (étiquettes
      proposées sous 1–9, remarque, couleur, Entrée / ← →), filtre « Sans étiquette »
- [x] Plan de rédaction (0.53.0) : `#/plan`, parties sur 3 niveaux, notes rangées et ordonnées
      (clic, glisser, feuille au téléphone), plan collé ou tiré des étiquettes, Word et Markdown
- [x] « → Plan… » sur une note ouverte (lecteur, Notes, Trier) (0.53.1)
- [x] « À lire pour cette partie » dans le plan (0.54.0) : références non lues, mots communs
      (titre, apport) avec la partie et ses notes, les mots rares d'abord
- [x] Carte des étiquettes (0.55.0) : Notes → « Carte », bulles (nombre de notes) reliées par les
      notes et références communes, placement par forces déterministe, étiquettes sans chevauchement
- [x] Vues enregistrées des notes (0.56.0) : filtres + regroupement + affichage sous un nom,
      `bibliotheque/vues-notes.json`, chaque vue est aussi un lien `#/notes?…`
- [x] « Dans ton plan » sur la fiche d'une référence (0.56.1)
- [x] Ordre des Lectures (0.57.0) : priorité, annotées récemment, les plus annotées, année, auteur
      (gardé sur l'appareil)
- [x] « plan 1.2 » sur les notes déjà rangées (lecteur, Notes) (0.57.1)
- [x] Sélecteur de couleur lisible et animé (0.57.2) : nom de la couleur choisie, bulle au survol,
      flèches au clavier, animations coupées si « réduire les animations »

## Importer ses PDF (5 décembre)

Demande : « importer tous mes PDF d'avant, que les métadonnées soient trouvées et que ce soit
ouvrable d'un clic ; je reste sur OneDrive ».

- [x] Lectures → Importer des PDF (0.58.0) : un dossier du PC parcouru (sous-dossiers compris),
      chaque PDF relié à sa référence (nom de fichier, numéro ou clé dans le nom, DOI, titre),
      les autres proposés en nouvelles références remplies depuis le PDF (propriétés, XMP,
      première page), les champs devinés marqués à vérifier ; illisibles et doublons à part
- [x] Crossref sur demande (0.58.0) : DOI ou titre + premier auteur + année, rien d'autre ; CSP
      ouverte à `api.crossref.org`
- [x] `fichierPdf` : nom dans `bibliotheque/pdf/`, chemin dans « espace », ou `pdf:chemin` pour un
      dossier hors « espace » (racine « pdf », à choisir une fois par PC dans Réglages)
- [x] Passages lus par une IA (0.59.0) : consignes générées (format `carnet-lecture/1`, couleurs et
      leur sens, étiquettes en usage, liste des références et de leurs PDF ; copie dans
      `docs/CONSIGNES_IA_LECTURE.md`), réponse importée (fichier ou collée, tolérante), référence
      retrouvée par son numéro, le PDF qu'elle nomme, un numéro ou une clé dans le nom ; chaque
      citation placée dans le PDF par son texte (sur la page dite, puis ailleurs), tout de suite si
      le PDF est dans un dossier du PC, sinon à la première ouverture dans le lecteur


## Manuscrits, refonte (5 décembre ; accord de Lucas : un seul fichier, titres en styles Titre, articles en Word aussi)

Constat de Lucas : « très brouillon, très peu pratique ». Il écrit la thèse dans **un seul fichier
Word** ; le directeur relit en renvoyant **le Word annoté par mail**. Ce qui gênait : ajouter les
fichiers, ne pas voir ce que contenait une version, des retours mal rattachés (la partie était
devinée d'après le nom du fichier reçu, `partieProbable`).

Principe : un manuscrit = un dossier (kDrive ou OneDrive) choisi une fois par PC, avec un seul
`.docx` ; le Carnet lit ce fichier, ne l'écrit jamais. La fusion de parties n'est plus proposée
pour les nouveaux manuscrits (décision de SPEC à acter : « Manuscrits avec la fusion Word »).

```
These/                    ← dossier choisi une fois par PC
  These_Lucas_David.docx  ← le fichier où il écrit
  envois/2026-12-05_directeur.docx   ← copie figée de ce qui est parti
  retours/2026-12-12_directeur.docx  ← le Word annoté reçu, déposé par le Carnet
  .carnet/textes/2026-12-05.json     ← texte du manuscrit à une date (petit, pour comparer)
```

- [x] M1 Le manuscrit tel qu'il est (0.60.0) : plan lu dans les titres du Word (Titre 1/2/3), par
      chapitre et section : mots, « à rédiger », commentaires, figures, tableaux, citations ;
      analyse refaite seule à l'ouverture sur le PC si le fichier a changé (empreinte), sans
      bouton ; courbe d'avancement par chapitre ; objectif de mots par chapitre ; résumé dans le
      dépôt pour le téléphone (lecture seule). Anciens manuscrits à plusieurs parties : lisibles,
      proposés au passage à un seul fichier
- [ ] M2 Versions lisibles : texte du manuscrit gardé à chaque jour de travail (dans
      `.carnet/textes/`, jamais dans le dépôt) ; « Envoyer au directeur » fige une copie dans
      `envois/` ; « Ce qui a changé » entre deux dates ou depuis un envoi : mots ± par chapitre,
      paragraphes ajoutés, retirés, modifiés (mots changés surlignés), un clic par chapitre
- [ ] M3 Retours : « Ajouter un retour » prend le Word reçu où qu'il soit (Téléchargements…),
      le range dans `retours/`, le rattache au dernier envoi ; chaque commentaire et chaque
      modification suivie est placé dans **son chapitre et sa section d'après le document
      lui-même** (plus de devinette par le nom), avec le passage commenté ; « traité » à cocher ;
      « peut-être déjà traité » quand le passage commenté n'est plus dans le fichier actuel
- [ ] M4 Plan de rédaction relié : ses sections suivent les titres du Word ; sur chaque section,
      les notes de lecture rangées, l'avancement et les remarques à traiter

## Concentration (8 décembre ; demande de Lucas)

- [x] Minuteur façon Pomodoro (0.64.0) : page « Concentration », sessions et pauses réglables,
      grande pause toutes les N sessions, préréglages, enchaînement automatique au choix, son et
      notification en fin de phase, temps restant dans le menu, la barre du téléphone et le titre
      de l'onglet, barre d'espace ; sessions et minutes du jour. Sur l'appareil seulement
- [x] Barre de recherche dans le lecteur (0.65.0, demande du 08/12) : Ctrl+F, / ou la loupe ouvrent
      une barre sous les outils ; résultats pendant la frappe, tous surlignés dans les pages (le
      courant en orange), « 3 / 27 », Entrée / Maj+Entrée ou ↑ ↓, « Liste » pour les passages avec
      leur contexte, Échap ferme. Accents et majuscules ignorés, mots coupés en fin de ligne trouvés
- [x] Concentration reliée au journal (0.66.0, 10/12) : sujet de la session (tâche du jour ou
      texte), chaque session terminée notée dans la note du jour (`## Concentration`), donc sur tous
      les appareils ; bouton minuteur sur les tâches d'« Aujourd'hui », temps par tâche, par jour
      (Journal) et par semaine (Bilan)
- [x] Passe d'ergonomie (0.66.0, 10/12, « peaufiner l'UI/UX à fond ») : menu groupé qui tient sur
      un portable, sous-menu « Lectures » en pastilles, Semaine avec les périodes en barres sur les
      jours, Journal compact par mois (filtre, saut de mois, « 1er »), Tableau de bord (prochaine
      action cliquable, pluriels), tableau TSRST groupé par formulation, filtres des Notes repliés
      sur le téléphone, sommaire des Réglages, barre du lecteur sur le téléphone, « auj. » sur la Frise
- [x] 0.66.1 : le jeton gardé par le gestionnaire de mots de passe, « Reprendre mon carnet » après
      un effacement des données du navigateur, stockage persistant
- [x] 0.67.0 : nouveau look « Atelier » (polices Fraunces et Manrope hébergées, menu vert forêt,
      accent terracotta, accueil d'Aujourd'hui, couleurs par famille de pages, icône, thème sombre)
- [x] 0.68.0 : « Fermer la journée », rituel du soir (sort de chaque tâche restante, mot du soir,
      regard sur le prochain jour ouvré, trace `## Fermeture`)
- [x] 0.69.0 : Semaine en heures (blocs de tâches et de concentration, glisser, allonger, « À placer »,
      un jour à la fois sur le téléphone ; blocs hors de la Frise)
- [x] 0.70.0 : « Ta thèse en 2026 », rétrospective de l'année en cartes animées et affiche PNG à
      télécharger
- [x] 0.71.0 : formules TeX dans les notes (KaTeX chargé à la demande, aperçu en tapant, vraies
      équations dans les exports Word)
- [x] 0.72.0 : Lexique et notations (symboles lus dans les formules, « À définir », bulles dans
      les notes, liste des notations du manuscrit en Word) ; menu du PC qui tient sur un portable
- [x] 0.73.0 : liens `[[…]]` entre les notes (propositions en tapant, aperçu au survol, « Cité dans »
      sur les références, jours, campagnes, pistes et demandes, liens cassés signalés)
- [x] 0.74.0 : questions de recherche et hypothèses (pièces pour et contre depuis les notes de lecture,
      figures, références, jours ; état avec historique ; mentions à classer ; export Word)
- [x] 0.75.0 : Pupitre (une note dans sa page à côté de la liste, J / K, « Comparer » jusqu'à
      3 pages, aller-retour avec le lecteur, « Confronter » sur une hypothèse)
- [x] 0.76.0 : pupitre « travailler sur place » (note, étiquettes, couleur, hypothèse et plan ;
      surligner sur la page), menu réduit avec le pupitre et Ctrl+B, surlignages vérifiés et
      replacés sur le texte du PDF à la première ouverture
- [x] 0.77.0 : le pupitre en écrivant (plan de rédaction, sources d'un paragraphe de l'état de l'art
      éditable sur place, fiche, recherche), liens vers un passage `[[BIB-001/…]]`, aperçu de la
      page du passage au survol (appui long sur le téléphone)
- [x] 0.78.0 : confronter par thème (une colonne par article, une étiquette ou une hypothèse) et
      comparaisons gardées (`comparaisons/CMP-…`, « Garder » sur un thème ou le pupitre, « Ce que
      j'en retiens », `[[CMP-…]]`, pièce d'une hypothèse)
- [x] 0.79.0 : le PDF du manuscrit (exporté de Word, à côté du fichier ; recherche, zoom, « plus
      ancien que le Word ») et ses figures (légendes, résolution à la taille imprimée, une à une
      ou toutes en .zip avec `legendes.txt`)
- [x] 0.80.0 : la bibliographie d'un manuscrit (citations Zotero, Mendeley, EndNote du fichier
      Word retrouvées dans la bibliothèque, « Citée dans… » à la main, filtre « Citées dans » de
      Lectures, citations absentes ajoutées d'un clic) et l'archive .zip de ses PDF (numérotés,
      BibTeX, RIS, MANQUANTS.txt)
- [x] 0.81.0 : Python dans le Carnet (Pyodide servi par le site, ≈ 27 à 45 Mo au premier
      lancement puis hors connexion) : page Python (scripts du dépôt, éditeur, sortie, erreurs à
      leur ligne, « Arrêter »), données copiées à la demande depuis les dossiers du PC, figures
      enregistrées avec leur script, « Ouvrir le script » et « Relancer » depuis une figure ; le même
      script tourne dans VS Code
- [x] 0.82.0 : PDF scannés — reconnaissance du texte sur l'appareil (OCR Tesseract, chargé à la
      demande puis gardé hors connexion ; français, anglais ou les deux), texte cherchable,
      sélectionnable et surlignable comme un vrai calque texte, cherché avec les autres PDF ;
      « Enregistrer le PDF avec son texte » (copie aux mêmes pages, texte invisible, même
      empreinte) ; « C'est le même article, avec son texte » sur l'avertissement d'empreinte ;
      images des scans (JBIG2, CCITT, JPEG 2000) enfin dessinées par le lecteur
- [x] 0.83.0 : la source de chaque figure du manuscrit (« Source… » : script Python du Carnet,
      figure de `carnet.figure`, lien OneDrive d'un Excel ou d'un PowerPoint ouvert dans
      l'application de bureau par `ms-excel:` / `ms-powerpoint:`, fichier d'un dossier du PC, avec
      une note) dans `manuscrits/<projet>/figures-sources.json` ; une figure retrouvée d'une version
      du Word à l'autre (image, puis légende sans numéro, puis nom ; « image changée depuis ») ;
      graphiques Excel du Word reconnus comme figures, avec leurs données (.xlsx) ; objets
      incorporés à télécharger ; suggestion de la figure du Carnet à la légende proche ; « Plus
      ancienne que son script » ; bilan « n avec leur source · m sans », filtre, badges, sources
      dans `legendes.txt`
- [x] 0.83.1 : un clic sur le logo du menu le réduit ou le déploie
- [x] 0.83.2 : Semaine en heures par défaut, rendez-vous créés d'un clic ou d'un glisser sur une
      heure libre (quoi, où, catégorie, durée) ; type de document (`typeRis`) et classement
      (`classement` : Q1, A*, B…) facultatifs sur la fiche, pastilles, filtres et ordre dans Lectures ;
      filtre « Citées dans » des Notes de lecture, dans l'ordre de citation, pour le pupitre
- [x] 0.84.0 : supprimer, partout et sans rien perdre — « Supprimer… » en bas de la page de chaque
      objet (manuscrit, campagne, référence, note du jour, demande, piste, bilan, retour, version,
      note d'essai, essai, figure…), confirmation qui dit ce qui part et ce qui y renvoie encore ;
      « Annuler » juste après ; À régler → Supprimés récemment groupé par suppression, « Remettre »
      (historique git quand le fichier y est, sinon `.supprimes/<date>/`, journal
      `.supprimes/journal.json`) ; liens vers un objet supprimé : « supprimée » et « Remettre »
- [x] 0.85.0 : passages introuvables dans le PDF — recherche à peu près (mots changés par l'IA,
      OCR, appels de note, deux colonnes mêlées, deux pages, « […] », numéros de page imprimés),
      sans fausse place ; une raison et les mots proches pour chaque introuvable ; filtre
      « Introuvables dans le PDF (n) » dans Notes de lecture, « Vérifier tous mes PDF », lien du
      lecteur et du pupitre ; « Voir les mots proches » → « C'est ici », « Placer à la main »,
      « Chercher dans le PDF », « Laisser tel quel »
- [x] 0.86.0 : l'aide de Python dans le Carnet — documentation de `carnet` lue dans `carnet.py`
      lui-même (signature, explication, exemple, ce qui change dans le Carnet), onglet « Aide » de
      la page Python (recherche, « Insérer » l'exemple, « Bien démarrer », liens vers la
      documentation de numpy, pandas, matplotlib, scipy, Python) et page `#/python/aide`
      (Ctrl+K « aide python ») ; éditeur coloré ; propositions (Ctrl+Espace, après « . »),
      paramètres de l'appel, documentation au survol et F1 — `carnet` sans Python, le reste par
      jedi dans le worker de Python ; erreurs de syntaxe signalées avant d'exécuter
- [x] 0.86.1 : Python lit les fichiers Excel (`pd.read_excel`) : openpyxl et et-xmlfile (roues PyPI
      épinglées par leur sha256, servies par le site), xlrd pour les .xls ; chargés seulement si le
      script lit un Excel
