// Contrôles statiques du script de compte de démonstration (scripts/demo-seed.js) : node test/demo-seed-static.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'demo-seed.js'), 'utf8');
const guide = fs.readFileSync(path.join(__dirname, '..', 'docs', 'COMPTE_DEMO.md'), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✖ ') + m); if (!c) fails++; };
ok(!/require\(['"]pg['"]\)|new Pool|\.query\(/.test(src), 'aucun accès SQL direct : le script passe par l\'API');
ok(!/'DELETE'|"DELETE"|DROP\s|TRUNCATE|rmSync|unlinkSync|writeFileSync/i.test(src), 'aucune suppression ni écriture de fichier');
ok(/autoriser-distant/.test(src) && /REFUS/.test(src), 'refuse une API non locale sans --autoriser-distant');
ok(/generate_invoice:\s*false/.test(src) && /is_indefinite:\s*true/.test(src), 'aucune facture de licence, licence sans échéance');
ok(/demo_mode:\s*true/.test(src) && /COMPTE DE DÉMONSTRATION/.test(src), 'client marqué démo (contrat et note)');
ok(/\.length < 12/.test(src), 'mot de passe démo de 12 caractères minimum');
ok(/existing && !RESEED/.test(src), 'rejouable sans doublon : s\'arrête si le client DÉMO existe');
ok(/CLIENT_RESET_ENABLED/.test(guide) && /REINITIALISER CE CLIENT/.test(guide), 'le guide décrit la réinitialisation officielle et ses garde-fous');
if (fails) { console.error('\n✖ ' + fails + ' échec(s)'); process.exit(1); }
console.log('\n✔ demo-seed : contrôles statiques OK');
