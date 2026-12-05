# Accueil pompiste : recherche d'un quart par date (2026-12-05)
Demande : champ date à côté de la date du jour pour retrouver un quart passé.
Réalisé (public/ext-pompiste-home.js v=7) : champ date, liste des quarts du jour choisi (GET /shifts?from&to existant), bouton « Rapport » pour les quarts fermés, fermeture. Aucun changement serveur ni de droits.
Tests : sw-coherence OK, contrôle de syntaxe ; rendu 390 px avec données simulées.
Non vérifié : compte réel, ouverture du rapport, npm test.
Retour arrière : git revert -m 1 de la fusion (version précédente 53415bb).
