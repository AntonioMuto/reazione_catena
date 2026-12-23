'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { gioca, caso } = require('../strumenti/robot');

test('partita completa con due telefoni: soldi, Intesa segreta, vincitori', async () => {
  let giuste = 0;
  const r = await gioca({
    telefoni: [0, 1],
    scelte: (i) => ({
      prenota: caso(0.7), giusta: caso(i ? 0.5 : 0.8),
      intesa(d, v) {
        const I = v.intesa;
        if (I.fase === 'preparazione' && I.squadra === i) d.invia({ t: 'pronto' });
        if (I.fase === 'corre' && I.stopQui) setTimeout(() => d.invia({ t: 'stop', n: v.n }), 40);
        // La squadra 0 indovina sempre, la 1 mai.
        if (I.fase === 'stop' && I.giudica) { d.invia({ t: 'giudizio', n: v.n, valore: I.squadra === 0 ? 'giusta' : 'sbagliata' }); giuste += I.squadra === 0 ? 1 : 0; }
      },
    }),
  });
  assert.equal(r.stato.finale.vincitrice, 0);
  assert.equal(r.stato.finale.conta[1], 0, 'il totale non scende sotto zero');
  assert.ok(r.stato.finale.conta[0] >= giuste - 1 && giuste > 3);
  assert.ok(r.parole > 5 && r.controllate > 50, `parole ${r.parole}, messaggi controllati ${r.controllate}`);
  assert.ok(r.stato.squadre.every((q) => q.euro % 5000 === 0) && r.stato.squadre[0].euro > 0);
  assert.equal(r.fx[r.fx.length - 1], 'finale', 'dopo la manche 6 subito i vincitori');
});
