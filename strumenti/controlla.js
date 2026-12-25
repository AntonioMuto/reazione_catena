'use strict';
// Controlla config.json e parole.json. Uso: npm run controlla
const { carica, daCartella } = require('../server');
try {
  const { parole, avvisi } = carica(daCartella(require('path').join(__dirname, '..')));
  avvisi.forEach((a) => console.log('  ✗ ' + a));
  console.log(`  ${parole.length} parole. ${avvisi.length ? avvisi.length + ' problemi da correggere.' : 'Tutto a posto.'}`);
  process.exitCode = avvisi.length ? 1 : 0;
} catch (e) { console.log('  ✗ ' + e.message); process.exitCode = 1; }
