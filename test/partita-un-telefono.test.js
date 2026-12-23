'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { gioca, caso } = require('../strumenti/robot');

test('partita completa con un solo telefono per tutti', async () => {
  const r = await gioca({
    telefoni: ['entrambe'],
    scelte: () => ({
      prenota: caso(0.9), giusta: caso(0.6),
      intesa(d, v) {
        const I = v.intesa;
        if (I.fase === 'preparazione') d.invia({ t: 'pronto' });
        if (I.fase === 'corre' && I.stopQui) setTimeout(() => d.invia({ t: I.passi === 3 ? 'passo' : 'stop', n: v.n }), 40);
        if (I.fase === 'stop' && I.giudica) d.invia({ t: 'giudizio', n: v.n, valore: 'giusta' });
      },
    }),
  });
  assert.ok(r.stato.finale.conta[0] > 0 && r.stato.finale.conta[1] > 0);
});
