-- 141 : verrouillage des accès directs à stored_files via la Data API.
-- Manager PRO lit et écrit cette table depuis son serveur Express avec DATABASE_URL.
-- Aucun accès direct anon/authenticated n'est nécessaire ; leurs contrôles applicatifs ne
-- doivent pas être contournés par une requête PostgREST.

ALTER TABLE public.stored_files ENABLE ROW LEVEL SECURITY;

-- Les rôles anon/authenticated n'existent que sur Supabase : sur un PostgreSQL ordinaire (Render, PC), ne rien révoquer.
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated')) = 2 THEN
    REVOKE ALL PRIVILEGES ON TABLE public.stored_files FROM anon, authenticated;
  END IF;
END $$;
