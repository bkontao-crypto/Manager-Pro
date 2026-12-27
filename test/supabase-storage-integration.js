'use strict';
// Test d'intégration opt-in. Ne jamais utiliser une base ou un bucket de production.
const assert = require('assert');
const enabled = process.env.SUPABASE_STORAGE_TESTS === '1';
if (!enabled) { console.log('supabase-storage-integration : ignoré (SUPABASE_STORAGE_TESTS != 1)'); process.exit(0); }
const url = process.env.SUPABASE_URL || '';
const bucket = process.env.SUPABASE_STORAGE_TEST_BUCKET || '';
const databaseUrl = process.env.DATABASE_URL || '';
assert.ok(url && /^https:\/\//.test(url), 'SUPABASE_URL de test obligatoire');
assert.ok(bucket && /test|ci|sandbox/i.test(bucket), 'Le bucket doit explicitement être un bucket test/ci/sandbox');
assert.ok(databaseUrl && /test|ci|sandbox/i.test(databaseUrl), 'DATABASE_URL doit désigner une base test/ci/sandbox');
assert.ok(!/iujkjwksziaemfqbaqaz|manager-pro-669w/i.test(url + databaseUrl), 'Cible de production interdite');
throw new Error('TODO: ajouter les scénarios upload/read/remove/hash avec un client Supabase de test après validation du contrat.');
