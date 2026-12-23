'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { nuovoServer, telefono, tv, finche, dormi } = require('../strumenti/simula');

const avanti = async (t, manche) => {
  while (t.stato.manche < manche) {
    const m = t.stato.manche;
    t.invia({ t: 'comando', cosa: 'salta' });
    await finche(() => t.stato.manche > m, 'manche successiva');
  }
};

test('un telefono che cade ferma il gioco e al ritorno ritrova squadra, soldi e domanda', async () => {
  const s = await nuovoServer({ velocita: 10 });
  try {
    let a = await telefono(s, 0);
    const b = await telefono(s, 1);
    const t = await tv(s);
    a.invia({ t: 'avvia' });
    await finche(() => t.stato.scena === 'regole', 'regole');
    t.invia({ t: 'comando', cosa: 'avanti' });
    await finche(() => a.stato.modo === 'prenota', 'prenota');
    s.gioco.squadre[0].euro = 30000;
    a.invia({ t: 'prenota', n: a.stato.n });
    await finche(() => a.stato.modo === 'scrivi', 'scrivi');
    const { id } = a;
    const n = a.stato.n;
    a.cade();
    await finche(() => t.stato.pausa && t.stato.pausa.motivo === 'telefono', 'pausa automatica');
    const fermo = s.gioco.orologio.ora();
    await dormi(100);
    assert.equal(s.gioco.orologio.ora(), fermo, 'il tempo è fermo');
    a = await telefono(s, undefined, id);
    await finche(() => !t.stato.pausa, 'ripresa automatica');
    assert.equal(a.id, id);
    await finche(() => a.stato.modo === 'scrivi' && !a.stato.pausa, 'stessa domanda');
    assert.equal(a.stato.n, n);
    assert.equal(a.stato.squadre[0].euro, 30000);
    [a, b, t].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});

test("nell'Intesa chi indovina non vede la parola nemmeno ricollegandosi, e un telefono nuovo nemmeno", async () => {
  const s = await nuovoServer({ velocita: 2 });
  try {
    let ind = await telefono(s, 0);
    const [sug, giu, t] = [await telefono(s, 0), await telefono(s, 1), await tv(s)];
    s.gioco.casuale = () => 0.1; // a pari euro comincia la squadra 0
    sug.invia({ t: 'avvia' });
    await finche(() => t.stato.scena === 'regole', 'regole');
    await avanti(t, 6);
    t.invia({ t: 'comando', cosa: 'avanti' });
    await finche(() => ind.stato.modo === 'intesa', 'intesa');
    assert.ok(ind.stato.intesa.indovina);
    sug.invia({ t: 'pronto' });
    await finche(() => sug.stato.intesa.parola && giu.stato.intesa.parola, 'parola ai suggeritori e al giudice');
    assert.ok(giu.stato.intesa.giudica);
    assert.equal(ind.stato.intesa.parola, null);
    ind.cade();
    ind = await telefono(s, undefined, ind.id);
    assert.equal(ind.stato.modo, 'intesa');
    assert.equal(ind.stato.intesa.parola, null);
    // Non può cambiare ruolo o squadra a turno iniziato.
    ind.invia({ t: 'ruolo', ruolo: 'suggeritore' });
    ind.invia({ t: 'squadra', squadra: 1 });
    ind.invia({ t: 'squadra', squadra: 'conduttore' });
    const nuovo = await telefono(s, 0);
    await dormi(50);
    assert.equal(ind.stato.intesa.parola, null);
    assert.ok(ind.stato.intesa.indovina);
    assert.equal(nuovo.stato.intesa.parola, null);
    assert.ok(nuovo.stato.intesa.scegli, 'il telefono nuovo deve dichiarare che suggerisce');
    [ind, sug, giu, t, nuovo].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});
