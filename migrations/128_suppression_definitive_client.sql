-- 128 : suppression définitive d'un compte client par le Super Admin (libération de stockage).
-- Les journaux en ajout seul (audit_logs, qr_events, user_activity_log) restent
-- immuables : seule la SUPPRESSION de lignes est autorisée, et uniquement dans la
-- transaction dédiée qui positionne station_manager.audited_client_delete = 'on'
-- (route POST /admin/clients/:id/permanent-delete, mot de passe + confirmation + sauvegarde préalable).
-- Les UPDATE restent interdits partout. Idempotent (CREATE OR REPLACE).
CREATE OR REPLACE FUNCTION audit_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('station_manager.audited_client_delete', true) = 'on' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'audit_logs est en ajout seul';
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION user_activity_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('station_manager.audited_client_delete', true) = 'on' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'user_activity_log est en ajout seul';
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION qr_events_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('station_manager.audited_client_delete', true) = 'on' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'qr_events est en ajout seul';
END $$ LANGUAGE plpgsql;

-- Nouveau type d'opération dans le journal des sauvegardes (mêmes valeurs que 041 + client-delete).
ALTER TABLE backup_logs DROP CONSTRAINT IF EXISTS backup_logs_kind_check;
ALTER TABLE backup_logs ADD CONSTRAINT backup_logs_kind_check
  CHECK (kind IN ('manual','auto','pre_migrate','pre-restore','pre-global-reset','client-backup','client-restore','client-reset','client-delete','platform-backup','platform-restore'));
