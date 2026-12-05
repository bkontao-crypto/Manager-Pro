# Mon profil : onglets coupés (2026-12-05)
Signalement : capture utilisateur sur téléphone.
Cause : public/ext-pompiste-home.js injectait un style global `.pp-tabs` (max-width 62 %, bordure) qui touchait les autres onglets.
Correction : style limité à `#pp-tabs` ; onglets de « Mon profil » sur plusieurs lignes. Versions v=5 / v=4, sw.js régénéré.
Tests : my-profile-unit 11/11, my-profile-static 8/8, sw-coherence 8/8 ; rendu 390 px clair/sombre simulé avec le style fautif d'origine inclus puis corrigé.
Non vérifié : téléphone réel, accueil pompiste après correction, npm test.
Retour arrière : git revert -m 1 de la fusion (version précédente e0cc11b).
