'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { accetta, normalizza } = require('../lib/testo');
const { Contenuti } = require('../lib/contenuti');
const { analizza } = require('../lib/mp3');
const { mp3 } = require('../strumenti/simula');

const cartella = path.join(__dirname, '..', 'contenuti');

test('le risposte ignorano maiuscole, accenti, apostrofi, articoli e spazi doppi', () => {
  assert.equal(normalizza("  L'Ombrello  "), 'ombrello');
  assert.equal(normalizza('LA   Città'), 'citta');
  assert.ok(accetta('sala  d’attesa', ["SALA D'ATTESA"], 6));
  assert.ok(accetta('caffe', ['CAFFÈ'], 6));
  assert.ok(accetta('parco giochi', ['PARCOGIOCHI'], 6));
  assert.ok(accetta('il', ['IL'], 6), 'una risposta fatta solo di un articolo resta valida');
  assert.ok(!accetta('  ', ['CAFFÈ'], 6));
});

test('gli accenti si ignorano senza usare le tabelle Unicode, assenti in Node per Android', () => {
  assert.equal(normalizza('È PERCHÉ città ñ Žižek'), 'e perche citta n zizek');
  assert.equal(normalizza('caffe\u0300'), 'caffe', 'accento scritto come carattere separato');
  for (const f of ['server.js', ...fs.readdirSync(path.join(__dirname, '..', 'lib')).map((x) => 'lib/' + x)]) {
    const codice = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!/\\p\{|\.normalize\(|Intl\.|toLocale|localeCompare/.test(codice), f + ' usa funzioni che su Android mancano');
  }
});

test('un errore di battitura è ammesso solo nelle parole lunghe', () => {
  for (const s of ['ombrelo', 'ombrelllo', 'ombrallo', 'ombrlelo']) assert.ok(accetta(s, ['OMBRELLO'], 6), s);
  assert.ok(!accetta('ombrel', ['OMBRELLO'], 6));
  assert.ok(!accetta('gatti', ['GATTO'], 6));
  assert.ok(!accetta('capello', ['CAPPELLO'], 6, new Set(['capello'])), "un'altra parola vera non è un errore di battitura");
});

test('i contenuti sono validi e bastano per 5 partite senza ripetizioni', () => {
  const c = new Contenuti(cartella, null);
  assert.deepEqual(c.problemi, []);
  const serve = { 1: 5, 3: 4, 4: 2, 5: 3 };
  for (const t of Object.keys(serve)) {
    const visti = new Set();
    for (let p = 0; p < 5; p++) for (const x of c.prendi(t, serve[t])) {
      const k = JSON.stringify(x);
      assert.ok(!visti.has(k), 'ripetizione: ' + k);
      visti.add(k);
    }
  }
  assert.equal(new Set([1, 2, 3, 4, 5].map(() => c.prendiFilo([]).id)).size, 5);
  assert.ok(c.archivio[6].length >= 200);
});

test('finiti i contenuti si ricomincia, e le canzoni passano per prime', () => {
  const c = new Contenuti(cartella, null);
  const n = c.archivio[6].length;
  assert.equal(new Set(c.prendi(6, n)).size, n);
  assert.equal(new Set(c.prendi(6, 10)).size, 10);
  const canzoni = [{ id: 'x', tracce: 7 }, { id: 'y', tracce: 7 }];
  assert.deepEqual([c.prendiFilo(canzoni).id, c.prendiFilo(canzoni).id].sort(), ['x', 'y']);
  assert.ok(c.prendiFilo(canzoni).catena, 'dopo le canzoni arrivano le catene');
});

test('la durata degli MP3 è misurata e gli estratti si fermano a 45 secondi', () => {
  assert.ok(Math.abs(analizza(mp3(10)).durata - 10) < 0.03);
  const r = analizza(mp3(60), 45);
  assert.ok(Math.abs(r.durata - 60) < 0.03);
  const e = analizza(r.estratto).durata;
  assert.ok(e <= 45 && e > 44.9);
  assert.equal(analizza(Buffer.from('non sono un mp3, davvero')).durata, 0);
});
