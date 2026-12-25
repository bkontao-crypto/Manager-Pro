-- Fiche produit : type, marque et format (affichés à la clôture et au rapport de quart). Facultatifs.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS product_type TEXT,
  ADD COLUMN IF NOT EXISTS brand TEXT,
  ADD COLUMN IF NOT EXISTS pack_format TEXT;
