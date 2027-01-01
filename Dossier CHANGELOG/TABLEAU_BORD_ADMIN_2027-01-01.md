# Accueil administrateur (2027-01-01)

Demandé par le propriétaire. Concerne le compte ADMIN client uniquement (ni gérant, ni Super Admin).

- Accueil : Aujourd'hui (ventes, encaissé, crédit accordé, dépenses), quart en cours par pompe, présences et départs non pointés sur 7 jours, « À traiter », graphique 7 jours, raccourcis.
- « Voir le détail » : l'ancien tableau de bord, avec retour à l'accueil.
- Pour l'ADMIN : « Recettes totales » devient « Encaissements » et n'inclut plus le crédit ; bloc « À venir » retiré.
- Aucune route, table ni migration.

Vérifié : `npm test` réussi, capture à 390 px sur données d'exemple. Seul test statique en échec : `test/links-audit-static.js` (connu). Non testé : compte multi-station, thème sombre.
