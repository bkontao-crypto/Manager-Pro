# Mon profil : nouvelle présentation (2026-12-05)
Objectif : remplacer la présentation de « Mon profil » par la maquette fournie par l'utilisateur.
Réalisé : fil d'Ariane, carte d'identité, onglets en pastilles, bloc période avec exports (journal), synthèse d'activité.
Données réelles uniquement (/me/profile/*). Fonctions existantes conservées.
Non repris de la maquette : chiffres d'exemple, badge QR (factice), code PIN (inexistant), « Fiabilité 100 % », en-tête / bouton éclair / barre basse (gérés par l'application).
Fichiers : public/ext-my-profile.js, public/ext-my-profile.css, public/index.html, public/sw.js.
Tests : my-profile-static 8/8, my-profile-unit 11/11, sw-coherence 8/8 ; rendu 390 px avec API simulée et sans la feuille de style globale.
Non vérifié : rendu réel sur le site, mode sombre, npm test (dépendances absentes).
Livraison : commit local ; push refusé (accès GitHub absent). Non déployé.

## Reprise sur le dépôt officiel (2026-12-05)
Patch appliqué sans conflit sur `30c6836`. Ajout : marge sous la synthèse. Rendu 390 px clair et sombre avec les feuilles de style réelles et API simulée : sans erreur ni débordement.
Non vérifié : npm test (dépendances absentes). Retour arrière : annuler les commits postérieurs à `30c6836`.
Livraison : fusionné dans `main` (`02f275d`), déployé sur Render le 2026-12-05 (live). Page « Mon profil » connectée non contrôlée sur le site.
