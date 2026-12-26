-- Identifiants attribués automatiquement, numérotés à partir de 001 dans chaque station :
--   employés Emp-001 (colonne matricule), clients Clt-001 (colonne code), produits Prd-001 (colonne sku).
-- ref_no = numéro d'ordre dans la station ; il n'est ni saisi ni modifiable.
-- Retour arrière possible : les anciennes valeurs saisies sont conservées dans matricule_ancien / sku_ancien.

ALTER TABLE employees ADD COLUMN IF NOT EXISTS ref_no INTEGER;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS matricule_ancien TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS ref_no INTEGER;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE products  ADD COLUMN IF NOT EXISTS ref_no INTEGER;
ALTER TABLE products  ADD COLUMN IF NOT EXISTS sku_ancien TEXT;

CREATE OR REPLACE FUNCTION station_ref(prefix TEXT, n INTEGER) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT prefix || '-' || lpad(n::text, GREATEST(3, length(n::text)), '0')
$$;

-- Reprise de l'existant : ordre de création, station par station.
UPDATE employees t SET ref_no = x.n, matricule_ancien = t.matricule
  FROM (SELECT id, row_number() OVER (PARTITION BY station_id ORDER BY id) AS n FROM employees) x
 WHERE x.id = t.id AND t.ref_no IS NULL;
-- En deux temps : un ancien matricule saisi « Emp-002 » ne doit pas heurter la contrainte d'unicité.
UPDATE employees SET matricule = '~' || id;
UPDATE employees SET matricule = station_ref('Emp', ref_no);

UPDATE customers t SET ref_no = x.n, code = station_ref('Clt', x.n::int)
  FROM (SELECT id, row_number() OVER (PARTITION BY station_id ORDER BY id) AS n FROM customers) x
 WHERE x.id = t.id AND t.ref_no IS NULL;

UPDATE products t SET ref_no = x.n, sku_ancien = t.sku, sku = station_ref('Prd', x.n::int)
  FROM (SELECT id, row_number() OVER (PARTITION BY station_id ORDER BY id) AS n FROM products) x
 WHERE x.id = t.id AND t.ref_no IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS employees_station_ref ON employees (station_id, ref_no);
CREATE UNIQUE INDEX IF NOT EXISTS customers_station_ref ON customers (station_id, ref_no);
CREATE UNIQUE INDEX IF NOT EXISTS products_station_ref  ON products  (station_id, ref_no);

-- Numéro suivant de la station. Le verrou évite deux numéros identiques en cas d'ajouts simultanés.
-- Une valeur ref_no déjà fournie (restauration d'une sauvegarde) est conservée telle quelle.
CREATE OR REPLACE FUNCTION assign_station_ref() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ref_no IS NOT NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(TG_TABLE_NAME), NEW.station_id::int);
  EXECUTE format('SELECT COALESCE(MAX(ref_no), 0) + 1 FROM %I WHERE station_id = $1', TG_TABLE_NAME)
    INTO NEW.ref_no USING NEW.station_id;
  IF TG_TABLE_NAME = 'employees' THEN
    NEW.matricule_ancien := COALESCE(NEW.matricule_ancien, NEW.matricule);
    NEW.matricule := station_ref('Emp', NEW.ref_no);
  ELSIF TG_TABLE_NAME = 'customers' THEN
    NEW.code := station_ref('Clt', NEW.ref_no);
  ELSE
    NEW.sku_ancien := COALESCE(NEW.sku_ancien, NEW.sku);
    NEW.sku := station_ref('Prd', NEW.ref_no);
  END IF;
  RETURN NEW;
END $$;

-- Non modifiable.
CREATE OR REPLACE FUNCTION keep_station_ref() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.ref_no := OLD.ref_no;
  IF TG_TABLE_NAME = 'employees' THEN NEW.matricule := OLD.matricule;
  ELSIF TG_TABLE_NAME = 'customers' THEN NEW.code := OLD.code;
  ELSE NEW.sku := OLD.sku;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS employees_ref_assign ON employees;
CREATE TRIGGER employees_ref_assign BEFORE INSERT ON employees FOR EACH ROW EXECUTE FUNCTION assign_station_ref();
DROP TRIGGER IF EXISTS employees_ref_keep ON employees;
CREATE TRIGGER employees_ref_keep BEFORE UPDATE ON employees FOR EACH ROW EXECUTE FUNCTION keep_station_ref();
DROP TRIGGER IF EXISTS customers_ref_assign ON customers;
CREATE TRIGGER customers_ref_assign BEFORE INSERT ON customers FOR EACH ROW EXECUTE FUNCTION assign_station_ref();
DROP TRIGGER IF EXISTS customers_ref_keep ON customers;
CREATE TRIGGER customers_ref_keep BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION keep_station_ref();
DROP TRIGGER IF EXISTS products_ref_assign ON products;
CREATE TRIGGER products_ref_assign BEFORE INSERT ON products FOR EACH ROW EXECUTE FUNCTION assign_station_ref();
DROP TRIGGER IF EXISTS products_ref_keep ON products;
CREATE TRIGGER products_ref_keep BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION keep_station_ref();
