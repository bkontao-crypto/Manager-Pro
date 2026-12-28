-- Vérification RLS et permissions de stored_files après migration 138.
DO $$
DECLARE
  rls_enabled BOOLEAN;
  rls_forced BOOLEAN;
BEGIN
  SELECT c.relrowsecurity, c.relforcerowsecurity
    INTO rls_enabled, rls_forced
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relname = 'stored_files';

  IF rls_enabled IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'RLS doit être activé sur public.stored_files';
  END IF;
  IF rls_forced IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'FORCE ROW LEVEL SECURITY ne doit pas bloquer le propriétaire du serveur';
  END IF;

  IF has_table_privilege('anon', 'public.stored_files', 'SELECT')
     OR has_table_privilege('anon', 'public.stored_files', 'INSERT')
     OR has_table_privilege('anon', 'public.stored_files', 'UPDATE')
     OR has_table_privilege('anon', 'public.stored_files', 'DELETE') THEN
    RAISE EXCEPTION 'Le rôle anon conserve un accès direct à stored_files';
  END IF;

  IF has_table_privilege('authenticated', 'public.stored_files', 'SELECT')
     OR has_table_privilege('authenticated', 'public.stored_files', 'INSERT')
     OR has_table_privilege('authenticated', 'public.stored_files', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.stored_files', 'DELETE') THEN
    RAISE EXCEPTION 'Le rôle authenticated conserve un accès direct à stored_files';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.stored_files', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.stored_files', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.stored_files', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.stored_files', 'DELETE') THEN
    RAISE EXCEPTION 'Les privilèges serveur service_role doivent être conservés';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'service_role' AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'service_role doit conserver BYPASSRLS';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'stored_files'
  ) THEN
    RAISE EXCEPTION 'Aucune policy utilisateur ne doit être créée pour cette table interne';
  END IF;
END $$;

SELECT 'RLS stored_files : accès anon/authenticated bloqué, accès serveur conservé' AS result;
