'use strict';
// Telefoni e TV finti per i test: parlano col server vero, via WebSocket.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { avvia } = require('../server');
const { collega } = require('../lib/ws');

const cartellaTemporanea = () => fs.mkdtempSync(path.join(os.tmpdir(), 'reazione-'));
const dormi = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function finche(cond, cosa, ms) {
  const fine = Date.now() + (ms || 8000);
  for (;;) {
    const r = cond();
    if (r) return r;
    if (Date.now() > fine) throw new Error('Tempo scaduto aspettando: ' + cosa);
    await dormi(3);
  }
}

const nuovoServer = (o) => avvia(Object.assign({ porta: 0, dati: cartellaTemporanea(), musicaAssets: cartellaTemporanea(), velocita: 40 }, o));

async function apri(porta, primo) {
  const presa = await collega(porta);
  const d = { presa, stato: null, ricevuti: [], fx: [], id: null, alMessaggio: null };
  presa.on('messaggio', (testo) => {
    const m = JSON.parse(testo);
    if (m.t === 'stato') d.stato = m;
    if (m.t === 'fx') d.fx.push(m);
    if (m.t === 'benvenuto') d.id = m.id;
    if (d.alMessaggio) d.alMessaggio(m, testo);
  });
  d.invia = (m) => presa.invia(m);
  d.cade = () => presa.socket.destroy(); // come quando il telefono perde il Wi-Fi
  d.invia(primo);
  await finche(() => d.stato, 'primo stato');
  return d;
}

const telefono = async (s, squadra, id) => {
  const d = await apri(s.porta, { t: 'entra', id });
  if (squadra !== undefined) {
    d.invia({ t: 'squadra', squadra });
    await finche(() => d.stato.io.squadra === squadra, 'scelta squadra');
  }
  return d;
};
const tv = (s) => apri(s.porta, { t: 'tv' });

// Fotogrammi MP3 di silenzio (MPEG1 Layer III, 128 kb/s, 44,1 kHz).
function mp3(secondi) {
  const f = Buffer.alloc(417);
  f.set([0xff, 0xfb, 0x90, 0x64]);
  return Buffer.concat(new Array(Math.round(secondi * 44100 / 1152)).fill(f));
}

module.exports = { nuovoServer, telefono, tv, finche, dormi, mp3, cartellaTemporanea };
