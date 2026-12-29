# Audit et plan — sauvegarde/restauration Supabase Storage

Date : 2026-12-28
Branche : `feat/supabase-storage-test`
Statut : cycle de sauvegarde/restauration complet validé en CI sur environnements jetables ; limites opérationnelles et Windows natif consignées ci-dessous.

## Preuves déjà acquises

- GitHub Actions run `52197657419`, tentative 2 : succès complet.
- L'étape HTTP réelle affiche : `Supabase Storage integration : upload/read/hash/delete/private-bucket OK`.
- Le test utilise le projet isolé `Manager_Pro_Storage_Test` et le bucket privé `manager-pro-storage-test`.
- Aucun objet de test n'est conservé : le scénario téléverse, relit, vérifie, supprime et confirme que l'objet supprimé n'est plus téléchargeable.
- `main`, la base Supabase principale et Render n'ont pas été modifiés.

## Constat technique : sauvegarde actuelle incomplète pour les objets externes

1. `src/backup.js` exécute `pg_dump`, compresse en gzip et vérifie l'intégrité gzip ainsi que la signature du dump PostgreSQL.
2. Après migration 137, les lignes `stored_files` hébergées dans Supabase Storage conservent leurs métadonnées et leur `storage_key` dans PostgreSQL, mais leur colonne `content` est NULL. Un dump SQL seul ne contient donc pas les octets de ces objets.
3. `scripts/windows/backup-complete.ps1` regroupe le dump SQL et `UPLOAD_DIR`, puis produit un manifeste SHA-256. Il ne liste ni ne copie le bucket Supabase Storage.
4. `src/restore.js` et la restauration SQL de maintenance restaurent PostgreSQL ; elles ne recréent pas les objets Supabase.
5. Les sauvegardes logiques client/plateforme de `src/tenant-backups.js` exportent des lignes de tables. Leur capacité à inclure les octets des objets externes et à restaurer leurs clés doit être spécifiquement vérifiée ; ne pas les considérer comme une sauvegarde complète des fichiers.
6. L'inventaire réel du disque Render (`UPLOAD_DIR`, fichiers générés, répertoire de sauvegarde) n'est pas consultable depuis GitHub/Supabase. Il reste à obtenir depuis le runtime Render ou une commande diagnostique explicitement autorisée.

## Risque identifié

Une restauration SQL peut rétablir une ligne `stored_files` qui référence un `storage_key` absent du bucket de destination. Le site retrouve alors les métadonnées mais pas le fichier. Le succès du dump SQL ou du test HTTP upload/read/delete isolé ne prouve pas une reprise complète.

## Plan de validation isolé — avant toute bascule

### A. Inventaire sans mutation

- Identifier tous les emplacements de fichiers : PostgreSQL BYTEA, `UPLOAD_DIR`, `stored_files` sur Storage, pièces jointes de messagerie, achats, reçus, rapports, exports et sauvegardes.
- Pour chaque circuit : propriétaire/tenant, format, limite, référence DB, chemin/clé, politique de rétention et contrôle d'accès.
- Compter les lignes et objets, mesurer les volumes, relever les orphelins dans les deux sens (référence sans objet et objet sans référence).
- Ne jamais exporter les noms de clients, contenus ou secrets dans les journaux CI.

### B. Test de sauvegarde des objets Storage

- Créer des objets synthétiques uniquement sous un préfixe CI unique du bucket test.
- Lister récursivement les objets du préfixe, télécharger chacun, conserver la clé relative, la taille et SHA-256.
- Construire une archive avec manifeste ; vérifier les chemins contre traversée, doublons, liens symboliques et limites de taille.
- Vérifier le contenu de l'archive par extraction temporaire et recalcul des SHA-256.
- Ne jamais inclure `service_role`, `.env`, JWT, ni paramètres de connexion.

### C. Test de restauration

- Restaurer les objets synthétiques dans un bucket de test distinct ou un préfixe de restauration isolé.
- Comparer inventaire, nombre, taille et SHA-256.
- Tester les téléchargements privés avec les mêmes contrôles d'accès.
- Restaurer le dump SQL correspondant dans une base PostgreSQL jetable, puis vérifier que chaque ligne de fichier externe pointe vers un objet restauré.
- Tester les échecs partiels et la reprise idempotente ; ne supprimer les sources qu'après validation complète.
- Nettoyer uniquement les objets et bases créés par le test, en vérifiant leur préfixe/nom avant suppression.

### D. Critères d'acceptation

- 100 % des références actives aux objets externes ont un objet correspondant après restauration.
- 100 % des objets inclus dans le périmètre ont même taille et même SHA-256.
- Bucket de destination reste privé.
- Aucun secret dans l'archive ou le manifeste.
- Un échec de transfert ou de restauration est visible et ne peut pas être marqué comme succès.
- Procédure testée deux fois (première restauration et reprise idempotente).
- Documentation de retour arrière et de réconciliation des objets orphelins.

## Limites et autorisations

