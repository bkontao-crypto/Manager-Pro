-- 147 : origine de l'heure de départ (déconnexion, saisie par l'employé, QR code). Ajout seulement.
ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS time_out_source TEXT;
