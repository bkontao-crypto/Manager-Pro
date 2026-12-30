# Toucher une notification ouvre la page concernée — 2026-12-28

- `public/ext-deeplink.js` : `?conv=<id>` ouvre la conversation, `?view=<page>` ouvre la page (droits et contrat appliqués par `go`).
- `public/sw.js`, `src/realtime.js`, `src/fcm.js` : les notifications transmettent la conversation (navigateur et Android).
- APK 1.3.0 : toucher un message ouvre la conversation ; alertes stock, factures, fiscal, quart ouvrent leur page.
- Vérifié (navigateur, local) : conversation et pages ouvertes, application fermée ou ouverte ; `test/fcm-unit.js` ; `links-audit` ; APK compilé par GitHub.
- Non vérifié : sur un vrai téléphone.
- Retour arrière : annuler la fusion.
