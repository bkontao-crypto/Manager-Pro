# Corrections urgentes : page générée, sauvegardes, clôture de paie (2027-01-01)

- `index.html` et `sw.js` régénérés (oubliés dans la PR #141) ; test `build-a-jour-static` pour que cela ne se reproduise pas.
- Sauvegardes : copie dans un bucket Supabase privé (`SUPABASE_BACKUP_BUCKET`, distinct du bucket des fichiers), chiffrée si `BACKUP_ENCRYPTION_KEY` existe, rotation selon `BACKUP_KEEP_DAYS`. Inactif tant que la variable n'est pas définie.
- Mois de paie clôturé : bulletin, rectification, prime/retenue (ajout et suppression) et avance refusés ; réouvrir la période pour modifier. Le paiement d'un bulletin déjà validé reste permis.
- Un mois à venir ne se clôture plus.

Aucune migration. Tests : `npm test` (dont `periode-cloturee`, `sauvegarde-copie-static`, `build-a-jour-static`). Restent en échec, comme avant : `links-audit-static`, `ui-shell`.

## À faire à la mise en ligne
1. Créer le bucket privé dans Supabase.
2. Sur Render : `SUPABASE_BACKUP_BUCKET` et `BACKUP_AUTO=1`.
3. Vérifier dans les journaux « copie durable enregistrée ».
