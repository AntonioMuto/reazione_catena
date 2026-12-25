'use strict';
// Tutti i suoni nascono qui, con la Web Audio API: nessun file registrato.
var Suoni = (function () {
  var Contesto = window.AudioContext || window.webkitAudioContext;
  var ctx = null, uscita = null, effetti = null, volume = 1;

  function avvia() {
    if (!Contesto) return;
    if (!ctx) {
      ctx = new Contesto({ latencyHint: 'balanced' });
      uscita = ctx.createDynamicsCompressor();
      uscita.connect(ctx.destination);
      effetti = ctx.createGain(); effetti.connect(uscita);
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
    lettera: function () { corda(880 + Math.random() * 260, 0, 0.18, 0.28); },
    regole: function () { soffio(0, 0.7, 250, 3800, 0.7); [294, 440, 587, 740].forEach(function (h, i) { corda(h, 0.3 + i * 0.1, 1.2, 0.4); }); },
    preparazione: function () { corda(196, 0, 1.4, 0.6); corda(294, 0.25, 1.4, 0.5); corda(349, 0.5, 1.8, 0.45); },
    via: function () { [0, 1, 2].forEach(function (i) { corda(440, i, 0.2, 0.5); }); corda(880, 3, 0.8, 0.6); },
    stop: function () { corda(988, 0, 0.5, 0.7, 'square'); scivola(988, 494, 0, 0.2, 0.3); },
    scaduto: function () { corda(330, 0, 0.4, 0.5); },
    ultima: function () { corda(330, 0, 0.5, 0.6); corda(330, 0.22, 0.5, 0.6); corda(494, 0.44, 0.9, 0.6); },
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

  return {
    avvia: avvia, attivo: attivo, suona: suona,
    ferma: function (si) { if (ctx && si && ctx.state === 'running') ctx.suspend(); else if (ctx && !si && ctx.state === 'suspended') ctx.resume(); },
    volume: function (v) { if (v !== undefined) { volume = v; if (effetti) effetti.gain.value = v * 0.5; } return volume; }
  };
})();
