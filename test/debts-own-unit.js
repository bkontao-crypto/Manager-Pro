'use strict';
const assert = require('assert');
const { myShare } = require('../src/debts_own');
const items = [{ amount: 500, mine: false }, { amount: 300, mine: true }, { amount: 200, mine: true }];
assert.strictEqual(myShare(1000, items), 500);   // rien de payé
assert.strictEqual(myShare(700, items), 200);    // les plus anciennes sont réglées d'abord
assert.strictEqual(myShare(500, items), 0);
assert.strictEqual(myShare(0, items), 0);
console.log('debts-own : OK');
