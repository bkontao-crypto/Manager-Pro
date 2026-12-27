# Gestion des présences — 2026-12-27

## Ajouts
- Écran « Présences » : présences du jour (tous les employés actifs, y compris non pointés), saisie et correction motivée, historique par période avec export CSV, QR code de la station, réglages.
- Carte « Mon pointage » (arrivée, départ) : accueil du téléphone, quarts, profil, Mon espace RH, menu « Présence & planning ».
- Pointage au choix : scan du QR code (fixe imprimable, ou renouvelé chaque minute) ou bouton manuel.
- Présence automatique : première vente au nom de l'employé (activée par défaut) ; affectation à un quart et départ à la clôture (désactivée par défaut). Une saisie existante n'est jamais écrasée.
- Retard : planning du jour, sinon heure de début des réglages, au-delà de la tolérance. Heures en GMT (Mali). Aucun retard calculé pour une présence automatique.

## Corrections
- La correction d'une présence avec une heure échouait (heure seule envoyée dans une colonne date et heure).

## Technique
- Migration 135 (colonne `hr_attendance.source`, fonctions et déclencheurs sur `sales`, `shift_employees`, `shifts`), `src/pointage.js`, `public/ext-pointage.js`.

## Tests exécutés
- `node test/pointage.js` sur PostgreSQL 16 local : tous les contrôles réussis. `node test/hr-v2.js` : OK.
- Navigateur Chromium (ordinateur et 390 px), scan réel du QR code avec caméra simulée.
- Tests statiques : 7 échecs, identiques à ceux de `main`.
- Non testés : appareil Android réel, impression du QR code, site en ligne.

## Ajout : filtre entre deux dates (2026-12-27)

- Onglet « Présences » : champs « Du » et « Au », bouton « Aujourd’hui ».
- Un seul jour : tous les employés, y compris les non pointés. Plusieurs jours : les présences enregistrées, avec la date.
- Nouvelle route de lecture `GET /hr/v2/pointage/list?from=&to=` (mêmes droits que l'écran, 2000 lignes au plus). Aucune migration.
- Vérifié : `test/pointage.js` (dont 4 contrôles du filtre) et essai dans le navigateur (ordinateur), sans erreur.
