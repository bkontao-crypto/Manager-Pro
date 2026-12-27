# Préparation — Supabase Storage (2026-12-27)

Statut : **partiel — adaptateur central ajouté sur branche de test ; tests non exécutés**.

## Autorisation et limites

Le propriétaire autorise le développement sur une nouvelle branche de test uniquement. Exclus : modification de `main`, migration sur la base Supabase réelle, modification de données réelles et déploiement en production.

Branche : `feat/supabase-storage-test`, créée depuis le commit `b1bdb56c067727851372823b8f5441e3d62bf5a5` de `main`.

## Changements sur cette branche

- Dossier `Dossier CHANGELOG/`, plan technique et dossier de tests créés.
- Adaptateur REST serveur `src/supabase_storage.js`.
- Moteur central `src/files.js` compatible PostgreSQL historique et Supabase Storage sur activation explicite.
- Migration additive préparée : `migrations/136_supabase_storage.sql` (NON exécutée).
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

Réconciliation consignée dans `docs/MIGRATIONS_RECONCILIATION_2026-12-27.md`. La migration 135 est présente ; aucun 136 préexistant n'a été trouvé. Le fichier 136 est ajouté uniquement à cette branche. Aucun SQL n'a été exécuté sur une base.

## Résultats

Tests ajoutés, mais **aucun résultat d'exécution n'est revendiqué** : aucun résultat GitHub Actions n'est encore remonté pour le commit du workflow. Le runner doit exécuter les tests sur la branche isolée.

## Prochaine étape

Exécuter et corriger les tests unitaires/static sur la branche, puis tester le SQL 136 sur une base PostgreSQL jetable. Ne pas connecter cette étape à Supabase réel ni Render production.
