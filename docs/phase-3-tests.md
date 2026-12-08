# Phase 3 (universalité / i18n) — état des tests

Document établi à la reprise de la phase 3, sur la branche `phase-3-universalite`.
Il consigne ce qui a été exécuté, ce qui passe, et ce qui reste bloqué par
l'environnement — sans rien présenter comme vérifié qui ne l'a pas été.

## 1. Ce qui a été exécuté et passe

| Vérification | Commande | Résultat |
|---|---|---|
| Build des bundles, assets et service worker | `npm run build` | OK — `bundles générés : core, app, ui.css`, `sw.js généré : smp-static-b0555d000db` |
| Module i18n | `npm run test:i18n-module` | 26/26 contrôles |
| Coquille / menu profil | `npm run test:i18n-shell` | 13/13 contrôles |
| Écrans tableau de bord, ventes, caisse | `npm run test:i18n-screens` | 12/12 contrôles |
| Passe des scripts statiques et unitaires | voir §2 | 157 scripts OK / 1 échec |

Total des contrôles i18n dédiés : **51**.

### Contrôle d'exhaustivité des clés

Un script ad hoc a comparé les clés réellement utilisées dans `public/*.js`
(appels `tr('…')` et `tf('…')`) au dictionnaire `public/i18n.js` :

```
clés tr/tf utilisées: 145 | FR: 268 | EN: 268
MANQUANTES FR (0):
MANQUANTES EN (0):
FR sans EN: aucune
EN sans FR: aucune
```

Chaque clé existe donc en français **et** en anglais, et aucun bloc n'est
asymétrique. Les appels `t('…')` de `bundle-app.js` et `ext-contracts.js` ont
été exclus du relevé : dans ces fichiers `t()` est la lecture d'une valeur de
licence (`const t = (k) => d[k] === 'true' || d[k] === true;`), pas la fonction
de traduction — ce sont des faux positifs.

## 2. La passe « 157 OK / 1 échec » — et sa limite

La sélection des scripts s'est faite par un filtre sur le **nom du script npm**
contenant `static` ou `unit` :

```bash
node -e "const p=require('./package.json');Object.entries(p.scripts)\
  .filter(([k,v])=>/static|unit/.test(v)).forEach(([k,v])=>console.log(k))"
```

158 scripts ont ainsi été lancés, 157 ont réussi.

**Cette sélection est une heuristique, pas une garantie.** Un script dont le nom
ne contient ni `static` ni `unit` mais qui n'a pas besoin de base de données
n'a pas été lancé ; à l'inverse, le filtre ne prouve pas qu'un script retenu
soit exhaustif. Le chiffre 157 doit donc se lire comme « 157 scripts de cette
sélection passent », et non comme « toute la suite hors base passe ».

### L'échec : `test:billing-issue`

```
Error: Cannot find module '/opt/npm-tools/node_modules/zod'
Require stack:
- .../src/billing.js
- .../test/billing-issue-unit.js
```

Cause : le paquet `zod` n'est pas installé dans cet environnement.
**Cet échec est préexistant** : il a été reproduit à l'identique après
`git stash`, donc sur le commit de base, sans les modifications de la phase 3.
Il n'est pas une régression introduite par ce travail.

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
EN), pas au niveau d'un serveur avec base.

## 4. Ce qui reste à exécuter, et dans quelles conditions

1. **Suite d'intégration** — fournir une base PostgreSQL de test et exporter
   `DATABASE_URL` (ainsi que `JWT_SECRET`, dont l'absence fait échouer le
   démarrage du serveur de test), puis `npm test`.
2. **`test:billing-issue`** — installer les dépendances (`zod`), idéalement sous
   Node ≥ 22 pour respecter `engines`, puis relancer.
3. **Vérification en navigateur réel** — non effectuée dans ce run. La
   vérification responsive s'appuie sur les tests statiques
   (`test:responsive-v3-module`, `test:ui-shell`) qui figurent dans la passe des
   157 OK ; elle ne remplace pas un contrôle visuel sur appareil.

## 5. Rappel de méthode

Le helper `tf(clé, repli, vars)` retombe sur le **texte français d'origine**
lorsqu'une clé manque. C'est ce qui protège l'interface d'une régression en
français, mais c'est aussi ce qui peut **masquer une clé oubliée** : un écran
reste correct en FR alors que l'anglais ne traduit pas. C'est précisément
pourquoi le contrôle d'exhaustivité du §1 est nécessaire et doit être relancé
après toute nouvelle série de traductions.
