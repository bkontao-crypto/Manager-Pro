-- Décision du propriétaire (2026-12-05) : le rôle commun « Caissier » se limite aux ventes, à la caisse, aux quarts et aux clients.
-- Le droit « report.view » (pilotage, vue consolidée, rapports, fin de journée, risque des quarts...) lui est retiré.
-- Il reste attribuable au cas par cas : rôle individuel de l'employé ou rôle personnalisé du client (comme les dépenses, migration 089).
-- Seul le rôle commun (client_id IS NULL, sans titulaire individuel) est modifié ; les rôles personnalisés et individuels ne changent pas.
DELETE FROM role_permissions
 WHERE role_id IN (SELECT id FROM roles WHERE code = 'CAISSIER' AND client_id IS NULL AND personal_user_id IS NULL)
   AND permission_id = (SELECT id FROM permissions WHERE code = 'report.view');
