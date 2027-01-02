# Écrans selon les droits et points techniques (2027-01-02)

- Masqués quand le serveur refuse : rapprochement, commissions mobile money, historique des compteurs (caissier) ; espace client (pompiste). Écarts de cuve réservés à `report.view`.
- Messagerie : « lu » et « archivé » réservés aux membres de la conversation (404 sinon).
- Migration `150_fonctions_search_path.sql` : `search_path` fixé, `rls_auto_enable` retirée aux rôles publics. Aucune donnée modifiée.
- Tests `links-audit-static` et `ui-shell` remis au vert ; nouveau test `messagerie-et-droits`.
