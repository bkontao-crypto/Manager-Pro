# Corrections après vérification de cohérence — 2026-12-28

## Corrigé
- Super Admin : « Supprimer le code de secours » renvoyait « Identifiant invalide » (route masquée par `/admin/access-keys/:id/revoke`).
- Lecture de la signature imposée par contrat (`src/admin.js`) : l'échec est désormais journalisé.
- Attribution de rôle en groupe : un échec de synchronisation du rôle est journalisé.
- « Mon pointage » : plus d'appel refusé quand le module RH n'est pas dans le contrat.
- Traductions : les variables `{{…}}` du texte français sont remplacées même si le module de langue n'est pas encore chargé.

## Tests
- Tests mis à jour sur le code actuel (contrôles statiques, écran, droits de personnalisation) ; ajout du code de secours.
- `npm test` : un serveur neuf par fichier (la limite de connexions provoquait de faux échecs).

## Restant
- Alertes de sécurité des bibliothèques (`npm audit --omit=dev`) : à traiter à part.
