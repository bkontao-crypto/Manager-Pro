# Réconciliation des migrations — 2026-12-27

## Résultat de l'audit du dépôt

- `migrations/135_pointage_presences.sql` existe sur `main` et sur la branche de test.
- `docs/ETAT_ACTUEL.md` décrit explicitement la migration 135.
- `docs/MIGRATIONS_INDEX.md` est ancien et annonce encore 093.
- `docs/MIGRATIONS_NUMEROTATION.md` annonce 103.
- La recherche du dépôt pour un préfixe `136_` ne retourne aucun fichier existant.
- Le registre applicatif Supabase `public.schema_migrations` avait été consulté en lecture seule lors de l'audit précédent et allait jusqu'à 135. Aucun nouvel accès ni changement de la base réelle n'est effectué dans cette phase.

## Décision limitée à la branche

Le numéro **136** est retenu pour le fichier de migration de préparation sur cette branche, car 135 est le dernier fichier présent et appliqué documenté et aucun 136 existant n'a été trouvé.

Cette décision ne signifie PAS que la migration 136 a été exécutée. Elle ne doit être appliquée qu'à une base PostgreSQL de test dédiée, après revue SQL et validation de la suite de tests.

## Suivi documentaire

Les deux index historiques restent à corriger dans le cadre d'une tâche documentaire distincte ; ce rapport explicite la divergence sans réécrire leur historique.
