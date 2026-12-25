'use strict';
// Gioca partite intere da solo e controlla che nessuno riceva la parola segreta.
const assert = require('node:assert');
const { nuovoServer, telefono, tv, finche } = require('./simula');

// Tutti i testi contenuti in un messaggio, senza i nomi dei campi.
function valori(x) {
  if (typeof x === 'string') return x.toUpperCase().split(/[^\p{L}]+/u);
  return x && typeof x === 'object' ? Object.values(x).flatMap(valori) : [];
}

// quante(squadra, spareggio): parole da indovinare in quel turno.
async function gioca({ telefoni, squadre, quante, velocita }) {
  const s = await nuovoServer({ velocita: velocita || 40 });
  const segrete = new Set();
  const spiate = [];
  const turni = [];
  let controllati = 0;
  let massimoSuggeritori = 0;
  try {
    const d = [];
    for (const t of telefoni) d.push(await telefono(s, t));
    for (let k = 2; squadre && k < squadre; k++) d[0].invia({ t: 'nuova' });
    if (squadre) await finche(() => d[0].stato.squadre.length === squadre, 'squadre aggiunte');
    const t = await tv(s);
    [t, ...d].forEach((x, i) => {
      x.alMessaggio = (m) => {
        const I = s.gioco.intesa;
        if (I && I.parola) segrete.add(I.parola);
        if (m.intesa && (m.intesa.suggerisce || m.intesa.giudica || m.intesa.mia === false)) { massimoSuggeritori++; return; }
        controllati++;
        const v = valori(m);
        segrete.forEach((p) => { if (v.includes(p)) spiate.push(`${i ? 'telefono ' + (i - 1) : 'TV'}: ${p}`); });
      };
    });
    const visti = new Map();
    let fatte = 0;
    const giro = setInterval(() => d.forEach((x) => {
      const v = x.stato;
      const I = v.intesa;
      const k = [v.modo, v.n, I && I.fase].join('|');
      if (visti.get(x) === k) return;
      visti.set(x, k);
      if (v.modo === 'regole') x.invia({ t: 'pronto' });
      if (v.modo !== 'intesa' || !I) return;
      if (I.fase === 'preparazione' && I.mia) { x.invia({ t: 'pronto' }); }
      if (I.fase === 'corre' && I.stopQui) {
        if (!turni.length || turni[turni.length - 1].k !== I.squadra + '.' + s.gioco.spareggi) { turni.push({ k: I.squadra + '.' + s.gioco.spareggi, squadra: I.squadra, spareggio: I.spareggio }); fatte = 0; }
        if (fatte < quante(I.squadra, I.spareggio)) { fatte++; setTimeout(() => x.invia({ t: 'stop', n: v.n }), 5); }
      }
      if (I.fase === 'ultima' && I.stopQui) x.invia({ t: 'lascia', n: v.n });
      if (I.fase === 'fermo' && I.mia) x.invia({ t: 'play', n: v.n });
      if (I.fase === 'stop' && I.giudica) x.invia({ t: 'giudizio', n: v.n, valore: 'giusta' });
    }), 2);
    d[0].invia({ t: 'avvia' });
    try { await finche(() => t.stato.scena === 'finale', 'finale', 50000); } finally { clearInterval(giro); }
    const fx = t.fx.map((x) => x.nome);
    [t, ...d].forEach((x) => x.presa.chiudi());
    assert.deepEqual(spiate, []);
    assert.ok(segrete.size && controllati > 20 && massimoSuggeritori, 'il controllo sulla segretezza ha davvero controllato qualcosa');
    assert.equal(fx[fx.length - 1], 'finale');
    return { finale: t.stato.finale, squadre: t.stato.squadre, turni };
  } finally { s.ferma(); }
}

module.exports = { gioca };
