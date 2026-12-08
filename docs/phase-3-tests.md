# Phase 3 (universalité / i18n) — état des tests

Document de clôture de la phase 3, sur la branche `phase-3-universalite`.
Il consigne ce qui a été exécuté, ce qui passe, et ce qui reste bloqué par
l'environnement — sans rien présenter comme vérifié qui ne l'a pas été.

## 1. Ce qui a été exécuté et passe

| Vérification | Commande | Résultat |
|---|---|---|
| Build des bundles, assets et service worker | `npm run build` | OK — `bundles générés : core, app, ui.css`, `sw.js généré : smp-static-b0555d000db` |
| Module i18n | `npm run test:i18n-module` | 26/26 contrôles |
| Coquille / menu profil | `npm run test:i18n-shell` | 13/13 contrôles |
| Écrans tableau de bord, ventes, caisse | `npm run test:i18n-screens` | 12/12 contrôles |
| Module responsive (phase 2) | `npm run test:responsive-v3-module` | 8/8 contrôles |
| Passe de tous les scripts `test/*static*.js` | boucle `for f in test/*static*.js` | **167 OK / 1 échec** (168 scripts) |
| Coquille en navigateur réel (Playwright) | `npm run test:ui-shell` | **tous les contrôles passent** |

Total des contrôles i18n dédiés : **51** (26 + 13 + 12).

### Vérification responsive (navigateur réel)

`test/ui-shell/ui-shell.test.js` a été exécuté avec Chromium (Playwright 1.65.2).
Il vérifie l'absence de débordement horizontal et le comportement du menu à
quatre largeurs :

- 1920 px — grand écran : OK
- 1366 px — portable : OK
- 820 px — tablette : tiroir de menu + sous-menu en accordéon : OK
- 390 px — mobile : tiroir de menu + sous-menu en accordéon : OK
- aucune erreur JavaScript : OK

Les `404` de ressources signalés en console pendant le test sont des requêtes
d'API attendues (aucun serveur applicatif n'est lancé) ; ils ne font pas échouer
le test.

### Contrôle d'exhaustivité des clés

`scripts/check-i18n-parity.js` compare les blocs `fr` et `en` de
`public/i18n.js` :

```
Clés FR : 268
Clés EN : 268
Présentes seulement en FR : 0
Présentes seulement en EN : 0

OK : parité FR/EN complète.
```

Chaque clé existe donc en français **et** en anglais, et aucun bloc n'est
asymétrique. Ce script est à relancer après toute nouvelle série de traductions.

## 2. La passe « 167 OK / 1 échec »

La sélection porte sur **tous** les fichiers `test/*static*.js` (168 fichiers),
sans filtre sur le nom du script npm — la sélection est donc exhaustive pour
cette famille de tests.

### L'échec : `test/acces-audit-decisions-static.js`

```
AssertionError [ERR_ASSERTION]: false == true
```

**Cet échec est préexistant.** Il a été reproduit à l'identique dans un
`git worktree` créé sur `main` (commit `f29837b`, état de base, sans aucune
modification de la phase 3). Il n'est pas une régression introduite par ce
travail.

À noter également : `package.json` déclare `"engines": { "node": ">=22" }`
alors que le sandbox exécute **Node v20.20.2**. Cela n'a pas bloqué les tests
lancés, mais l'écart doit être connu avant de conclure quoi que ce soit sur un
échec d'exécution.

## 3. Ce qui est bloqué : la suite d'intégration

`npm test` (`node test/all.js`) refuse de démarrer :

```
REFUS : DATABASE_URL local de test requis.
```

`test/all.js` exige une variable `DATABASE_URL` pointant vers une base
PostgreSQL de test, démarre `src/server.js` avec cette configuration, attend que
le serveur réponde, puis exécute les fichiers suivants :

- `test/smoke.js`
- `test/hr-finance.js`
- `test/hr-payroll-security.js`
- `test/hr-v2.js`
- `test/contracts.js`
- `test/licenses.js`
- `test/superadmin.js`
- `test/security.js`
- `test/ui.js`

Aucun de ces neuf fichiers n'a donc été exécuté. L'environnement ne fournit ni
PostgreSQL ni `DATABASE_URL` (pas de binaires `psql` / `postgres` disponibles).

Conséquence directe : **les parcours critiques côté API ne sont pas validés par
des tests d'intégration dans ce run.** Les écrans ont été vérifiés au niveau du
rendu (tests statiques qui exécutent les fonctions de rendu réelles en FR et en
EN) et de la coquille en navigateur réel, pas au niveau d'un serveur avec base.

## 4. Ce qui reste à exécuter, et dans quelles conditions

1. **Suite d'intégration** — fournir une base PostgreSQL de test et exporter
   `DATABASE_URL` (ainsi que `JWT_SECRET`, dont l'absence fait échouer le
   démarrage du serveur de test), puis `npm test`.
2. **`test/acces-audit-decisions-static.js`** — échec préexistant, à traiter
   indépendamment de la phase 3.
3. **Node ≥ 22** — aligner l'environnement sur `engines` avant de conclure sur
   d'éventuels échecs d'exécution.

## 5. Rappel de méthode

Le helper `tf(clé, repli, vars)` retombe sur le **texte français d'origine**
lorsqu'une clé manque. C'est ce qui protège l'interface d'une régression en
français, mais c'est aussi ce qui peut **masquer une clé oubliée** : un écran
reste correct en FR alors que l'anglais ne traduit pas. C'est précisément
pourquoi le contrôle de parité du §1 est nécessaire et doit être relancé après
toute nouvelle série de traductions.
