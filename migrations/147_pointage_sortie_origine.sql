-- 147 : origine de l'heure de départ (déconnexion, saisie par l'employé, QR code). Ajout seulement.
ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS time_out_source TEXT;

-- La clôture d'un quart note le départ de ses employés, quels que soient les réglages de présence (demande du 2026-12-31).
-- Une heure saisie par l'employé ou le gérant est conservée ; une heure notée à la déconnexion est remplacée.
CREATE OR REPLACE FUNCTION pointage_sur_cloture() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    IF NEW.status = 'ferme' AND NEW.closed_at IS NOT NULL AND OLD.closed_at IS NULL AND pointage_module_actif(NEW.station_id) THEN
      UPDATE hr_attendance a SET time_out = NEW.closed_at, time_out_source = 'quart', updated_at = now()
        FROM shift_employees se
       WHERE se.shift_id = NEW.id AND a.employee_id = se.employee_id AND a.station_id = NEW.station_id
         AND a.status IN ('present','retard') AND (a.time_out IS NULL OR a.time_out_source = 'deconnexion')
         AND a.time_in < NEW.closed_at AND a.time_in > NEW.closed_at - INTERVAL '24 hours';
    END IF;
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'pointage (clôture %) : %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END $$;
