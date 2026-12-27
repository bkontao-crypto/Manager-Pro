'use strict';
// Contrat unitaire attendu de l'adaptateur. Le module sera branché à l'implémentation dédiée.
const assert = require('assert');
const storage = require('../src/files');
for (const method of ['save', 'read', 'remove', 'typeOf']) {
  assert.strictEqual(typeof storage[method], 'function', 'API de stockage manquante : ' + method);
}
assert.ok(storage.__test || storage.test || storage.__internals,
  'Exposer des helpers purs testables (validation, détection MIME, référence et hash) sans accès réseau.');
console.log('Contrat unitaire de l’adaptateur présent.');
