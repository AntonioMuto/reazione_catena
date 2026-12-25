'use strict';
// Parte del tabellone che riguarda solo le TV Samsung: avvia il servizio che ospita la
// partita, gli dice dove collegarsi, gestisce il tasto Indietro e l'uscita.
var Samsung = (function () {
  var PORTA = 3000 /*PORTA*/; // scritta da crea-wgt.js secondo config.json
  var prove = 0;

  function servizio() {
    if (!window.tizen) return;
    var id = tizen.application.getCurrentApplication().appInfo.packageId + '.Servizio';
    // Se il primo modo non va, quello delle versioni di Tizen più recenti. "new Function" perché
    // import() sarebbe un errore di scrittura nei browser delle TV vecchie.
    var errore = function (e) {
      console.error('Servizio non avviato: ' + e.name + ' ' + e.message);
      try { new Function('id', "import('wrt:service').then(function (s) { return s.startService(id); }).catch(function (e) { console.error(String(e)); })")(id); } catch (x) { console.error(String(x)); }
    };
    // Se è già acceso, la richiesta non fa niente.
    try { tizen.application.launchAppControl(new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/pick'), id, function () {}, errore); } catch (e) { errore(e); }
  }

  // Chiamata a ogni collegamento. Se la porta è occupata il servizio prende la seguente.
  function indirizzo() {
    if (prove % 6 === 0) servizio();
    return '127.0.0.1:' + (PORTA + prove++ % 3);
  }

  function esci() { setTimeout(function () { if (window.tizen) tizen.application.getCurrentApplication().exit(); }, 300); }

  document.addEventListener('keydown', function (e) { if (e.keyCode === 10009) window.reazioneIndietro(); });
  // Il salvaschermo della TV coprirebbe il gioco: nessuno tocca il telecomando per minuti.
  try { webapis.appcommon.setScreenSaver(webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF); } catch (e) { /* solo sulle TV vere */ }

  return { indirizzo: indirizzo, esci: esci };
})();
