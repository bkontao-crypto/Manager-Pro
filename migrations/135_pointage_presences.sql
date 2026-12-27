-- 135 : gestion des présences (pointage manuel, QR code, présence automatique depuis les ventes et les quarts).
-- Ajouts seulement : aucune table, colonne ou donnée existante n'est modifiée ni supprimée.

ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manuel_gerant';
ALTER TABLE hr_attendance DROP CONSTRAINT IF EXISTS hr_attendance_source_check;
ALTER TABLE hr_attendance ADD CONSTRAINT hr_attendance_source_check
  CHECK (source IN ('manuel_gerant','manuel_employe','qr','vente','quart'));

-- Réglages de la station (clé settings « attendance_config »), avec leurs valeurs par défaut.
CREATE OR REPLACE FUNCTION pointage_config(p_station BIGINT) RETURNS JSONB LANGUAGE sql STABLE AS $$
  SELECT '{"employee_pointing":true,"mode":"qr","qr_dynamic":false,"auto_sales":true,"auto_shift":false,"start_time":"","tolerance":15}'::jsonb
      || COALESCE((SELECT value FROM settings WHERE station_id = p_station AND key = 'attendance_config'), '{}'::jsonb)
$$;

-- Module RH « Présences » actif pour la station (actif par défaut).
CREATE OR REPLACE FUNCTION pointage_module_actif(p_station BIGINT) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT COALESCE((SELECT value->>'attendance' FROM settings WHERE station_id = p_station AND key = 'hr_modules'), 'true') <> 'false'
$$;

-- Minutes de retard : heure prévue = planning du jour, sinon heure de début des réglages ; 0 dans la tolérance.
-- Les heures sont en GMT (heure du Mali).
CREATE OR REPLACE FUNCTION pointage_retard(p_station BIGINT, p_employee BIGINT, p_day DATE, p_at TIMESTAMPTZ)
RETURNS INT LANGUAGE plpgsql STABLE AS $$
DECLARE v_start TIME; v_cfg JSONB := pointage_config(p_station); v_min INT;
BEGIN
  SELECT MIN(start_time) INTO v_start FROM hr_schedules
   WHERE station_id = p_station AND employee_id = p_employee AND work_date = p_day AND start_time IS NOT NULL;
  IF v_start IS NULL AND COALESCE(v_cfg->>'start_time', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    v_start := (v_cfg->>'start_time')::time;
  END IF;
  IF v_start IS NULL THEN RETURN 0; END IF;
  v_min := FLOOR(EXTRACT(EPOCH FROM ((p_at AT TIME ZONE 'UTC') - (p_day + v_start))) / 60);
  IF v_min <= COALESCE((v_cfg->>'tolerance')::int, 15) THEN RETURN 0; END IF;
  RETURN v_min;
END $$;

-- Présence automatique : n'écrase JAMAIS une saisie existante. Aucun retard calculé (l'heure n'est pas une arrivée).
CREATE OR REPLACE FUNCTION pointage_auto(p_station BIGINT, p_employee BIGINT, p_at TIMESTAMPTZ, p_source TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF NOT pointage_module_actif(p_station) THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM employees WHERE id = p_employee AND station_id = p_station AND deleted_at IS NULL) THEN RETURN; END IF;
  -- Service de nuit : une arrivée encore ouverte depuis moins de 12 h couvre déjà cette heure.
  IF EXISTS (SELECT 1 FROM hr_attendance WHERE employee_id = p_employee AND time_out IS NULL
              AND time_in <= p_at AND time_in > p_at - INTERVAL '12 hours') THEN RETURN; END IF;
  INSERT INTO hr_attendance(station_id, employee_id, work_date, status, time_in, source, notes)
  VALUES (p_station, p_employee, (p_at AT TIME ZONE 'UTC')::date, 'present', p_at, p_source,
          CASE p_source WHEN 'vente' THEN 'Automatique : première vente' ELSE 'Automatique : affectation au quart' END)
  ON CONFLICT (employee_id, work_date) DO NOTHING;
END $$;

-- Les déclencheurs ne doivent jamais bloquer une vente ni un quart : toute erreur est signalée puis ignorée.
CREATE OR REPLACE FUNCTION pointage_sur_vente() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    IF NEW.employee_id IS NOT NULL AND (pointage_config(NEW.station_id)->>'auto_sales') = 'true' THEN
      PERFORM pointage_auto(NEW.station_id, NEW.employee_id, NEW.sold_at, 'vente');
    END IF;
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'pointage (vente %) : %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sales_pointage ON sales;
CREATE TRIGGER sales_pointage AFTER INSERT ON sales FOR EACH ROW EXECUTE FUNCTION pointage_sur_vente();

CREATE OR REPLACE FUNCTION pointage_sur_affectation() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE s RECORD;
BEGIN
  BEGIN
    SELECT station_id, opened_at, status INTO s FROM shifts WHERE id = NEW.shift_id;
    IF s.status = 'ouvert' AND (pointage_config(s.station_id)->>'auto_shift') = 'true' THEN
      PERFORM pointage_auto(s.station_id, NEW.employee_id, COALESCE(s.opened_at, now()), 'quart');
    END IF;
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'pointage (quart %) : %', NEW.shift_id, SQLERRM;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shift_employees_pointage ON shift_employees;
CREATE TRIGGER shift_employees_pointage AFTER INSERT ON shift_employees FOR EACH ROW EXECUTE FUNCTION pointage_sur_affectation();

-- Clôture du quart : note le départ des présences encore ouvertes (seulement si « présence par les quarts » est activée).
CREATE OR REPLACE FUNCTION pointage_sur_cloture() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    IF NEW.closed_at IS NOT NULL AND OLD.closed_at IS NULL AND (pointage_config(NEW.station_id)->>'auto_shift') = 'true' THEN
      UPDATE hr_attendance a SET time_out = NEW.closed_at, updated_at = now()
        FROM shift_employees se
       WHERE se.shift_id = NEW.id AND a.employee_id = se.employee_id AND a.station_id = NEW.station_id
         AND a.time_out IS NULL AND a.time_in < NEW.closed_at AND a.time_in > NEW.closed_at - INTERVAL '24 hours';
    END IF;
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'pointage (clôture %) : %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shifts_pointage ON shifts;
CREATE TRIGGER shifts_pointage AFTER UPDATE OF closed_at ON shifts FOR EACH ROW EXECUTE FUNCTION pointage_sur_cloture();