- Travail autorisé ici : audit et préparation sur `feat/supabase-storage-test`, projet Supabase test gratuit et bucket test uniquement.
- Interdit : accès en écriture à la base Supabase principale, Render production, migration réelle, déploiement, bascule de `FILE_STORAGE_BACKEND`, fusion vers `main`.
- L'inventaire du disque Render et toute commande sur son environnement nécessitent un accès runtime dédié et une validation distincte avant exécution.
- Aucune sauvegarde/restauration réelle de production n'a été tentée.


## Reprise après validation de la messagerie — 2026-12-29

- La tranche messagerie est intégrée dans la branche de test `feat/supabase-storage-test` via PR #100 ; CI push et PR réussies.
- Nouvelle branche de travail `feat/supabase-storage-backup`, sans lien avec `main`.
- Première brique préparatoire : `src/supabase_storage.js` expose `listObjects(prefix, options)` ; parcours récursif, pagination, vérification `public=false`, validation des clés et plafond d'inventaire.
- Test unitaire couvre les dossiers imbriqués ; test HTTP opt-in couvre la visibilité d'un objet temporaire dans le bucket privé de test.
- PR #101 ouverte vers `feat/supabase-storage-test`, en brouillon. CI push en attente de fin d'initialisation au moment de cette mise à jour.

### Étapes restantes avant toute migration ou bascule

1. Valider la primitive d'inventaire en CI et sur le bucket de test.
2. Construire l'export des objets Storage avec manifeste (clé relative, taille, SHA-256), sans secrets.
3. Étendre l'archive complète pour inclure dump PostgreSQL + `UPLOAD_DIR` + objets Storage.
4. Construire la restauration vers une base et un bucket de test distincts ; contrôler toutes les références et empreintes.
5. Tester la reprise idempotente, les transferts partiels et la réconciliation des orphelins.
6. L'inventaire réel Render reste une opération distincte : aucun accès runtime ni commande de diagnostic sur Render n'est autorisé par cette tâche.


## Cinquième tranche — export Storage local avec manifeste (2026-12-29)

- Branche de travail : `feat/supabase-storage-backup-export`, basée sur `feat/supabase-storage-test` après fusion de la PR #101.
- `src/supabase_storage_backup.js` exporte les objets d'un préfixe vers un dossier local neuf, sans écraser une sauvegarde existante.
- Chaque fichier exporté est contrôlé par rapport à la taille annoncée ; le manifeste `MANIFEST.storage.json` contient la clé relative, la taille, l'empreinte SHA-256 et la date de mise à jour.
- Limites de sécurité : 100 000 objets maximum et 10 Gio maximum par export ; chemins absolus, traversées (`..`), doublons, objets hors préfixe et tailles incohérentes rejetés.
- Les fichiers sont créés avec des permissions restrictives sur les systèmes compatibles ; aucun secret, jeton ou clé Service Role n'est écrit dans le manifeste.
- Commande explicite : `npm run storage:export -- --prefix <préfixe> --destination <nouveau-dossier>` ; l'option `--all` permet l'export global uniquement lorsqu'elle est explicitement choisie.
- Le script Windows `backup-complete.ps1` peut intégrer les objets Storage à l'archive complète avec `BACKUP_INCLUDE_SUPABASE_STORAGE=1` ; un préfixe facultatif peut être fourni via `SUPABASE_STORAGE_BACKUP_PREFIX`.
- Si `FILE_STORAGE_BACKEND=supabase` mais que l'option d'inclusion n'est pas activée, le script Windows arrête la sauvegarde au lieu de produire silencieusement une archive incomplète.
- Tests unitaires ajoutés pour export nominal, empreintes, collision de destination, traversée de chemin, doublons, tailles et plafond total.
- La commande n'a pas été exécutée contre le bucket réel ; la CI doit valider le code avant toute utilisation.

- Test statique ajouté pour vérifier le branchement du script Windows et la vérification SHA-256 de l'archive.


## Sixième tranche — restauration contrôlée par manifeste (2026-12-29)

- Ajout de `src/supabase_storage_restore.js` et de la commande `npm run storage:restore -- --source <dossier> --target-prefix <préfixe>`.
- Avant transfert, le programme vérifie le format du manifeste, l'ensemble exact des fichiers, l'absence de liens symboliques, les chemins, les tailles et les SHA-256.
- La destination doit être un préfixe explicite distinct et non imbriqué avec le préfixe source.
- Aucun écrasement : un objet déjà présent est ignoré uniquement si son contenu et son SHA-256 correspondent ; tout conflit ou objet supplémentaire bloque la restauration.
- Après chaque transfert, relecture et vérification SHA-256 ; contrôle final du nombre d'objets et des tailles.
- Reprise partielle idempotente implémentée : une seconde exécution reconnaît les objets déjà restaurés et les saute s'ils sont identiques.
- Les types MIME sont conservés dans le manifeste et réutilisés lors de la restauration.
- Tests unitaires hors ligne de restauration et de reprise ajoutés ; CI push run `52428122582` et CI PR run `52428126444` : **success** sur le commit code `83c764f07842b2065929d054cf220f0e5000fac0`.
- Important : ces tests de restauration utilisent des adaptateurs simulés. Aucun objet n'a encore été restauré dans le bucket Supabase de test ; l'intégration réelle export → restauration sous préfixes synthétiques isolés reste à faire.

