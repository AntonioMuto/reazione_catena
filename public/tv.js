'use strict';
// Tabellone. Nell'app per Android TV questa pagina ospita anche la partita.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var palco = $('palco'), scena = $('scena'), fili = $('fili');
  var S = null, chiaveScena = '', fine = 0, presa = null, ultimo = 0, dettagli = null, menuAperto = false, ultimoTic = 0, giro = 0;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function testo(el, t) { if (el.textContent !== t) el.textContent = t; }
  function parole(n) { return n + (n === 1 ? ' parola' : ' parole'); }
  function rianima(el, classe) { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); }

  function misura() {
    // innerWidth nelle WebView si allarga insieme al contenuto: serve la larghezza vera.
    var r = document.documentElement;
    palco.style.transform = 'scale(' + Math.min(r.clientWidth / 1920, r.clientHeight / 1080) + ') translate(-50%, -50%)';
  }
  window.addEventListener('resize', misura);
  window.addEventListener('load', misura);
  misura();

  // Riduce il carattere finché il testo entra nella larghezza data.
  function stringi(el, larghezza, dimensione, minimo) {
    el.style.fontSize = dimensione + 'px';
    while (el.scrollWidth > larghezza && dimensione > minimo) { dimensione -= 4; el.style.fontSize = dimensione + 'px'; }
  }

  // ───────────── filo luminoso ─────────────
  function filo(d, colore, subito) {
    while (fili.firstChild) fili.removeChild(fili.firstChild);
    var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    ['traccia', 'alone', 'anima'].forEach(function (c) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('class', c); p.setAttribute('pathLength', '1'); p.setAttribute('d', d);
      g.appendChild(p);
    });
    if (colore) g.style.setProperty('--f', colore);
    fili.appendChild(g);
    void g.getBoundingClientRect();
    g.setAttribute('class', subito ? 'acceso via' : 'acceso');
  }

  // ───────────── scene ─────────────
  var SCENE = {
    lobby: {
      chiave: function () { return 'lobby'; },
      crea: function () {
        return '<div class="lobby-sx"><div class="logo">Intesa</div><p id="invito"></p><div class="pulsanti"><button id="bInizia">Inizia</button><button id="bImp">Impostazioni</button></div></div>' +
          '<div class="lobby-dx"><div id="qr"></div><div class="ind" id="ind"></div></div><div class="presenti" id="presenti"></div>';
      },
      dopo: function () {
        $('bInizia').onclick = function () { comando('avvia'); };
        $('bImp').onclick = apriMenu;
        filo('M-20 345 C 260 270 420 370 700 330 S 1060 260 1060 325 S 960 380 985 310 S 1160 240 1290 290');
      },
      aggiorna: function () {
        var ind = (S.indirizzo || '').replace('http://', '');
        if (ind && $('ind').textContent !== ind) { testo($('ind'), ind); $('qr').innerHTML = QR.svg(S.indirizzo); }
        testo($('invito'), S.puoAvviare ? 'Si può cominciare. Premete Inizia, dal telefono o da qui.' : 'Inquadrate il codice con i telefoni. Ne basta uno per squadra, sul Wi-Fi di casa.');
        var h = S.squadre.map(function (q) { return '<div class="' + (q.telefoni ? '' : 'senza') + '" style="--c:' + q.colore + '"><b>' + esc(q.nome) + '</b><span>' + (q.telefoni ? q.telefoni === 1 ? '1 telefono' : q.telefoni + ' telefoni' : 'nessun telefono') + '</span></div>'; }).join('');
        if ($('presenti')._h !== h) { $('presenti')._h = h; $('presenti').innerHTML = h; [].forEach.call($('presenti').querySelectorAll('b'), function (b) { stringi(b, 414, 46, 32); }); }
        var b = $('bInizia');
        b.disabled = !S.puoAvviare;
        if (!menuAperto && (document.activeElement === document.body || (S.puoAvviare && !b._messo))) { (S.puoAvviare ? b : $('bImp')).focus(); b._messo = S.puoAvviare; }
      }
    },
    regole: {
      chiave: function () { return 'regole'; },
      crea: function () {
        return '<div class="regole"><h1>Come si gioca</h1><ul>' + S.regole.righe.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul><div class="esempio"><span>Esempio:</span>' + esc(S.regole.esempio) + '</div></div>';
      }
    },
    preparazione: {
      chiave: function () { return 'p' + S.intesa.squadra + '.' + S.intesa.spareggio + S.n; },
      crea: function () {
        var I = S.intesa;
        return '<div class="sfida"><h1></h1><p>' + (I.spareggio ? 'Spareggio: avete ' : 'Avete ') + '<b>' + I.secondi + ' secondi</b>.</p><p>Chi indovina guarda la TV, <b>mai gli altri telefoni</b>. Chi suggerisce si mette accanto.</p><p>Quando ci siete, premete Via sul telefono.</p></div>';
      },
      dopo: titoloSquadra
    },
    sfida: {
      chiave: function () { return 's' + S.intesa.squadra + '.' + S.intesa.spareggio; },
      crea: function () { return '<div class="sfida"><h1></h1><div class="tondo"><span></span><small></small></div></div>'; },
      dopo: function () { titoloSquadra(); filo('M626 234 A290 290 0 1 1 625.9 234', S.squadre[S.intesa.squadra].colore, true); }
    },
    finale: {
      chiave: function () { return 'finale'; },
      crea: function () {
        var f = S.finale, q = S.squadre, pari = f.primi.length > 1, primo = q[f.primi[0]];
        return '<div class="finale" style="--c:' + (pari ? 'var(--luce)' : primo.colore) + '"><p>' + (pari ? 'Vincono insieme' : 'Vince la squadra') + '</p><h1>' + esc(f.primi.map(function (i) { return q[i].nome; }).join(' e ')) + '</h1><p>' +
          (pari ? '' : 'con ' + parole(f.conta[f.primi[0]]) + (f.spareggi ? ', allo spareggio' : '')) + '</p><div class="podio">' +
          f.classifica.filter(function (i) { return pari || i !== f.primi[0]; }).map(function (i) { return '<div style="--c:' + q[i].colore + '">' + esc(q[i].nome) + ' ' + f.conta[i] + '</div>'; }).join('') + '</div></div>';
      },
      dopo: function () { stringi(scena.querySelector('h1'), 1730, 200, 70); festa(); }
    }
  };
  function titoloSquadra() {
    var q = S.squadre[S.intesa.squadra], h = scena.querySelector('h1');
    scena.firstChild.style.setProperty('--c', q.colore);
    h.textContent = S.intesa.fase === 'preparazione' ? 'Tocca a ' + q.nome : q.nome;
    stringi(h, 1062, 104, 60);
  }

  // ───────────── disegno dello stato ─────────────
  function disegna() {
    var I = S.intesa, sc = SCENE[S.scena === 'gioco' ? I && I.fase === 'preparazione' ? 'preparazione' : 'sfida' : S.scena];
    if (S.scena === 'gioco' && !I) return;
    var k = sc.chiave();
    if (k !== chiaveScena) {
      chiaveScena = k;
      while (fili.firstChild) fili.removeChild(fili.firstChild);
      finisciFesta();
      scena.innerHTML = sc.crea();
      rianima(scena, 'entra');
      if (sc.dopo) sc.dopo();
    }
    if (sc.aggiorna) sc.aggiorna();
    classifica();
    tempo();
    avviso();
    velo();
  }

  function classifica() {
    var c = $('classifica'), I = S.intesa;
    c.hidden = S.scena !== 'gioco';
    if (c.hidden) return;
    var firma = S.squadre.map(function (q) { return q.id + q.nome + q.colore; }).join();
    if (c._k !== firma) {
      c._k = firma;
      c.style.setProperty('--h', Math.min(130, Math.floor(830 / S.squadre.length)) + 'px');
      c.innerHTML = S.squadre.map(function (q) { return '<div class="riga" style="--c:' + q.colore + '"><i></i><span class="chi">' + esc(q.nome) + '</span><b></b></div>'; }).join('');
      c.hidden = false;
      [].forEach.call(c.querySelectorAll('.chi'), function (x) { stringi(x, x.clientWidth, 48, 32); });
    }
    S.squadre.forEach(function (_q, i) {
      var r = c.children[i], b = r.querySelector('b'), n = I.conta[i];
      r.classList.toggle('ora', i === I.squadra);
      r.classList.toggle('fuori', n === null);
      var t = n === null ? '' : String(n);
      if (b.textContent !== t) { if (b.textContent) rianima(r, 'sale'); b.textContent = t; }
    });
  }

  function avviso() {
    var t = '', c = '', I = S.intesa;
    if (S.scena === 'regole') {
      var mancano = S.squadre.filter(function (q) { return q.telefoni && !q.pronta; });
      t = S.conduttore ? 'Il conduttore dà il via' : mancano.length === S.squadre.length ? 'Capito? Premete Pronti sul telefono' : 'Aspettiamo ' + (mancano.length > 2 ? mancano.length + ' squadre' : mancano.map(function (q) { return q.nome; }).join(' e '));
    } else if (S.scena === 'finale') t = 'Premete OK per una nuova partita';
    else if (I && I.fase !== 'preparazione') {
      c = S.squadre[I.squadra].colore;
      t = { via: 'Pronti…', corre: 'Passo rimasti: ' + I.passi, stop: 'STOP! La risposta?', ultima: 'Tempo scaduto! Vuoi rispondere?', giudizio: 'Tempo! Decide il giudice', fermo: 'Tempo fermo. Premete Play per ripartire', fine: 'Fine del turno', esito: { giusta: 'Giusta! +1', sbagliata: 'Sbagliata, −1', infrazione: 'Infrazione, −1', annullata: 'Nessun giudizio: non conta' }[I.esito] }[I.fase] || '';
    }
    var el = $('avvisoTesto');
    el.style.color = I && I.fase === 'esito' ? I.esito === 'giusta' ? 'var(--giusta)' : 'var(--sbagliata)' : c;
    if (el.textContent !== t) { el.textContent = t; stringi(el, 1730, 64, 38); if (I && I.fase === 'esito' && I.esito !== 'giusta') rianima(el, 'scossa'); }
  }

  function velo() {
    var p = S.pausa;
    $('velo').hidden = !p;
    if (p) {
      testo($('veloTitolo'), 'Pausa');
      testo($('veloTesto'), p.motivo === 'telefono' ? 'Il telefono della squadra ' + S.squadre[p.squadra].nome + ' si è scollegato. Riaprite la pagina e si riparte da soli, oppure premete OK per continuare.' : 'Premete OK per riprendere.');
    }
    Suoni.ferma(!!p);
  }

  // ───────────── tempo ─────────────
  function tempo() {
    var t = S.timer, b = $('brucia'), miccia = t && (S.scena === 'regole' || (S.intesa && S.intesa.fase === 'preparazione'));
    fine = t ? performance.now() + t.restante : 0;
    $('miccia').hidden = !miccia;
    if (miccia) {
      b.style.transition = 'none';
      b.style.transform = 'scaleX(' + t.restante / t.durata + ')';
      if (!t.fermo) { void b.offsetWidth; b.style.transition = 'transform ' + t.restante + 'ms linear'; b.style.transform = 'scaleX(0)'; }
    }
    // Il conto alla rovescia gira solo quando c'è qualcosa da contare.
    clearInterval(giro);
    giro = t && !t.fermo && S.scena === 'gioco' && !miccia ? setInterval(cifre, 100) : 0;
    cifre();
  }
  function cifre() {
    var I = S.intesa, el = scena.querySelector('.tondo');
    if (!I || !el) return;
    var ms = S.timer ? Math.max(0, S.timer.fermo ? S.timer.restante : fine - performance.now()) : 0, s = Math.ceil(ms / 1000 - 0.02);
    var resta = I.fase === 'corre' ? ms : I.restante, ultima = I.fase === 'ultima', voce = I.fase === 'stop' || ultima, fretta = I.fase === 'stop' || (ultima && s <= 5) || (I.fase === 'corre' && s <= 5);
    testo(el.firstChild, String(voce || I.fase === 'via' ? s : Math.ceil(resta / 1000)));
    testo(el.lastChild, ultima ? 'per scegliere' : voce && resta > 0 ? 'restano ' + Math.ceil(resta / 1000) + ' s' : '');
    el.className = 'tondo' + (fretta ? ' fretta' : I.fase === 'corre' ? '' : ' voce');
    if (fretta && s > 0 && s !== ultimoTic && S.timer && !S.timer.fermo) Suoni.suona('tic');
    ultimoTic = s;
    var g = fili.firstChild;
    if (g) for (var i = 1; i < 3; i++) g.childNodes[i].style.strokeDashoffset = 1 - resta / (I.secondi * 1000);
  }

  // ───────────── festa finale ─────────────
  // La tela esiste solo durante la festa: 2 MB in meno per il resto della partita.
  function finisciFesta() { var c = palco.querySelector('.festa'); if (c) { c.width = c.height = 0; c.remove(); } }
  function festa() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var c = document.createElement('canvas'), x, pezzi = [], stop = Date.now() + 9000;
    c.width = 960; c.height = 540; c.className = 'festa';
    palco.insertBefore(c, scena);
    x = c.getContext('2d');
    var colori = S.finale.primi.map(function (i) { return S.squadre[i].colore; }).concat('#ffe3b0', '#fffaf0');
    for (var i = 0; i < 80; i++) pezzi.push({ x: Math.random() * 960, y: -Math.random() * 540, v: 1.4 + Math.random() * 2, f: Math.random() * 6, l: 12 + Math.random() * 22, c: colori[i % colori.length] });
    (function passo() {
      if (!c.parentNode) return;
      x.clearRect(0, 0, 960, 540);
      x.lineWidth = 3; x.lineCap = 'round';
      var resta = Date.now() < stop;
      pezzi.forEach(function (p) {
        p.y += p.v; p.f += 0.05;
        if (p.y > 560 && resta) p.y = -20;
        var a = Math.sin(p.f) * 14;
        x.strokeStyle = p.c;
        x.beginPath(); x.moveTo(p.x + a, p.y); x.quadraticCurveTo(p.x - a, p.y + p.l / 2, p.x + a / 2, p.y + p.l); x.stroke();
      });
      if (resta || pezzi.some(function (p) { return p.y < 560; })) requestAnimationFrame(passo); else finisciFesta();
    })();
  }

  // ───────────── menu e telecomando ─────────────
  function inPartita() { return S.scena === 'regole' || S.scena === 'gioco'; }
  function apriMenu() { if (!S) return; menuAperto = true; manda({ t: 'impostazioni' }); if (inPartita() && !S.pausa) comando('pausa'); disegnaMenu(); }
  function chiudiMenu(riprendi) { menuAperto = false; $('menu').hidden = true; $('menu').innerHTML = ''; if (riprendi && S.pausa) comando('riprendi'); var b = $('bImp'); if (b) b.focus(); }
  function disegnaMenu() {
    var d = dettagli, v = Suoni.volume(), m = $('menu'), voci = [['Torna al gioco', function () { chiudiMenu(true); }]];
    if (S.scena === 'gioco' && S.intesa) voci.push(['Ricomincia questo turno', function () { chiudiMenu(false); comando('ricomincia'); }]);
    if (inPartita()) voci.push(['Salta questo turno', function () { chiudiMenu(false); comando('salta'); }], ['Termina la partita', function () { chiudiMenu(false); comando('termina'); }]);
    voci.push(['Suoni: ' + (v === 1 ? 'normali' : v ? 'bassi' : 'spenti'), function () { Suoni.volume(v === 1 ? 0.4 : v ? 0 : 1); disegnaMenu(); Suoni.suona('lettera'); }], ['Azzera parole usate', function () { manda({ t: 'azzera' }); }]);
    if (window.Samsung) voci.push(['Esci dal gioco', function () { comando('termina'); Samsung.esci(); }]);
    var prima = [].indexOf.call(m.querySelectorAll('button'), document.activeElement);
    m.innerHTML = '<h1>Impostazioni</h1><div class="voci">' + voci.map(function (x) { return '<button>' + esc(x[0]) + '</button>'; }).join('') + '</div><div class="info">' + (d ?
      '<p>Parole ancora da vedere: <b>' + d.libere + '</b> su ' + d.totale + '.</p><p>I telefoni si collegano a <b>' + esc(d.indirizzi[0].replace('http://', '')) + '</b></p>' +
      (d.indirizzi.length > 1 ? '<p>Se non si apre, provate: ' + esc(d.indirizzi.slice(1, 3).join(', ').replace(/http:\/\//g, '')) + '</p>' : '') + (d.avvisi.length ? '<p>Attenzione: ' + esc(d.avvisi[0]) + '</p>' : '') : '') + '</div>';
    m.hidden = false;
    var b = m.querySelectorAll('button');
    voci.forEach(function (x, i) { b[i].onclick = x[1]; });
    b[Math.max(0, Math.min(prima, b.length - 1))].focus();
  }
  function ok() {
    if (!S) return;
    if (S.pausa) comando('riprendi');
    else if (S.scena === 'regole') comando('avanti');
    else if (S.scena === 'finale') comando('lobby');
    else if (S.intesa) comando(S.intesa.fase === 'preparazione' || S.intesa.fase === 'fermo' ? 'avanti' : 'stop');
  }
  function indietro() { if (menuAperto) chiudiMenu(true); else apriMenu(); }
  window.reazioneIndietro = indietro; // tasto Indietro del telecomando, nell'app

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    Suoni.avvia();
    if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'm' || k === 'M') { e.preventDefault(); indietro(); return; }
    var bottoni = [].slice.call((menuAperto ? $('menu') : scena).querySelectorAll('button:not([disabled])'));
    if (/^Arrow/.test(k)) {
      e.preventDefault();
      if (bottoni.length) bottoni[(bottoni.indexOf(document.activeElement) + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1) + bottoni.length) % bottoni.length].focus();
    } else if ((k === 'Enter' || k === ' ') && bottoni.indexOf(document.activeElement) < 0) { e.preventDefault(); if (!e.repeat) ok(); }
  });
  document.addEventListener('mousemove', function () { document.body.classList.add('mouse'); });
  document.addEventListener('click', function (e) { Suoni.avvia(); if (!menuAperto && e.target.tagName !== 'BUTTON') ok(); });

  // ───────────── collegamento ─────────────
  function manda(m) { if (presa && presa.readyState === 1) presa.send(JSON.stringify(m)); }
  function comando(c) { manda({ t: 'comando', cosa: c }); }
  function ricevi(m) {
    ultimo = Date.now();
    if (m.t === 'stato') { S = m; disegna(); } else if (m.t === 'fx') Suoni.suona(m.nome, m);
    else if (m.t === 'impostazioni') { dettagli = m; if (menuAperto) disegnaMenu(); }
  }
  function collega() {
    presa = new WebSocket('ws://' + (window.Samsung ? Samsung.indirizzo() : location.host) + '/ws');
    presa.onopen = function () { ultimo = Date.now(); manda({ t: 'tv' }); };
    presa.onmessage = function (e) { ricevi(JSON.parse(e.data)); };
    presa.onclose = function () {
      $('velo').hidden = false;
      testo($('veloTitolo'), 'Un attimo');
      testo($('veloTesto'), 'La TV si sta ricollegando al gioco…');
      setTimeout(collega, 1000);
    };
  }

  // Nell'app non c'è un server separato: la partita vive in questa pagina e Java
  // (window.Ponte) porta avanti e indietro i messaggi dei telefoni.
  function ospita() {
    var P = window.Ponte, prese = {}, avvisi = [];
    var sala = new Sala({
      config: completaConfig(JSON.parse(P.leggi('config.json')), avvisi), parole: leggiParole(JSON.parse(P.leggi('parole.json')), avvisi), avvisi: avvisi,
      nuovoId: function () { return [].map.call(crypto.getRandomValues(new Uint8Array(12)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); },
      indirizzi: function () { return P.indirizzi().split(' ').map(function (ip) { return 'http://' + ip + ':' + location.port; }); },
      memoria: {
        leggi: function () { try { return JSON.parse(localStorage.getItem('usate')); } catch (e) { return []; } },
        scrivi: function (x) { try { localStorage.setItem('usate', JSON.stringify(x)); } catch (e) { /* si gioca lo stesso */ } }
      }
    });
    window.ponteRiceve = function (id, testo) {
      if (!prese[id]) prese[id] = { invia: function (m) { P.invia(id, JSON.stringify(m)); }, chiudi: function () { P.chiudi(id); } };
      sala.messaggio(prese[id], testo);
    };
    window.ponteChiude = function (id) { if (prese[id]) { sala.chiusa(prese[id]); delete prese[id]; } };
    var tv = { invia: function (m) { ricevi(m); }, chiudi: function () {} };
    presa = { readyState: 1, send: function (t) { sala.messaggio(tv, t); } };
    manda({ t: 'tv' });
    P.pronto();
  }

  function avvia() {
    if (!window.Ponte) {
      setInterval(function () { manda({ t: 'eco' }); if (presa.readyState === 1 && Date.now() - ultimo > 12000) presa.close(); }, 4000);
      return collega();
    }
    var s = document.createElement('script');
    s.src = 'gioco.js';
    s.onload = ospita;
    return document.body.appendChild(s);
  }
  setInterval(function () { $('audio').hidden = Suoni.attivo() || !!(S && S.pausa); }, 1000);
  (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('800 80px Bricolage'), document.fonts.load('400 40px Atkinson')]) : Promise.resolve()).then(avvia, avvia);
  Suoni.avvia(); // parte subito dove è permesso, altrimenti al primo tasto
})();
