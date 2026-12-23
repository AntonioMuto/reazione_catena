'use strict';
// Gioca partite intere da solo e controlla che nessuno riceva parole segrete.
const assert = require('node:assert');
const { nuovoServer, telefono, tv, finche } = require('./simula');

// Gioca da solo: sa le risposte leggendo il motore, ma agisce solo tramite i messaggi.
function robot(s, d, scelte) {
  let ultimo = '';
  return () => {
    const v = d.stato;
    if (!v || v.pausa) return;
    const chiave = [v.scena, v.manche, v.modo, v.n, v.pronto, v.intesa && v.intesa.fase, v.intesa && v.intesa.squadra].join('|');
    if (chiave === ultimo) return;
    ultimo = chiave;
    if (v.modo === 'regole') return void d.invia({ t: 'pronto' });
    if (v.modo === 'prenota' && scelte.prenota()) return void d.invia({ t: 'prenota', n: v.n });
    if (v.modo === 'scrivi') return void d.invia({ t: 'risposta', n: v.n, testo: scelte.giusta() ? s.gioco._soluzioneDiProva : 'risposta sbagliata' });
    if (v.modo === 'intesa') scelte.intesa(d, v);
  };
}

// Tutti i testi contenuti in un messaggio, senza i nomi dei campi.
function soloValori(x) {
  if (typeof x === 'string') return x.toUpperCase().split(/[^\p{L}]+/u);
  return x && typeof x === 'object' ? Object.values(x).flatMap(soloValori) : [];
}

function spiaSoluzioni(s) {
  const vera = s.gioco._tentativo;
  s.gioco._tentativo = function (sq, valide, ...r) { this._soluzioneDiProva = valide[0].toLowerCase(); return vera.call(this, sq, valide, ...r); };
}

async function gioca(opzioni) {
  const s = await nuovoServer({ velocita: opzioni.velocita || 40 });
  const problemi = [];
  let controllate = 0;
  try {
    spiaSoluzioni(s);
    const telefoni = [];
    for (const sq of opzioni.telefoni) telefoni.push(await telefono(s, sq));
    const t = await tv(s);
    const parole = new Set();
    const spia = (nome, d) => {
      d.alMessaggio = (m) => {
        const I = s.gioco.intesa;
        if (I && I.parola) parole.add(I.parola);
        const lecito = m.t === 'stato' && m.modo === 'intesa' && (m.intesa.suggerisce || m.intesa.giudica);
        if (s.gioco.manche !== 6 || lecito) return;
        controllate++;
        const valori = soloValori(m);
        for (const p of parole) if (valori.includes(p)) problemi.push(`${nome} ha ricevuto ${p}`);
      };
    };
    spia('TV', t);
    telefoni.forEach((d, i) => spia('telefono ' + i, d));
    const robots = telefoni.map((d, i) => robot(s, d, opzioni.scelte(i)));
    const manche = new Set();
    const giro = setInterval(() => robots.forEach((r) => r()), 2);
    telefoni[0].invia({ t: 'avvia' });
    try {
      await finche(() => { if (t.stato.scena === 'gioco') manche.add(t.stato.manche); return t.stato.scena === 'finale'; }, 'finale', 55000);
    } finally { clearInterval(giro); }
    [t, ...telefoni].forEach((x) => x.presa.chiudi());
    assert.deepEqual(problemi, []);
    assert.deepEqual([...manche], [1, 2, 3, 4, 5, 6]);
    return { stato: t.stato, controllate, parole: parole.size, fx: t.fx.map((x) => x.nome) };
  } finally { s.ferma(); }
}

const caso = (p) => () => Math.random() < p;

module.exports = { gioca, caso };
