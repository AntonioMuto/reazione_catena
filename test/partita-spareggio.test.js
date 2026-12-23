'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { gioca } = require('../strumenti/robot');

test('pareggio in testa: allo spareggio vanno solo le squadre pari', async () => {
  const r = await gioca({ telefoni: [0, 1, 2], velocita: 60, quante: (sq, spareggio) => (spareggio ? (sq === 2 ? 1 : 0) : [3, 1, 3][sq]) });
  assert.deepEqual(r.finale.conta, [3, 1, 3]);
  assert.equal(r.finale.spareggi, 1);
  assert.deepEqual(r.turni.filter((t) => t.spareggio).map((t) => t.squadra).filter((x) => x === 1), []);
  assert.equal(r.finale.parziale[1], null);
  assert.deepEqual(r.finale.primi, [2]);
  assert.deepEqual(r.finale.classifica, [2, 0, 1]);
});