### Étapes restantes

1. Ajouter un test HTTP réel export → restauration dans le bucket de test, sous préfixes CI uniques ; vérifier les SHA-256 et nettoyer uniquement ces préfixes synthétiques.
2. Restaurer le dump PostgreSQL associé dans une base jetable et contrôler les références `stored_files` / pièces jointes.
3. Tester les reprises après transfert partiel et les orphelins sur le bucket de test réel.
4. Préparer une procédure d'archive complète et de restauration de bout en bout, avec preuves.
5. Aucun accès Render, aucune migration réelle, aucune activation du backend ou fusion vers `main` sans autorisation distincte.


## Septième tranche — test HTTP réel export → restauration (2026-12-29)

- Test réel exécuté via GitHub Actions : deux objets synthétiques du bucket de test sont exportés, restaurés sous un second préfixe CI unique, puis relus et comparés par octets et SHA-256.
- La seconde restauration confirme l'idempotence : 0 nouvel objet restauré, 2 objets identiques ignorés.
- Nettoyage des deux préfixes temporaires confirmé.
- CI push run `52428392176` et PR run `52428396296` : **success**, commit testé `d32a6648e8784977041c03003db0ff0f851f6ef5`.
- Log : `Supabase Storage backup integration : export/restore/hash/resume/cleanup OK`.
- PR #102 fusionnée dans cette branche de test uniquement, merge commit `2081aef9928ec0f0a7082c8bfcc2e38386fc6aa9`.
- Limite restante : le cycle combiné dump PostgreSQL + objets Storage et la vérification exhaustive des références métier ne sont pas encore validés. Aucune restauration de production n'a été tentée.


## Huitième tranche — test complet dump PostgreSQL + Supabase Storage (2026-12-29)

- Branche de travail dédiée : `feat/supabase-storage-full-restore-test`, issue de `feat/supabase-storage-test`.
- Nouveau scénario d'intégration : `test/supabase-storage-full-restore-integration.js`.
- Deux bases PostgreSQL locales jetables sont exigées : noms contenant `test`, hôtes strictement `localhost` ou `127.0.0.1), et bases source/destination distinctes.
- Le test construit un schéma synthétique via migrations 060, 137, 139 et 140, avec trois fichiers référencés par `stored_files`, achats, justificatifs et messagerie.
- Il produit un vrai dump avec `src/backup.js` / `pg_dump`, restaure ce dump dans la base vide via `src/restore.js`, exporte et restaure les objets Storage sous un préfixe différent.
- Les clés `stored_files.storage_key` doivent être remappées du préfixe source vers le préfixe de destination après la restauration Storage ; les références d'attachement continuent de pointer vers les mêmes UUID.
- Le contrôle compare toutes les références, les objets présents, les objets orphelins, les tailles et les SHA-256 ; il vérifie aussi la reprise idempotente et simule un objet manquant puis un objet sans référence.
- Le workflow installe le client PostgreSQL 17 et crée deux bases jetables. L'exécution HTTP réelle attend le résultat CI ; aucune validation n'est déclarée à ce stade.
- Périmètre strict : bucket Supabase test et bases PostgreSQL GitHub Actions jetables uniquement. Aucun accès Render, aucune base réelle, aucune migration réelle, aucune activation ni fusion vers `main`.


## Validation complète — dump PostgreSQL + Supabase Storage (2026-12-29)

- Scénario exécuté avec succès dans GitHub Actions : run `52429589728`, commit `3dc1ed1d356be4c8e1dfc7a3e7ef49cc1dac61c0).
- Le test a construit deux bases PostgreSQL 17 locales jetables distinctes, appliqué les migrations 060/137/139/140 au schéma source synthétique, puis produit un vrai dump via `src/backup.js` et `pg_dump`.
- Le dump a été restauré dans la seconde base vierge via `src/restore.js` et `psql`.
- Trois objets synthétiques du bucket privé de test ont été exportés et restaurés sous un préfixe distinct.
- Après restauration Storage, les trois clés `stored_files.storage_key` ont été remappées dans la base restaurée vers le nouveau préfixe ; les UUID des références de pièces jointes sont restés inchangés.
- Vérification réussie : 3 références d'attachement (achats, justificatifs, messagerie), 3 lignes `stored_files`, 3 objets Storage ; chaque objet relu correspond à la taille et au SHA-256 enregistrés.
- Reprise idempotente réussie : 0 nouvel upload, 3 objets identiques ignorés.
- Contrôles négatifs réussis : un objet manquant et un objet Storage orphelin sont détectés comme erreurs.
- Nettoyage des deux préfixes synthétiques terminé ; aucune donnée de test conservée.
- Log de preuve : `Supabase full backup/restore integration : PostgreSQL dump + Storage + DB references + SHA-256 + resume + orphan checks + cleanup OK`.
- Limite : schéma et enregistrements synthétiques couvrant les trois familles de pièces jointes migrées, pas un clone complet de toutes les tables de Manager PRO ni un inventaire des fichiers d'un environnement Render. Ce test ne prouve donc pas la restauration complète des données réelles.
- Aucun accès Render, aucune base réelle, aucune migration réelle, aucun déploiement, aucune activation de `FILE_STORAGE_BACKEND=supabase`, aucune fusion vers `main`.


