-- Annulation du quart en cours (décision propriétaire 2026-12-25) : administrateur local et gérant (rôles modèles).
-- Les rôles personnalisés ne l'obtiennent pas automatiquement (même règle que cost.view).
INSERT INTO permissions (code, label) VALUES ('shift.cancel', 'Annuler le quart en cours')
  ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r, permissions p
   WHERE r.code IN ('ADMIN','GERANT') AND r.client_id IS NULL AND p.code = 'shift.cancel'
ON CONFLICT DO NOTHING;
