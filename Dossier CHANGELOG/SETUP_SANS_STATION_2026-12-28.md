# Installation : plus de station créée pour le superadmin (2026-12-28)

- `npm run setup -- <login> <motdepasse>` crée seulement le superadmin et les droits, sans station. Un nom de station passé en plus est ignoré.
- Les stations se créent dans l’application, toujours rattachées à un client.
- Base déjà installée : la station créée par l’ancien script n’est pas modifiée par ce changement.
- Contrôle : `npm test` (13 fichiers) réussi avant et après, sur bases neuves.
- Alerte « Stations sans client » : la fenêtre propose aussi « Archiver sans rattacher » (superadmin ; rien n'est supprimé, l'alerte disparaît).
