# Audit des emplacements et références de fichiers — Manager PRO

Date : 2026-12-29  
Branche examinée : `feat/supabase-storage-test`  
Méthode : lecture seule du code, des migrations et des scripts de sauvegarde/restauration.  
Aucune connexion à la base réelle, aucun accès au disque Render, aucune migration ni modification applicative.

## 1. Conclusion exécutive

Le moteur `src/files.js` centralise une partie importante des fichiers, mais **Manager PRO ne possède pas encore un stockage unique pour tous ses documents**. Le dépôt contient quatre familles distinctes :

1. `stored_files` : fichiers centralisés, historiquement en PostgreSQL BYTEA, désormais possibles dans Supabase Storage.
2. Pièces jointes métier conservées dans leurs tables (`purchase_attachments.data`, `expense_receipts.data`, `usage_reports.pdf`).
3. Fichiers locaux et anciens chemins (`UPLOAD_DIR`, en particulier les anciennes pièces jointes de messagerie).
4. Fichiers et archives temporaires/générés, qui ne constituent pas tous des documents persistants.

La sauvegarde PostgreSQL + Storage testée couvre les objets du moteur central et les références `storage_ref) des trois familles migrées. Elle ne couvre pas encore l'ensemble des références textuelles historiques, des sauvegardes isolées par client, des chemins locaux réellement présents sur Render, ni tous les documents binaires indépendants.

**Décision : ne pas activer `FILE_STORAGE_BACKEND=supabase` en production et ne pas considérer la restauration opérationnelle complète comme prête.**

## 2. Inventaire des emplacements confirmés

| Emplacement / table | Nature constatée | État du circuit | Sauvegarde/restauration |
|---|---|---|---|
| `stored_files.content` | BYTEA PostgreSQL historique | Lecture/écriture centralisées par `src/files.js` | Inclus dans le dump PostgreSQL |
| `stored_files` avec `storage_provider='supabase'` | Objet du bucket privé + métadonnées PostgreSQL | Moteur central, hash et taille contrôlés | Export Storage dédié + dump SQL ; restauration complète testée en environnement synthétique |
| `UPLOAD_DIR` | Fichiers locaux, anciens fichiers et sources temporaires de messagerie | Lecture des anciens chemins dans `src/files.js`; certains flux les utilisent comme sources | Copié par le script Windows si présent ; runtime Render non inspecté |
| `purchase_attachments.data` | BYTEA historique | Les nouvelles pièces jointes utilisent `storage_ref` | Dump SQL couvre les anciennes données ; Storage export couvre les nouvelles |
| `expense_receipts.data` | BYTEA historique | Les nouveaux justificatifs utilisent `storage_ref` | Même constat que les pièces jointes achats |
| `message_attachments.file_path` | Ancien chemin local | Lecture historique conservée | Dépend du dump SQL + copie du bon `UPLOAD_DIR` |
| `message_attachments.storage_ref` | Référence au moteur central | Nouvelles pièces jointes et documents envoyés par messagerie | Dump SQL + export Storage |
| `usage_reports.pdf` | PDF directement en BYTEA | Stocké et relu directement par `src/usage_report.js`, hors `src/files.js` | Dump PostgreSQL global ; pas inclus dans l'allowlist des sauvegardes logiques plateforme |
| `BACKUP_DIR` | Dumps SQL et archives logiques client/plateforme | Stockage local distinct de `UPLOAD_DIR` | Le dossier de sauvegarde lui-même n'est pas une preuve de sauvegarde hors site |

## 3. Références centralisées repérées

Les références `stored_files:<uuid>.<extension>` sont conservées dans plusieurs colonnes ou paramètres :

- Identités et images : `users.photo_path`, `stations.photo_path`, `customers.photo_path`, `suppliers.photo_path`, `employees.photo_path`, `products.photo_path`, `stations.banner_path`.
- Branding et configuration : paramètres `app_settings` pour logo, favicon, arrière-plan de connexion, bandeau, images publicitaires client et bandeau client.
- Documents fiscaux : `fiscal_documents.file_path`.
- Dettes RH : `employee_debts.attachment_path`.
- Signatures : `client_signatures.image_path` et `client_signatures.handwritten_path`.
- Achats : `purchase_attachments.storage_ref`.
- Justificatifs de dépenses : `expense_receipts.storage_ref`.
- Messagerie : `message_attachments.storage_ref`.

Les modules observés qui utilisent le moteur central comprennent notamment `auth.js`, `admin.js`, `branding.js`, `home_page.js`, `signature.js`, `fiscal.js`, `hr.js`, `docs.js`, `messaging.js`, `purchase_orders.js` et `manager_extras.js`.

Les anciens chemins non préfixés `stored_files:` restent lus via `UPLOAD_DIR`. Une restauration qui ne remet que les lignes PostgreSQL ou que les objets Storage ne suffit donc pas à garantir leur disponibilité.

## 4. Circuits non centralisés ou incomplets

### 4.1 Documents RH — `hr_documents.file_path`

Dans `src/hr_v2.js`, la route POST accepte `file_path` comme simple chaîne puis l'enregistre directement. Elle ne passe pas par `files.save`, ne valide pas que le fichier est dans `UPLOAD_DIR` et le code consulté ne montre pas de route dédiée de lecture/téléchargement de ce document.

**Risque :** le chemin peut désigner un fichier local, une référence centrale ou une valeur devenue invalide. Son contrat doit être clarifié avant migration.

### 4.2 Rapports d'utilisation — `usage_reports.pdf`

Le PDF est enregistré dans une colonne BYTEA dédiée et téléchargé directement depuis cette table. Il n'est pas géré par `stored_files`. Le dump SQL global le conserve, mais la sauvegarde logique plateforme ne sélectionne que `users`, `roles`, `permissions`, `role_permissions`, `app_settings` et `settings`.

**Risque :** l'historique des rapports n'est pas présent dans une sauvegarde logique plateforme actuelle.

### 4.3 Achats et justificatifs historiques

Les colonnes BYTEA `purchase_attachments.data` et `expense_receipts.data` restent nécessaires pour les anciennes lignes. Les migrations 139 autorisent maintenant soit les octets historiques, soit une référence `storage_ref`.

**Risque à vérifier :** les sauvegardes logiques client sérialisent les lignes PostgreSQL en JSON. Les objets Buffer sont transformés par JSON en objets `{type:'Buffer', data:[...]}`; aucun mécanisme explicite de réhydratation Buffer n'a été identifié dans le chemin de restauration logique. Un test aller-retour sur ces deux tables est requis avant de déclarer ces sauvegardes fiables.

### 4.4 Anciennes pièces jointes de messagerie

La migration 140 conserve `file_path` pour les anciennes pièces jointes et introduit `storage_ref` pour les nouvelles. Le code de téléchargement suit les deux voies.

**Risque :** les anciens fichiers restent dépendants du répertoire exact `UPLOAD_DIR` d'origine. Les fichiers temporaires fournis par le middleware d'upload doivent aussi être inventoriés dans le runtime.

### 4.5 Références dans les réglages JSON

Les images de branding, publicités et bandeaux clients peuvent être référencées dans `app_settings.value`, sous des clés JSON ou des clés textuelles client. Les sauvegardes logiques client ne sélectionnent pas ces paramètres par une relation `client_id`/clé étrangère ; la suppression définitive du client les traite séparément.

**Risque :** une sauvegarde/restauration logique client peut omettre ces paramètres et leurs références, même si les lignes métier principales sont présentes.

## 5. Défauts et limites identifiés dans les sauvegardes/restaurations

### Priorité critique — références Storage non toutes contrôlées

`scripts/restore-full-supabase-backup.js` inspecte les colonnes nommées `storage_ref`, puis vérifie les lignes `stored_files` et leurs objets Storage. Il ne parcourt pas encore toutes les colonnes textuelles qui peuvent contenir une référence `stored_files:<uuid>` : `photo_path`, `file_path`, `attachment_path`, `image_path`, `handwritten_path`, `receipt_url`, ni les valeurs JSON de `app_settings`.

Le test d'intégration précédent démontre donc la restauration des références `storage_ref` des trois familles synthétiques, pas l'intégralité des références de fichiers de Manager PRO.

### Priorité critique — sauvegardes logiques par client

`src/tenant-backups.js` sélectionne les tables client/station via les colonnes `client_id`/`station_id` et les relations FK. `stored_files` n'a pas ces colonnes et les colonnes qui pointent vers lui sont des chaînes, sans FK. La table centrale n'est donc pas incluse automatiquement dans le paquet client.

**Conséquence :** les sauvegardes/restaurations isolées client peuvent rétablir des chemins `stored_files:<uuid>` sans la ligne `stored_files` ni l'objet Supabase associé. Le mécanisme `storedFileIds()` visible dans ce module sert à la suppression définitive, pas à compléter les paquets de sauvegarde/restauration.

### Priorité élevée — suppression définitive et objets distants

La suppression définitive client supprime directement les lignes `stored_files` détectées dans les références, mais le code consulté ne supprime pas les objets correspondants dans Supabase Storage via `files.remove`/l'adaptateur Storage.

**Conséquence :** risque d'objets orphelins dans le bucket après suppression d'un client. Il faut prévoir une suppression distante contrôlée ou une file de nettoyage avec vérification d'absence de références partagées.

### Priorité élevée — archive mensuelle incomplète

`src/monthly_archive.js` joint les justificatifs dont la référence est dans `expenses.receipt_url` et commence par `stored_files:`. Il ne lit pas les tables `expense_receipts` ou `purchase_attachments` dans la construction des pièces jointes de l'archive mensuelle.

**Conséquence :** l'archive mensuelle métier ne doit pas être assimilée à une archive exhaustive de toutes les pièces justificatives.

### Priorité élevée — détection des objets Storage absents du script Windows

`scripts/windows/backup-complete.ps1` bloque si `FILE_STORAGE_BACKEND=supabase` et que `BACKUP_INCLUDE_SUPABASE_STORAGE` n'est pas activé. En revanche, si le backend repasse à `postgres` alors que des lignes `stored_files.storage_provider='supabase'` subsistent, le script ne vérifie pas lui-même la présence de ces lignes et peut ne pas inclure les objets distants.

**Conséquence :** la sauvegarde doit décider sur la présence effective de références/objets Supabase, pas uniquement sur la valeur du commutateur d'écriture.

### Priorité élevée — restauration SQL historique

`src/restore.js` et la route de maintenance restaurent le dump PostgreSQL. Ils ne restaurent pas `UPLOAD_DIR` ni les objets Storage. La nouvelle orchestration complète est une commande de test locale, verrouillée sur le projet/bucket de test ; elle n'est pas encore intégrée à la procédure Windows ou à la route de maintenance.

### Priorité moyenne — dossier local absent

Le script Windows signale l'absence de `UPLOAD_DIR`, crée un dossier vide dans l'archive et continue. Une sauvegarde peut donc réussir alors que le répertoire attendu n'a pas été trouvé. Pour une sauvegarde opérationnelle, il faudra distinguer « dossier réellement vide » de « chemin ou montage manquant ».

## 6. Répertoire et fichiers générés

- Dockerfile : valeurs par défaut `UPLOAD_DIR=/data/uploads` et `BACKUP_DIR=/data/backups`, volume Docker `/data`.
- Exemple PC : chemins `D:/StationManagerData/uploads` et `D:/StationManagerData/backups`.
- PDF de fiscalité : fichiers temporaires construits pour ZIP, puis envoyés en réponse ; ils ne sont pas tous des archives persistantes.
- Archive mensuelle : ZIP généré à la demande à partir de PDF et de certains justificatifs ; ce n'est pas un dépôt durable des documents sources.
- Rapports PDF de plateforme : certains sont envoyés par e-mail et conservés dans `usage_reports.pdf`.
- Restauration maintenance : dump reçu écrit temporairement dans le dossier système, puis supprimé à la fin.
- Sauvegardes SQL et logiques : `BACKUP_DIR`, distinct du dossier des uploads.

**Non vérifié :** présence, taille, persistance et montage réel de ces répertoires sur Render. Le code et le Dockerfile ne prouvent pas qu'un disque persistant Render est attaché ni que les anciennes données y sont encore disponibles.

## 7. Matrice de couverture actuelle

| Domaine | Dump PostgreSQL global | Export Storage | Copie UPLOAD_DIR | Sauvegarde logique client |
|---|---:|---:|---:|---:|
| `stored_files` PostgreSQL BYTEA | Oui | Non nécessaire | Non | Pas garanti pour les fichiers sans relation client/station |
| `stored_files` Supabase | Métadonnées seulement | Oui si explicitement inclus | Non | Non |
| Achats BYTEA historiques | Oui | Non | Non | Inclus comme lignes, restauration Buffer à tester |
| Achats avec `storage_ref` | Référence seulement | Oui | Non | Ligne probablement incluse, objet/registre absent |
| Reçus BYTEA historiques | Oui | Non | Non | Inclus comme lignes, restauration Buffer à tester |
| Reçus avec `storage_ref` | Référence seulement | Oui | Non | Ligne probablement incluse, objet/registre absent |
| Messagerie ancienne `file_path` | Référence seulement | Non | Oui si chemin sous UPLOAD_DIR | Référence et fichier non garantis |
| Messagerie `storage_ref` | Référence seulement | Oui | Non | Ligne incluse, objet/registre absent |
| Documents fiscaux centralisés | Référence seulement | Oui si Supabase | Oui pour anciens chemins locaux | Fichier central non garanti |
| Images/signatures centralisées | Référence seulement | Oui si Supabase | Oui pour anciens chemins locaux | Fichier central non garanti |
| Documents RH `hr_documents.file_path` | Référence seulement | Indéterminé | Indéterminé | Ligne oui, contenu indéterminé |
| `usage_reports.pdf` | Oui | Non | Non | Non dans l'allowlist plateforme |

## 8. Actions requises avant procédure opérationnelle

1. **Inventaire SQL réel, en lecture seule :** compter les lignes par fournisseur de stockage, les références par colonne, les BYTEA historiques, les références invalides et les clés répétées ; ne sortir aucune donnée personnelle.
2. **Inventaire Storage test :** comparer chaque objet au registre `stored_files`, puis classer les objets sans référence et les références sans objet.
3. **Inventaire runtime Render :** confirmer le chemin réel `UPLOAD_DIR`, le volume persistant, le nombre/volume de fichiers et la présence des anciens chemins. Exiger une autorisation spécifique avant toute commande runtime.
4. **Compléter le vérificateur global :** détecter les références `stored_files:<uuid>` dans toutes les colonnes de chemin connues et dans les JSON, puis vérifier chaque référence contre `stored_files`.
5. **Réparer les sauvegardes isolées client :** exporter les lignes `stored_files` réellement référencées, exporter les objets Storage associés et restaurer les références/objets de façon atomique ou avec compensation.
6. **Corriger le nettoyage client :** supprimer les objets Storage seulement après contrôle de non-partage et validation de la transaction DB.
7. **Traiter les circuits indépendants :** décider du futur stockage de `usage_reports.pdf` et normaliser `hr_documents.file_path`.
8. **Tester les archives métier :** inclure les tables de pièces jointes achats et dépenses lorsque le périmètre le demande.
9. **Tester les sauvegardes logiques avec BYTEA :** vérifier export, import et empreinte des données binaires historiques.
10. **Faire deux restaurations de test complètes**, dont une reprise idempotente et un scénario d'échec contrôlé, avant d'écrire la procédure d'exploitation.

## 9. Limites de cet audit

Cet audit est exhaustif au niveau des emplacements et flux visibles dans les sources/migrations consultés sur la branche de test. Il ne constitue pas encore un inventaire des données effectivement présentes dans une base ou sur un serveur. Les volumes, chemins historiques, références orphelines et paramètres Render ne peuvent être confirmés sans accès runtime/base en lecture seule, qui n'a pas été utilisé ici.

Aucune donnée, migration, configuration Render, base réelle ou branche `main` n'a été modifiée.


## Mise à jour — clôture partielle des rapports PDF plateforme (2026-12-29)

Le constat historique de la section 4.2 est désormais partiellement traité sur la branche `feat/platform-usage-reports-backup` :

- `usage_reports` est ajouté au périmètre de sauvegarde logique plateforme.
- Les octets `usage_reports.pdf` sont transportés dans le paquet JSON gzip ; la restauration réhydrate explicitement les Buffer avant écriture BYTEA.
- La liste d'autorisation de restauration plateforme inclut cette table. Le mécanisme reste additif/upsert et ne purge pas les rapports absents de l'archive.
- Un contrôle statique couvre le branchement. La preuve de restauration BYTEA sur PostgreSQL jetable reste attendue avant clôture de cette tranche.

Les documents RH `hr_documents.file_path` restent non normalisés : l'interface consultée affiche uniquement les métadonnées et ne propose pas d'envoi/téléchargement du fichier. Aucune conversion automatique de chemins historiques n'est donc engagée ; il faut préserver les valeurs existantes jusqu'à clarification de leur contrat et des usages externes.

Cette mise à jour ne modifie pas les constats sur les anciens chemins `UPLOAD_DIR`, les fichiers réels Render, ni la nécessité d'un inventaire runtime autorisé.


## Mise à jour de cohérence — 2026-12-29

Les constats de la matrice historique ci-dessus doivent être lus avec les corrections suivantes :

- `usage_reports.pdf` est inclus dans `pg_dump` et dans la sauvegarde logique plateforme (`usage_reports` autorisé à la restauration). La PR #110 a ajouté un test PostgreSQL 17 jetable qui vérifie le PDF synthétique, son SHA-256 avant/après restauration et l'absence d'altération des données client. Run post-fusion #232 réussi sur `feat/supabase-storage-test`.
- Les sauvegardes logiques client incluent les lignes `stored_files` effectivement référencées et téléchargent/vérifient les objets Supabase correspondants avant de les transporter en BYTEA (limite cumulée 70 Mio). Les références non trouvées, tailles ou SHA-256 incorrects font échouer l'archive.
- Les sauvegardes complètes Windows exportent les objets du bucket quand Supabase est configuré et `BACKUP_INCLUDE_SUPABASE_STORAGE=1`. Une vérification ajoutée compare le manifeste au registre DB : chaque ligne Supabase doit avoir un objet correspondant, et chaque objet dans le périmètre exporté doit avoir une ligne `stored_files` avec taille et SHA-256 identiques. Les objets orphelins dans ce périmètre provoquent un échec explicite.
- La priorité des variables d'environnement dans le script PowerShell est alignée sur `dotenv` : l'environnement du processus prime sur `.env`.
- CI de la dernière tranche : run #240 (`52464209481`) puis run #254 (`52465639773`) réussis. Le run #254 valide aussi le parseur PowerShell sur `windows-latest`. Tests hors ligne, migrations 137–141, échanges bucket privé, restauration PostgreSQL + Storage, scénario HTTP de suppression client et syntaxe PowerShell réussis. L'exécution opérationnelle sur un poste Windows et la restauration de l'archive ZIP complète restent non exécutées.

### Écarts non clos

- Les anciens chemins locaux (`UPLOAD_DIR`, chemins historiques de messagerie, documents RH) ne sont pas tous normalisés ni reliés à `stored_files`. Une copie du répertoire local ne prouve pas que chaque chemin historique pointe vers un fichier existant.
- `hr_documents.file_path` reste un champ texte enregistré comme métadonnée ; le parcours RH actuel ne téléverse ni ne télécharge le fichier lui-même. Ne pas transformer automatiquement les chemins existants avant clarification de leur contrat et des usages externes.
- Le test de restauration complète PostgreSQL + Storage s'exécute sur deux bases locales jetables et le bucket privé de test. Il ne prouve pas la présence, la taille ni la persistance des fichiers réels sur Render.
- La vérification de manifeste assure la cohérence entre l'inventaire DB et le bucket exporté au moment du contrôle ; elle ne remplace pas la restauration du dump SQL exact contenu dans l'archive ZIP. Cette restauration opérationnelle doit rester une étape distincte avant toute procédure de production.

Aucune donnée réelle, aucun bucket de production, aucune configuration Render, aucun déploiement et aucune branche `main` n'ont été modifiés.
