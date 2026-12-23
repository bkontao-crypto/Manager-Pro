# Mode sombre et bouton « Supprimer » de la messagerie — 2026-12-23

- Objectif : textes illisibles en mode sombre (« Besoin d'aide », « À propos ») ; icône « Supprimer » d'un message invisible.
- Causes : cartes d'aide sur une variable inexistante (`--card`, repli blanc) ; « À propos » sans variante sombre ; icône à `opacity: 0` hors survol.
- Changements : `public/responsive-v3.css`, `public/ext-about.css`, `public/design-v2.css` (icône toujours visible, 15 px) ; `npm run build`.
- Tests : messagerie sombre 9/9, à propos 13/13, contraste, cache, budget, besoin d'aide : OK. Rendu Chrome des trois blocs isolés (sombre, clair) : lisible.
- Non vérifié : `npm test` (base de test non lancée), application connectée, téléphone, site en ligne.
- Branche : `fix/mode-sombre-supprimer-message` (base `afebdbe`), locale. Envoi GitHub refusé à la session : non fusionné, non déployé.
- Retour arrière : revert du commit.
