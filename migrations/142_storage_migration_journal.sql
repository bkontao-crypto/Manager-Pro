-- 142 : journal de la migration des anciens fichiers vers Supabase Storage.
-- Conserve la source d'origine (octets ou chemin local) pour permettre le retour arrière.
-- La ligne disparaît avec le fichier (ON DELETE CASCADE) : aucune copie ne survit à une suppression voulue.
-- La purge des sources est une étape distincte, non automatisée.
CREATE TABLE IF NOT EXISTS storage_migration_journal (
  id BIGSERIAL PRIMARY KEY,
  file_id UUID NOT NULL UNIQUE REFERENCES stored_files(id) ON DELETE CASCADE,
  source_table TEXT NOT NULL,
  source_column TEXT NOT NULL,
  source_key JSONB NOT NULL,
  source_path TEXT,
  source_bytes BYTEA,
  size_bytes BIGINT NOT NULL,
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE storage_migration_journal ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON TABLE storage_migration_journal FROM anon;
    REVOKE ALL ON SEQUENCE storage_migration_journal_id_seq FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON TABLE storage_migration_journal FROM authenticated;
    REVOKE ALL ON SEQUENCE storage_migration_journal_id_seq FROM authenticated;
  END IF;
END $$;
