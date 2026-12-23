'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { nuovoServer, telefono, finche, dormi } = require('../strumenti/simula');

test('prenotazioni simultanee: passa una sola squadra, la prima arrivata', async () => {
  const s = await nuovoServer({ velocita: 8 });
  try {
    const [a, b] = [await telefono(s, 0), await telefono(s, 1)];
    const arrivi = [];
    const vera = s.gioco._evento.bind(s.gioco);
    s.gioco._evento = (e) => { if (e.tipo === 'prenota') arrivi.push(e); vera(e); };
    a.invia({ t: 'avvia' });
    await finche(() => a.stato.modo === 'regole', 'regole');
    a.invia({ t: 'pronto' });
    b.invia({ t: 'pronto' });
    const vinte = [0, 0];
    for (let k = 0; k < 24; k++) {
      await finche(() => a.stato.modo === 'prenota' && b.stato.modo === 'prenota' && a.stato.n === b.stato.n && s.gioco.turno.fase === 'aperta' && s.gioco.n === a.stato.n && a.stato.timer.durata, 'prenota', 20000);
      const n = a.stato.n;
      arrivi.length = 0;
      const [x, y] = k % 2 ? [a, b] : [b, a];
      x.invia({ t: 'prenota', n });
      y.invia({ t: 'prenota', n });
      await finche(() => arrivi.length === 2, 'due segnali');
      if (s.gioco.n === n + 1) {
        const sq = arrivi[0].squadra;
        const [chi, altra] = sq ? [b, a] : [a, b];
        await finche(() => chi.stato.modo === 'scrivi' && altra.stato.modo === 'attendi', 'una scrive, una attende');
        assert.equal(s.gioco.turno.squadra, sq, 'vince il primo segnale arrivato');
        vinte[sq]++;
        // La squadra bloccata prova comunque a rispondere: non deve contare nulla.
        altra.invia({ t: 'risposta', n: altra.stato.n, testo: 'intruso' });
        await dormi(10);
        assert.equal(s.gioco.turno.fase, 'risposta');
        chi.invia({ t: 'risposta', n: chi.stato.n, testo: 'zzz' });
        await finche(() => altra.stato.modo === 'scrivi', "prova l'altra squadra");
        altra.invia({ t: 'lascia', n: altra.stato.n });
        await finche(() => s.gioco.turno.fase !== 'risposta', 'fine tentativi');
      }
      if (s.gioco.manche !== 1 || s.gioco.scena !== 'gioco') break;
    }
    assert.ok(vinte[0] + vinte[1] >= 15, 'giri validi: ' + vinte);
    assert.ok(vinte[0] && vinte[1], 'hanno vinto entrambe almeno una volta: ' + vinte);
    [a, b].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});

test('una pressione in ritardo, della domanda precedente, viene ignorata', async () => {
  const s = await nuovoServer({ velocita: 4 });
  try {
    const [a, b] = [await telefono(s, 0), await telefono(s, 1)];
    a.invia({ t: 'avvia' });
    await finche(() => a.stato.modo === 'regole', 'regole');
    a.invia({ t: 'pronto' });
    b.invia({ t: 'pronto' });
    await finche(() => a.stato.modo === 'prenota', 'prenota');
    a.invia({ t: 'prenota', n: a.stato.n - 1 });
    await dormi(30);
    assert.notEqual(s.gioco.turno.fase, 'risposta');
    [a, b].forEach((x) => x.presa.chiudi());
  } finally { s.ferma(); }
});
