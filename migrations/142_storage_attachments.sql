-- 142 : pièces jointes achats et justificatifs dépenses via stored_files.
-- Additif et rétrocompatible : les lignes historiques conservent leurs octets BYTEA.
-- Les nouvelles lignes référencent le stockage central ; aucune donnée historique n'est déplacée ici.
ALTER TABLE purchase_attachments ALTER COLUMN data DROP NOT NULL;
ALTER TABLE purchase_attachments ADD COLUMN IF NOT EXISTS storage_ref TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'purchase_attachments'::regclass AND conname = 'purchase_attachments_storage_location_check') THEN
    ALTER TABLE purchase_attachments ADD CONSTRAINT purchase_attachments_storage_location_check
      CHECK ((data IS NOT NULL AND storage_ref IS NULL) OR (data IS NULL AND storage_ref IS NOT NULL));
  END IF;
END $$;

ALTER TABLE expense_receipts ALTER COLUMN data DROP NOT NULL;
ALTER TABLE expense_receipts ADD COLUMN IF NOT EXISTS storage_ref TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'expense_receipts'::regclass AND conname = 'expense_receipts_storage_location_check') THEN
    ALTER TABLE expense_receipts ADD CONSTRAINT expense_receipts_storage_location_check
      CHECK ((data IS NOT NULL AND storage_ref IS NULL) OR (data IS NULL AND storage_ref IS NOT NULL));
  END IF;
END $$;
