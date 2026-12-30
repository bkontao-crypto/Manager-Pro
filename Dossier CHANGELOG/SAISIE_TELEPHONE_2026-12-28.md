# Saisie sur téléphone — 2026-12-28

Demande du propriétaire : le clavier cachait le champ de message ; le bouton caméra flottant gênait partout.

- `public/ext-mobile-saisie.js` : sur téléphone, une conversation ouverte occupe l'écran visible (barre du haut masquée, retour par la flèche).
- Application Android : le bouton caméra flottant est refermé par le site (aucune réinstallation). Les boutons « Scanner » des écrans restent.
- Vérifié : navigateur 390 px, hauteur réduite comme avec un clavier ; envoi et retour. Non vérifié : sur un vrai téléphone.
- Retour arrière : annuler la fusion.
