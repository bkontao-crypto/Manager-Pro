# Manager-Pro — Phase 1 « Performance » : récapitulatif de livraison

**Date** : 6 décembre 2026
**Branche** : `phase-0-securite-integrite` (phase 0 conservée intacte, phase 1 empilée dessus)
**Base** : `b93c7d6` (dernier commit de la phase 0)
**Patches** : 9 fichiers `0001…0009` dans `patches-phase-1/`

---

## Résultat mesuré

Mesure dans Chromium headless, écran mobile 390 × 844, réseau 4G simulé (4 Mbit/s, 150 ms de
latence), CPU ralenti ×4 — mêmes conditions que `docs/MESURE_PERFORMANCE_2026-11-21.md`.
3 passes, moyenne.

| Indicateur | Avant (`main`) | Après | Écart |
|---|---:|---:|---:|
| Requêtes au chargement | 135 | **18** | −87 % |
| Poids transféré | 903 Ko | **458 Ko** | −49 % |
| `loadEventEnd` | 4 974 ms | **2 136 ms** | **−57 %** |
| Balises `<script>` dans `index.html` | 111 | **12** | −89 % |
| Balises `<link rel=stylesheet>` | 23 | **1** | −96 % |

Cibles de la feuille de route : **< 20 requêtes** (atteinte : 18) et **chargement ~1,8 s**
(atteinte à 2,1 s sur un profil 4G volontairement pessimiste, contre 3,9 s annoncés).

Reproduction :

```bash
node scripts/measure-load.js --ref main --runs 3   # avant
node scripts/measure-load.js --runs 3              # après
node scripts/measure-assets.js --git main          # poids statique avant
node scripts/measure-assets.js                     # poids statique après
```

---

## P-01 — Réserver la hauteur du bandeau (CLS)

**Objectif** : donner au hero une hauteur minimale fixe pour qu'il ne décale plus la page.

**Livré**
- `public/ext-banner.css` : `#hero-slot` reçoit une `min-height` en `clamp(150px, 15vw, 210px)`
  et les mêmes marges négatives que `.hero.hero-top`, avec deux paliers mobiles (860 px, 700 px).
  Avant, l'emplacement n'avait aucune hauteur : au premier rendu il valait 0, puis le bandeau
  apparaissait et poussait tout le contenu (CLS 0,445).
- `public/boot-2.js` : la hauteur mémorisée (`smp-hero-h`) reste prioritaire quand elle existe ;
  à défaut — première visite, stockage vidé — c'est la hauteur de repli CSS qui s'applique.
  Le bandeau se pose donc sans décaler la page dans les deux cas.

**Tests** : `test/banner-pending-static.js` (adapté : les versions manuelles ont disparu, cf. P-02),
`test/performance-budget-static.js` vérifie la présence de la `min-height`.

**Limite honnête** : le CLS n'a pas été mesuré au runtime (pas de `PerformanceObserver` dans le
harnais de mesure). La correction est structurelle — l'emplacement a une hauteur dès le premier
rendu — mais le chiffre « CLS < 0,10 » reste à confirmer sur un vrai parcours navigateur.

---

## P-02 — Empreintes de contenu (`?v=hash`)

**Objectif** : remplacer les numéros de version manuels par une empreinte calculée au build,
pour activer un cache long fiable.

**Livré**
- `scripts/build-assets.js` : calcule un SHA-1 tronqué à 10 caractères sur le **contenu** de
  chaque fichier référencé et réécrit `index.html`. Contenu identique → même URL → cache
  réutilisé ; contenu modifié → URL neuve → aucun risque de servir l'ancienne version.
  Mode `--check` pour la CI. Les fichiers absents sont signalés, jamais inventés.
- `src/static_gzip.js` : `cacheControlFor(req)` — `public, max-age=31536000, immutable` sur les
  URL portant une empreinte, `public, max-age=0` sinon (`index.html`, `sw.js`).
- `src/server.js` : la voie `express.static` (fichiers non compressibles) applique la même
  politique, pour que les deux chemins de service ne divergent pas.

**Tests** : `test/performance-budget-static.js` refuse toute version manuelle restante
(`?v=5`) et vérifie la présence de l'en-tête `immutable`.

---

## P-03 — Regrouper les scripts en bundles ordonnés

**Objectif** : reprendre le chantier arrêté, mais avec un ordre de chargement **explicite** et un
test de non-régression.

**Livré**
- `scripts/build-bundle.js` : l'ordre est déclaré une seule fois, dans `BUNDLES`, et reprend
  exactement l'ordre de `index.html`. Le script **refuse de tourner** si un fichier de
  `index.html` n'est dans aucun groupe, si un groupe cite un fichier absent, ou si un fichier
  est déclaré deux fois. C'est ce garde-fou qui manquait au premier chantier.
- Deux bundles : `bundle-core.js` (les 3 fichiers en mode strict : `app.js`, `ext-core.js`,
  `ext-fin.js`) et `bundle-app.js` (les 99 autres). Concaténation à l'identique, séparée par
  `;\n` — un fichier qui se termine sans point-virgule ne peut pas fusionner avec le suivant.
