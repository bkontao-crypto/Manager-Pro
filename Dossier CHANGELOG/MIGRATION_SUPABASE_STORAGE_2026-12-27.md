# Préparation — Supabase Storage (2026-12-27)

Statut : **partiel — adaptateur sur branche de test ; tests statiques/unitaires et SQL PostgreSQL jetable réussis ; tests HTTP Storage réels et RLS à finaliser**.

## Autorisation et limites

Le propriétaire autorise le développement sur une nouvelle branche de test uniquement. Exclus : modification de `main`, migration sur la base Supabase réelle, modification de données réelles et déploiement en production.

Branche : `feat/supabase-storage-test`, créée depuis le commit `b1bdb56c067727851372823b8f5441e3d62bf5a5` de `main`.

## Changements sur cette branche

- Dossier `Dossier CHANGELOG/`, plan technique et dossier de tests créés.
- Adaptateur REST serveur `src/supabase_storage.js`.
- Moteur central `src/files.js` compatible PostgreSQL historique et Supabase Storage sur activation explicite.
- Migration additive : `migrations/137_supabase_storage.sql` (appliquée uniquement sur le projet Supabase de test isolé).
- Tests statiques, unitaires, sécurité, intégration opt-in et inventaire migration.
- Commande `npm run test:supabase-storage`.
- Workflow GitHub Actions `.github/workflows/supabase-storage-tests.yml` limité à la branche de test, sans secrets, base de données ni déploiement.

## Garde-fous

- Sans `FILE_STORAGE_BACKEND=supabase`, les nouvelles écritures restent dans PostgreSQL. Les objets Supabase déjà créés restent lisibles/supprimables tant que les variables de connexion sont conservées.
- Bucket configuré par variable d'environnement ; vérification distante `public=false` avant chaque opération ; aucun bucket créé automatiquement.
- Clé service-role exclusivement côté serveur.
- Taille et SHA-256 vérifiés à la lecture.
- Les références `stored_files:<uuid>.<ext>` restent inchangées.
- Les autres circuits de fichiers (messagerie, achats, dépenses, rapports, RH/fiscal, sauvegardes) ne sont pas encore migrés.
- L'inventaire runtime du disque Render et des sauvegardes est toujours requis.

## Numérotation

Réconciliation consignée dans `docs/MIGRATIONS_RECONCILIATION_2026-12-27.md`. Les migrations 135 et `136_fcm_tokens.sql` sont présentes ; la migration Storage est `137_supabase_storage.sql`. Elle a été exécutée uniquement sur le projet Supabase de test isolé.

## Résultats

Tests statiques/unitaires et SQL sur PostgreSQL 17 jetable réussis (run `52178085307`). Le contrôle final de non-régression du numéro 136 est en attente (run `52178195197`). Les tests HTTP Storage réels restent à faire.

## Prochaine étape

Finaliser le contrôle CI de numérotation, traiter l'alerte RLS du projet de test, puis exécuter l'intégration HTTP Storage avec une clé de test gardée secrète. Ne pas connecter cette étape à Render production.


## Mise à jour — environnement gratuit de test (2026-12-27)

- Organisation Supabase vérifiée : formule `free`. Devis de création du projet de test : `0 $/mois`.
- Projet séparé `Manager_Pro_Storage_Test`, région `us-west-2`, état `ACTIVE_HEALTHY`. Aucun clonage de données de production.
- Migration de base minimale `060_stored_files.sql` appliquée sur ce projet de test pour reconstituer la table historique.
- Migration `137_supabase_storage.sql` appliquée sur ce projet de test ; succès confirmé par Supabase.
- Bucket `manager-pro-storage-test` créé ; vérification SQL : `public=false`.
- Vérification de structure : colonnes `storage_provider` et `sha256` présentes ; contrainte de cohérence et index présents.
- CI mise à jour sur la branche uniquement : service PostgreSQL 17 éphémère, migration 060 puis migration 137, scénario SQL de compatibilité historique, stockage externe, refus d'un emplacement incohérent et refus d'un hash invalide.
- Run GitHub Actions `52177930949` pour le commit `e8be20cc7e28d65827ac8fc6182085ae4b3c2865` : en cours au dernier contrôle ; ne pas déclarer le test CI réussi avant résultat final.
- Alerte Supabase critique relevée sur le projet test : RLS désactivé sur `public.stored_files`. Aucune politique n'a été inventée ni activée automatiquement. Il faut définir le modèle d'accès avant de connecter l'application.
- Tests HTTP réels Storage non exécutés : la clé privilégiée du projet test n'est pas disponible via les actions de gestion utilisées. Ne jamais exposer cette clé dans Git ou dans le navigateur.
- Aucune modification de `main`, aucune migration sur le projet Supabase réel, aucun déploiement Render.

- Réconciliation de numérotation après synchronisation avec `main` : la migration `136_fcm_tokens.sql` existait déjà sur la branche. La migration Storage a donc été renumérotée en `137_supabase_storage.sql` ; le premier fichier 136 a été supprimé de la branche. La migration 137 a ensuite été appliquée avec succès au projet de test (idempotente après l'essai initial). Le test CI vérifie que `136_fcm_tokens.sql` reste présent et que le fichier Storage n'utilise plus le numéro 136.

- CI PostgreSQL jetable : run `52178085307` terminé avec succès ; suite hors ligne, migration 060, migration 137 et assertions SQL de compatibilité/contraintes ont toutes réussi. Après suppression définitive du fichier Storage numéroté 136, un test complémentaire vérifiant l'absence de régression est lancé (run `52178195197`, en attente au dernier contrôle).
