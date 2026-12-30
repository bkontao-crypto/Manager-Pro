-- Simule les rôles et les grants par défaut d'un projet Supabase.
-- Exécuté uniquement dans PostgreSQL 17 jetable GitHub Actions.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

GRANT ALL PRIVILEGES ON TABLE public.stored_files TO anon, authenticated, service_role;
