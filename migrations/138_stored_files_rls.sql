-- 138 : verrouillage des accès directs à stored_files via la Data API.
-- Manager PRO lit et écrit cette table depuis son serveur Express avec DATABASE_URL.
-- Aucun accès direct anon/authenticated n'est nécessaire ; leurs contrôles applicatifs ne
-- doivent pas être contournés par une requête PostgREST.

ALTER TABLE public.stored_files ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.stored_files FROM anon, authenticated;
