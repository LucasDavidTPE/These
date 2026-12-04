# Carnet

Le carnet de thèse au jour le jour : la note du jour et ses tâches, la semaine, les échéances, les
captures rapides, la recherche. Une application web installable, sur le PC comme sur le téléphone,
qui marche hors connexion. Les données sont des fichiers texte dans un dépôt GitHub privé.

## Ce qu'il fait

| | |
|---|---|
| **Quotidien** | Aujourd'hui (tâches, notes, agenda Outlook, à lire), Semaine, Échéances, Journal, Capturer (`n`), Boîte, Recherche (`/`), « Aller à… » (`Ctrl K`) |
| **Planning** | Frise de toute la thèse (le Gantt de l'ancienne appli, glisser pour déplacer, export SVG), « Ajouter à Outlook » pré-rempli |
| **Lectures** | Bibliothèque de l'ancienne appli (mêmes formules), lecteur de PDF pour surligner et annoter (cinq couleurs, remarques, étiquettes ; le PDF reste sur l'appareil), toutes les notes à trier et exporter, fiches, photos des pages annotées, fiches de lecture imprimées avec code QR, demandes de documents, pistes, Zotero (RIS / BibTeX dans les deux sens, doublons) |
| **État de l'art** | Paragraphes écrits ou dictés après chaque lecture, rangés par thème ; brouillon en Markdown ou en **Word** |
| **Essais** | Campagnes, carnet de bord, scripts Python (`carnet.py`) dont les figures SVG arrivent dans le Carnet |
| **Rédaction** | Manuscrits Word : plan, analyse, versions, fusion en un document, retours des relecteurs (Word ou PDF annoté) |
| **Suivi** | Tableau de bord (rédaction, plan de lecture, une année de travail jour par jour), bilan de la semaine pour le directeur |
| **Partout** | PC, téléphone, iPad ; hors connexion complet ; données = fichiers texte dans un dépôt GitHub privé, formats de l'ancienne appli |

- [Cahier des charges](docs/SPEC.md)
- [Feuille de route](docs/ROADMAP.md) (et questions en attente)
- [À tester à la main](docs/A_TESTER_MANUELLEMENT.md)

## Utiliser

1. Ouvrir `https://lucasdavidtpe.github.io/These-versions/` (ajouter `?demo` pour essayer avec des
   données fictives).
2. Réglages → **Dépôt de données** : suivre le guide (dépôt privé + jeton), « Relier ».
3. Réglages → **Reprendre les données de l'ancienne appli** : choisir le dossier `Espace`.
4. Installer : Edge → ⋯ → Applications → Installer ; téléphone → « Sur l'écran d'accueil ».

## Publier (une fois, puis à chaque version)

Le code reste dans le dépôt privé `These` ; seul le site construit (sans aucune donnée) est publié
sur la branche `gh-pages` du dépôt public `These-versions`.

Une fois :
1. Le secret `RELEASES_TOKEN` du dépôt `These` (déjà utilisé pour les mises à jour de l'ancienne
   appli) doit être un jeton **valide** avec *Contents : Read and write* sur `These-versions`.
   S'il a expiré : github.com → photo → *Settings* → *Developer settings* → *Personal access
   tokens* → *Fine-grained tokens* → *Generate new token* (dépôt `These-versions` seulement,
   *Contents : Read and write*), puis dépôt `These` → *Settings* → *Secrets and variables* →
   *Actions* → `RELEASES_TOKEN` → *Update*. Relancer ensuite le job (*Re-run jobs*).
2. Après la première publication réussie (onglet *Actions* → **carnet** → job **publier** vert),
   dans `These-versions` : *Settings → Pages → Build and deployment → Source : Deploy from a branch
   → gh-pages / (root) → Save*.

Ensuite, chaque push qui touche `carnet/` sur la branche principale du dépôt ou sur la branche de
travail du Carnet publie
la nouvelle version : rien à cliquer. (Le bouton *Run workflow* n'apparaît sur GitHub que lorsque le
workflow est sur la branche principale.) Les appareils prennent la nouvelle version à la réouverture
suivante, en ligne.

## Développer

```
cd carnet
npm install
npm run dev                                   # http://localhost:5173/?demo
npm run test && npm run lint && npm run typecheck
npm run build && npm run test:e2e            # navigateur : toutes les pages, téléphone et PC, hors connexion
npm run test:python                           # outil carnet.py
```
