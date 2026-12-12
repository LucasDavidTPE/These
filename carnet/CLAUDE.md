# Carnet — l'outil de suivi de thèse au jour le jour

Application web installable (PC et téléphone) qui remplace, pour le quotidien, l'appli Windows
« Thèse » du reste de ce dépôt. Projet **séparé** : les règles du `CLAUDE.md` racine (Tauri, pas de
page web…) ne s'appliquent pas ici ; celles-ci, oui.

Lire `docs/SPEC.md` avant toute modification. Suivre `docs/ROADMAP.md` : ne travailler que sur la
phase demandée. Une décision de la SPEC qui paraît mauvaise va dans `docs/ROADMAP.md`
(« Questions »), elle n'est pas changée en silence.

## Utilisateur
- Doctorant en génie civil (chaussées aéronautiques, ENTPE), deux PC Windows et un téléphone.
- Interface et messages **en français**. Code, identifiants et commits en anglais.
- Veut le strict minimum, simple, rapide, qui marche partout et hors connexion.

## Pile (décidée)
Vite + React 19 + TypeScript, Vitest, ESLint. Dépendances d'exécution : pdf.js (lecteur), fflate
(Word), KaTeX (formules), Pyodide (Python dans le Carnet, accord du 11/12/2026, servi par le site
lui-même), Tesseract (OCR des PDF scannés, servi par le site) et pdf-lib (copie d'un PDF avec son
texte) — les lourdes chargées à la demande. Aucune autre sans raison forte
(le site doit rester léger). Pas de serveur : site statique + API GitHub.

## Règles d'architecture
- `src/core` : TypeScript pur, sans React ni DOM ni stockage du navigateur, 100 % testé sous Node
  (règle ESLint). Toute logique y va ; les pages React restent minces.
- `src/platform` : ce qui touche au navigateur (IndexedDB, localStorage, service worker, fichiers).
- Données de l'utilisateur : petits fichiers texte (Markdown, JSON) dans un **dépôt GitHub privé**,
  un fichier par objet, **formats de l'ancienne appli conservés** (journal, planning, références…).
  Les gros fichiers (PDF, Word, données brutes) ne vont **jamais** dans le dépôt.
- Le réseau : `api.github.com` (une fois le dépôt relié) et `api.crossref.org` (seulement sur un
  clic, accord du 05/12/2026) ; rien d'autre (politique CSP du site publié).
- Rien n'est jamais effacé sans trace : suppression = historique git, ou dossier `.supprimes`.

## Commandes
```
cd carnet
npm install
npm run test && npm run lint && npm run typecheck
npm run test:python    # outil Python carnet.py
npm run build && npm run test:e2e    # navigateur : 23 pages × téléphone et PC, accessibilité, hors connexion
npm run dev            # http://localhost:5173/?demo pour des données de démonstration
npm run build          # site statique dans dist/
```

## Définition de « terminé »
Tests verts, lint et typage propres, `docs/A_TESTER_MANUELLEMENT.md` à jour, case cochée dans
`docs/ROADMAP.md`, vérifié dans un navigateur (taille téléphone et PC, thème sombre). Une fonction
visible pour l'utilisateur : version de `package.json` relevée et une phrase dans
`src/core/news.ts` (« Quoi de neuf »).
