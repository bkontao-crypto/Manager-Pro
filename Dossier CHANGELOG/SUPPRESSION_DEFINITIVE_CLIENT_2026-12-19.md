# Suppression définitive d'un compte client (Super Admin) — 2026-12-19

## Tâche et objectif
Demande du propriétaire : permettre au Super Admin de supprimer intégralement un compte client pour libérer du stockage (base Neon limitée à 1 Go, octets des photos et pièces jointes dans `stored_files`).

## Ce qui a été fait
- Route `POST /admin/clients/:id/permanent-delete` (`src/tenant-backups.js`), Super Admin seulement, **désactivée par défaut** (`CLIENT_DELETE_ENABLED=1` requis, comme la réinitialisation).
- Garde-fous : mot de passe Super Admin, phrase exacte `SUPPRIMER DEFINITIVEMENT CE CLIENT`, nom exact du client, refus si le compte contient un Super Admin.
- Archive finale (sauvegarde isolée) créée **avant** la transaction, conservée sur le serveur et téléchargée automatiquement par l'interface (`GET /admin/deleted-clients/:id/archives/:name`). Les anciennes sauvegardes de ce client sont supprimées du disque après réussite.
- Une seule transaction : suppression de la fiche client, stations, comptes utilisateurs, rôles propres, toutes les données liées (ordre des clés étrangères via `fk_order.js`, suppressions par lots), sessions, réglages propres (`client_*_<id>` : bandeau, publicité) et **fichiers de `stored_files` référencés par les lignes du client** (libère l'espace). Audit écrit avant `COMMIT` ; toute erreur annule tout.
- Conservées volontairement : factures de la plateforme (`platform_invoices`, clé étrangère SET NULL), comptes globaux, rôles et réglages de la plateforme, autres clients.
- Migration `128_suppression_definitive_client.sql` : les journaux en ajout seul (`audit_logs`, `user_activity_log`, `qr_events`) autorisent la **suppression seule** quand `station_manager.audited_client_delete='on'` (positionné uniquement par cette route, dans sa transaction) ; UPDATE toujours interdit. Ajoute `client-delete` aux types de `backup_logs`.
- Interface : fiche client → « Sauvegardes / restauration » → carte « Supprimer définitivement ce compte client » (3 champs + bouton), visible active seulement si le drapeau est à 1. Fichiers : `public/ext-detail-pages.js`, `public/bundle-app.js`, `public/index.html`, `public/sw.js` (régénérés par `npm run build`).
- `src/maintenance.js` : `client_delete_enabled` ajouté à `backup-status`. `.env.example` : `CLIENT_DELETE_ENABLED=0`.

## Vérifications réellement faites (PostgreSQL 16 local jetable, 128 migrations, 176 tables)
- `node test/client-permanent-delete.js` : tous les contrôles passent. Deux clients peuplés (quart clôturé + vente, dépense avec justificatif, messagerie, journaux d'ajout seul, fichiers stockés, réglage propre, facture plateforme). Vérifié : refus (mauvais mot de passe, phrase, nom, client inconnu) sans aucune modification ; panne simulée en cours de suppression → tout annulé (lignes et fichiers) ; suppression → plus aucune ligne ni fichier du client A, archive téléchargeable, audit et journal `client-delete` écrits ; client B strictement inchangé (comptage de toutes les tables liées, fichiers, réglage), comptes globaux/rôles/factures intacts ; `DELETE`/`UPDATE` directs sur `audit_logs` toujours refusés.
- `node test/client-permanent-delete-static.js` 13/13 ; `repo-hygiene-static`, `sw-coherence`, `migration-numbering`, `migration-safety`, `tenant-isolation-static` 11/11, `links-audit`, `test:assets` OK ; `test/superadmin.js` et `test/client-account.js` OK sur le serveur local ; migration 128 rejouée deux fois sans erreur.
- Les 169 tests `*static*` : mêmes 2 échecs avant et après mon changement (`acces-audit-decisions-static`, `step19-email-report-delivery-static`), non liés.

## Non vérifié / limites
- **Interface non vue dans un navigateur** (contrôle par chaînes dans le source et le bundle seulement). À essayer sur le site après déploiement.
- Pas d'essai en production ni sur Neon ; temps de suppression d'un très gros client non mesuré (suppressions par lots de 2000, mais latence Oregon–Singapour).
- Fichiers hérités sur disque (`uploads/`, anciens chemins sans préfixe `stored_files:`) : non supprimés. Les photos stockées dans PostgreSQL le sont.
- Un fichier stocké référencé à la fois par ce client et par un autre serait supprimé : aucun cas connu (identifiant unique par envoi).
- Tables dont le parent a une clé primaire composite : une dépendance non vue ferait échouer la transaction (annulation complète, rien de supprimé), jamais une suppression partielle.
- Observation non vérifiée : la réinitialisation existante (`isolated-reset`) tente de supprimer des lignes de `audit_logs`/`qr_events`/`user_activity_log` du client, ce que les déclencheurs refusent ; elle pourrait donc échouer sur un client qui a des journaux. À tester avant d'activer `CLIENT_RESET_ENABLED`.
- Archive finale gardée sur le disque du serveur (`BACKUP_DIR/clients/client-<id>/`) : persistance de `/data` sur Render gratuit non confirmée ; la copie téléchargée par le navigateur est la vraie sauvegarde.

## Activation et retour arrière
- Pour activer : variable `CLIENT_DELETE_ENABLED=1` sur Render, après essai sur une copie.
- Retour arrière du code : revenir au commit `bcc01e5` (git revert de la fusion). La migration 128 est inoffensive sans le drapeau (assouplit seulement les suppressions faites avec le réglage de session) ; l'ancienne contrainte `backup_logs_kind_check` est celle de la migration 041.
- Une suppression effectuée est irréversible hors restauration de l'archive finale.