## Neuvième tranche — commande orchestrée de restauration complète (2026-12-29)

- Ajout de `scripts/restore-full-supabase-backup.js` : orchestration dump PostgreSQL + manifeste/export Storage + remappage transactionnel des `stored_files.storage_key` + vérification finale.
- Garde-fous obligatoires : base cible PostgreSQL locale (`localhost`, `127.0.0.1` ou `::1`), nom contenant `test`, refus des noms évoquant production/Render/Neon, base cible vide, bucket explicitement nommé test/CI/sandbox, préfixe destination `ci-`/`test-`/`sandbox-` distinct du préfixe source.
- La commande vérifie le dump gzip/SQL, restaure la base vide via le restaurateur PostgreSQL existant, restaure les objets via le moteur Storage existant, puis remappe les clés dans une transaction PostgreSQL.
- Le contrôle de cohérence balaie toutes les colonnes `public.*.storage_ref`, vérifie les UUID `stored_files`, le nombre d'objets, les tailles et SHA-256, et rejette les objets orphelins.
- Usage de test uniquement : `node scripts/restore-full-supabase-backup.js --dump <fichier.sql.gz> --storage-export <dossier-export> --target-prefix <ci-restored-...>` avec `DATABASE_URL` pointant sur une base locale vide et les variables Supabase du bucket de test.
- En cas d'échec, aucune suppression automatique n'est tentée : le dump et l'export source sont conservés, et la destination de test doit être inspectée avant reprise. La commande ne restaure pas une base distante et ne constitue pas une procédure de production.
- Tests hors ligne ajoutés : arguments, refus de destinations non locales/non test, bucket non test, préfixes imbriqués, base non vide et remappage transactionnel.
- CI GitHub Actions run `52430684961` : **success** sur le commit `65bdb61b88a9f1b6b83e2923fbf20bc454a89a4b`.
- Le test d'intégration réel appelle maintenant `restoreFullBackup` (la nouvelle orchestration) au lieu de reproduire manuellement les étapes. Preuve du log : `Supabase full backup/restore integration : PostgreSQL dump + Storage + DB references + SHA-256 + resume + orphan checks + cleanup OK`.
- Test hors ligne de la commande : `supabase-storage-full-restore-cli : arguments + destination guards + empty DB + atomic key remap OK`.
- CI a validé syntaxe, tests hors ligne Storage, migrations sur PostgreSQL jetable, dump PostgreSQL réel, restauration dans la seconde base locale vide, export/restauration des objets du bucket privé de test, remappage DB et vérifications négatives.
- Le périmètre réel demeure un jeu synthétique de trois fichiers et trois familles de pièces jointes. Le programme est délibérément verrouillé sur le projet `txherrsevhplpveskyhp` et le bucket `manager-pro-storage-test`, ainsi que sur PostgreSQL local dont le nom contient `test` ; il ne peut pas cibler Render, Neon ou une base distante.


## Audit élargi des emplacements et références (2026-12-29)

Rapport détaillé : [AUDIT_EMPLACEMENTS_REFERENCES_FICHIERS_MANAGER_PRO.md](./AUDIT_EMPLACEMENTS_REFERENCES_FICHIERS_MANAGER_PRO.md).

Constats bloquants avant procédure opérationnelle :

1. Le vérificateur de restauration complète inspecte les colonnes `storage_ref`, mais pas encore toutes les références textuelles `stored_files:<uuid>` dans `photo_path`, `file_path`, `attachment_path`, signatures, `receipt_url` et JSON `app_settings`.
2. Les sauvegardes logiques client de `src/tenant-backups.js` ne sélectionnent pas automatiquement `stored_files` : table sans `client_id`/`station_id`, références par texte sans FK. Les restaurations client peuvent donc rétablir des références sans registre ni objet.
3. La suppression définitive client supprime les lignes `stored_files` mais ne nettoie pas les objets distants Supabase ; risque d'objets orphelins.
4. `hr_documents.file_path` reste une chaîne libre, sans passage par le moteur central dans la route consultée.
5. `usage_reports.pdf` reste un BYTEA indépendant et n'est pas dans l'allowlist des sauvegardes logiques plateforme.
6. L'archive mensuelle ne joint pas les lignes de `purchase_attachments` et `expense_receipts`, seulement les références de justificatifs `expenses.receipt_url` qu'elle sait lire.
7. Le script Windows vérifie le commutateur `FILE_STORAGE_BACKEND`, mais pas la présence effective de lignes `stored_files.storage_provider='supabase'` lorsque le backend d'écriture est revenu à `postgres`.
8. Le test des sauvegardes logiques doit valider la sérialisation/réhydratation des Buffer BYTEA historiques.

