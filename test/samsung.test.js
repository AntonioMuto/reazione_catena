'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

let ts = true;
try { require.resolve('typescript'); } catch (e) { ts = false; }

test('app Samsung: il servizio in un file solo si carica, e il tabellone interno si collega', { skip: !ts && 'serve "npm install"' }, async () => {
  const build = fs.mkdtempSync(path.join(os.tmpdir(), 'intesa-'));
  require('../strumenti/crea-wgt').prepara(build);
  const servizio = require(path.join(build, 'servizio.js'));
  assert.equal(typeof servizio.onStart, 'function');
  const pagina = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  [...pagina.matchAll(/(?:src|href)="([\w.-]+)"/g)].forEach((m) => assert.ok(fs.existsSync(path.join(build, m[1])), m[1]));
  assert.ok(!/=>|\basync\b/.test(servizio.onStart.toString()), 'tradotto per il Node.js delle TV vecchie');
  fs.rmSync(build, { recursive: true, force: true });
});

test('solo il tabellone interno può collegarsi senza un indirizzo', async () => {
  const http = require('http');
  const { nuovoServer } = require('../strumenti/simula');
  const prova = (porta, origine) => new Promise((ok) => {
    const r = http.request({ host: '127.0.0.1', port: porta, path: '/ws', headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': 'x', Origin: origine } });
    r.on('upgrade', (_r, s) => { s.destroy(); ok(true); });
    r.on('error', () => ok(false));
    r.end();
  });
  const pc = await nuovoServer();
  const tv = await nuovoServer({ tabelloneInterno: true });
  try {
    assert.equal(await prova(pc.porta, 'file://'), false);
    assert.equal(await prova(tv.porta, 'file://'), true);
    assert.equal(await prova(tv.porta, 'http://altrove.it'), false);
  } finally { pc.ferma(); tv.ferma(); }
});
