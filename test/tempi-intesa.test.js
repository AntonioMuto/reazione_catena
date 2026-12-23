'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { nuovoServer } = require('../strumenti/simula');

test('tempi dell\'Intesa: 60 secondi, più 1 ogni 20.000 € fino a 15, più il premio della manche 5', async () => {
  const s = await nuovoServer();
  try {
    const g = s.gioco;
    const tot = (sq) => { const x = g.secondiIntesa(sq); return x.base + x.guadagno + x.bonus; };
    g.squadre[0].euro = 0; assert.equal(tot(0), 60);
    g.squadre[0].euro = 19000; assert.equal(tot(0), 60);
    g.squadre[0].euro = 45000; assert.equal(tot(0), 62);
    g.squadre[0].euro = 900000; assert.equal(tot(0), 75);
    g.squadraExtra = 0; assert.equal(tot(0), 80);
  } finally { s.ferma(); }
});
