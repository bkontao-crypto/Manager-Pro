# Complément d'audit — derniers circuits fichiers Manager PRO

Date : 2026-12-29  
Branche : `feat/storage-reference-verifier`  
Périmètre : lecture seule du code existant après validation CI de la tranche de sauvegarde.

## Validation CI de la tranche précédente

Le run GitHub Actions `52435879784` s'est terminé avec succès. Le job `storage-tests` et toutes ses étapes sont en `success`, notamment la syntaxe des modules, les tests hors ligne, les migrations PostgreSQL jetables et les échanges réels avec le bucket Supabase de test.

Cette preuve valide le contenu du commit testé par ce run. Elle ne valide pas les données réelles, un disque Render, un poste Windows réel, ni une restauration de production.

## 1. Documents RH — `hr_documents.file_path`

Lecture de `src/hr_v2.js` :
- La route `POST /hr/v2/documents` accepte `file_path` comme chaîne facultative.
- Elle insère cette chaîne directement dans `hr_documents.file_path`.
- Aucun appel à `files.save`, aucune vérification d'existence du fichier et aucune normalisation de chemin n'apparaissent dans cette route.
- La route de liste renvoie la valeur stockée ; le code examiné ne révèle pas de route dédiée de téléchargement de ce document.

**Décision prudente :** ne pas convertir automatiquement ces valeurs vers Supabase. Il faut d'abord retrouver le formulaire d'envoi RH, le format réel des valeurs déjà enregistrées et le parcours d'affichage/téléchargement. Les anciennes valeurs peuvent être des chemins locaux ou des références historiques ; les rejeter brutalement risquerait une régression.

## 2. Rapports PDF de plateforme — `usage_reports.pdf`

Lecture de `src/usage_report.js` :
- `generateAndSend()` enregistre les octets PDF directement dans la colonne `usage_reports.pdf` (BYTEA).
- Le téléchargement relit directement cette colonne.
- Le dump PostgreSQL global inclut ces octets.
- La sauvegarde logique plateforme actuelle est explicitement limitée à la configuration globale et n'inclut pas `usage_reports`.

**Conclusion :** ce n'est pas une perte dans le dump PostgreSQL global. C'est une limite de périmètre de l'archive logique plateforme, qui ne doit pas être présentée comme une sauvegarde complète des rapports historiques. Décider séparément si les rapports doivent être inclus dans cette archive ou rester couverts uniquement par le dump global.

## 3. Réglages client `app_settings` et suppression définitive

Lecture de `src/tenant-backups.js` :
- `scopedRows()` ne sélectionne pas systématiquement les réglages `app_settings` identifiés par clé client.
- `purgeClientRows()` lit séparément les réglages dont la clé suit le motif client, extrait les références `stored_files:<uuid>`, puis supprime les lignes `stored_files` correspondantes.
- La suppression des lignes `stored_files` se fait directement dans PostgreSQL ; aucune suppression correspondante via l'adaptateur Storage n'est exécutée dans cette fonction.
- `createPackage('client')` refuse déjà les objets Supabase trouvés dans les tables du paquet. En revanche, les références provenant uniquement des réglages client lus séparément par `purgeClientRows()` ne sont pas ajoutées au paquet logique par ce chemin.

**Risque précis :** si un réglage client référence un objet Supabase qui n'est pas déjà capturé dans les tables du paquet, la suppression définitive peut supprimer sa ligne de registre sans supprimer l'objet distant, laissant un objet orphelin. Le parcours actuel ne démontre pas une gestion atomique de la suppression des objets Storage.

**Correction recommandée avant toute activation de suppression définitive :**
1. Inclure explicitement les réglages client et leurs références dans le contrôle préalable de sauvegarde.
2. Avant de supprimer les lignes du registre, détecter les références Supabase dans ces réglages et refuser la suppression tant qu'un nettoyage distant sûr n'est pas disponible.
3. Pour une future suppression distante, contrôler les références partagées, enregistrer une intention de suppression, effectuer la suppression Storage et prévoir une reprise/idempotence ; ne pas supprimer l'objet simplement parce qu'un seul client le référence.
4. Ajouter des tests isolés couvrant réglage client seul, objet partagé, erreur Storage et reprise.

Aucune suppression n'a été exécutée.

## 4. Archives mensuelles

La lecture de `src/monthly_archive.js` confirme que la branche de travail inclut maintenant :
- les pièces jointes d'achat de `purchase_attachments`, en lisant `storage_ref` ou les octets BYTEA historiques ;
- les justificatifs de `expense_receipts`, avec la même compatibilité ;
- une erreur explicite si un fichier référencé est introuvable.

Le test statique `test/step26-complete-backup-static.js` vérifie ces branchements. Il ne remplace pas un test métier sur une base réelle.

## 5. État de préparation

