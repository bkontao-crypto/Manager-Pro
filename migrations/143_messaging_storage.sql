-- 143 : pièces jointes de messagerie vers le moteur stored_files.
-- Additif et rétrocompatible : les anciens file_path restent lisibles.
ALTER TABLE stored_files DROP CONSTRAINT IF EXISTS stored_files_mime_type_check;
ALTER TABLE stored_files DROP CONSTRAINT IF EXISTS stored_files_file_size_check;
ALTER TABLE stored_files
  ADD CONSTRAINT stored_files_mime_type_check CHECK (mime_type IN (
    'image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )),
  ADD CONSTRAINT stored_files_file_size_check CHECK (file_size > 0 AND file_size <= 10485760);

ALTER TABLE message_attachments ALTER COLUMN file_path DROP NOT NULL;
ALTER TABLE message_attachments ADD COLUMN IF NOT EXISTS storage_ref TEXT;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'message_attachments'::regclass
       AND conname = 'message_attachments_storage_location_check'
  ) THEN
    ALTER TABLE message_attachments
      ADD CONSTRAINT message_attachments_storage_location_check
      CHECK (
        (file_path IS NOT NULL AND storage_ref IS NULL)
        OR
        (file_path IS NULL AND storage_ref IS NOT NULL)
      );
  END IF;
END $$;
