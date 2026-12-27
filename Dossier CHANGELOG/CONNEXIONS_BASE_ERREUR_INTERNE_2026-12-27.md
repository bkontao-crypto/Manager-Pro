# « Erreur interne » en Comptabilité : trop de connexions à la base (2026-12-27)
Cause (journal Render) : `EMAXCONNSESSION`, le pooler Supabase en mode session accorde 15 connexions, le serveur en ouvrait jusqu'à 20. Comptabilité (≈ 28 lectures simultanées) et tableau de bord étaient touchés (depuis le 2026-12-26 au moins).
Correction (`src/core.js`) : 10 connexions par défaut, plafond 10 sur le pooler session même si `PG_POOL_MAX` est plus haut ; attente maximale d'une connexion portée de 5 à 15 s. Aucune donnée, règle ni route modifiée.
Vérifié en local avec une base limitée à 15 connexions : avant, erreurs 500 sur les onglets ; après, aucune.
Reste : pendant les quelques secondes d'un déploiement, deux versions tournent ensemble.
