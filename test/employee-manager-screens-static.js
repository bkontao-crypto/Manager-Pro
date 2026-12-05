'use strict';
// Décision 2026-12-05 : ouvrir ou clôturer un quart ne donne pas accès aux chiffres de toute la station.
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = (label, cond) => { assert(cond, label); n++; console.log('✔ ' + label); };
const route = (f, verb, p) => { const l = read(f).split('\n').find(x => x.includes(`r.${verb}('${p}'`)); assert(l, 'route absente : ' + p); return l; };
const noShift = l => !/'shift\.(open|close)'/.test(l);
ok('Ma journée réservée aux gestionnaires', /needManager/.test(route('src/my_day.js', 'get', '/my-day')));
ok('Objectif de Ma journée réservé aux gestionnaires', /needManager/.test(route('src/my_day.js', 'put', '/my-day/target')));
for (const p of ['/reports/eod.pdf', '/reports/reconciliation', '/reports/eod-period']) ok(`${p} sans accès « quart »`, noShift(route('src/ops_plus.js', 'get', p)));
ok('Risque des quarts sans accès « quart »', noShift(route('src/market.js', 'get', '/risk/shifts')));
ok('Réconciliation (lancement) sans accès « quart »', noShift(route('src/premium.js', 'post', '/reconcile/run')));
ok('Historique des pompes sans accès « quart »', noShift(route('src/catalog.js', 'get', '/pumps/history')));
ok('Historique des compteurs sans accès « quart »', noShift(route('src/gaps.js', 'get', '/pumps/counter-history')));
const ex = read('src/exports.js');
ok('Export des quarts réservé aux gestionnaires', /shifts: \{ label: 'Quarts', perms: \['report\.view', 'finance\.view'\] \}/.test(ex));
ok('Exports des ventes limités aux ventes du vendeur', (ex.match(/\$4::bigint IS NULL OR s\.employee_id = \$4/g) || []).length === 2);
ok('Solde des caisses masqué hors gestionnaires', /hasManagerView\(req\) \? rows : rows\.map\(\(\{ balance/.test(read('src/operations.js')));
const fin = read('src/finance.js');
ok('Rapport individuel de l\'employé (écran + PDF)', /'\/shifts\/:id\/my-report'/.test(fin) && /'\/shifts\/:id\/my-report\.pdf'/.test(fin));
ok('Menus : Ma journée, Risque, Fin de journée sans accès « quart »', !/canDo\('shift\.close'\)\) items\.push\(\['myday'/.test(read('public/ext-calc.js'))
  && !/risque = \[[^\]]*shift\.close/.test(read('public/ext-market.js')) && !/eod: \[[^\]]*shift\.close/.test(read('public/ext-modern-pack.js')));
console.log(`\n${n}/14 contrôles réussis.`);
