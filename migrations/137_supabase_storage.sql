-- 137 : stockage externe Supabase Storage pour le moteur central stored_files.
-- Migration additive : aucune donnée ni référence existante n'est supprimée.
-- Cette migration est destinée à être appliquée uniquement après validation sur une base de test isolée.

ALTER TABLE stored_files
  ALTER COLUMN content DROP NOT NULL;

ALTER TABLE stored_files
  ADD COLUMN IF NOT EXISTS storage_provider TEXT NOT NULL DEFAULT 'postgres',
  ADD COLUMN IF NOT EXISTS sha256 TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'stored_files'::regclass
       AND conname = 'stored_files_storage_provider_check'
  ) THEN
    ALTER TABLE stored_files
      ADD CONSTRAINT stored_files_storage_provider_check
      CHECK (storage_provider IN ('postgres', 'supabase'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'stored_files'::regclass
       AND conname = 'stored_files_storage_location_check'
  ) THEN
    ALTER TABLE stored_files
      ADD CONSTRAINT stored_files_storage_location_check
      CHECK (
        (storage_provider = 'postgres' AND content IS NOT NULL)
        OR
        (storage_provider = 'supabase' AND content IS NULL)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'stored_files'::regclass
       AND conname = 'stored_files_sha256_check'
  ) THEN
    ALTER TABLE stored_files
      ADD CONSTRAINT stored_files_sha256_check
      CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS stored_files_storage_provider_idx
  ON stored_files(storage_provider);
