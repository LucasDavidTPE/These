# Carnet

Le carnet de thèse au jour le jour : la note du jour et ses tâches, la semaine, les échéances, les
captures rapides, la recherche. Une application web installable, sur le PC comme sur le téléphone,
qui marche hors connexion. Les données sont des fichiers texte dans un dépôt GitHub privé.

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
   appli) doit avoir *Contents : Read and write* sur `These-versions`. Sinon, voir
   `docs/MISES_A_JOUR.md` à la racine.
2. Après la première publication réussie (onglet *Actions* → **carnet** → job **publier** vert),
   dans `These-versions` : *Settings → Pages → Build and deployment → Source : Deploy from a branch
   → gh-pages / (root) → Save*.

Ensuite, chaque push qui touche `carnet/` sur `main` ou sur la branche de travail du Carnet publie
la nouvelle version : rien à cliquer. (Le bouton *Run workflow* n'apparaît sur GitHub que lorsque le
workflow est sur la branche principale.) Les appareils prennent la nouvelle version à la réouverture
suivante, en ligne.

## Développer

```
cd carnet
npm install
npm run dev                                   # http://localhost:5173/?demo
npm run test && npm run lint && npm run typecheck
npm run build                                 # dist/
```
