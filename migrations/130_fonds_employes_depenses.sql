-- Fonds de départ par employé à l'ouverture du quart (facultatif) et responsable d'une dépense pouvant être un employé sans compte.
ALTER TABLE shift_employees ADD COLUMN IF NOT EXISTS opening_float NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE shift_employees DROP CONSTRAINT IF EXISTS shift_employees_opening_float_check;
ALTER TABLE shift_employees ADD CONSTRAINT shift_employees_opening_float_check CHECK (opening_float >= 0);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS responsible_employee_id BIGINT REFERENCES employees(id);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS cash_source TEXT;
ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_cash_source_check;
ALTER TABLE expenses ADD CONSTRAINT expenses_cash_source_check CHECK (cash_source IN ('caisse_gerant', 'employe'));
ALTER TABLE employee_actions DROP CONSTRAINT IF EXISTS employee_actions_kind_check;
ALTER TABLE employee_actions ADD CONSTRAINT employee_actions_kind_check
  CHECK (kind IN ('vente','dette_client','ecart','anomalie','decision_ecart','dette_employe','role','quart','depense','autre'));
