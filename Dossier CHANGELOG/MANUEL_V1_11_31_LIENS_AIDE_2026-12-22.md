# Nouveau manuel (édition du 20/12/2026, 203 pages) et liens d'aide — 2026-12-22

- Objectif : remplacer le manuel v9 (77 pages) et rebrancher tous les liens d'aide.
- Réalisé : `public/manuel/Manuel_Utilisation_Manager_Pro.pdf` remplacé (même nom, `?v=11`) ; chapitres et pages des boutons « ? » recalculés depuis les signets du PDF (`public/ext-aide-demo.js`) ; `npm run build`.
- Tests : `test/demo-mode-static.js` 10/10. Tests statiques : 7 échecs, identiques avant et après la modification.
- Non vérifié : rendu en navigateur et sur téléphone, site en ligne.
- Reste : le nouveau manuel n'a pas de chapitre « Calculatrice » (bouton « ? » retiré sur cet écran).
- Branche : `manuel-v1-11-31`, fusionnée dans `main` (`f757a29`) à la demande du propriétaire ; déploiement Render `dep-dcl04f0n74is73ciotjg` en ligne le 2026-12-22 04:53 UTC, démarrage sans erreur dans les journaux. Retour arrière : `git revert -m 1 f757a29`. Retour arrière : revert du commit.

## Ajout : version téléphone (522 pages)
- `public/manuel/Manuel_Utilisation_Manager_Pro_Telephone.pdf` ; ouverte automatiquement sur téléphone (petit côté ≤ 600 px), pages converties ; « Manuel & aide » propose aussi l'autre version.
- Tests : `test/demo-mode-static.js` et simulation 390×844, 844×390, 1366×768. Non vérifié : ouverture réelle à la bonne page sur un téléphone, site en ligne.
