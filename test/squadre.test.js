'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { nuovoServer, telefono, tv, finche, dormi } = require('../strumenti/simula');
const { completaConfig, leggiParole } = require('../motore/gioco');

test('si aggiungono squadre fino a 8, con nomi e colori diversi', async () => {
  const s = await nuovoServer();
  try {
    const d = await telefono(s, 'tutte');
    for (let k = 0; k < 9; k++) d.invia({ t: 'nuova' });
    await finche(() => d.stato.squadre.length === 8 && !d.stato.altre, 'otto squadre');
    assert.equal(new Set(d.stato.squadre.map((q) => q.nome)).size, 8);
    assert.equal(new Set(d.stato.squadre.map((q) => q.colore)).size, 8);
    const [a, b] = d.stato.squadre;
    d.invia({ t: 'colore', id: a.id, colore: b.colore }); // occupato: ignorato
    d.invia({ t: 'nome', id: a.id, nome: '  <b>Zia  Pina</b>!  ' });
    d.invia({ t: 'togli', id: b.id });
    await finche(() => d.stato.squadre.length === 7, 'squadra tolta');
    assert.equal(d.stato.squadre[0].colore, a.colore);
    assert.equal(d.stato.squadre[0].nome, 'bZia Pinab!');
    d.presa.chiudi();
  } finally { s.ferma(); }
});

test('servono due squadre collegate; chi non ha un telefono non gioca', async () => {
  const s = await nuovoServer();
  try {
    const a = await telefono(s, 0);
    assert.equal(a.stato.puoAvviare, false);
    const b = await telefono(s, 1);
    const c = await telefono(s, 2);
    c.cade();
    await finche(() => a.stato.squadre[2] && !a.stato.squadre[2].telefoni, 'terza senza telefono');
    a.invia({ t: 'avvia' });
    await finche(() => a.stato.scena === 'regole', 'regole');
    assert.equal(a.stato.squadre.length, 2);
    // Chi lascia una squadra in più la fa sparire, ma solo prima della partita.
    a.invia({ t: 'squadra', squadra: a.stato.squadre[1].id });
    await dormi(20);
    assert.equal(a.stato.io.squadra, 0);
    [a, b].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});

test('giudica la squadra seguente, o quella dopo se manca; il conduttore ha la precedenza', async () => {
  const s = await nuovoServer({ velocita: 2, casuale: () => 0.999 }); // ordine 0, 1, 2
  try {
    const d = [await telefono(s, 0), await telefono(s, 1), await telefono(s, 2)];
    const t = await tv(s);
    d[0].invia({ t: 'avvia' });
    await finche(() => t.stato.scena === 'regole', 'regole');
    t.invia({ t: 'comando', cosa: 'avanti' });
    await finche(() => d[0].stato.intesa && d[0].stato.intesa.mia, 'turno della prima squadra');
    await finche(() => d[1].stato.intesa.giudica && !d[2].stato.intesa.giudica, 'giudica la seconda');
    d[1].cade();
    await finche(() => d[2].stato.intesa.giudica, 'giudica la terza');
    await dormi(2300);
    assert.equal(t.stato.pausa, null, 'manca solo una squadra che aspetta: non ci si ferma');
    const h = await telefono(s, 'conduttore');
    await finche(() => h.stato.intesa.giudica && !d[2].stato.intesa.giudica, 'giudica il conduttore');
    [d[0], d[2], t, h].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});

test('config e parole sbagliate vengono segnalate senza bloccare il gioco', () => {
  const avvisi = [];
  assert.equal(completaConfig({ secondi: 'x', massimoSquadre: 99 }, avvisi).secondi, 60);
  assert.equal(completaConfig({ massimoSquadre: 99 }, avvisi).massimoSquadre, 8);
  assert.deepEqual(leggiParole({ parole: ['mare', 'due parole', 'MARE'] }, avvisi), ['MARE']);
  assert.equal(avvisi.length, 3);
  assert.throws(() => leggiParole({ parole: [] }, avvisi));
});

test('le squadre che non giocano vedono la parola, chi gioca senza ruolo no', async () => {
  const s = await nuovoServer({ velocita: 4, casuale: () => 0.999 });
  try {
    const d = [await telefono(s, 0), await telefono(s, 0), await telefono(s, 1), await telefono(s, 2)];
    const t = await tv(s);
    d[0].invia({ t: 'avvia' });
    await finche(() => t.stato.scena === 'regole', 'regole');
    t.invia({ t: 'comando', cosa: 'avanti' });
    await finche(() => t.stato.intesa, 'turno');
    t.invia({ t: 'comando', cosa: 'avanti' });
    await finche(() => d[3].stato.intesa.parola, 'parola a chi non gioca');
    const nuovo = await telefono(s, 0);
    assert.ok(!d[3].stato.intesa.giudica && !d[3].stato.intesa.mia);
    assert.equal(d[3].stato.intesa.parola, s.gioco.intesa.parola);
    assert.ok(d[0].stato.intesa.indovina);
    assert.equal(d[0].stato.intesa.parola, null);
    assert.equal(nuovo.stato.intesa.parola, null);
    assert.ok(!('parola' in t.stato.intesa));
    [...d, nuovo, t].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});
