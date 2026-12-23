'use strict';
// Tutti i suoni nascono qui, con la Web Audio API: nessun file registrato.
var Suoni = (function () {
  var Contesto = window.AudioContext || window.webkitAudioContext;
  var Fuori = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  var ctx = null, uscita = null, effetti = null, musica = null, volume = 1;

  function avvia() {
    if (!Contesto) return;
    if (!ctx) {
      ctx = new Contesto();
      uscita = ctx.createDynamicsCompressor();
      uscita.connect(ctx.destination);
      effetti = ctx.createGain(); effetti.connect(uscita);
      musica = ctx.createGain(); musica.gain.value = 0; musica.connect(uscita);
      effetti.gain.value = volume * 0.5;
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function attivo() { return !!ctx && ctx.state === 'running'; }

  // Una corda pizzicata: fondamentale, ottava leggera e smorzamento rapido.
  function corda(hz, quando, durata, forza, forma) {
    var t = ctx.currentTime + quando;
    [[1, 1], [2.003, 0.35], [3.01, 0.12]].forEach(function (a) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = forma || 'triangle';
      o.frequency.value = hz * a[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(forza * a[1], t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + durata / a[0]);
      o.connect(g); g.connect(effetti);
      o.start(t); o.stop(t + durata + 0.05);
    });
  }
  function scivola(da, a, quando, durata, forza, forma) {
    var t = ctx.currentTime + quando, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = forma || 'sine';
    o.frequency.setValueAtTime(da, t);
    o.frequency.exponentialRampToValueAtTime(a, t + durata);
    g.gain.setValueAtTime(forza, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + durata);
    o.connect(g); g.connect(effetti);
    o.start(t); o.stop(t + durata + 0.05);
  }
  function soffio(quando, durata, da, a, forza) {
    var n = Math.floor(ctx.sampleRate * durata), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + quando;
    s.buffer = b; f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(da, t); f.frequency.exponentialRampToValueAtTime(a, t + durata);
    g.gain.value = forza;
    s.connect(f); f.connect(g); g.connect(effetti); s.start(t);
  }

  var SUONI = {
    prenota: function (m) { var b = m.squadra ? 392 : 523; corda(b, 0, 0.35, 0.6, 'sawtooth'); corda(b * 1.5, 0.07, 0.4, 0.5, 'sawtooth'); },
    tocca: function () { corda(440, 0, 0.25, 0.4); corda(587, 0.12, 0.35, 0.4); },
    lettera: function () { corda(880 + Math.random() * 260, 0, 0.18, 0.28); },
    indizio: function () { soffio(0, 0.3, 500, 2600, 0.5); corda(659, 0.16, 0.5, 0.35); },
    giusta: function () { [523, 659, 784, 1175].forEach(function (h, i) { corda(h, i * 0.075, 0.7, 0.5); }); soffio(0.1, 0.6, 1800, 7000, 0.25); },
    sbagliata: function () { scivola(233, 110, 0, 0.4, 0.5, 'sawtooth'); scivola(220, 98, 0.02, 0.42, 0.4, 'square'); },
    nessuno: function () { corda(392, 0, 0.5, 0.4); corda(330, 0.16, 0.5, 0.4); corda(262, 0.32, 0.9, 0.4); },
    regole: function () { soffio(0, 0.7, 250, 3800, 0.7); [294, 440, 587, 740].forEach(function (h, i) { corda(h, 0.3 + i * 0.1, 1.2, 0.4); }); },
    riepilogo: function () { soffio(0, 0.5, 3000, 500, 0.5); corda(587, 0.2, 0.8, 0.35); corda(880, 0.32, 1, 0.35); },
    preparazione: function () { corda(196, 0, 1.4, 0.6); corda(294, 0.25, 1.4, 0.5); corda(349, 0.5, 1.8, 0.45); },
    via: function () { [0, 1, 2].forEach(function (i) { corda(440, i, 0.2, 0.5); }); corda(880, 3, 0.8, 0.6); },
    stop: function () { corda(988, 0, 0.5, 0.7, 'square'); scivola(988, 494, 0, 0.2, 0.3); },
    scaduto: function () { corda(330, 0, 0.4, 0.5); },
    passo: function () { soffio(0, 0.28, 900, 3200, 0.7); },
    parolaGiusta: function () { corda(784, 0, 0.5, 0.55); corda(1175, 0.09, 0.8, 0.55); },
    parolaSbagliata: function () { scivola(262, 131, 0, 0.35, 0.55, 'sawtooth'); },
    fineTurno: function () { corda(220, 0, 1.6, 0.7); corda(165, 0.3, 2, 0.7); },
    spareggio: function () { for (var i = 0; i < 8; i++) corda(262 + i * 44, i * 0.09, 0.3, 0.45); },
    tic: function () { corda(1320, 0, 0.07, 0.22); },
    pausa: function () { corda(523, 0, 0.3, 0.35); corda(392, 0.12, 0.4, 0.35); },
    riprendi: function () { corda(392, 0, 0.3, 0.35); corda(523, 0.12, 0.4, 0.35); },
    finale: function () {
      [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45], [880, 0.75], [1047, 0.9], [1319, 1.05], [1568, 1.35]].forEach(function (x) { corda(x[0], x[1], 1, 0.5); });
      [262, 330, 392].forEach(function (h) { corda(h, 1.35, 2.6, 0.35); });
      soffio(1.2, 1.4, 900, 8000, 0.4);
    }
  };
  function suona(nome, m) { if (attivo() && volume && SUONI[nome]) SUONI[nome](m || {}); }

  // ───────────── canzoni ─────────────
  // Per la memoria della TV: un solo brano caricato, mono a 32 kHz, 45 secondi al massimo
  // (circa 6 MB per file), decodificando un file alla volta.
  var brano = null;
  function decodifica(dati) {
    return new Promise(function (ok, no) { new Fuori(1, 1, 32000).decodeAudioData(dati, ok, no); }).then(function (b) {
      var n = Math.min(b.length, 45 * b.sampleRate), canali = b.numberOfChannels;
      if (canali === 1 && n === b.length) return b;
      var r = ctx.createBuffer(1, n, b.sampleRate), d = r.getChannelData(0);
      for (var c = 0; c < canali; c++) { var x = b.getChannelData(c); for (var i = 0; i < n; i++) d[i] += x[i] / canali; }
      return r;
    });
  }
  function spegni() {
    if (!brano) return;
    brano.finito = true;
    brano.sorgenti.forEach(function (s) { s.onended = null; try { s.stop(); } catch (e) { /* già ferma */ } s.disconnect(); });
    brano.pezzi = []; brano = null;
  }
  // m = {id, modalita, accese:[1,7], titolo} oppure null; livello da 0 a 1.
  function canzone(m, livello) {
    if (!attivo()) return;
    if (!m) { spegni(); return; }
    if (!brano || brano.id !== m.id) {
      spegni();
      brano = { id: m.id, pezzi: [], sorgenti: [], livelli: [], accese: [], titolo: false };
      carica(brano, m.modalita);
    }
    var nuova = m.accese.filter(function (n) { return brano.accese.indexOf(n) < 0; });
    var primaVolta = !brano.accese.length;
    brano.accese = m.accese;
    musica.gain.setTargetAtTime(volume * livello * 0.8, ctx.currentTime, 0.08);
    if (m.modalita === 'sovrapposti') {
      brano.livelli.forEach(function (g, i) { g.gain.setTargetAtTime(m.accese.indexOf(i + 1) >= 0 ? 0.6 : 0, ctx.currentTime, 0.15); });
    } else if (m.titolo && !brano.titolo) { brano.titolo = true; suonaPezzo(brano, 1); }
    else if (!primaVolta && nuova.length) suonaPezzo(brano, nuova[0]);
  }
  function carica(b, modalita) {
    var catena = Promise.resolve();
    [1, 2, 3, 4, 5, 6, 7].forEach(function (n) {
      catena = catena.then(function () {
        if (b.finito) return null;
        return fetch('brani/' + b.id + '/' + n + '.mp3').then(function (r) { return r.arrayBuffer(); }).then(decodifica).then(function (x) {
          if (b.finito) return;
          b.pezzi[n - 1] = x;
          if (modalita === 'sequenza' && n === 1 && !b.ora) suonaPezzo(b, 1);
        });
      });
    });
    catena.then(function () {
      if (b.finito || modalita !== 'sovrapposti') return;
      var t = ctx.currentTime + 0.1;
      b.pezzi.forEach(function (x, i) {
        var s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = x; s.loop = true; g.gain.value = b.accese.indexOf(i + 1) >= 0 ? 0.6 : 0;
        s.connect(g); g.connect(musica); s.start(t);
        b.sorgenti.push(s); b.livelli.push(g);
      });
    }).catch(function (e) { console.warn('Canzone non riproducibile', e); });
  }
  function suonaPezzo(b, n) {
    if (b.finito) return;
    b.ora = n;
    b.sorgenti.forEach(function (s) { s.onended = null; try { s.stop(); } catch (e) { /* già ferma */ } s.disconnect(); });
    b.sorgenti = [];
    if (!b.pezzi[n - 1]) { setTimeout(function () { if (b.ora === n) suonaPezzo(b, n); }, 200); return; }
    var s = ctx.createBufferSource();
    s.buffer = b.pezzi[n - 1]; s.connect(musica); s.start();
    s.onended = function () { suonaPezzo(b, b.accese[(b.accese.indexOf(n) + 1) % b.accese.length]); };
    b.sorgenti = [s];
  }

  return {
    avvia: avvia, attivo: attivo, suona: suona, canzone: canzone,
    ferma: function (si) { if (ctx && si && ctx.state === 'running') ctx.suspend(); else if (ctx && !si) ctx.resume(); },
    volume: function (v) { if (v !== undefined) { volume = v; if (effetti) { effetti.gain.value = v * 0.5; if (!v) musica.gain.value = 0; } } return volume; },
    diagnosi: function () { return brano ? { pezzi: brano.pezzi.length, ora: brano.ora, secondi: brano.pezzi.map(function (p) { return p.duration; }), canali: brano.pezzi[0] && brano.pezzi[0].numberOfChannels, livelli: brano.livelli.map(function (g) { return g.gain.value; }) } : null; }
  };
})();
