# Pointage de sortie et accueil de l'employé (2026-12-31)

- Déconnexion : le départ est noté automatiquement (arrivée de moins de 24 h).
- Départ manuel : date et heure saisies par l'employé, sans scan (l'arrivée reste scannée en mode QR).
  Possible jusqu'à 7 jours après l'arrivée, sans dépasser 24 h de présence. L'heure notée à la déconnexion reste corrigeable.
- Clôture d'un quart : le départ de ses employés est noté, quel que soit le réglage « présence par les quarts ». Une heure saisie à la main est conservée.
- Accueil téléphone de l'employé : le bandeau sombre est remplacé par la carte « Pompe » du quart, limitée à ses ventes (`GET /shifts/current?own=1`).
- Migration 147 (ajout de `hr_attendance.time_out_source`).

Tests : `npm test` 16/16, `test/pointage.js` réussi (base jetable), écrans vérifiés en 390 px.
`test/links-audit-static.js` échoue toujours (route Storage sans écran, déjà connu).
