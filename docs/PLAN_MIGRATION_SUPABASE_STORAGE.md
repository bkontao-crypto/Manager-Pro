# Plan — migration des fichiers vers Supabase Storage

Date : 2026-12-28  
Branche : `feat/supabase-storage-test`  
Statut : adaptateur et migrations 137/138 validés sur branche isolée. Projet Supabase Free séparé `Manager_Pro_Storage_Test`, sans données de production ; bucket privé `manager-pro-storage-test`. CI PostgreSQL 17, migrations 137/138 et RLS réussis. GitHub Actions run `52197657419`, tentative 2 : intégration HTTP réelle réussie ; log explicite `Supabase Storage integration : upload/read/hash/delete/private-bucket OK`. Aucun changement de production.



## Périmètre

Déplacer progressivement les fichiers de Manager PRO vers un bucket Supabase Storage privé, en conservant PostgreSQL comme registre des références et métadonnées. Cette première tranche ne couvre que le moteur central `stored_files`. Messagerie, justificatifs, achats, rapports, RH/fiscal, signatures et sauvegardes restent à migrer séparément après audit ciblé.

## Première tranche livrée sur la branche

- `src/supabase_storage.js` : client REST serveur pour upload, download et suppression d'objets.
- `src/files.js` : bascule facultative via `FILE_STORAGE_BACKEND=supabase`. Sans ce paramètre, les nouvelles écritures restent dans PostgreSQL ; la lecture/suppression des objets Supabase déjà créés reste possible si les variables de connexion sont conservées.
- Les références `stored_files:<uuid>.<ext>` sont conservées.
- Les anciens fichiers PostgreSQL restent lisibles après application de la migration 137. Les objets Supabase restent accessibles en lecture/suppression si les variables de connexion sont présentes, même lorsque l'écriture Supabase est désactivée.
- Le téléchargement d'un objet Supabase vérifie sa taille et son SHA-256 lorsqu'ils sont enregistrés.
- Upload objet puis insertion DB ; si l'insertion échoue, tentative de nettoyage de l'objet.
- Suppression de la référence DB puis nettoyage de l'objet. Un échec de nettoyage est journalisé et peut laisser un objet orphelin à traiter.
- Migration `137_supabase_storage.sql` : colonnes `storage_provider` et `sha256`, contenu PostgreSQL nullable pour les nouveaux objets externes, contraintes de cohérence. Elle a été appliquée sur le projet de test isolé uniquement.

## Configuration serveur attendue (non configurée ici)

