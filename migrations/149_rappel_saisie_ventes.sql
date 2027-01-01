-- 149 : règle « Rappel de saisie des ventes ». Additif.
ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS weekdays SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}';
ALTER TABLE notification_rules DROP CONSTRAINT IF EXISTS notification_rules_trigger_event_check;
ALTER TABLE notification_rules ADD CONSTRAINT notification_rules_trigger_event_check
  CHECK (trigger_event IN ('on_report_create', 'on_report_update', 'on_report_approve', 'on_schedule', 'sales_reminder'));
