# Préparation — Supabase Storage (2026-12-27)

Statut au 2026-12-28 : **partiel — tests statiques/unitaires et SQL PostgreSQL jetable réussis ; RLS durci et vérifié sur projet test ; test HTTP Storage réel en attente du secret GitHub**.

## Autorisation et limites

Le propriétaire autorise le développement sur une nouvelle branche de test uniquement. Exclus : modification de `main`, migration sur la base Supabase réelle, modification de données réelles et déploiement en production.

Branche : `feat/supabase-storage-test`, créée depuis le commit `b1bdb56c067727851372823b8f5441e3d62bf5a5` de `main`.

## Changements sur cette branche

- Dossier `Dossier CHANGELOG/`, plan technique et dossier de tests créés.
- Adaptateur REST serveur `src/supabase_storage.js`.
- Moteur central `src/files.js` compatible PostgreSQL historique et Supabase Storage sur activation explicite.
- Migration additive : `migrations/137_supabase_storage.sql` (Storage) et `migrations/138_stored_files_rls.sql` (RLS), appliquées uniquement sur le projet Supabase de test isolé.
- Tests statiques, unitaires, sécurité, intégration opt-in et inventaire migration.
- Commande `npm run test:supabase-storage`.
- Workflow GitHub Actions `.github/workflows/supabase-storage-tests.yml` limité à la branche de test, avec PostgreSQL 17 jetable et intégration HTTP Storage conditionnée par un secret GitHub non journalisé.

## Garde-fous

- Sans `FILE_STORAGE_BACKEND=supabase`, les nouvelles écritures restent dans PostgreSQL. Les objets Supabase déjà créés restent lisibles/supprimables tant que les variables de connexion sont conservées.
- Bucket configuré par variable d'environnement ; vérification distante `public=false` avant chaque opération ; aucun bucket créé automatiquement.
- Clé service-role exclusivement côté serveur.
- Taille et SHA-256 vérifiés à la lecture.
- Les références `stored_files:<uuid>.<ext>` restent inchangées.
- Les autres circuits de fichiers (messagerie, achats, dépenses, rapports, RH/fiscal, sauvegardes) ne sont pas encore migrés.
- L'inventaire runtime du disque Render et des sauvegardes est toujours requis.

## Numérotation

Réconciliation consignée dans `docs/MIGRATIONS_RECONCILIATION_2026-12-27.md`. Les migrations 135 et `136_fcm_tokens.sql` sont présentes ; les migrations Storage/RLS sont 137 et 138. Elles ont été exécutées uniquement sur le projet Supabase de test isolé.

## Résultats

Tests statiques/unitaires et SQL sur PostgreSQL 17 jetable réussis (runs `52178085307`, `52178334944` et run final `52197657419`). Le run final confirme les migrations 137/138 et les tests RLS. Le test SQL RLS a également été exécuté sur le projet Supabase de test et confirme l'absence de droits directs anon/authenticated. Le contrôle de sécurité Supabase ne remonte plus de finding critique. Les tests HTTP Storage réels restent à faire.

## Prochaine étape

Terminer le workflow CI avec migration 138 ; configurer le secret GitHub `SUPABASE_STORAGE_TEST_SERVICE_ROLE_KEY` pour exécuter l'intégration HTTP upload/read/delete sur le bucket test. Ne pas connecter cette étape à Render production.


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


## Mise à jour — RLS et tests de sécurité (2026-12-28)

