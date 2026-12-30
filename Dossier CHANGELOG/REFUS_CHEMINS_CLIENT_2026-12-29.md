# Fichiers : refus des chemins envoyés par le navigateur — 2026-12-29

## Problème
Quatre routes acceptaient un chemin ou une référence interne venant du navigateur, pouvant désigner le fichier d'un autre client (à condition d'en connaître le nom).

## Correction
- `POST /fiscal/periods/:id/documents` : `file_path` refusé (l'envoi passe par `documents/upload`).
- `POST /hr/v2/documents` : `file_path` refusé.
- Messagerie (`attachments`, `send-document`) : source limitée à `UPLOAD_DIR/messaging/<client>/`.
- `POST /expenses` : `receipt_url` contenant `stored_files:` refusé.

Aucune migration, aucune donnée modifiée. Les valeurs déjà enregistrées ne sont pas contrôlées par ce correctif.

## Vérifications
`test/refus-chemins-client-http.js` (serveur réel, base jetable) ; `npm test` 16/16 ; tests statiques et unitaires réussis. Non testé à l'écran ni sur Render.
