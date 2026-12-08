# Phase 3 — Universalité / i18n : rapport de fin

**Projet** : Manager-Pro (Station Manager Pro)
**Branche** : `phase-3-universalite`
**Date de clôture** : 8 décembre 2026
**Statut** : terminée — **push restant à faire côté utilisateur** (aucun remote fourni)

---

## 1. Objectif de la phase

Rendre l'interface réellement bilingue FR/EN. À la reprise, le mécanisme i18n
existait et les libellés de navigation étaient traduits, mais les écrans
principaux (tableau de bord, ventes, caisse) contenaient encore des textes
français codés en dur.

---

## 2. Ce qui a été traduit

### 2.1 Socle i18n — `public/i18n.js`

- Helper **`tf(clé, repli, vars)`** : traduit si la clé existe, sinon renvoie le
  **texte français d'origine**. Une clé oubliée n'affiche donc jamais
  `kpi_revenue` à l'écran — l'interface dégrade proprement vers le français.
- Pont `window.tf` / `window.I18N.tf` pour les scripts classiques
  (`bundle-core`, `bundle-app`), qui ne peuvent pas importer un module ES.
- Dictionnaire porté à **268 clés par langue**, FR et EN à parité stricte.
- `setLang()` émet `langchange` sur `window` ; `app.js` écoute et re-rend la vue
  courante. Le module ne connaît plus `cur`/`go`, donc plus de dépendance à
  l'ordre de chargement.

### 2.2 Menu profil et navigation — `public/ext-shell.js`

Traduits : « Changer ma photo », « Installer l'application », « File
hors-ligne », « Réglages de l'application », « Mon thème », « Couleurs du
menu », « Jour / Nuit », « Mot de passe », « Identifiant », « Déconnexion »,
le rôle Superadmin, les raccourcis Vente/Caisse, la modale photo (titre, aide,
boutons, messages d'erreur), ainsi que les groupes de navigation (`TREE`,
`SA_TREE`, `ABOUT_NODE`, « Autres ») via `labelKey` + rendu par `tr()`.

La coquille écoute `langchange` et re-rend menu, chip de langue et raccourcis.

### 2.3 Écrans principaux

| Fichier | Contenu traduit |
|---|---|
| `public/app.js` | `tr()`, `stTr()` (statuts), `cashKindLabel()` (types de mouvement) ; périodes, 12 KPI, centre de pilotage, graphique 7 jours, barres carburant / encaissements / stock, barre d'actions Ventes, bandeau de quart, colonnes, statuts, Annuler/Facturer, formulaires dépense et mouvement de caisse, `form()` et `T()` |
| `public/ext-p5.js` | La **vraie** vue Caisse (elle écrase `VM.caisse` d'`app.js`) : cartes de liquidité, actions, tableaux |
| `public/ext-design.js` | Salutation et sous-titre du tableau de bord |
| `public/ext-push.js` | Entrées de notifications et son de cloche du menu profil |

**Point de vigilance respecté** : les **valeurs stockées et envoyées à l'API ne
sont pas modifiées** par la traduction. Seuls les libellés affichés passent par
`tr()`. Un statut `'paid'` reste `'paid'` en base ; c'est son affichage qui
devient « Payée » ou « Paid ». C'est vérifié automatiquement par
`test/screens-i18n-static.js`.

---

## 3. Commits sur `phase-3-universalite`

```
7f69b53  docs(phase 3): chiffres de clôture + script de parité FR/EN
885a486  docs(phase 3): tests bloqués sans PostgreSQL
bb55c9e  i18n(phase 3, étape 3 bis): ext-p5, ext-design, ext-push
0ea1c90  i18n(phase 3): ext-push — entrées notifications et son de cloche + clés FR/EN
ddb92af  Phase 3 — écrans tableau de bord, ventes et caisse : textes codés en dur traduits
3c1c179  Phase 3 — menu profil et navigation : libellés traduits dans ext-shell.js
5ea60c3  Phase 3 — i18n : helper tf() et clés FR/EN des écrans principaux
f29837b  Phase 0 — Reconstruction : état du dépôt fourni (archive Manager-Pro-main)
```

Chaque étape cohérente a son commit distinct, comme demandé.

**Ampleur** : 21 fichiers, +1523 / −247 lignes par rapport à l'état de base.

---

## 4. Résultats des vérifications

### 4.1 Build

```
npm run build
→ bundles générés : core, app, ui.css — scripts dans index.html : 11 → 11
→ index.html déjà à jour (empreintes de contenu)
→ sw.js généré : smp-static-b0555d000db (19 fichiers pré-chargés)
```

**OK.**

### 4.2 Tests i18n dédiés — 51 contrôles, tous verts

| Suite | Commande | Résultat |
|---|---|---|
| Module i18n | `npm run test:i18n-module` | 26/26 |
| Coquille / menu profil | `npm run test:i18n-shell` | 13/13 |
| Écrans (dashboard, ventes, caisse) | `npm run test:i18n-screens` | 12/12 |
| Module responsive (phase 2) | `npm run test:responsive-v3-module` | 8/8 |

Les tests de coquille et d'écrans ne se contentent pas de chercher des chaînes :
ils **extraient les fonctions de rendu réelles** et les exécutent en FR et en EN
dans jsdom, puis vérifient qu'aucune clé i18n brute ne fuit dans le HTML produit.

### 4.3 Passe complète des tests statiques

Tous les fichiers `test/*static*.js` (168) ont été exécutés :

```
PASS=167  FAIL=1
FAILED: test/acces-audit-decisions-static.js
```

**L'échec est préexistant.** Reproduit à l'identique dans un `git worktree`
créé sur `main` (commit `f29837b`, sans aucune modification de la phase 3). Ce
n'est pas une régression introduite ici.

### 4.4 Vérification responsive en navigateur réel

`npm run test:ui-shell` — Chromium via Playwright 1.65.2 :

- 1920 px : pas de débordement horizontal ✔
- 1366 px : pas de débordement horizontal ✔
- 820 px : tiroir de menu + sous-menu en accordéon ✔
- 390 px : tiroir de menu + sous-menu en accordéon ✔
- aucune erreur JavaScript ✔

**TOUS LES TESTS UI PASSENT.**

### 4.5 Parité des clés FR/EN

`node scripts/check-i18n-parity.js` :

```
Clés FR : 268
Clés EN : 268
Présentes seulement en FR : 0
Présentes seulement en EN : 0
OK : parité FR/EN complète.
```

---

## 5. Tests bloqués par l'environnement

### 5.1 Suite d'intégration — bloquée

`npm test` (`node test/all.js`) refuse de démarrer :

```
REFUS : DATABASE_URL local de test requis.
```

L'environnement ne fournit **ni PostgreSQL ni `DATABASE_URL`** (aucun binaire
`psql` / `postgres`). Les neuf fichiers suivants n'ont donc **pas** été
exécutés : `smoke.js`, `hr-finance.js`, `hr-payroll-security.js`, `hr-v2.js`,
`contracts.js`, `licenses.js`, `superadmin.js`, `security.js`, `ui.js`.