- 10 fichiers restent chargés individuellement, volontairement : `boot-1/2/3.js`,
  `ext-time24.js`, `native-bridge.js`, `i18n.js`, `ext-loader.js`, `handlers.generated.js`,
  `action-delegate.js`, `table-fit.js`. Leur position dans le document compte (amorçage avant
  le rendu, délégation posée avant les handlers, i18n avant les vues).
- **Les fichiers sources restent en place** : les tests statiques les lisent, et un correctif se
  fait toujours dans le fichier d'origine, jamais dans le bundle généré.
- `test/lib/index-html.js` : vue « dépliée » de `index.html` et de `sw.js` pour les tests. Les
  contrôles existants portaient sur l'**ordre** de chargement, pas sur le nombre de balises :
  ils continuent de vérifier la même chose, sur la liste reconstituée.

**Résultat** : 111 → 12 balises `<script>`.

**Tests adaptés (jamais désactivés)** : 24 fichiers de test statiques/unitaires qui lisaient
`index.html` ou `sw.js` passent par la vue dépliée ; `sw-coherence-static` contrôle désormais la
**couverture** (tous les fichiers d'origine sont pré-chargés) au lieu du nombre de balises.

---

## P-03b — Regrouper les feuilles de style

**Objectif** : la cible « < 20 requêtes » n'était pas atteinte avec les seuls scripts (35).

**Livré** : `bundle-ui.css`, concaténation des 23 feuilles dans l'ordre exact de `index.html`.
Vérifié avant de concaténer : **aucun** `@import`, **aucun** `@layer`, **aucun** `url()` relatif
dans les 23 fichiers — la cascade est donc reproduite à l'identique.

**Résultat** : 23 → 1 balise `<link>`, 129 → 13 requêtes statiques.

---

## P-04 — Modules ES (partiel, assumé)

**Objectif** : introduire `import`/`export` progressivement, sans casser les globals existants.

**Livré** : `public/table-fit.js` converti en module ES (`<script type="module">`), IIFE
remplacée par une portée de module. C'est le premier fichier du patron : il n'expose aucune
globale et ne consomme rien du reste de l'interface.

**Pourquoi pas plus loin dans cette phase** : les 99 fichiers du bundle partagent des globals
implicites (`window.*`, fonctions redéfinies entre fichiers). Les convertir demande de traiter
d'abord la duplication de rendu — c'est précisément l'objet de la **phase 2** (architecture &
qualité). Convertir en masse maintenant reviendrait à casser l'ordre de chargement que P-03
vient de sécuriser. Le patron est posé, la conversion se poursuit fichier par fichier en phase 2.

---

## P-05 — Budget de performance en CI

**Objectif** : rendre la performance bloquante à la fusion.

**Livré**
- `test/performance-budget-static.js` : 9 contrôles bloquants — requêtes ≤ 20, poids gzip
  ≤ 750 Ko, balises `<script>` ≤ 15, `<link>` ≤ 2, aucune ressource citée manquante (pas de 404
  au chargement), aucune version manuelle restante, en-tête `immutable` présent, `min-height` du
  bandeau présente, bundles à jour.
- `scripts/measure-load.js` : mesure du chargement réel dans Chromium (CDP), réseau 4G simulé et
  CPU ×4, avec comparaison possible à une révision git (`--ref main`). C'est l'outil qui a
  produit le tableau ci-dessus.
- `package.json` : `build` (bundles → empreintes → service worker), `test:assets` (les trois
  `--check`), `test:performance-budget`, `measure:assets`.

**Écart assumé avec la feuille de route** : pas de Lighthouse CI. Le projet n'a pas Playwright
en dépendance (les tests qui en ont besoin sont déjà optionnels) et la CI ne doit pas dépendre
d'un navigateur pour un contrôle qui porte sur des faits mesurables sans lui. Le budget statique
couvre les trois leviers réels (requêtes, poids, cache) ; `measure-load.js` fournit la mesure
navigateur quand on la veut, sans la rendre obligatoire à chaque fusion.

---

## État des tests

```
test/*-static.js + test/*-unit.js : 2 échecs, tous deux PRÉEXISTANTS
  - test/acces-audit-decisions-static.js
  - test/billing-issue-unit.js
```

Vérifié en basculant sur `main` : ces deux tests y échouent déjà, avant toute modification de
cette phase. Aucune régression introduite.

`public/sw.js` a été régénéré (`npm run build`) : 20 fichiers pré-chargés, empreinte
`smp-static-b1b260fbe85`.

---

## Ce qui reste (phases 2 à 4)

- **Phase 2** — Architecture & qualité : sortir de la duplication de rendu et des fichiers
  monolithiques ; c'est le préalable à la conversion ES de P-04.
- **Phase 3** — Universalité.
- **Phase 4** — Intuitivité.

La phase 1 est close : les 5 actions sont livrées, dont P-04 partiellement avec la raison
ci-dessus.