- Audit de `public.stored_files` : RLS était désactivé et `anon`/`authenticated` détenaient des privilèges SQL directs. Le code de Manager PRO utilise `DATABASE_URL` depuis le serveur Express et ses contrôles métier ; aucun accès direct navigateur/PostgREST à cette table n'est requis.
- Nouvelle migration `138_stored_files_rls.sql` : active RLS et retire tous les privilèges de table à `anon` et `authenticated`. Les droits de `postgres` et `service_role` restent intacts ; RLS n'est pas forcé pour ne pas bloquer le propriétaire de la connexion serveur. Aucune policy utilisateur n'est créée pour cette table interne.
- Migration 138 appliquée au projet Supabase de test uniquement. Contrôle SQL : RLS actif, grants directs anon/authenticated absents, postgres/service_role conservés, aucune policy ; test SQL dédié réussi.
- `get_issues` Supabase, catégorie sécurité/critique : aucun finding ; contrôle de sécurité marqué complet.
- CI enrichie : rôles Supabase simulés sur PostgreSQL jetable, grants ouverts avant migration 138, puis vérification de la révocation et de l'accès serveur.
- Le test d'intégration HTTP vérifie maintenant upload, lecture, hash, suppression et impossibilité de re-télécharger l'objet supprimé. Le workflow final a sauté cette étape car le secret GitHub `SUPABASE_STORAGE_TEST_SERVICE_ROLE_KEY` n'est pas configuré ; aucun secret n'est stocké dans Git. Le workflow peut être lancé manuellement après ajout du secret.
- Aucune modification de `main`, aucune migration sur la base réelle, aucun déploiement Render.

- Dernier run `52197657419` : succès complet des tests PostgreSQL 17 et RLS 138. Le test HTTP Storage a été explicitement ignoré faute de secret. Le projet test conserve 0 ligne `stored_files` et 0 objet dans le bucket privé ; le bucket est confirmé non public.


## Deuxième tranche — achats et justificatifs de dépenses (branche `feat/supabase-storage-attachments`)

- Les nouvelles pièces jointes de bons de commande passent par `src/files.js` et reçoivent une référence `stored_files:<uuid>.<ext>`.
- Les nouveaux justificatifs de dépenses suivent le même circuit.
- Les lignes historiques restent lisibles depuis leur colonne `data BYTEA`; les nouvelles lignes utilisent `storage_ref` avec `data=NULL`.
- Migration additive 139 : ajoute `storage_ref`, rend `data` nullable et impose un emplacement unique (BYTEA historique OU référence externe).
- En cas d'échec de transaction métier, le fichier nouvellement créé est supprimé pour éviter un objet orphelin.
- Les tests CI vérifient les chemins de lecture/écriture et appliquent la migration 139 à des tables jetables contenant des lignes historiques.
- Périmètre non couvert dans cette tranche : messagerie (formats jusqu'à 10 Mio et formats Office), fichiers RH/fiscal spécifiques, sauvegardes/restaurations et migration des anciennes données.
- Aucune donnée historique n'est transférée ; aucune migration 139 n'est appliquée à une base réelle ; aucun déploiement ni bascule Render.


## État de validation — 2026-12-29

- Implémentation de la deuxième tranche poussée sur `feat/supabase-storage-attachments` ; PR de revue isolée #99 vers `feat/supabase-storage-test`.
- Vérification de cohérence via GitHub : `package.json` est un JSON valide ; les deux modules appellent `files.save` / `files.read`, conservent la lecture des anciens BYTEA et nettoient les références créées si la transaction échoue.
- Migration 139 et fixtures PostgreSQL jetables ajoutées au workflow.
- Validation automatisée en attente du run GitHub Actions associé à la PR #99. Aucun résultat de test ne doit être déclaré avant son achèvement.
- Aucun merge de la PR #99, aucune migration réelle, aucun changement Render et aucun déploiement.


## Validation CI réussie — 2026-12-29

- GitHub Actions run `52423686324` : **success** sur la branche `feat/supabase-storage-attachments`.
- Suite hors ligne Supabase : 20/20 contrôles statiques, 8/8 tests unitaires, 8/8 tests adaptateur, 11/11 tests moteur fichiers, 11/11 contrôles sécurité et 9 contrôles de la tranche pièces jointes.
- PostgreSQL 17 jetable : migrations 137 et 138 validées ; migration 139 appliquée avec succès aux tables synthétiques contenant des lignes BYTEA historiques ; nouvelles références externes acceptées et emplacement double refusé.
- Projet Supabase Free de test : `upload/read/hash/delete/private-bucket OK`.
- Cela valide les modules achats et justificatifs de dépenses sur cette branche ; cela ne signifie pas que ces changements sont activés sur Render ou en production.
