# Remise en état de la suite de tests d'intégration — 2026-12-02

Fichiers de test seulement. Aucun code applicatif, aucune migration, aucune route, aucune permission, aucun fichier de `public/` modifié (`npm run build:sw` sans objet).

## Contexte
Exécution réelle par le propriétaire (Windows, PostgreSQL local) : `npm test` = 1 fichier réussi sur 9. Causes (lecture du code) : le compte créé par `npm run setup` est un compte de plateforme sans station ; `POST /users` exige `employee_id` ; un compte de plateforme exige le rôle SUPERADMIN (réponse 400) ; le propriétaire ADMIN voit la dette fournisseur (`debt.view`).

## Fichiers
- `test/_bootstrap-client.js` (nouveau) : crée un client de test, sa station, son propriétaire (ADMIN), active le module RH, connecte le propriétaire.
- `test/hr-finance.js`, `test/hr-v2.js`, `test/hr-payroll-security.js` : travaillent avec ce client de test ; fiche employé créée avant le compte (`employee_id`).
- `test/licenses.js` : plus de station pour le compte de plateforme ; station du propriétaire pour le contrôle d'accès.
- `test/security.js` : client de test, employés avant comptes, 400 ou 403 accepté pour la création d'un ADMIN global, jeton de plateforme pour le journal des sauvegardes, X-Station-Id réellement absent quand `sid: null`.
- `test/contracts.js` : 400 ou 403 accepté pour l'élévation ADMIN (refus effectif dans les deux cas).
- `test/smoke.js` : la dette fournisseur doit être visible au propriétaire ADMIN (il a `debt.view`) ; le masquage sans `debt.view` n'est plus testé ici.
- `test/ui.js` : NON modifié (formulaire de connexion `#lu` absent au chargement ; cause à établir).

## Vérification
- `node --check` : tous les fichiers modifiés OK.
- Suite statique rejouée : 226 réussis, 22 en échec identiques au passage précédent (dépendances ou identifiants manquants ici), aucune régression.
- **Non exécuté** : les tests d'intégration eux-mêmes (pas de serveur ni de PostgreSQL dans cet environnement). À lancer : `set ALLOW_DESTRUCTIVE_TESTS=1` puis `npm test`.
