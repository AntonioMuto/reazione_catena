'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { nuovoServer, telefono, tv, finche, mp3 } = require('../strumenti/simula');

const catena = ['SOLE', 'LUNA', 'MIELE', 'APE', 'REGINA', 'SCACCHI', 'TORRE'];
const info = (x) => Buffer.from(JSON.stringify(Object.assign({ titolo: 'Brano di prova', artista: 'Nessuno', risposteAccettate: ['Prova'], modalita: 'sovrapposti', catena }, x)));

async function carica(s, file, codice) {
  const base = `http://127.0.0.1:${s.porta}/api/musica/`;
  const h = { 'X-Codice': codice || s.codice };
  const r = await fetch(base + 'inizia', { method: 'POST', headers: h });
  if (!r.ok) return { stato: r.status };
  const { id } = await r.json();
  for (const f of Object.keys(file)) await fetch(`${base}file?id=${id}&nome=${f}`, { method: 'POST', headers: h, body: file[f] });
  const fine = await fetch(`${base}fine?id=${id}`, { method: 'POST', headers: h });
  return Object.assign({ stato: fine.status }, await fine.json());
}
const sette = (d) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`0${n}.mp3`, mp3(typeof d === 'function' ? d(n) : d)]));

test('caricamento dal browser: codice, file mancanti, durate diverse', async () => {
  const s = await nuovoServer();
  try {
    assert.equal((await carica(s, {}, s.codice === '000000' ? '000001' : '000000')).stato, 401);
    const senza = sette(5);
    delete senza['04.mp3'];
    let r = await carica(s, Object.assign(senza, { 'info.json': info() }));
    assert.equal(r.stato, 422);
    assert.match(r.errori.join(), /manca 04\.mp3/);
    r = await carica(s, Object.assign(sette((n) => (n === 3 ? 6 : 5)), { 'info.json': info() }));
    assert.match(r.errori.join(), /durare uguale/);
    r = await carica(s, Object.assign(sette((n) => 4 + n), { 'info.json': info({ modalita: 'sequenza' }) }));
    assert.equal(r.stato, 200, 'in sequenza le durate possono essere diverse');
    assert.equal(s.musica.canzoni.length, 1);
    const c = s.musica.canzoni[0];
    const b = await fetch(`http://127.0.0.1:${s.porta}/brani/${c.id}/3.mp3`);
    assert.equal(b.headers.get('content-type'), 'audio/mpeg');
    assert.ok(!fs.readdirSync(path.dirname(c.dir)).some((x) => x.startsWith('_')), 'nessuna cartella provvisoria rimasta');
    for (let i = 0; i < 5; i++) await carica(s, {}, 'sbagliato');
    assert.equal((await carica(s, {})).stato, 429, 'dopo 5 codici sbagliati si aspetta');
  } finally { s.ferma(); }
});

test('una canzone in gioco: ogni parola accende un pezzo e il titolo vale 20.000 €', async () => {
  const s = await nuovoServer();
  try {
    await carica(s, Object.assign(sette(5), { 'info.json': info() }));
    const [a, b, t] = [await telefono(s, 0), await telefono(s, 1), await tv(s)];
    t.alMessaggio = (m, testo) => { if (m.t === 'stato' && !(m.tavolo && m.tavolo.titolo)) assert.ok(!testo.includes('Brano di prova'), 'titolo rivelato in anticipo'); };
    a.invia({ t: 'avvia' });
    await finche(() => t.stato.manche === 1, 'manche 1');
    t.invia({ t: 'comando', cosa: 'salta' });
    await finche(() => t.stato.manche === 2, 'manche 2');
    t.invia({ t: 'comando', cosa: 'avanti' });
    for (let i = 1; i <= 5; i++) {
      await finche(() => a.stato.modo === 'prenota' && t.stato.tavolo.parole && t.stato.tavolo.parole[i].stato === 'corrente', 'parola ' + (i + 1));
      a.invia({ t: 'prenota', n: a.stato.n });
      await finche(() => a.stato.modo === 'scrivi', 'scrivi');
      a.invia({ t: 'risposta', n: a.stato.n, testo: catena[i] });
      await finche(() => t.stato.tavolo.musica.accese.length === i + 2, 'pezzo acceso');
    }
    await finche(() => t.stato.tavolo.tipo === 'titolo' && b.stato.modo === 'prenota', 'titolo');
    b.invia({ t: 'prenota', n: b.stato.n });
    await finche(() => b.stato.modo === 'scrivi', 'scrivi titolo');
    b.invia({ t: 'risposta', n: b.stato.n, testo: 'prova' });
    await finche(() => t.stato.tavolo.titolo === 'Brano di prova', 'titolo svelato');
    assert.deepEqual(t.stato.squadre.map((x) => x.euro), [25000, 20000]);
    [a, b, t].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});
