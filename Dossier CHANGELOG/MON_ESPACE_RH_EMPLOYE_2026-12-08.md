# « Mon espace RH » accessible aux employés (2026-12-08)

- Cause : `GET /api/hr/v2/modules` refuse les comptes sans hr.view / hr.manage / hr.settings ; `needMod` lisait ce refus comme « module désactivé ».
- Correction : `public/ext-gaps.js`, `needMod` ne bloque que si le module vaut explicitement `false`. Bundle et `sw.js` régénérés.
- Droits serveur inchangés. Un module réellement désactivé reste refusé par le serveur (`requireModule`) ; pour un compte sans droit RH, c'est alors le message d'erreur du serveur qui s'affiche.
- Tests : `test/gaps-ui-dom.js` (20 écrans) ; `build-bundle.js --check` ; essai ponctuel Chromium, API simulée : liste refusée → écran affiché, portail désactivé → message « désactivé ».
- Non vérifié : parcours réel avec un compte pompiste.
- Retour arrière : `git revert` de la fusion (base : `9c2e264`).
