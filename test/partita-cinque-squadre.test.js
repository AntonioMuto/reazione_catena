'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { gioca } = require('../strumenti/robot');

test('cinque squadre, due telefoni ciascuna per le prime due: ognuna gioca una volta e la classifica è giusta', async () => {
  const r = await gioca({ telefoni: [0, 0, 1, 1, 2, 3, 4], velocita: 60, quante: (sq) => [2, 5, 1, 3, 0][sq] });
  assert.equal(r.squadre.length, 5);
  assert.deepEqual(r.finale.conta, [2, 5, 1, 3, 0]);
  assert.deepEqual(r.finale.classifica, [1, 3, 0, 2, 4]);
  assert.deepEqual(r.finale.primi, [1]);
  assert.deepEqual(r.turni.map((t) => t.squadra).sort(), [0, 1, 2, 3, 4]);
  assert.equal(r.finale.spareggi, 0);
});
