-- 141 : file transactionnelle de nettoyage des objets Storage après suppression d'un client.
-- Les lignes stored_files restent présentes tant que l'objet distant n'a pas été supprimé.
CREATE TABLE IF NOT EXISTS storage_deletion_outbox (
  id BIGSERIAL PRIMARY KEY,
  file_id UUID NOT NULL,
  storage_key TEXT NOT NULL,
  bucket_name TEXT NOT NULL,
  project_url TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT storage_deletion_outbox_file_id_unique UNIQUE (file_id)
);
CREATE INDEX IF NOT EXISTS storage_deletion_outbox_created_idx
  ON storage_deletion_outbox (created_at, id);

-- La file est strictement interne au serveur : aucun accès direct depuis les rôles API publics.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON TABLE storage_deletion_outbox FROM anon;
    REVOKE ALL ON SEQUENCE storage_deletion_outbox_id_seq FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON TABLE storage_deletion_outbox FROM authenticated;
    REVOKE ALL ON SEQUENCE storage_deletion_outbox_id_seq FROM authenticated;
  END IF;
END $$;
