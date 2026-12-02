# Compte de démonstration (données fictives)

Crée un client « DÉMO — Station Démonstration » avec sa station et des données inventées, pour présenter l'application sans toucher à un vrai client.
Script : `scripts/demo-seed.js`. Il passe uniquement par l'API (aucun SQL, aucune suppression) et refuse par défaut une API non locale.

## Ce qui est créé
- Client `DEMO` (isolé comme tout client), licence sans échéance, aucune facture de licence, drapeau de contrat `demo_mode`.
- Un compte administrateur local (identifiant `demo` par défaut), module RH activé.
- 8 produits (3 carburants, lubrifiants, boutique, accessoires), 2 pompes à 4 compteurs, 4 employés, 4 clients, 3 fournisseurs.
- Un quart du matin clôturé (ventes boutique, ventes à crédit, litres vendus aux compteurs, caisse juste), un achat réceptionné et payé en partie, un quart du soir laissé ouvert avec quelques ventes et une dépense.
- Limite : les données sont celles du jour de l'exécution (pas d'historique sur plusieurs jours).
- Aucun e-mail ni notification réelle n'est déclenché par le script.

## Créer le compte (base de TEST d'abord)
Serveur lancé (`npm start`) dans une première fenêtre, puis dans une seconde :
```
node scripts/demo-seed.js --login <votre_superadmin> --mot-de-passe <mdp> --api http://localhost:3000/api
```
Le mot de passe du compte démo est affiché une seule fois à la fin : notez-le. Options : `--demo-login`, `--demo-mot-de-passe` (12 caractères minimum).
Chaque ligne affiche ✔ (réussi) ou ⚠ (étape facultative échouée, le remplissage continue) ; une étape indispensable arrête le script avec le message d'erreur.

## Le placer sur le site réel
Seulement après un essai réussi en local, et en connaissance de cause (le client DÉMO sera dans la vraie base) : ajouter `--autoriser-distant` et `--api https://<votre-site>/api`.

## Rejouer
Si le client DÉMO existe, le script s'arrête sans rien créer. Pour repartir de zéro :
1. Avec le compte de plateforme, sauvegarder puis réinitialiser **ce client seulement** : `POST /admin/clients/<id>/isolated-reset` avec `superadmin_password` et `confirmation: "REINITIALISER CE CLIENT"`. Garde-fous existants : variable `CLIENT_RESET_ENABLED=1` sur le serveur, mot de passe du compte de plateforme, saisie exacte de la phrase. Voir `Dossier CHANGELOG/CHANGELOG_ETAPE_41_A4_REINITIALISATION_CLIENT_2026-10-19.md`.
2. Relancer : `node scripts/demo-seed.js --login … --mot-de-passe … --reseed --demo-login demo --demo-mot-de-passe <mot de passe du compte démo>`.
Ne lancez `--reseed` que sur un client DÉMO réinitialisé (sinon les produits seraient en double).

## Statut de vérification
- Syntaxe et contrôles statiques : `npm run test:demo-seed`.
- Logique d'enchaînement : exécutée contre un faux serveur local (réponses simulées).
- **Non exécuté contre la vraie application** : les formats d'appel viennent de `test/smoke.js` et des schémas du code, mais seule une exécution sur votre base de test le confirmera.
