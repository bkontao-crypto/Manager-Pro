-- 148 : messages vocaux (audio) dans la messagerie. Additif : élargit les types de fichiers acceptés.
ALTER TABLE stored_files DROP CONSTRAINT IF EXISTS stored_files_mime_type_check;
ALTER TABLE stored_files
  ADD CONSTRAINT stored_files_mime_type_check CHECK (mime_type IN (
    'image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'audio/webm','audio/ogg','audio/mp4'
  ));
