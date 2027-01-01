# Messages vocaux dans la messagerie — 2027-01-01

Demande du propriétaire : pouvoir envoyer des vocaux. Branche `feat/messagerie-vocale`.

## Réalisé
- Bouton 🎤 dans la discussion (même droit que les pièces jointes `messaging_attachments`) : enregistrement de 2 minutes maximum, annulation ou envoi, écoute dans la discussion.
- Formats WebM, MP4, Ogg ; signature du fichier vérifiée par le serveur ; 10 Mo maximum.
- Migration `148_messagerie_vocale.sql` (additive : types audio acceptés par `stored_files`).
- `media-src` (CSP) : `'self'` et `blob:`. Traductions anglaises ajoutées.
- Android (1.4.0) : permission micro.

## Vérifié
- `npm test` 16/16 sur base PostgreSQL jetable ; tests statiques messagerie ; bundles et sw.js à jour.
- Chromium avec micro simulé : enregistrement, envoi, lecture, lecture conservée à l'arrivée d'un message, annulation sans envoi.

## Non vérifié / restant
- Site en ligne, téléphone réel, iPhone.
- APK 1.4.0 : à construire et à mettre en téléchargement (la page « À propos » sert encore la 1.3.0, sans micro).

## Retour arrière
Annuler la fusion. La migration 148 peut rester en place (elle n'élargit que la liste des types).

## Mise en ligne (2027-01-01)
- PR #138 fusionnée (`d183859`) ; Render `live` à 03:31 UTC ; migration 148 appliquée (vérifiée dans Supabase), sauvegarde faite avant migration.
- APK 1.4.0 construit par GitHub Actions (run 53082124851, réussi) : non publié, signature différente possible avec la 1.3.0.
- Page du site non ouverte depuis l'environnement de l'agent.
