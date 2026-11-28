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
- [ ] Zotero : ce qui reste utile de « Mettre à jour Zotero » (à préciser avec Lucas)
- [ ] Demandes de documents et pistes de l'ancienne appli (gardées dans les fichiers, pas affichées)

## C3 — Manuscrits
- [ ] Plan des documents (`manuscrits/<doc>/manuscrit.json`) repris ; parties `.docx` dans le
      dossier synchronisé (accès au dossier sur le PC)
- [ ] Par partie : mots, consignes « À rédiger », commentaires, modifications suivies
- [ ] Versions nommées (« envoyée au directeur le … ») ; l'historique automatique reste celui de
      Word / du dossier synchronisé
- [ ] Fusion Word (portage du cœur de l'ancienne appli, mêmes tests de validité)

## C4 — Campagnes et scripts Python
- [ ] Fiches de campagne et notes reprises
- [ ] Petit module Python : `carnet.figure(fig, "nom")` enregistre le SVG dans la campagne, avec le
      script, la date et les données utilisées dans le fichier
- [ ] Galerie des graphes d'une campagne ; ouvrir le script dans VS Code ; données brutes trouvées
      par racine (clé USB ou disque, réglée une fois par PC)

## C5 — Outlook
- [ ] Lire le calendrier Outlook publié (lien ICS) via un petit relais, l'afficher dans Aujourd'hui
      et la Semaine

## Questions en attente (posées le 28/11/2026)
1. Téléphone : iPhone ou Android ?
2. Outlook : la section « Publier un calendrier » existe-t-elle sur le compte de l'école ?
   (décide le niveau 2)
3. Python : dans quoi les scripts sont-ils lancés (VS Code, Spyder, Jupyter) ? Qu'est-ce qui
   coinçait dans l'ancien carnet de campagne ?
4. « Souverain » : données qui t'appartiennent et survivent à la thèse, ou hébergement européen ?
   (décide si le dépôt reste sur GitHub ou part sur Codeberg / un GitLab)
5. « Faire la vidéo » : voulait dire dicter ?
