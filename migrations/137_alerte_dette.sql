-- Alerte dette : délai de paiement promis sur une vente à crédit, suivi et alerte quotidienne après expiration.
ALTER TABLE sales ADD COLUMN IF NOT EXISTS payment_due_date DATE;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS due_alerted_on DATE;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS due_stopped_at TIMESTAMPTZ;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS due_stopped_by BIGINT REFERENCES users(id) ON DELETE SET NULL;
-- Interrupteur réglé par le Super Admin dans la fiche du compte client.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS debt_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS sales_due_idx ON sales (station_id, payment_due_date) WHERE payment_due_date IS NOT NULL;
