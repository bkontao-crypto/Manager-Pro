# Bibliothèques : alertes de sécurité — 2026-12-28

- `semver` : version corrigée.
- `nodemailer` : 6 → 11. Les adresses mal formées sont désormais refusées ; le nom d'expéditeur est transmis séparément de l'adresse
  (un nom avec « @ », « ; » ou des parenthèses était sinon refusé ou tronqué).
- À vérifier en ligne : envoyer un e-mail de test (et `MAIL_FROM`, s'il est défini, doit être une adresse bien formée).
- Restent : `zod` (changement de version majeure, à traiter à part) et `exceljs` / `unzipper` / `uuid` (parties touchées non utilisées d'après le code).
