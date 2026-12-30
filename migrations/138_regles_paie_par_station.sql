-- Règles de paie communes (station_id NULL) : une station qui en modifie une reçoit sa propre copie, reliée par base_id.
ALTER TABLE payroll_items    ADD COLUMN IF NOT EXISTS base_id bigint;
ALTER TABLE its_brackets     ADD COLUMN IF NOT EXISTS base_id bigint;
ALTER TABLE inps_branches    ADD COLUMN IF NOT EXISTS base_id bigint;
ALTER TABLE amo_branches     ADD COLUMN IF NOT EXISTS base_id bigint;
ALTER TABLE employer_charges ADD COLUMN IF NOT EXISTS base_id bigint;
CREATE UNIQUE INDEX IF NOT EXISTS payroll_items_base_uq    ON payroll_items(station_id, base_id)    WHERE base_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS its_brackets_base_uq     ON its_brackets(station_id, base_id)     WHERE base_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS inps_branches_base_uq    ON inps_branches(station_id, base_id)    WHERE base_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS amo_branches_base_uq     ON amo_branches(station_id, base_id)     WHERE base_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS employer_charges_base_uq ON employer_charges(station_id, base_id) WHERE base_id IS NOT NULL;
