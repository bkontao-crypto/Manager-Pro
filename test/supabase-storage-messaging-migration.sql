DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM message_attachments WHERE id = 1 AND file_path = 'uploads/messaging/legacy.pdf' AND storage_ref IS NULL) THEN
    RAISE EXCEPTION 'La référence locale historique a été altérée';
  END IF;
END $$;
INSERT INTO message_attachments(file_path, storage_ref) VALUES (NULL, 'stored_files:11111111-1111-4111-8111-111111111111.docx');
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM message_attachments WHERE storage_ref LIKE 'stored_files:%' AND file_path IS NULL) THEN
    RAISE EXCEPTION 'La référence Storage de messagerie est refusée';
  END IF;
  BEGIN
    INSERT INTO message_attachments(file_path, storage_ref) VALUES ('old/path.pdf', 'stored_files:22222222-2222-4222-8222-222222222222.pdf');
    RAISE EXCEPTION 'Le double emplacement aurait dû être refusé';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;
INSERT INTO stored_files(id,storage_key,mime_type,file_size,content,storage_provider)
VALUES ('33333333-3333-4333-8333-333333333333','messaging/test/sample.docx',
'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 2048, decode('01','hex'),'postgres');
DO $$
BEGIN
  BEGIN
    INSERT INTO stored_files(id,storage_key,mime_type,file_size,content,storage_provider)
    VALUES ('44444444-4444-4444-8444-444444444444','messaging/test/too-large.pdf','application/pdf',10485761,decode('01','hex'),'postgres');
    RAISE EXCEPTION 'La limite de 10 Mio aurait dû être appliquée';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;
