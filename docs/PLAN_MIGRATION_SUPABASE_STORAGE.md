# Plan — migration des fichiers vers Supabase Storage

Date : 2026-12-27  
Branche de préparation : `feat/supabase-storage-test`  
Statut : préparation et tests uniquement ; aucune migration ni aucun déploiement.

## Périmètre

Centraliser le stockage des fichiers de Manager PRO dans Supabase Storage privé, tout en conservant PostgreSQL comme registre de métadonnées et de références. Couvrir les photos, pièces jointes, justificatifs, rapports PDF, documents RH/fiscaux, signatures, éléments de marque et sauvegardes identifiés dans le dépôt.

## Architecture cible (à valider par les tests)

- Bucket privé ; aucun objet public par défaut.
- Un adaptateur serveur central `src/files.js` (ou module dédié après audit) conserve l'API utilisée par les modules : `save`, `read`, `remove`, `typeOf`.
- PostgreSQL conserve l'identifiant, la clé d'objet, le MIME, la taille, le hash SHA-256, le propriétaire logique et les métadonnées nécessaires.
- Les identifiants historiques `stored_files:<uuid>.<ext>` restent lisibles pendant toute la transition.
- Les règles de taille, formats, droits, rôles, contrats et isolation station/client restent au moins aussi strictes qu'avant.
- Les clés Supabase privilégiées restent côté serveur. Ne pas créer une seconde identité utilisateur via `auth.uid()` : conserver l'authentification Express/JWT existante.
- Les opérations multi-systèmes sont conçues pour éviter les références orphelines : upload puis validation DB, suppression d'objet après validation DB, reprises idempotentes.
- Sauvegarde/restauration doit inclure les objets Storage et vérifier les hashes ; aucun binaire PostgreSQL ne sera supprimé avant vérification de bout en bout.

## Contraintes par sous-système à préserver

| Sous-système | Règles relevées dans le code existant |
|---|---|
| `src/files.js` | 2 Mio ; PNG/JPEG/WebP, PDF seulement lorsque permis ; vérification de signature réelle |
| Messagerie | Limite 10 Mio ; formats historiques (images, PDF, GIF, TXT, DOC/DOCX, XLS/XLSX) ; contrôle du contrat et appartenance à la conversation/client |
| Justificatifs de dépenses | 1,5 Mio ; isolation par station |
| Pièces jointes des achats | 1,5 Mio ; isolation via bon de commande/station |
| Rapports d'utilisation | PDF ; accès Superadmin |
| Sauvegardes/restaurations | intégrité, chiffrement et restauration isolée à préserver |

Ne pas uniformiser les limites ni les types MIME sans décision et tests spécifiques.

## Étapes

1. Inventorier tous les producteurs/consommateurs de fichiers et les références stockées, y compris le disque Render et les sauvegardes (inventaire runtime encore manquant).
2. Définir le schéma de métadonnées et les conventions de clés sans exposer de chemin ni de secret.
3. Implémenter l'adaptateur serveur et la compatibilité des références historiques.
4. Migrer les sous-systèmes un par un, avec contrôles d'autorisation et d'isolation.
5. Ajouter export/import des objets dans le mécanisme de sauvegarde/restauration.
6. Effectuer une migration pilote sur un environnement de test isolé, comparer nombre, taille et SHA-256.
7. Prévoir une période de double lecture / retour arrière ; ne supprimer les anciens binaires qu'après preuve de restauration.
8. Après validation explicite du propriétaire : préparer une procédure séparée pour la production. Cette branche n'autorise ni migration réelle ni déploiement.

## Points bloquants connus

- L'inventaire du système de fichiers Render/UPLOAD_DIR et des sauvegardes n'est pas accessible par la seule lecture du dépôt et de la base.
- Le suivi des migrations est contradictoire : `docs/MIGRATIONS_INDEX.md` annonce 093, `docs/MIGRATIONS_NUMEROTATION.md` annonce 103, alors que l'état et les migrations récentes montrent 135. Il faut réconcilier les fichiers présents, la branche et `schema_migrations` avant de réserver un numéro. Aucun numéro de migration n'est attribué dans cette phase.
- La migration Supabase CLI et le registre applicatif `schema_migrations` sont deux mécanismes distincts ; ne pas les confondre.

## Commandes de validation

Les tests unitaires/statics doivent pouvoir tourner sans connexion réseau ni base réelle. Les tests d'intégration/migration utilisent exclusivement un PostgreSQL de test explicitement isolé et des identifiants Supabase Storage de test. Refuser les URLs de production et les noms de projet connus de production.

Les tests destructifs restent désactivés par défaut. Ne jamais utiliser `npm test`, les scripts de restauration ou une variable `DATABASE_URL` non vérifiée contre la base réelle.

## Critères d'acceptation

- Compatibilité des références historiques.
- Aucune exposition publique non autorisée.
- Contrôle de taille, signature, MIME et hash.
- Isolation client/station/conversation identique ou renforcée.
- Pas de suppression prématurée de données.
- Sauvegarde/restauration testée avec objets.
- Résultats et limites consignés dans le changelog.
