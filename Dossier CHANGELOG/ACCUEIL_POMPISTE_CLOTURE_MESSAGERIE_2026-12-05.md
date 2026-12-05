# Accueil pompiste : boutons du quart et tuile Messagerie (2026-12-05)
Demande : bouton « Clôturer le quart » identique à la maquette fournie ; ajouter une tuile Messagerie.
Réalisé (public/ext-pompiste-home.js v=6) : style des boutons du quart repris de la maquette ; tuile Messagerie (si la vue est autorisée) ; fonds des cartes corrigés en mode sombre (variable --c).
Inchangé : le bouton de clôture reste réservé au droit shift.close.
Tests : sw-coherence et repo-hygiene OK ; rendu 390 px clair/sombre avec données simulées.
Non vérifié : site avec compte réel, npm test.
Retour arrière : git revert -m 1 de la fusion (version précédente 270214b).
