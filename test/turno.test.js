'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { nuovoServer, telefono, tv, finche, dormi } = require('../strumenti/simula');

async function inizia(o) {
  const s = await nuovoServer(Object.assign({ velocita: 4, casuale: () => 0.999 }, o));
  const ind = await telefono(s, 0);
  const [sug, giu, t] = [await telefono(s, 0), await telefono(s, 1), await tv(s)];
  sug.invia({ t: 'avvia' });
  await finche(() => t.stato.scena === 'regole', 'regole');
  t.invia({ t: 'comando', cosa: 'avanti' });
  await finche(() => ind.stato.intesa && ind.stato.intesa.indovina, 'turno');
  sug.invia({ t: 'pronto' });
  await finche(() => sug.stato.intesa.parola && giu.stato.intesa.parola, 'parola ai suggeritori e al giudice');
  return { s, ind, sug, giu, t };
}

test('chi indovina non vede la parola nemmeno ricollegandosi, e un telefono nuovo nemmeno', async () => {
  const { s, sug, giu, t, ind: primo } = await inizia({ velocita: 1 });
  let ind = primo;
  try {
    ind.cade();
    ind = await telefono(s, undefined, ind.id);
    assert.equal(ind.stato.intesa.parola, null);
    ind.invia({ t: 'ruolo', ruolo: 'suggeritore' });
    ind.invia({ t: 'squadra', squadra: s.gioco.squadre[1].id });
    ind.invia({ t: 'squadra', squadra: 'conduttore' });
    ind.invia({ t: 'squadra', squadra: 'tutte' });
    const nuovo = await telefono(s, 0);
    await dormi(50);
    assert.equal(ind.stato.intesa.parola, null);
    assert.ok(ind.stato.intesa.indovina);
    assert.equal(nuovo.stato.intesa.parola, null);
    assert.ok(nuovo.stato.intesa.scegli);
    [ind, sug, giu, t, nuovo].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});

test('STOP simultanei, passo, infrazione e totale mai sotto zero', async () => {
  const { s, ind, sug, giu, t } = await inizia();
  try {
    const n = ind.stato.n;
    ind.invia({ t: 'stop', n });
    ind.invia({ t: 'stop', n });
    t.invia({ t: 'comando', cosa: 'stop' });
    await finche(() => giu.stato.intesa.fase === 'stop', 'stop');
    sug.invia({ t: 'giudizio', n: giu.stato.n, valore: 'giusta' }); // non è il giudice
    await dormi(20);
    assert.equal(s.gioco.conta[0], 0);
    giu.invia({ t: 'giudizio', n: giu.stato.n, valore: 'sbagliata' });
    await finche(() => t.stato.intesa.fase === 'esito', 'esito');
    assert.equal(t.stato.intesa.conta[0], 0);
    await finche(() => sug.stato.intesa.fase === 'fermo', 'tempo fermo dopo la risposta');
    const resta = s.gioco.intesa.restante;
    await dormi(400); // più di un secondo di gioco
    assert.equal(sug.stato.intesa.fase, 'fermo');
    assert.equal(s.gioco.intesa.restante, resta);
    assert.equal(sug.stato.intesa.parola, null, 'la parola nuova esce solo dopo Play');
    sug.invia({ t: 'play', n: sug.stato.n - 1 }); // tocco vecchio
    await dormi(20);
    assert.equal(sug.stato.intesa.fase, 'fermo');
    sug.invia({ t: 'play', n: sug.stato.n });
    for (let k = 3; k > 0; k--) {
      await finche(() => sug.stato.intesa.fase === 'corre' && sug.stato.intesa.passi === k, 'passo ' + k);
      sug.invia({ t: 'passo', n: sug.stato.n });
    }
    await finche(() => sug.stato.intesa.passi === 0, 'passo finiti');
    const m = sug.stato.n;
    sug.invia({ t: 'passo', n: m });
    await dormi(30);
    assert.equal(s.gioco.n, m, 'il quarto passo non vale');
    giu.invia({ t: 'giudizio', n: m, valore: 'infrazione' });
    await finche(() => t.stato.intesa.esito === 'infrazione', 'infrazione');
    await finche(() => t.stato.intesa.fase === 'fermo', 'tempo fermo dopo infrazione');
    t.invia({ t: 'comando', cosa: 'avanti' }); // OK sul telecomando
    await finche(() => t.stato.intesa.fase === 'corre', 'ripartenza dalla TV');
    [ind, sug, giu, t].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});

test('se cade il telefono della squadra di turno il tempo si ferma e poi riprende', async () => {
  const { s, sug, giu, t, ind } = await inizia({ velocita: 8 });
  try {
    ind.cade();
    sug.cade();
    await finche(() => t.stato.pausa && t.stato.pausa.motivo === 'telefono', 'pausa');
    const fermo = s.gioco.orologio.ora();
    await dormi(100);
    assert.equal(s.gioco.orologio.ora(), fermo);
    const torna = await telefono(s, undefined, sug.id);
    await finche(() => !t.stato.pausa && torna.stato.intesa.parola, 'ripresa con la parola');
    [torna, giu, t].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});

test('a tempo scaduto chi indovina sceglie se rispondere, e il turno si può ricominciare', async () => {
  const { s, ind, sug, giu, t } = await inizia({ velocita: 20 });
  const via = async () => {
    await finche(() => sug.stato.intesa.fase === 'preparazione', 'preparazione');
    sug.invia({ t: 'pronto' });
    await finche(() => ind.stato.intesa.fase === 'ultima' && giu.stato.intesa.fase === 'ultima', 'tempo scaduto');
  };
  const turno = () => t.stato.intesa.squadra;
  try {
    await finche(() => ind.stato.intesa.fase === 'ultima' && giu.stato.intesa.fase === 'ultima', 'tempo scaduto');
    assert.equal(ind.stato.intesa.parola, null, 'chi indovina non vede la parola');
    assert.ok(ind.stato.intesa.stopQui && giu.stato.intesa.parola);
    ind.invia({ t: 'stop', n: ind.stato.n - 1 }); // STOP premuto un attimo tardi: non sceglie al posto suo
    giu.invia({ t: 'lascia', n: giu.stato.n }); // l'altra squadra non decide
    await dormi(30);
    assert.equal(s.gioco.intesa.fase, 'ultima');
    ind.invia({ t: 'stop', n: ind.stato.n });
    await finche(() => giu.stato.intesa.fase === 'stop', 'risposta');
    giu.invia({ t: 'giudizio', n: giu.stato.n, valore: 'giusta' });
    await finche(() => t.stato.intesa.fase === 'fine', 'fine senza Play');
    assert.equal(s.gioco.conta[0], 1);

    // Ricominciare, anche dalla pausa del menu, riporta punti, tempo e passo.
    t.invia({ t: 'comando', cosa: 'pausa' });
    await finche(() => t.stato.pausa, 'pausa');
    t.invia({ t: 'comando', cosa: 'ricomincia' });
    await finche(() => t.stato.intesa.fase === 'preparazione' && !t.stato.pausa, 'turno da capo');
    assert.equal(turno(), 0);
    assert.deepEqual([t.stato.intesa.conta[0], t.stato.intesa.passi, t.stato.intesa.restante], [0, 3, 60000]);

    await via();
    giu.invia({ t: 'giudizio', n: giu.stato.n, valore: 'giusta' }); // risposta a voce, senza premere
    await finche(() => t.stato.intesa.fase === 'fine', 'il giudice decide subito');
    assert.equal(s.gioco.conta[0], 1);
    t.invia({ t: 'comando', cosa: 'ricomincia' });
    await via();
    ind.invia({ t: 'lascia', n: ind.stato.n });
    await finche(() => turno() === 1, 'turno della seconda squadra');
    assert.equal(s.gioco.conta[0], 0, 'lasciare non costa niente');
    [ind, sug, giu, t].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});
