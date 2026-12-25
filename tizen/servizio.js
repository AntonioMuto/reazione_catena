'use strict';
// Servizio in background dell'app Samsung: lo stesso server.js del computer, eseguito dal
// Node.js della TV. crea-wgt.js unisce tutto in un file solo, pagine comprese.
const fs = require('fs');
const { avvia, indirizzi } = require('../server');
const risorse = require('risorse'); // nome -> contenuto in base64

const MINUTI_SENZA_TV = 10;
let partita = null;
let dallaTv = []; // indirizzo chiesto al sistema, se Node non può leggerlo

function chiediIndirizzo() {
  ['WIFI_NETWORK', 'ETHERNET_NETWORK'].forEach((rete) => {
    try {
      tizen.systeminfo.getPropertyValue(rete, (x) => {
        if (/^\d+(\.\d+){3}$/.test(x.ipAddress) && x.ipAddress !== '0.0.0.0' && !dallaTv.includes(x.ipAddress)) dallaTv.push(x.ipAddress);
      }, () => {});
    } catch (e) { /* rete assente */ }
  });
}

// La prima cartella in cui si può scrivere: serve solo a ricordare le parole già uscite.
function cartellaDati() {
  for (const d of ['/home/owner/share', '/opt/usr/home/owner/share', '/tmp']) {
    try {
      const prova = d + '/intesa-prova';
      fs.writeFileSync(prova, '');
      fs.unlinkSync(prova);
      return d + '/intesa';
    } catch (e) { /* la prossima */ }
  }
  return '/tmp/intesa';
}

function accendi() {
  if (partita) return;
  chiediIndirizzo();
  partita = avvia({
    tabelloneInterno: true,
    dati: cartellaDati(),
    leggi(nome) {
      if (!Object.prototype.hasOwnProperty.call(risorse, nome)) throw new Error('manca ' + nome);
      return Buffer.from(risorse[nome], 'base64');
    },
    indirizzi() {
      const ip = indirizzi();
      return ip[0] === 'localhost' && dallaTv.length ? dallaTv : ip;
    },
  });
  partita.then((s) => {
    console.log('Intesa: servizio pronto sulla porta ' + s.porta);
    let senzaTv = 0;
    setInterval(() => {
      senzaTv = s.sala.codaTv.size ? 0 : senzaTv + 1;
      if (senzaTv < MINUTI_SENZA_TV) return;
      s.ferma();
      tizen.application.getCurrentApplication().exit();
    }, 60000);
  }).catch((e) => { console.error('Intesa: il servizio non parte, ' + e.stack); partita = null; });
}

module.exports.onStart = accendi;
module.exports.onRequest = accendi;
module.exports.onStop = () => {};
module.exports.onExit = () => {};
