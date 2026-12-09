# Écran « Mes alertes » simplifié — 2026-12-09

## Changements
- Onglet Configuration réécrit : destinataires et canaux choisis une fois, une ligne Oui / Non par alerte (20 types), enregistrement automatique, bouton « Activer les alertes conseillées » (stock, caisse, cuve, quart ouvert).
- Supprimés : anciennes cartes, ancienne fenêtre de règles dans `ext-messaging.js` (déjà inaccessible), anciens styles, bouton en double du centre d'alertes.
- « Rapports programmés » de nouveau accessible depuis cet écran.
- Serveur : `PUT /messaging/alert-config` met à jour la règle existante (avant, `station_id` vide créait un doublon à chaque enregistrement).

## Comportement à connaître
- Un réglage commun modifié s'applique à toutes les alertes actives.
- Seuils proposés à la première activation : caisse / clôture / facture 1000 FCFA, compteur 5 L, stock 5 unités, retard 15 min, compte inactif 30 j, licence 15 j, résumé 20 h, rupture cuve 3 j, quart ouvert 12 h.
- Le seuil complémentaire en % n'a pas de champ (une valeur existante est conservée).

## Vérifications
Tests statiques ciblés et rendu navigateur (API simulée, 1100 et 390 px). Non vérifié : serveur réel, `npm test`.
