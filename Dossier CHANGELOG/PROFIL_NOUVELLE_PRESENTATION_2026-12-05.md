# Mon profil : nouvelle présentation (2026-12-05)
Objectif : remplacer la présentation de « Mon profil » par la maquette fournie par l'utilisateur.
Réalisé : fil d'Ariane, carte d'identité, onglets en pastilles, bloc période avec exports (journal), synthèse d'activité.
Données réelles uniquement (/me/profile/*). Fonctions existantes conservées.
Non repris de la maquette : chiffres d'exemple, badge QR (factice), code PIN (inexistant), « Fiabilité 100 % », en-tête / bouton éclair / barre basse (gérés par l'application).
Fichiers : public/ext-my-profile.js, public/ext-my-profile.css, public/index.html, public/sw.js.
Tests : my-profile-static 8/8, my-profile-unit 11/11, sw-coherence 8/8 ; rendu 390 px avec API simulée et sans la feuille de style globale.
Non vérifié : rendu réel sur le site, mode sombre, npm test (dépendances absentes).
Livraison : commit local ; push refusé (accès GitHub absent). Non déployé.