- `FILE_STORAGE_BACKEND=supabase` pour activer explicitement la nouvelle voie.
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (secret serveur uniquement, jamais dans le frontend ni dans Git).
- `SUPABASE_STORAGE_BUCKET` (bucket privé créé séparément dans l'environnement de test).

L'adaptateur vérifie à chaque opération que le bucket existe et renvoie `public=false`. Garder les variables Supabase tant que des objets externes existent, même si `FILE_STORAGE_BACKEND` est remis à `postgres`.

Sans activation explicite, les nouveaux fichiers continuent d'être écrits dans PostgreSQL. Si les variables Supabase restent configurées, les anciennes références déjà stockées dans le bucket restent lisibles et supprimables même après désactivation des nouvelles écritures. Conserver ces variables tant que des objets Supabase existent. La clé service-role n'est jamais destinée au navigateur. Avant chaque opération, l'adaptateur vérifie que le bucket existe et que `public=false`. Aucun bucket n'est créé automatiquement.

## Règles métier à préserver

| Sous-système | Règles existantes |
|---|---|
| `src/files.js` | 2 Mio ; PNG/JPEG/WebP, PDF seulement lorsque permis ; contrôle de signature |
| Messagerie | 10 Mio ; formats historiques ; contrôle contrat, membre et client |
| Justificatifs dépenses | 1,5 Mio ; isolation par station |
| Pièces jointes achats | 1,5 Mio ; isolation via bon de commande/station |
| Rapports utilisation | PDF ; accès Superadmin |
| Sauvegardes/restaurations | intégrité, chiffrement et restauration isolée |

Ne pas uniformiser les limites ni les formats sans tests spécifiques. Les autres circuits de fichiers ne sont pas encore basculés.

## Sécurité et cohérence

- Bucket privé ; aucune URL publique persistante.
- Clé privilégiée exclusivement côté serveur.
- Authentification Express/JWT et contrôles d'accès métier conservés ; pas de seconde identité `auth.uid()`.
- Les chemins d'objets sont validés et encodés segment par segment.
- Vérification de taille et SHA-256 à la lecture pour les nouveaux objets.
- Ne pas supprimer les anciennes données PostgreSQL avant une migration et une restauration vérifiées.
- Le nettoyage après suppression peut laisser un objet orphelin si Storage est indisponible ; prévoir une procédure de réconciliation.

## Migrations

La réconciliation est consignée dans `docs/MIGRATIONS_RECONCILIATION_2026-12-27.md`. Le dépôt contient `135_pointage_presences.sql` et `136_fcm_tokens.sql`. La migration Storage utilise le numéro 137 pour éviter le conflit. Elle est appliquée sur le projet de test isolé, jamais sur la base réelle.

## Étapes restantes

1. Inventorier les fichiers sur le disque Render (`UPLOAD_DIR`), les fichiers générés et les sauvegardes. Cette information n'est pas disponible via le dépôt seul.
2. [x] Tester la migration 137 sur une base Supabase Free dédiée sans données réelles ; exécution confirmée.
3. [x] Créer un bucket privé `manager-pro-storage-test` ; privé confirmé. [x] Activer RLS et retirer les grants anon/authenticated sur `stored_files` via migration 138 ; vérification SQL réussie. [ ] Exécuter les tests HTTP Storage réels avec le secret GitHub `SUPABASE_STORAGE_TEST_SERVICE_ROLE_KEY`, jamais exposé au dépôt. Ajouter ce secret dans GitHub : Settings → Secrets and variables → Actions → New repository secret.
5. Valider compatibilité, permissions et isolation avant toute bascule. La table `stored_files` reste réservée au serveur Express ; aucune policy PostgREST utilisateur n'est prévue.
6. Migrer séparément messagerie, achats, justificatifs, rapports, RH/fiscal, signatures et sauvegardes.
7. Construire et tester une sauvegarde/restauration incluant les objets Storage.
8. Préparer un plan de retour arrière.
9. Toute action sur production exigera une nouvelle autorisation explicite.

## Commandes de validation

- `npm run test:supabase-storage` : suite statique et unitaire sans réseau ni base.
- `npm run test:supabase-storage-integration` : opt-in uniquement, après préparation d'une base et d'un bucket de test.
- Ne pas exécuter `npm test`, les scripts de restauration ou une migration sans avoir vérifié que toutes les connexions visent une base de test dédiée.
- Aucun test n'est déclaré réussi avant exécution réelle et preuve.

## Critères d'acceptation

- Références historiques compatibles.
- Aucun objet public non autorisé.
- Contrôle de taille, signature, MIME et hash.
- Isolation client/station/conversation identique ou renforcée.
- Aucun binaire ancien supprimé prématurément.
- Sauvegarde/restauration des objets vérifiée.
- Résultats et limites consignés dans le changelog.


## Vérification finale 2026-12-28

- Run GitHub Actions `52197657419` : succès, étapes PostgreSQL 17, tests statiques/unitaires, migrations 137 et 138, tests RLS toutes réussies.
- L'étape HTTP Storage est configurée mais ignorée dans ce run : le secret `SUPABASE_STORAGE_TEST_SERVICE_ROLE_KEY` n'existe pas encore dans GitHub Actions.
- Base de test : `stored_files` = 0 ligne ; bucket `manager-pro-storage-test` = 0 objet ; `public=false`.
- Registre Supabase des migrations de test : 060 de base, 137 Storage, 138 RLS présents.
- Pour débloquer le test HTTP : GitHub > Settings > Secrets and variables > Actions > New repository secret, nom exact `SUPABASE_STORAGE_TEST_SERVICE_ROLE_KEY`. Récupérer la clé du projet de test uniquement ; ne pas la coller dans une conversation ni dans le dépôt.


## Mise à jour — audit sauvegarde/restauration (2026-12-28)

L'audit a confirmé que le dump PostgreSQL ne contient pas les octets des objets Supabase Storage et que l'archive complète Windows actuelle copie `UPLOAD_DIR` uniquement. Les restaurations SQL ne recréent pas les objets distants. Le plan de tests isolés et les critères d'acceptation sont consignés dans `docs/PLAN_TESTS_BACKUP_RESTAURATION_SUPABASE_STORAGE.md`. Avant toute bascule, il faut tester une archive DB + objets externes, une restauration sur base/bucket distincts, la correspondance des références et les SHA-256. L'inventaire runtime Render reste à réaliser ; aucun accès ni changement de production n'a été effectué.


## Deuxième tranche — achats et justificatifs de dépenses (branche `feat/supabase-storage-attachments`)

- Les nouvelles pièces jointes de bons de commande passent par `src/files.js` et reçoivent une référence `stored_files:<uuid>.<ext>`.
- Les nouveaux justificatifs de dépenses suivent le même circuit.
- Les lignes historiques restent lisibles depuis leur colonne `data BYTEA`; les nouvelles lignes utilisent `storage_ref` avec `data=NULL`.
- Migration additive 139 : ajoute `storage_ref`, rend `data` nullable et impose un emplacement unique (BYTEA historique OU référence externe).
- En cas d'échec de transaction métier, le fichier nouvellement créé est supprimé pour éviter un objet orphelin.
- Les tests CI vérifient les chemins de lecture/écriture et appliquent la migration 139 à des tables jetables contenant des lignes historiques.
- Périmètre non couvert dans cette tranche : messagerie (formats jusqu'à 10 Mio et formats Office), fichiers RH/fiscal spécifiques, sauvegardes/restaurations et migration des anciennes données.
- Aucune donnée historique n'est transférée ; aucune migration 139 n'est appliquée à une base réelle ; aucun déploiement ni bascule Render.


## État de validation — 2026-12-29

- Implémentation de la deuxième tranche poussée sur `feat/supabase-storage-attachments` ; PR de revue isolée #99 vers `feat/supabase-storage-test`.
- Vérification de cohérence via GitHub : `package.json` est un JSON valide ; les deux modules appellent `files.save` / `files.read`, conservent la lecture des anciens BYTEA et nettoient les références créées si la transaction échoue.
- Migration 139 et fixtures PostgreSQL jetables ajoutées au workflow.
- Validation automatisée en attente du run GitHub Actions associé à la PR #99. Aucun résultat de test ne doit être déclaré avant son achèvement.
- Aucun merge de la PR #99, aucune migration réelle, aucun changement Render et aucun déploiement.


## Validation CI réussie — 2026-12-29

- GitHub Actions run `52423686324` : **success** sur la branche `feat/supabase-storage-attachments`.
- Suite hors ligne Supabase : 20/20 contrôles statiques, 8/8 tests unitaires, 8/8 tests adaptateur, 11/11 tests moteur fichiers, 11/11 contrôles sécurité et 9 contrôles de la tranche pièces jointes.
- PostgreSQL 17 jetable : migrations 137 et 138 validées ; migration 139 appliquée avec succès aux tables synthétiques contenant des lignes BYTEA historiques ; nouvelles références externes acceptées et emplacement double refusé.
- Projet Supabase Free de test : `upload/read/hash/delete/private-bucket OK`.
- Cela valide les modules achats et justificatifs de dépenses sur cette branche ; cela ne signifie pas que ces changements sont activés sur Render ou en production.


## Troisième tranche — messagerie (branche `feat/supabase-storage-messaging`, 2026-12-29)

- Audit du circuit existant : limite de 10 Mio, formats PDF/images/GIF/texte/Word/Excel, rattachement par `client_id`, appartenance à la conversation et contrôle contractuel `messaging_attachments`.
- Les nouveaux téléversements de conversation et envois de documents utilisent désormais `files.saveBuffer` et stockent une référence `storage_ref` dans `message_attachments`.
- Les anciennes pièces jointes restent accessibles via leur `file_path` historique ; les nouvelles utilisent `file_path=NULL` et une référence centrale.
- Migration additive 140 : élargit les types MIME et la taille maximale de `stored_files` à 10 Mio ; ajoute la référence externe et la contrainte d'emplacement unique sur `message_attachments`.
- La route de téléchargement conserve les vérifications de client et d'appartenance à la conversation avant lecture Storage.
- Nettoyage du fichier central si la transaction message/pièce jointe échoue.
- Tests statiques et SQL PostgreSQL jetable ajoutés. CI en attente ; ne pas déclarer la tranche validée avant son résultat.
- Aucun objet historique transféré, aucune migration réelle, aucun changement Render, aucun déploiement et aucune activation de `FILE_STORAGE_BACKEND=supabase`.


## Validation CI réussie — troisième tranche messagerie (2026-12-29)

- PR #100 fusionnée dans `feat/supabase-storage-test` uniquement ; commit de fusion `96f50e05665e1517a9e04b5dc28462bca4798ed3`.
- CI push `52426256525` et CI Pull Request `52426264365` : **success** sur le commit `bbe3e0ec4131582987184a745f7cc0ac252521bf`.
- Migration 140 et tests messagerie validés dans la suite CI de la branche de test.
- Cette fusion n'est pas une fusion vers `main`. Aucune migration réelle, aucun déploiement Render et aucune activation de `FILE_STORAGE_BACKEND=supabase`.

## Quatrième tranche — sauvegarde/restauration Storage (préparation)

- Branche dédiée `feat/supabase-storage-backup`, basée sur `feat/supabase-storage-test` après intégration de la messagerie.
- PR de travail #101 : ajout initial de l'inventaire récursif paginé des objets du bucket privé, avec contrôle de confidentialité et limite de sécurité.
- La sauvegarde complète doit inclure dump PostgreSQL + `UPLOAD_DIR` + objets Storage, manifeste et SHA-256 ; la restauration doit être testée vers une destination distincte.
- Aucun transfert d'objets, aucune restauration et aucune suppression de source ne sont autorisés hors environnement synthétique de test.
- CI de cette tranche en cours ; ne pas la déclarer validée avant le résultat.


## Cinquième tranche — export local des objets Storage (2026-12-29)

- PR #101 fusionnée dans la branche de test `feat/supabase-storage-test` ; commit de fusion `1579e3a541ddbee3016970e185945a403f46de90`, CI push réussie (run `52427203117`).
- Branche de travail actuelle : `feat/supabase-storage-backup-export`.
- Ajout d'un export local par préfixe, avec manifeste SHA-256, contrôle de taille, refus des chemins dangereux, doublons et destination préexistante.
- Une commande npm dédiée et des tests unitaires sont ajoutés ; validation CI en attente.
- Étape non terminée : intégrer cet export au script d'archive complète Windows et vérifier l'extraction/recalcul des empreintes.
- Aucune connexion au bucket de production, aucune restauration, aucune migration réelle, aucun changement Render et aucune modification de `main`.


## Sixième tranche — restauration locale contrôlée (2026-12-29)

- Ajout de la restauration depuis manifeste avec validation locale SHA-256, taille, chemins, types MIME et inventaire exact.
- Destination explicite par préfixe, distinct de la source ; aucun écrasement d'un objet différent.
- Reprise idempotente des transferts partiels : les objets déjà présents ne sont ignorés que si leur empreinte est identique.
- CI push `52428122582` et PR `52428126444` : **success** sur le commit `83c764f07842b2065929d054cf220f0e5000fac0`.
- La restauration réelle dans le bucket de test reste à valider avec des objets synthétiques ; aucune restauration de production n'a été tentée.
- PR #102 reste en brouillon vers `feat/supabase-storage-test`. Aucun merge vers `main`, aucune migration réelle, aucun déploiement et aucune activation du stockage.


## Validation du cycle réel export → restauration — 2026-12-29

- Test HTTP réel sur le bucket de test : deux objets synthétiques exportés puis restaurés sous un autre préfixe, relus et comparés par octets et SHA-256.
- Deuxième restauration idempotente : les deux objets déjà identiques sont ignorés ; nettoyage des préfixes temporaires confirmé.
- CI push `52428392176` et CI PR `52428396296` : **success** sur le commit `d32a6648e8784977041c03003db0ff0f851f6ef5`.
- PR #102 fusionnée dans `feat/supabase-storage-test` uniquement, merge commit `2081aef9928ec0f0a7082c8bfcc2e38386fc6aa9`.
- Cette preuve couvre les objets synthétiques du bucket de test, pas la restauration combinée du dump PostgreSQL et de toutes les références métier. Aucune action production, Render ou `main`.


## Test de restauration complète — préparation CI (2026-12-29)

- Nouvelle branche dédiée `feat/supabase-storage-full-restore-test`, sans modification de `main`.
- Le scénario ajoute une restauration PostgreSQL réelle par `pg_dump` / `psql`, puis la restauration Storage sous un préfixe isolé.
- Il contrôle les références `stored_files` des trois circuits : achats, justificatifs et messagerie, y compris l'égalité des octets, taille et SHA-256.
- Le test doit également détecter les fichiers manquants et les objets Storage orphelins, puis vérifier la reprise idempotente.
- Le workflow prépare deux bases jetables locales PostgreSQL 17 et refuse toute URL de base qui ne cible pas explicitement localhost et un nom contenant `test`.
- Résultat CI en attente ; ne pas considérer la restauration complète comme validée avant la preuve HTTP réelle.
- Aucun accès Render, aucune base Supabase réelle, aucune migration réelle, aucun déploiement ni activation de `FILE_STORAGE_BACKEND=supabase`.


## Validation CI — restauration complète PostgreSQL + Storage (2026-12-29)

- Run GitHub Actions `52429589728` : **success** sur commit `3dc1ed1d356be4c8e1dfc7a3e7ef49cc1dac61c0`.
- Un dump PostgreSQL réel (PostgreSQL 17) a été restauré dans une seconde base locale jetable vierge.
- Trois fichiers synthétiques privés (logo, reçu, document de messagerie) ont été exportés puis restaurés sous un préfixe différent du bucket de test.
- Les clés `stored_files.storage_key` ont été remappées dans la base restaurée ; les références achats, justificatifs et messagerie ont toutes été retrouvées par UUID.
- Les trois fichiers ont été relus et vérifiés : taille et SHA-256 conformes ; aucune référence sans objet ni objet sans référence.
- Reprise idempotente validée (3 ignorés), tests négatifs de fichier manquant et d'objet orphelin validés, nettoyage des objets synthétiques confirmé.
- Log : `Supabase full backup/restore integration : PostgreSQL dump + Storage + DB references + SHA-256 + resume + orphan checks + cleanup OK`.
- Périmètre limité aux bases jetables et au bucket de test. L'inventaire des fichiers réels Render et la restauration d'une sauvegarde réelle restent des opérations séparées, non autorisées ici.
- Aucune modification de `main`, aucune base réelle, aucun déploiement et aucune activation du backend Storage.
