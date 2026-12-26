# Identifiants automatiques par station — 2026-12-26

## Demande
Employés « Emp-001 », clients « Clt-001 », automatiques, non modifiables, en premier champ ; numérotation repartant à 001 dans chaque station (produits « Prd-001 » alignés sur la même règle).

## Réalisé
- Migration 134 : numéro d'ordre par station (`ref_no`), attribué et verrouillé par la base (déclencheurs) ; existant renuméroté dans l'ordre de création.
- Anciennes valeurs conservées : `employees.matricule_ancien`, `products.sku_ancien`.
- Formulaires employé et client : « Identifiant » en premier, en lecture seule ; « Matricule » renommé « Identifiant » ; `CLI-0000` remplacé par `Clt-001` ; recherche globale par identifiant client.
- Import employés : ancien matricule facultatif, encore reconnu.
- Basé sur la branche `feat/produit-identifiant` (PR #67), qu'il inclut ; `src/product_ref.js` supprimé.

## Tests (PostgreSQL 16 local jetable)
- Migration appliquée sur une base contenant des données : OK.
- `node test/all.js` : tout passe sauf `test/ui.js`, déjà en échec sur `main`.
- `test/station-refs.js` (nouveau) : OK (ajouts simultanés, deux stations, non-modification, import, recherche).
- Écrans employés et clients contrôlés dans Chrome.

## Non vérifié
Restauration d'une sauvegarde isolée avec ces colonnes ; version téléphone ; site Render.

## Retour arrière
Code : annuler la fusion. Anciennes valeurs : recopier `matricule_ancien` / `sku_ancien` après suppression des déclencheurs `*_ref_keep`.