Inventaire statique des sources et migrations réalisé en lecture seule. Aucun inventaire de lignes réelles ni du disque Render n'a été effectué. L'accès runtime/base réelle reste une étape distincte nécessitant autorisation explicite. Ne pas activer le backend Supabase en production ni préparer une bascule tant que les points bloquants ne sont pas corrigés et testés.


## Dixième tranche — inventaire élargi des références de fichiers (2026-12-29)

- Branche de travail : `feat/storage-reference-verifier`, basée sur `feat/supabase-storage-test`.
- Le vérificateur de restauration ne se limite plus aux colonnes `storage_ref` : il parcourt les colonnes textuelles et JSON du schéma `public` pour retrouver les références `stored_files:<uuid>`, y compris les chemins historiques (`photo_path`, `file_path`, `attachment_path`, `receipt_url`, `image_path`, `handwritten_path`) et les valeurs JSON de `app_settings`.
- Chaque référence détectée doit correspondre à une ligne `stored_files`. Les lignes utilisant PostgreSQL conservent leurs octets dans le dump SQL ; les lignes Supabase doivent avoir été remappées sous le préfixe de restauration. Les objets Supabase restent soumis au contrôle d'inventaire, taille et SHA-256.
- Test ajouté pour trois emplacements représentatifs : `users.photo_path`, `message_attachments.storage_ref` et `app_settings.value` JSON.
- PR brouillon #104 : https://github.com/bkontao-crypto/Manager-Pro/pull/104 (base `feat/supabase-storage-test`, pas `main`).
- Au moment de la préparation de cette note, aucun statut CI n'était encore remonté pour le commit de la PR ; ne pas déclarer cette tranche validée avant résultat vert.

### Restant bloquant après cette tranche

1. Corriger les sauvegardes logiques client : inclure les lignes `stored_files` effectivement référencées, préserver correctement les valeurs BYTEA/Buffer au format JSON et définir une stratégie testée pour les objets Supabase distants. Tant que ce point n'est pas corrigé, ne pas considérer une sauvegarde logique client comme complète lorsqu'elle référence des fichiers.
2. Tester le cycle export/restauration logique client sur une base PostgreSQL jetable avec fichiers BYTEA et références Supabase synthétiques.
3. Corriger l'inclusion des justificatifs d'achats dans l'archive mensuelle et traiter `usage_reports.pdf` / `hr_documents.file_path` selon une stratégie de stockage documentée.
4. Corriger la sauvegarde Windows pour détecter les objets distants réellement présents, même si le commutateur backend est revenu à PostgreSQL ; refuser également une archive lorsque `UPLOAD_DIR` est absent au lieu de fabriquer un dossier vide.
5. Inventaire runtime Render et base réelle : opération séparée, lecture seule, qui nécessite une autorisation explicite spécifique. Aucun accès n'a été effectué.


## Onzième tranche — sauvegardes logiques client : fichiers BYTEA et garde-fou Storage (2026-12-29)

- `src/tenant-backups.js` identifie les références `stored_files:<uuid>` présentes dans les lignes réellement sélectionnées pour le paquet logique, puis ajoute les lignes correspondantes de `stored_files` à l'archive.
- Une sauvegarde logique est maintenant refusée avec une erreur explicite si une ligne référencée est hébergée dans Supabase Storage. Le format logique v1 n'embarque pas encore les octets distants ; mieux vaut bloquer que produire une archive faussement complète. Pour ces clients, l'archive complète PostgreSQL + Supabase Storage reste le chemin pris en charge.
- À la restauration logique, les objets Buffer sérialisés par `JSON.stringify` sous la forme `{type:'Buffer',data:[...]}` sont reconvertis en Buffer avant insertion des colonnes `content` BYTEA.
- Tests statiques ajoutés dans `test/step23-isolated-backups-static.js` pour l'inclusion des lignes, le refus des objets Supabase distants et la réhydratation Buffer.
- Le commit de cette tranche est présent sur `feat/storage-reference-verifier`. Aucun statut GitHub Actions n'est encore remonté pour le commit le plus récent ; validation CI en attente.
- Limite : cette tranche couvre les fichiers centraux `stored_files` référencés dans les données du paquet. Elle ne rend pas encore le format logique client compatible avec les objets distants, et ne résout pas les fichiers historiques hors `stored_files`.


## Douzième tranche — archives mensuelles et sauvegarde Windows (2026-12-29)