| Domaine | État |
|---|---|
| Dump PostgreSQL + export Storage + remappage des clés | Test d'intégration synthétique réussi |
| Références `stored_files:` textuelles et JSON | Vérificateur étendu |
| Sauvegarde logique client et BYTEA | PR #107 fusionnée dans `feat/supabase-storage-test` ; test HTTP complet et CI post-fusion #204 réussis |
| Archives mensuelles achats/dépenses | Branchement ajouté et CI réussie |
| Sauvegarde Windows / détection des objets distants | Garde-fous ajoutés et CI réussie |
| Documents RH historiques | Contrat et usages à clarifier |
| Rapports `usage_reports.pdf` | Inclus dans dump global, hors archive logique plateforme |
| Suppression définitive et objets Storage | Intégrée ; fichiers partagés préservés, outbox 141, échec/reprise testés et CI post-fusion #204 réussie |
| Réglages client dans sauvegarde logique | `app_settings` inclus/restauré ; scénario app_settings-only et fichier partagé validés sur PostgreSQL jetable |
| Inventaire réel Render / base réelle | Non exécuté ; autorisation runtime distincte nécessaire |

## Autorisations et limites

- Travail réalisé en lecture seule pour cet audit complémentaire.
- Aucun code métier, aucune base réelle, aucun bucket de production, aucune variable Render, aucun déploiement et aucune branche `main` modifiés.
- La PR de travail reste distincte de `main`. Aucune fusion supplémentaire n'est faite par ce complément.
- Ne pas déclarer la sauvegarde/restauration opérationnelle complète tant que les points « suppression définitive », « réglages client », « documents RH » et l'inventaire runtime autorisé ne sont pas traités ou explicitement exclus du périmètre.


## Mise à jour — sécurisation client / Storage (2026-12-29)

Le complément de développement est porté par la PR brouillon [#106](https://github.com/bkontao-crypto/Manager-Pro/pull/106), base `feat/supabase-storage-test`, branche `feat/client-storage-delete-safety`.

- Les réglages client `app_settings` sont capturés dans le paquet logique et restaurés avec le client.
- Les fichiers Supabase référencés sont lus et vérifiés avant l'archive ; les octets sont inclus sous forme base64 compacte (70 Mio maximum cumulés) puis réhydratés en BYTEA.
- La suppression finale est effectuée dans une transaction sérialisable qui englobe la création de l'archive et la purge.
- Les références restantes dans les autres lignes/clients sont recherchées dans les colonnes texte et JSON. Les objets partagés sont conservés.
- Les objets distants exclusifs passent dans `storage_deletion_outbox`, avec le bucket et l'URL du projet épinglés. Un échec laisse la ligne du registre et l'entrée de file ; une route Super Admin relance le traitement. Le DELETE Storage est idempotent si l'objet a déjà disparu.
- Tests ajoutés : fichier exclusivement référencé par `app_settings` et fichier partagé sur PostgreSQL jetable, échec puis reprise de la file sur PostgreSQL réel jetable, DELETE HTTP 404 idempotent, contrainte unique de migration et enrichissement du test d'intégration de suppression client.

**État CI :** run GitHub Actions #194 réussi sur le commit de validation : tests hors ligne, PostgreSQL jetable, migration 141, outbox et échanges avec le bucket Supabase de test tous réussis. Le scénario d'intégration client complet est enrichi mais reste à exécuter sur un serveur local et une base complète jetable.

**Important :** la migration 141 n'a été testée que dans PostgreSQL jetable. Elle n'a été appliquée à aucune base réelle. Aucun objet réel, Render, `main` ou déploiement n'a été touché.


## Clôture — suppression client et références Storage (2026-12-29)

La PR #107 est fusionnée dans `feat/supabase-storage-test` (commit `f7a5b20ec233ed9edccc3b880f76ffd9ad8ba9d1`). Elle intègre la tranche #106, l'outbox 141, les références `app_settings`, la détection des fichiers partagés et la reprise des suppressions distantes.

**Validation d'intégration complète :** runs #202 (`52454585387`) et #203 (`52454594057`) réussis. Sur une base PostgreSQL jetable créée à blanc, les migrations 001–141 ont été appliquées, l'API a démarré, puis le scénario HTTP complet a passé : refus de requêtes invalides, panne simulée avec rollback, suppression confirmée, archive téléchargeable, fichier app_settings-only embarqué puis supprimé, fichier partagé conservé, client B et données plateforme inchangés. Les tests outbox couvrent échec Storage puis reprise ; les échanges avec le bucket privé de test et la restauration complète sont verts.

Un défaut syntaxique préexistant de `src/purchase_orders.js` empêchait le démarrage du serveur ; le bloc `catch` orphelin a été retiré et ce fichier est désormais contrôlé en CI.

**État :** cette tranche est intégrée dans `feat/supabase-storage-test`. Le run post-fusion de la branche cible est suivi séparément. Aucune base réelle, Render, bucket de production, branche `main`, activation Storage ou déploiement n'a été touché.


### Confirmation post-fusion — run #204 (2026-12-29)

Le run #204 (`52454923004`) sur la branche cible `feat/supabase-storage-test` est terminé avec succès après la fusion squash de la PR #107 (commit `f7a5b20ec233ed9edccc3b880f76ffd9ad8ba9d1`). Il revalide les migrations 001–141, le bucket privé Supabase de test, la restauration complète et le scénario HTTP complet de suppression client sur une base PostgreSQL jetable. La tranche est intégrée et vérifiée sur la branche cible.
