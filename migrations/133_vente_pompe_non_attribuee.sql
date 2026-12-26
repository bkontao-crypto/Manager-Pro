-- Décision du propriétaire (2026-12-25) : sur une pompe sans responsable, le gérant vend avec son compte,
-- sans employé. La vente garde le compte vendeur et reste « non attribuée à un employé ».
ALTER TABLE sales ALTER COLUMN employee_id DROP NOT NULL;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS sold_by_user_id BIGINT REFERENCES users(id);
ALTER TABLE sales DROP CONSTRAINT IF EXISTS sales_vendeur_requis;
ALTER TABLE sales ADD CONSTRAINT sales_vendeur_requis CHECK (employee_id IS NOT NULL OR sold_by_user_id IS NOT NULL);
