# Contrôle des saisies : zod 3 → 4 — 2026-12-28

- Corrige l'alerte de saturation mémoire.
- Adaptations pour garder le même comportement : clôture de quart (`non_cash` → `prefault`, les montants non saisis valent 0),
  pages d'accueil et « À propos » (`content` reste facultatif), trois messages personnalisés (`error`).
- Vérifié par comparaison ancienne / nouvelle version : 320 formulaires et réglages, 20 548 saisies, aucune différence
  (hors nombres entiers démesurés, désormais refusés).
- Restent : `exceljs` / `unzipper` / `uuid` (parties touchées non utilisées d'après le code).
