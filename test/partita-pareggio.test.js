'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { gioca } = require('../strumenti/robot');

test('pareggio: parte lo spareggio e decide', async () => {
  const r = await gioca({
    telefoni: [0, 1],
    velocita: 90,
    scelte: (i) => ({
      prenota: () => false, giusta: () => false,
      intesa(d, v) {
        const I = v.intesa;
        if (I.fase === 'preparazione' && I.squadra === i) d.invia({ t: 'pronto' });
        // Nel turno normale nessuno indovina; allo spareggio solo la squadra 1.
        if (I.fase === 'corre' && I.stopQui && I.spareggio) d.invia({ t: 'stop', n: v.n });
        if (I.fase === 'stop' && I.giudica) d.invia({ t: 'giudizio', n: v.n, valore: I.squadra === 1 ? 'giusta' : 'infrazione' });
      },
    }),
  });
  assert.equal(r.stato.finale.spareggi, 1);
  assert.equal(r.stato.finale.vincitrice, 1);
});
