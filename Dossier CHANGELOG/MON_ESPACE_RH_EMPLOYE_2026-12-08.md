# « Mon espace RH » accessible aux employés (2026-12-08)

- Cause : `GET /api/hr/v2/modules` refuse les comptes sans hr.view / hr.manage / hr.settings ; `needMod` lisait ce refus comme « module désactivé ».
- Correction : `public/ext-gaps.js`, `needMod` ne bloque que si le module vaut explicitement `false`. Bundle et `sw.js` régénérés.
- Droits serveur inchangés. Un module réellement désactivé reste refusé par le serveur (`requireModule`) ; pour un compte sans droit RH, c'est alors le message d'erreur du serveur qui s'affiche.
- Tests : `test/gaps-ui-dom.js` (20 écrans) ; `build-bundle.js --check` ; essai ponctuel Chromium, API simulée : liste refusée → écran affiché, portail désactivé → message « désactivé ».
- Non vérifié : parcours réel avec un compte pompiste.
- Retour arrière : `git revert` de la fusion (base : `9c2e264`).

## Déploiement (2026-12-08)
- PR #39 fusionnée dans `main` (`f513486`). Render : statut live à 03:44 UTC ; journaux de démarrage sans erreur (avertissement SSL de `pg` seulement).
- Non vérifié : accès au site et écran connecté (site non joignable depuis la session de l'agent).
- Retour arrière : `git revert -m 1 f513486`.
