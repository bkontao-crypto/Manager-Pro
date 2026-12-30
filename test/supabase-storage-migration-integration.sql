-- Test SQL réel de la migration 140 sur PostgreSQL jetable GitHub Actions.
-- Toutes les écritures sont annulées en fin de script.
BEGIN;

INSERT INTO stored_files (id, storage_key, mime_type, file_size, content)
VALUES ('00000000-0000-4000-8000-000000000136', 'ci/legacy.txt', 'image/png', 4, decode('89504e47', 'hex'));

INSERT INTO stored_files (id, storage_key, mime_type, file_size, content, storage_provider, sha256)
VALUES ('00000000-0000-4000-8000-000000000137', 'ci/external.txt', 'image/png', 4, NULL, 'supabase', repeat('a', 64));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM stored_files
    WHERE id = '00000000-0000-4000-8000-000000000136'
      AND storage_provider = 'postgres'
      AND content = decode('89504e47', 'hex')
  ) THEN
    RAISE EXCEPTION 'La compatibilité des fichiers PostgreSQL historiques a échoué';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM stored_files
    WHERE id = '00000000-0000-4000-8000-000000000137'
      AND storage_provider = 'supabase'
      AND content IS NULL
      AND sha256 = repeat('a', 64)
  ) THEN
    RAISE EXCEPTION 'Le stockage externe avec hash n''est pas accepté';
  END IF;

  BEGIN
    INSERT INTO stored_files (id, storage_key, mime_type, file_size, content, storage_provider)
    VALUES ('00000000-0000-4000-8000-000000000138', 'ci/invalid-location.txt', 'image/png', 4, decode('89504e47', 'hex'), 'supabase');
    RAISE EXCEPTION 'La contrainte emplacement/contenu aurait dû refuser cette ligne';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO stored_files (id, storage_key, mime_type, file_size, content, storage_provider, sha256)
    VALUES ('00000000-0000-4000-8000-000000000139', 'ci/invalid-hash.txt', 'image/png', 4, NULL, 'supabase', 'not-a-sha256');
    RAISE EXCEPTION 'La contrainte SHA-256 aurait dû refuser cette ligne';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END $$;

ROLLBACK;
