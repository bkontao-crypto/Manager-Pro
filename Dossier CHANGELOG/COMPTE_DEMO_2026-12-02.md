# Compte de démonstration — 2026-12-02

Ajout seul : `scripts/demo-seed.js`, `docs/COMPTE_DEMO.md`, `test/demo-seed-static.js`, scripts npm `demo:seed` et `test:demo-seed`.
Aucun code applicatif, aucune migration, route, permission ni fichier de `public/` modifié (`npm run build:sw` sans objet).
Vérifié : syntaxe, contrôles statiques, exécution complète contre un faux serveur local. **Non exécuté contre la vraie application** (pas de serveur ni de PostgreSQL dans l'environnement de l'agent) : à essayer sur la base de test locale.
