-- 143 : les rapports PDF de la plateforme peuvent résider dans Supabase Storage.
ALTER TABLE usage_reports ADD COLUMN IF NOT EXISTS storage_ref TEXT;
ALTER TABLE usage_reports ALTER COLUMN pdf DROP NOT NULL;
ALTER TABLE usage_reports DROP CONSTRAINT IF EXISTS usage_reports_pdf_or_ref;
ALTER TABLE usage_reports ADD CONSTRAINT usage_reports_pdf_or_ref CHECK ((pdf IS NULL) <> (storage_ref IS NULL));
