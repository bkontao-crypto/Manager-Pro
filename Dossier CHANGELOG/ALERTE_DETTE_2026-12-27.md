# Alerte dette et dettes à la clôture (2026-12-27)

- Clôture de quart : liste automatique des ventes à crédit du quart (client, montant, date promise). La saisie
  d'un crédit non enregistré reste possible, repliée.
- Ventes : champ facultatif « Délai de paiement » dès qu'un client est choisi (date retenue si paiement à crédit).
- Alerte quotidienne aux administrateurs et gérants dès le lendemain de la date, jusqu'à « Arrêter l'alerte »
  (Clients ou tableau de bord, « Suivi des dettes »). Elle cesse aussi quand le client ne doit plus rien.
- Interrupteur « Alerte dette » : formulaires « Nouveau client + licence », « Gérer » et « Réabonnement »
  (Super Admin). Activé par défaut.
- « Suivi des dettes » : une fiche par client, nom en en-tête, sous les indicateurs de l’écran Clients.
- Migration `137_alerte_dette.sql` (ajout de colonnes), appliquée au démarrage.

Vérifié sur PostgreSQL local : vente produit, liste, alerte une fois par jour, désactivation, arrêt, droits.
Vente carburant avec délai non essayée de bout en bout. `npm test` : `ui.js`, `station-refs.js`, `gaps-space.js`
échouent avec et sans la modification.
