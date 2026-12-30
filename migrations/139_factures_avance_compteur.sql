-- Facture de carburant validée sans quart ouvert : avance d'index appliquée aux compteurs
-- (compteur, litres, index avant/après), conservée pour pouvoir la défaire à l'annulation.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS counter_advance JSONB;

-- Traçabilité : personne qui a servi (employé, ou compte sans fiche employé comme le gérant), avec son nom au moment de la validation.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS served_by JSONB;
