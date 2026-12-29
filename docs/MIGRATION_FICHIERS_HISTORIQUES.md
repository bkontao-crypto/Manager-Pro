# Migration des anciens fichiers vers Supabase Storage

Outil : `npm run storage:migrate`. **Aucune exécution sur des données réelles sans autorisation du propriétaire.**

## Ce qui est couvert
- `stored_files.content`, `purchase_attachments.data`, `expense_receipts.data`.
- Colonnes de chemins (photos, bannières, signatures, fiscal, dettes, documents RH, messagerie).
- Chemins d'identité, bandeaux, publicité et accueil dans `app_settings` / `settings`.

**Non couvert** : `usage_reports.pdf` (rapports de la plateforme), fichiers présents sur disque mais référencés nulle part.

## Procédure (préproduction d'abord)
1. Sauvegarde PostgreSQL vérifiée et copie du dossier `UPLOAD_DIR`.
2. Appliquer les migrations : `npm run migrate`.
3. Inventaire sans écriture, sur la machine qui voit `UPLOAD_DIR` : `npm run storage:migrate -- --report inventaire.json`.
4. Examiner `problems` avant de continuer.
5. Avec `FILE_STORAGE_BACKEND=supabase` et les trois variables Supabase : `npm run storage:migrate -- --apply --limit 20`, contrôler à l'écran, puis relancer sans `--limit`.
6. Retour arrière si nécessaire : `npm run storage:migrate -- --rollback`.

## Statuts
| Statut | Sens | Action |
|---|---|---|
| `a_migrer` / `migre` | prêt / fait et relu (taille, SHA-256) | aucune |
| `deja_reference` | déjà dans `stored_files` | aucune |
| `manquant` | fichier ou ligne introuvable | restaurer depuis une sauvegarde |
| `hors_dossier` | chemin hors de `UPLOAD_DIR` | vérifier : possible injection |
| `suspect` | fichier rangé sous un autre client | vérifier avant toute action |
| `externe` | URL ou data URL | décision métier |
| `trop_gros`, `type_refuse`, `echec` | non migré | traiter au cas par cas |

## Garanties et limites
- La base n'est modifiée qu'après relecture de l'objet ; une reprise ne duplique rien.
- Les fichiers locaux ne sont jamais supprimés.
- Les octets retirés des colonnes sont conservés dans `storage_migration_journal` : la base ne rétrécit pas tant que ce journal n'est pas purgé (purge non automatisée).
- Supprimer un fichier dans l'application efface aussi sa copie du journal.
- Lancer la migration hors des heures d'activité.
