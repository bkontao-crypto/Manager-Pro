-- 129 : la correction d'index d'un compteur échouait (« Référence invalide »).
-- counter_events.performed_by reçoit l'identifiant de l'UTILISATEUR connecté (comme les autres
-- historiques) mais pointait vers employees(id). NOT VALID : les lignes existantes ne sont pas retouchées.
ALTER TABLE counter_events DROP CONSTRAINT IF EXISTS counter_events_performed_by_fkey;
ALTER TABLE counter_events ADD CONSTRAINT counter_events_performed_by_fkey
  FOREIGN KEY (performed_by) REFERENCES users(id) NOT VALID;