- `src/monthly_archive.js` inclut désormais les pièces jointes originales de `purchase_attachments` dans le dossier Achats de l'archive mensuelle, qu'elles soient encore en BYTEA ou référencées par `storage_ref`. Une pièce jointe introuvable provoque l'échec de génération au lieu d'être omise silencieusement.
- `scripts/windows/backup-complete.ps1` refuse maintenant de créer une archive si `UPLOAD_DIR` est absent : il ne fabrique plus un dossier uploads vide qui donnerait l'impression d'une sauvegarde complète.
- Nouveau contrôle en lecture seule `scripts/check-supabase-storage-backup-required.js` : compte les lignes `stored_files.storage_provider='supabase'` et impose `BACKUP_INCLUDE_SUPABASE_STORAGE=1` si des objets distants existent, même si `FILE_STORAGE_BACKEND` a été remis à PostgreSQL. Les schémas antérieurs sans colonne `storage_provider` sont reconnus.
- Tests statiques correspondants ajoutés à `test/step26-complete-backup-static.js` ; workflow Storage élargi pour exécuter ces tests et vérifier la syntaxe des modules touchés.
- Ces changements sont sur la branche `feat/storage-reference-verifier`, PR brouillon #105 vers `feat/supabase-storage-test`. CI non encore confirmée au moment de cette note.

### Limites
- Les justificatifs de dépenses et autres fichiers indépendants doivent encore être examinés dans le parcours de l'archive mensuelle.
- Le contrôle Windows détecte les lignes Supabase du registre `stored_files`, pas des objets déposés manuellement dans le bucket sans référence DB.
- L'inventaire runtime Render et la validation réelle sur un disque Windows restent à faire dans des conditions de test autorisées.


### Complément — justificatifs de dépenses dans l'archive mensuelle (2026-12-29)

- Le parcours `buildExpenses` inclut désormais aussi les lignes de `expense_receipts` rattachées aux dépenses du mois, en plus des références historiques `expenses.receipt_url`.
- Les fichiers sont lus depuis BYTEA historique ou depuis `stored_files` via `storage_ref`. Une pièce jointe manquante fait échouer l'archive, elle n'est pas omise silencieusement.
- Le test statique de l'archive mensuelle couvre maintenant achats et justificatifs de dépenses.
- Validation CI de ces derniers commits en attente.


## Nouvelle tranche — sauvegarde client et suppression Storage sécurisées (2026-12-29)

Branche dédiée : `feat/client-storage-delete-safety` — PR brouillon #106 vers `feat/supabase-storage-test`.

### Sauvegarde logique client
- Les lignes `app_settings` dont la clé est propre au client (motif `client_*_<id>`) sont désormais incluses dans l'archive client.
- La restauration logique client remplace également ces réglages ; les réglages globaux et l'identité du client restent protégés.
- Les références `stored_files:<uuid>` présentes dans ces réglages sont ajoutées à l'inventaire des fichiers du paquet.
- Pour les objets Supabase, les octets sont téléchargés avant l'archive et contrôlés par taille et SHA-256. Ils sont encodés en base64 compact et restaurés en BYTEA PostgreSQL. Limite totale des objets distants embarqués : 70 Mio. En cas de fichier manquant, d'empreinte incorrecte ou de dépassement, la sauvegarde échoue sans paquet annoncé comme valide.

### Suppression définitive
- La création de l'archive finale et la purge utilisent la même transaction PostgreSQL sérialisable : un changement concurrent peut faire échouer la transaction, jamais laisser croire à une sauvegarde cohérente.
- Un audit parcourt les colonnes texte/JSON publiques pour repérer les références qui subsistent hors des lignes du client supprimé. En cas de doute, le fichier est conservé.
- Les fichiers PostgreSQL BYTEA exclusifs sont supprimés dans la transaction. Les fichiers partagés sont conservés avec leur ligne `stored_files`.
- Les objets Supabase exclusifs sont enregistrés dans `storage_deletion_outbox` avant le COMMIT ; leur ligne `stored_files` reste présente jusqu'à confirmation de la suppression distante.
- Une route Super Admin permet de relancer le nettoyage. Les erreurs sont conservées dans la file (compteur de tentatives et dernier message). Une réponse HTTP 404 au DELETE est traitée comme une suppression déjà effectuée, pour reprendre après une panne entre Storage et PostgreSQL.
- Migration additive 141 : file outbox avec unicité par fichier, bucket et URL du projet Supabase épinglés ; accès table/séquence des rôles API publics révoqué.

### Tests ajoutés
- Test unitaire et test PostgreSQL jetable : échec Storage simulé, entrée persistée, registre conservé, nouvelle tentative réussie et suppression du registre seulement après confirmation. Le projet Supabase et le bucket doivent correspondre aux valeurs enregistrées.
- Test PostgreSQL jetable : une référence JSON dans `app_settings` partagée entre deux clients conserve le fichier ; un fichier référencé uniquement par le client reste exclusif.
- Test de migration : table, colonne d'erreur et unicité de `file_id`.
- Le test d'intégration existant de suppression client est enrichi pour vérifier un fichier référencé uniquement par `app_settings`, un fichier partagé, l'archive et la conservation de la référence de l'autre client. Il est syntaxiquement vérifié en CI ; son exécution exige un serveur local et une base complète jetable.
- CI GitHub Actions run #194 réussie sur le code de cette tranche : tests hors ligne, migrations 137–141 sur PostgreSQL jetable, audit de références, file outbox et échanges avec le bucket Supabase de test. Le scénario HTTP complet de suppression client reste à exécuter sur un serveur local et une base complète jetable ; aucune migration réelle n'a été appliquée.

