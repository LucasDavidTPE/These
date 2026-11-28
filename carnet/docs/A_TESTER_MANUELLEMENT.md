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
- [ ] « Ajouter à Outlook » sur le PC : Outlook propose l'évènement, à la bonne heure.
- [ ] « Ajouter à Outlook » sur le téléphone : le calendrier propose d'ajouter l'évènement.

## Divers
- [ ] Touche `n` (capturer) et `/` (rechercher) sur le PC.
- [ ] Dicter une capture avec le micro du clavier du téléphone.
- [ ] Thème sombre (réglage du système, puis Réglages → Thème).
- [ ] Après une mise à jour publiée, l'appli installée montre la nouvelle version (numéro en bas des
      Réglages) dès la réouverture en ligne.
