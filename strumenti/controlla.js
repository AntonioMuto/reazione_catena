'use strict';
// Controlla config, contenuti e canzoni. Uso: npm run controlla
const path = require('path');
const { carica } = require('../lib/config');
const { Contenuti } = require('../lib/contenuti');
const { Musica } = require('../lib/musica');

const radice = path.join(__dirname, '..');
let errori = 0;
const segnala = (x) => { errori++; console.log('  ✗ ' + x); };
const { config, avvisi } = carica(path.join(radice, 'config.json'));
avvisi.forEach(segnala);
try {
  const c = new Contenuti(path.join(radice, 'contenuti'), null);
  c.problemi.forEach(segnala);
  const serve = { 1: config.manche1.parole, 2: 1, 3: config.manche3.misteri, 4: config.manche4.catene, 5: config.manche5.giochi, 6: 40 };
  for (const t of Object.keys(serve)) {
    const n = c.archivio[t].length;
    console.log(`  Manche ${t}: ${n} voci, ${Math.floor(n / serve[t])} partite senza ripetizioni`);
  }
} catch (e) { segnala(e.message); }
const m = new Musica([{ percorso: path.join(radice, 'assets', 'musica') }], config.manche2);
m.canzoni.forEach((x) => console.log(`  ♪ ${x.titolo} (${x.artista}), ${x.modalita}${x.avvisi.length ? ': ' + x.avvisi.join('; ') : ''}`));
m.problemi.forEach((p) => segnala(`Canzone "${p.nome}": ${p.errori.join('; ')}`));
if (!m.canzoni.length) console.log('  Nessuna canzone: la manche 2 usa le sole catene di parole.');
console.log(errori ? `\n${errori} problemi da correggere.` : '\nTutto a posto.');
process.exitCode = errori ? 1 : 0;