### Limites et garde-fous
- Le nettoyage Storage est différé et reprenable ; tant que la file contient des lignes, les métadonnées restent présentes.
- Les références non structurées hors colonnes texte/JSON (ex. chemins locaux historiques) ne sont pas transformées par cette tranche.
- Aucun accès Render, base réelle, bucket de production, déploiement ou modification de `main`.


## Mise à jour finale — test d'intégration complet et intégration branche (2026-12-29)

La tranche de sauvegarde/suppression client est intégrée dans `feat/supabase-storage-test` par la PR [#107](https://github.com/bkontao-crypto/Manager-Pro/pull/107), fusion squash commit `f7a5b20ec233ed9edccc3b880f76ffd9ad8ba9d1`. La PR #106 avait été fusionnée dans la branche intermédiaire ; la PR #107 a réconcilié les 19 fichiers de la tranche sur la branche Storage.

### Preuves de validation
- GitHub Actions run #202 (`52454585387`) : succès sur la branche source après correction du démarrage du serveur.
- GitHub Actions run #203 (`52454594057`) : succès sur la PR vers `feat/supabase-storage-test`.
- Le workflow crée une base PostgreSQL jetable neuve, applique les migrations complètes 001–141, initialise un Super Admin CI et démarre l'API localement.
- Test HTTP complet réussi : refus des confirmations incorrectes (403/400/404), panne simulée (409) avec rollback intégral, suppression (200), archive téléchargeable, 33 lignes supprimées dans 19 tables, 4 fichiers BYTEA exclusifs supprimés.
- Le fichier référencé uniquement par `app_settings` est inclus dans l'archive puis supprimé ; le fichier partagé est conservé ; le client B, ses références, les comptes globaux, rôles, factures plateforme et protections audit restent intacts.
- Les tests de file Storage sur PostgreSQL jetable vérifient l'échec de suppression distante, la conservation des métadonnées/outbox puis la reprise réussie. Les échanges réels avec le bucket privé de test et les tests de restauration complète passent également.

### Correctif de démarrage découvert pendant le test
Un `catch` orphelin préexistant dans `src/purchase_orders.js` empêchait le chargement de l'API. Le bloc mal placé, qui référençait une variable locale à une autre route, a été retiré ; le fichier est maintenant inclus dans les contrôles `node --check` du workflow.

### Périmètre inchangé
La migration 141 et les tests d'intégration ont été exécutés uniquement sur les bases jetables et le bucket Supabase de test. Aucun accès Render, aucune base réelle, aucune migration de production, aucun déploiement, aucune activation Storage et aucune modification de `main`.

La validation CI post-fusion sur le commit de la branche cible est également réussie : run #204 (`52454923004`). Le test HTTP complet y repasse avec succès.


### Confirmation CI post-fusion (2026-12-29)

Le run GitHub Actions #204 (`52454923004`), déclenché après la fusion de la PR #107 dans `feat/supabase-storage-test`, est terminé avec succès. Le scénario HTTP complet a de nouveau passé sur une base PostgreSQL jetable neuve : rollback après panne simulée, suppression finale, archive, références `app_settings`, fichier partagé, isolation du client B et protections d'audit. Les migrations 001–141 et les échanges Storage de test sont verts sur cette exécution post-fusion.


## Mise à jour — rapports PDF de plateforme (2026-12-29)

- La sauvegarde logique plateforme inclut désormais la table indépendante `usage_reports` en plus des paramètres et comptes globaux.
- Les lignes `usage_reports.pdf` sont exportées comme BYTEA dans l'archive gzip JSON. À la restauration, les objets JSON Buffer sont réhydratés en Buffer Node.js avant insertion PostgreSQL, afin de préserver exactement les octets PDF.
- L'allowlist de restauration plateforme accepte explicitement `usage_reports`. La restauration reste additive/upsert : elle restaure les rapports de l'archive sans supprimer les rapports supplémentaires présents dans la cible.
- Le contrôle statique `test:step23-isolated-backups-static` vérifie l'inclusion et la réhydratation BYTEA.
- À valider en CI sur base PostgreSQL jetable : sauvegarde plateforme, restauration d'un PDF synthétique, comparaison longueur/SHA-256 et absence d'altération des données client.
- Aucun rapport réel, aucune base distante, aucun Render, aucune migration, aucun déploiement et aucune branche `main` n'ont été touchés.


## Treizième tranche — cohérence manifeste PostgreSQL + Storage (2026-12-29)

Branche : `feat/supabase-storage-test`.

- `src/supabase_storage_backup.js` expose `verifyDatabaseInventory()` : compare exactement les clés du manifeste avec les lignes `stored_files` du fournisseur Supabase, contrôle le nombre, la taille et le SHA-256 ; refuse les objets orphelins dans le périmètre exporté, les références absentes, les doublons et les métadonnées incohérentes.
- `scripts/export-supabase-storage.js --verify-database` effectue la comparaison après export. En cas d'écart, le dossier exporté est supprimé et la commande échoue.
- `scripts/check-supabase-storage-backup-required.js` exige `BACKUP_INCLUDE_SUPABASE_STORAGE=1` dès que Supabase est configuré, même si le registre DB ne contient aucune ligne distante ; il refuse aussi une configuration partielle.
- `scripts/windows/backup-complete.ps1` active la vérification DB/manifeste et applique la même priorité des variables que `dotenv` : variables du processus avant `.env`.
- Tests unitaires ajoutés pour objet manquant, objet orphelin, clé hors préfixe, taille divergente et SHA-256 divergent ; assertions statiques sur le script Windows et le contrôle de configuration.
- CI #240 (`52464209481`) et #254 (`52465639773`) réussies. Le run #254 passe les deux jobs : `storage-tests` et `windows-backup-script-syntax` sur `windows-latest`. Les tests hors ligne, migrations 137–141, bucket privé, restauration complète PostgreSQL + Storage, scénario HTTP de suppression client et syntaxe PowerShell sont verts. Le script Windows n'a pas été exécuté opérationnellement sur un poste Windows réel.

### Limites conservées

- Une comparaison manifeste/registre ne démontre pas que le dump SQL contenu dans la même archive correspond exactement au même instantané DB. Seule une restauration du dump exact suivie de la vérification des objets le démontre.
- L'inventaire de chemins locaux et `UPLOAD_DIR` sur Render reste non effectué. `hr_documents.file_path` demeure non normalisé, sans flux d'upload/download confirmé.
- Aucune base réelle, aucun bucket de production, aucun Render et aucune branche `main` ne sont concernés.

- Correctif PowerShell découvert par le runner Windows : l'apostrophe typographique U+2019 dans une chaîne était interprétée comme délimiteur par le parseur. Le message a été reformulé ; les chemins finissant par un antislash ont aussi été remplacés par le caractère `[char]92` pour éviter toute ambiguïté. Le run #254 confirme la syntaxe.
- Une assertion statique existante (`test/step26-complete-backup-static.js`) a été alignée sur le libellé SHA-256 actuel ; le contrôle de hash reste actif.

## Dixième tranche — archive ZIP complète et restauration depuis le ZIP (2026-12-29)

- PR #112 fusionnée dans `feat/supabase-storage-test` uniquement ; commit squash `66c928628ee911483a179bbc9505361c3286d051`. Aucune fusion dans `main`.
- CI GitHub Actions run #257 (`52467287865`) : **SUCCESS**, jobs `storage-tests` et `windows-backup-script-syntax`.
- Le test `test/supabase-storage-full-restore-integration.js` exécute désormais le véritable `scripts/windows/backup-complete.ps1` sous PowerShell 7 dans le runner jetable Ubuntu, avec :
  - deux bases PostgreSQL 17 locales jetables et distinctes ;
  - trois objets synthétiques dans le bucket privé Supabase de test, sous un préfixe source CI unique ;
  - un fichier synthétique imbriqué dans `UPLOAD_DIR` ;
  - variables de test uniquement, sans `.env` ajouté à l'archive.
- Le ZIP créé est extrait indépendamment (`unzip`) ; le test compare l'inventaire extrait au manifeste, vérifie chaque taille et chaque SHA-256, contrôle la présence du dump SQL, du manifeste Storage et du fichier local, refuse les chemins dangereux et vérifie l'absence de la clé Service Role et de `.env`.
- La restauration est lancée à partir des seuls fichiers extraits du ZIP : dump PostgreSQL vers la base locale cible vide et objets Storage vers un préfixe de restauration distinct. Le moteur vérifie le remappage des clés `stored_files`, les références métier, le nombre d'objets, les tailles et SHA-256.
- Les trois références synthétiques (achats, justificatif, messagerie) sont conservées ; la reprise idempotente et les contrôles d'objet manquant/orphelin sont exécutés dans le même scénario. Le test HTTP de suppression client/PDF existant passe aussi dans le run #257.
- Le script PowerShell a été rendu indépendant des séparateurs de chemin et la copie de `UPLOAD_DIR` conserve les fichiers directement sous `uploads/`.
- **Limite à ne pas masquer :** l'exécution intégrale du script ZIP a été réalisée sous PowerShell 7 sur Linux CI, pas sur un poste Windows natif. Le job `windows-latest` valide la syntaxe PowerShell, mais ne fait pas encore tourner le scénario complet sur Windows. La compatibilité opérationnelle native Windows doit donc rester distincte de cette preuve CI.
- Aucun accès Render, aucune base de production, aucun bucket de production, aucun déploiement, aucune bascule de stockage. L'inventaire réel des chemins locaux sur Render reste non effectué.