**Conséquence assumée** : les parcours critiques côté API ne sont pas validés
par des tests d'intégration. Les écrans ont été vérifiés au niveau du rendu
(FR et EN) et de la coquille en navigateur réel, pas contre un serveur avec
base de données.

### 5.2 Autres écarts d'environnement

- `package.json` déclare `"engines": { "node": ">=22" }` ; le sandbox exécute
  **Node v20.20.2**. Cela n'a pas bloqué les tests lancés, mais l'écart doit
  être connu avant d'interpréter un échec d'exécution.

Détail complet dans `docs/phase-3-tests.md`.

---

## 6. Points d'attention respectés

| Consigne | État |
|---|---|
| Ne pas écraser les branches antérieures | ✔ `main`, `phase-1-performance`, `phase-2-architecture` intactes, toutes sur `f29837b` |
| Compatibilité avec les modules ES de la phase 2 | ✔ `i18n.js` reste un module ES ; `responsive-v3.js` non modifié ; pont `window.*` conservé pour les scripts classiques |
| Chaque nouvelle clé existe en FR et en EN | ✔ vérifié automatiquement, 268/268, aucune asymétrie |
| Vérification responsive | ✔ navigateur réel, 4 largeurs |
| Validation des parcours critiques | ⚠ partielle — rendu FR/EN et coquille validés ; parcours API bloqués faute de PostgreSQL |
| Commit distinct par étape cohérente | ✔ 7 commits |

---

## 7. Push — à faire côté utilisateur

**Aucun remote n'est configuré** dans le dépôt (`git remote -v` est vide) et
aucune URL ne m'a été fournie. La branche n'a donc **pas** été poussée.

Une fois le remote configuré, exécuter :

```bash
cd Manager-Pro-main

# 1. Configurer le remote (une seule fois)
git remote add origin https://github.com/<compte>/Manager-Pro.git

# 2. Pousser les quatre branches
git push -u origin main
git push -u origin phase-1-performance
git push -u origin phase-2-architecture
git push -u origin phase-3-universalite
```

Si le remote existe déjà sous un autre nom, remplacer `origin` par ce nom.
Pour ne pousser que la phase 3 :

```bash
git push -u origin phase-3-universalite
```

---

## 8. Suite

La phase 3 est close. Restent, hors périmètre de cette phase :

1. Traiter `test/acces-audit-decisions-static.js` (échec préexistant).
2. Exécuter la suite d'intégration dans un environnement avec PostgreSQL.
3. Aligner Node sur `>= 22`.
4. Ouvrir la phase suivante.
