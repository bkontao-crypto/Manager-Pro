# Nettoyage et réparations (2027-01-01)

## Supprimé (liste confirmée par le propriétaire)
- Anciens écrans jamais affichés : tableau de bord (`ext-p10.js`), Clients, Fournisseurs, Pompes, ouverture de fiche produit.
- Fonctions jamais appelées (pages Exports de `ext-p9.js`, détail de recettes pompiste, petits utilitaires).
- Manuel Word, registre de couverture, `rapport-fusion.txt`, une note dans `src/`, 8 scripts de dépannage.
- Tests adaptés : les contrôles qui portaient sur le code supprimé.

## Réparé (code présent mais écrasé par un autre fichier)
- Fenêtre de publicité du client sur le tableau de bord ; elle ne réapparaît plus hors du tableau de bord.
- « Mes alertes personnelles » dans Mon profil (comptes liés à une fiche employé).
- Carte dans « Mes stations ».

## Conservé, à décider
- `assertPeriodOpen` (`src/hr_v2.js`) : garde de paie clôturée jamais appelée ; à vérifier, pas à supprimer.
- Deux écrans fiscaux Super Admin gardés volontairement pour réactivation.
- Réglage Super Admin « tableau de bord du client » : seul l'ancien tableau de bord le lisait, il est sans effet.
- Environ 30 actions exposées sans bouton apparent : à vérifier une par une.

## Vérifié
`npm test`, `test/pointage.js`, parcours des écrans (Super Admin, admin client, pompiste) sans erreur. Échecs antérieurs inchangés : `links-audit-static`, `ui-shell`. Carte : bloc affiché, fond de carte non testable ici.
