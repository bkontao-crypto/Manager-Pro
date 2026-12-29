# Réconciliation des migrations — 2026-12-27

## Résultat de l'audit après synchronisation avec main

- `migrations/135_pointage_presences.sql` existe.
- `migrations/136_fcm_tokens.sql` existe déjà sur la branche synchronisée avec `main`.
- La migration Storage avait été préparée temporairement sous le numéro 136 avant la synchronisation complète des fichiers ; le test CI a révélé le conflit de numérotation.
- La migration Storage est nommée `migrations/137_supabase_storage.sql`.
- La migration de sécurité de la table interne est `migrations/138_stored_files_rls.sql`.
- Le fichier temporaire `migrations/136_supabase_storage.sql` a été supprimé de la branche de test.
- Le test de cohérence conserve les seuls doublons historiques confirmés (027, 040 et 059), vérifie la présence de `136_fcm_tokens.sql`, l'absence de `136_supabase_storage.sql` et la présence de `137_supabase_storage.sql`.

## Décision limitée à la branche

Le numéro **137** est retenu pour la migration Storage, immédiatement après la migration 136 déjà existante pour les jetons FCM.

Les migrations 137 et 138 ont été appliquées au projet Supabase de test isolé. La migration 138 active RLS et retire les privilèges directs aux rôles anon/authenticated. Cela ne signifie PAS qu'elle a été exécutée sur le projet réel. Aucune migration n'a été exécutée sur la base de production.

## Suivi documentaire

Les index historiques `docs/MIGRATIONS_INDEX.md` et `docs/MIGRATIONS_NUMEROTATION.md` restent à réconcilier dans une tâche documentaire distincte ; cette note corrige la décision prise pour la migration Storage sans réécrire leur historique.


## Vérification 2026-12-28

- Le projet de test confirme `relrowsecurity=true` et `relforcerowsecurity=false` pour `public.stored_files`.
- Aucun privilège de table pour `anon` ou `authenticated`; privilèges `postgres` et `service_role` conservés.
- Aucune policy créée : la table reste une table interne lue/écrite depuis le backend Express.
- Test SQL RLS exécuté avec succès sur le projet isolé ; contrôle Supabase sécurité/critique sans finding.
- CI étendue pour appliquer 138 et tester les grants sur PostgreSQL 17 jetable.

- La migration `stored_files_rls_138_test` figure dans le registre Supabase du projet isolé ; son exécution est donc tracée dans cet environnement.


## Mise à jour 2026-12-29 — migration 139 (branche de test uniquement)

- Ajout de `139_storage_attachments.sql` pour permettre aux pièces jointes achats et justificatifs dépenses d'utiliser les références `stored_files`.
- Migration 139 additive : les anciens octets BYTEA restent intacts ; nouvelles références externes stockées dans `storage_ref`.
- Le test d'inventaire `test/supabase-storage-migration.js` a été mis à jour pour reconnaître 139 et vérifier ses deux contraintes de cohérence.
- Cette migration n'a été exécutée que sur des tables synthétiques PostgreSQL jetables via le workflow de test ; aucune base réelle n'a été modifiée.


## Validation CI réussie — 2026-12-29

- GitHub Actions run `52423686324` : **success** sur la branche `feat/supabase-storage-attachments`.
- Suite hors ligne Supabase : 20/20 contrôles statiques, 8/8 tests unitaires, 8/8 tests adaptateur, 11/11 tests moteur fichiers, 11/11 contrôles sécurité et 9 contrôles de la tranche pièces jointes.
- PostgreSQL 17 jetable : migrations 137 et 138 validées ; migration 139 appliquée avec succès aux tables synthétiques contenant des lignes BYTEA historiques ; nouvelles références externes acceptées et emplacement double refusé.
- Projet Supabase Free de test : `upload/read/hash/delete/private-bucket OK`.
- Cela valide les modules achats et justificatifs de dépenses sur cette branche ; cela ne signifie pas que ces changements sont activés sur Render ou en production.
