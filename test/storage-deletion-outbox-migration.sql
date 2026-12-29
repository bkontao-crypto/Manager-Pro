DO $$
BEGIN
  IF to_regclass('public.storage_deletion_outbox') IS NULL THEN
    RAISE EXCEPTION 'storage_deletion_outbox absente après migration 141';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='storage_deletion_outbox'
       AND column_name='last_error'
  ) THEN
    RAISE EXCEPTION 'colonne last_error absente';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='storage_deletion_outbox'
       AND column_name='project_url'
  ) THEN
    RAISE EXCEPTION 'colonne project_url absente';
  END IF;
END $$;

INSERT INTO storage_deletion_outbox(file_id,storage_key,bucket_name,project_url)
VALUES ('00000000-0000-4000-8000-000000000141','ci-migration-test/object.png','manager-pro-storage-test','https://test-project.supabase.co');
DO $$
BEGIN
  BEGIN
    INSERT INTO storage_deletion_outbox(file_id,storage_key,bucket_name,project_url)
    VALUES ('00000000-0000-4000-8000-000000000141','ci-migration-test/duplicate.png','manager-pro-storage-test','https://test-project.supabase.co');
    RAISE EXCEPTION 'la contrainte unique file_id n’a pas bloqué le doublon';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END $$;
DELETE FROM storage_deletion_outbox WHERE file_id='00000000-0000-4000-8000-000000000141';
