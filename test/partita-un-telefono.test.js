'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { gioca } = require('../strumenti/robot');

test('un solo telefono per quattro squadre', async () => {
  const r = await gioca({ telefoni: ['tutte'], squadre: 4, velocita: 60, quante: (sq) => sq + 1 });
  assert.deepEqual(r.finale.conta, [1, 2, 3, 4]);
  assert.deepEqual(r.finale.primi, [3]);
});
