'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app'), campo = $('risposta'), presa = null, S = null, ultimo = 0, chiave = '', inviato = -1, tentativi = 0;
  var memoria = { leggi: function () { try { return localStorage.getItem('reazione-id'); } catch (e) { return null; } }, scrivi: function (v) { try { localStorage.setItem('reazione-id', v); } catch (e) { /* navigazione privata */ } } };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function euro(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €'; }
  function vibra(x) { if (navigator.vibrate) navigator.vibrate(x); }
  function manda(m) { if (presa && presa.readyState === 1) presa.send(JSON.stringify(m)); }

  // Con la tastiera aperta la pagina si accorcia, così niente finisce nascosto.
  function altezza() { var v = window.visualViewport; app.style.height = (v ? v.height : window.innerHeight) + 'px'; app.style.top = (v ? v.offsetTop : 0) + 'px'; window.scrollTo(0, 0); }
  if (window.visualViewport) { visualViewport.addEventListener('resize', altezza); visualViewport.addEventListener('scroll', altezza); }
  window.addEventListener('resize', altezza);
  altezza();

  // ───────────── pulsanti fissi ─────────────
  // "pointerdown" e non "click": sulla prenotazione conta ogni millesimo.
  function premi(el, f) {
    var tocco = window.PointerEvent ? 'pointerdown' : 'touchstart';
    el.addEventListener(tocco, function (e) { el._ora = Date.now(); f(e); });
    el.addEventListener('click', function (e) { if (Date.now() - (el._ora || 0) > 700) f(e); });
  }
  [0, 1].forEach(function (i) {
    var b = $('p' + i);
    premi(b, function () { manda({ t: 'prenota', squadra: i, n: S.n }); vibra(40); });
    // iPhone apre la tastiera solo durante un tocco: la prepariamo subito.
    b.addEventListener('touchend', function (e) { e.preventDefault(); campo.value = ''; campo.focus(); });
  });
  $('scrivi').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!S || S.modo !== 'scrivi' || !campo.value.trim() || inviato === S.n) return;
    inviato = S.n;
    manda({ t: 'risposta', n: S.n, testo: campo.value });
  });
  $('lascia').onclick = function () { manda({ t: 'lascia', n: S.n }); };
  $('pronti').onclick = function () { manda({ t: 'pronto' }); vibra(30); };
  $('inizia').onclick = function () { manda({ t: 'avvia' }); };
  $('cambia').onclick = function () { manda({ t: 'squadra', squadra: null }); };
  $('tutti').onclick = function () { manda({ t: 'squadra', squadra: 'entrambe' }); };
  $('conduttore').onclick = function () { manda({ t: 'squadra', squadra: 'conduttore' }); };
  $('ancora').onclick = function () { manda({ t: 'lobby' }); };
  [].forEach.call(document.querySelectorAll('#regia button'), function (b) { b.onclick = function () { manda({ t: 'comando', cosa: b.getAttribute('data-c') }); }; });

  // ───────────── disegno ─────────────
  var SEGNI = {
    attendi: 'M8 50 C 30 20 40 80 62 50 S 84 36 92 50', giusta: 'M14 54 L40 80 L88 22', sbagliata: 'M20 20 L80 80 M80 20 L20 80', finale: 'M50 8 L62 38 L94 40 L69 60 L78 92 L50 74 L22 92 L31 60 L6 40 L38 38 Z'
  };
  function messaggio(tipo, titolo, sotto) {
    var k = tipo + titolo;
    if ($('segno')._k !== k) { $('segno')._k = k; $('segno').innerHTML = '<svg viewBox="0 0 100 100"><path pathLength="1" d="' + SEGNI[tipo] + '"/></svg>'; }
    $('grande').textContent = titolo;
    $('sotto').textContent = sotto || '';
  }

  function scegli() {
    var h = S.squadre.map(function (q) { return '<button style="background:' + q.colore + '">' + esc(q.nome) + '<small>' + (q.telefoni ? q.telefoni + (q.telefoni === 1 ? ' telefono' : ' telefoni') : 'libera') + '</small></button>'; }).join('');
    if ($('scelte')._h !== h) {
      $('scelte')._h = h; $('scelte').innerHTML = h;
      [].forEach.call($('scelte').children, function (b, i) { b.onclick = function () { manda({ t: 'squadra', squadra: i }); }; });
    }
    $('conduttore').hidden = S.conduttoreOccupato;
  }

  function lobby() {
    var mie = S.io.entrambe ? [0, 1] : S.io.conduttore ? [] : [S.io.squadra], k = mie.join();
    if ($('schede')._k !== k) {
      $('schede')._k = k;
      $('schede').innerHTML = mie.map(function (i) {
        return '<div class="scheda" data-i="' + i + '"><label>Nome della squadra<input maxlength="16" autocomplete="off" spellcheck="false" enterkeyhint="done"></label><div class="colori">' +
          S.colori.map(function (c) { return '<button type="button" data-c="' + c + '" style="background:' + c + '" aria-label="Scegli questo colore"></button>'; }).join('') + '</div></div>';
      }).join('') || '<h1>Sei il conduttore</h1><p>Dai il via alle manche e nell\'Intesa fai da giudice.</p>';
      [].forEach.call(document.querySelectorAll('.scheda'), function (s) {
        var i = +s.getAttribute('data-i'), campoNome = s.querySelector('input');
        campoNome.value = S.squadre[i].nome;
        campoNome.oninput = function () { if (campoNome.value.trim()) manda({ t: 'nome', squadra: i, nome: campoNome.value }); };
        campoNome.onkeydown = function (e) { if (e.key === 'Enter') campoNome.blur(); };
        [].forEach.call(s.querySelectorAll('button'), function (b) { b.onclick = function () { manda({ t: 'colore', squadra: i, colore: b.getAttribute('data-c') }); }; });
      });
    }
    [].forEach.call(document.querySelectorAll('.scheda'), function (s) {
      var i = +s.getAttribute('data-i'), c = s.querySelector('input');
      s.style.setProperty('--k', S.squadre[i].colore);
      if (document.activeElement !== c) c.value = S.squadre[i].nome;
      [].forEach.call(s.querySelectorAll('button'), function (b) {
        var x = b.getAttribute('data-c');
        b.className = x === S.squadre[i].colore ? 'mio' : '';
        b.disabled = x === S.squadre[1 - i].colore;
      });
    });
    $('inizia').disabled = !S.puoAvviare;
    var manca = S.squadre.filter(function (q) { return !q.telefoni; })[0];
    $('lobbyTesto').textContent = S.puoAvviare ? 'Siete tutti collegati.' : 'Manca il telefono della squadra ' + (manca ? manca.nome : '') + '. Se ne avete uno solo, premi Cambia squadra e scegli "Un solo telefono per tutti".';
  }

  function intesa() {
    var I = S.intesa, q = S.squadre[I.squadra].nome, mia = S.io.entrambe || S.io.squadra === I.squadra, h = '';
    var parola = function (sotto) { return '<div class="parola">' + esc(I.parola || '') + '<small>' + sotto + '</small></div>'; };
    var frase = function (t, s) { return '<div class="centro riempi"><div><h1>' + esc(t) + '</h1><p>' + esc(s || '') + '</p></div></div>'; };
    var passo = I.passi > 0 && I.inGioco ? '<button class="linea" data-a="passo">Passo (' + I.passi + ')</button>' : '';
    var infrazione = I.giudica ? '<button class="linea" data-g="infrazione">Infrazione</button>' : '';
    if (I.fase === 'preparazione') {
      if (!mia) h = frase(I.giudica ? 'Sei il giudice' : 'Tocca a ' + q, I.giudica ? 'Vedrai la parola segreta: non farla vedere a chi indovina. Dopo lo STOP decidi se la risposta è giusta.' : 'Seguite la sfida sulla TV.');
      else {
        h = frase('Tocca a ' + (S.io.entrambe ? q : 'voi'), S.io.entrambe ? 'Tiene il telefono chi suggerisce. Dopo lo STOP passatelo agli avversari, che giudicano.' :
          I.indovina ? (I.telefoni > 1 ? 'Questo è il telefono di chi indovina: avrà il pulsante STOP.' : 'Il telefono lo tiene chi indovina. I suggeritori leggono la parola sul telefono degli avversari.') :
          'Questo telefono mostrerà la parola: lo tiene chi suggerisce.' + (I.haIndovino ? '' : ' Quando chi indovina dice stop, premi STOP per lui.'));
        if (!S.io.entrambe) h += '<div class="fila"><button class="linea' + (I.indovina ? ' scelto' : '') + '" data-r="indovino">Chi indovina</button><button class="linea' + (I.indovina ? '' : ' scelto') + '" data-r="suggeritore">Chi suggerisce</button></div>';
        h += '<button class="gigante" data-a="pronto">Via</button>';
      }
    } else if (I.fase === 'via') h = frase('Pronti…', I.indovina ? 'Guarda i tuoi compagni, non i loro telefoni.' : '');
    else if (I.fase === 'corre') {
      if (I.indovina) h = '<button class="stop" data-a="stop">STOP</button>' + passo;
      else if (I.suggerisce) h = parola('Una parola a testa, per fare una domanda.') + (I.stopQui ? '<button class="stop basso" data-a="stop">STOP</button>' : '') + (passo || infrazione ? '<div class="fila">' + passo + infrazione + '</div>' : '');
      else if (I.giudica) h = parola('Vietato dirla, dirne una parte o un derivato.') + '<button class="no" style="flex:none;padding:30px" data-g="infrazione">Infrazione</button>';
      else if (I.scegli) h = frase('Suggerisci anche tu?', 'Se indovini, non premere: vedresti la parola.') + '<button class="pieno" data-r="suggeritore">Suggerisco io</button>';
      else h = frase('Gioca ' + q, 'Ascoltate bene: la prossima volta tocca a voi.');
    } else if (I.fase === 'stop' || I.fase === 'giudizio') {
      if (I.giudica) h = parola(I.fase === 'stop' ? 'Ha 3 secondi per rispondere.' : 'Tempo scaduto: decidi tu.') + '<button class="si" data-g="giusta">Giusta</button><button class="no" data-g="sbagliata">Sbagliata</button>' + infrazione;
      else if (I.indovina) h = frase(I.fase === 'stop' ? 'Rispondi!' : 'Decide il giudice', I.fase === 'stop' ? 'A voce, entro 3 secondi.' : '');
      else h = frase('STOP', 'Ora risponde chi indovina.');
    } else if (I.fase === 'esito') h = frase({ giusta: 'Giusta! +1', sbagliata: 'Sbagliata, −1', infrazione: 'Infrazione, −1', annullata: 'Non conta' }[I.esito], '');
    else h = frase('Fine del turno', q + ': ' + I.conta[I.squadra] + (I.conta[I.squadra] === 1 ? ' parola' : ' parole'));

    var el = $('intesa'), k = h + S.n;
    if (el._k === k) return;
    el._k = k;
    el.innerHTML = h;
    var n = S.n;
    [].forEach.call(el.querySelectorAll('button'), function (b) {
      var a = b.getAttribute('data-a'), g = b.getAttribute('data-g'), r = b.getAttribute('data-r');
      premi(b, function () {
        vibra(30);
        manda(a ? { t: a, n: n, squadra: I.squadra } : g ? { t: 'giudizio', valore: g, n: n } : { t: 'ruolo', ruolo: r, squadra: I.squadra });
      });
    });
    var p = el.querySelector('.parola');
    if (p && I.parola) p.style.fontSize = Math.min(58, Math.floor((Math.min(window.innerWidth, 560) - 44) / (I.parola.length * 0.72))) + 'px';
  }

  function disegna() {
    var modo = S.modo, io = S.io, T = S.turno, m = S.messaggio;
    var sq = io.entrambe ? T.squadra : io.squadra, mia = sq === 0 || sq === 1 ? S.squadre[sq] : null;
    app.style.setProperty('--c', mia ? mia.colore : 'var(--luce)');
    $('nome').textContent = mia ? mia.nome : io.conduttore ? 'Conduttore' : 'Reazione';
    $('soldi').textContent = mia && S.scena !== 'lobby' ? euro(mia.euro) : '';
    app.setAttribute('data-modo', modo);
    app.classList.toggle('regia', io.conduttore && S.scena !== 'lobby' && S.scena !== 'finale');
    [].forEach.call(document.querySelectorAll('[data-per]'), function (s) { s.classList.toggle('vista', s.getAttribute('data-per').split(' ').indexOf(modo) >= 0); });
    $('ancora').hidden = modo !== 'finale';

    if (modo === 'scegli') scegli();
    else if (modo === 'lobby') lobby();
    else if (modo === 'regole') {
      $('regoleNome').textContent = S.nomeManche;
      $('pronti').textContent = S.pronto ? 'Aspettiamo gli altri' : 'Pronti';
      $('pronti').style.fontSize = S.pronto ? '26px' : '';
      $('pronti').disabled = !!S.pronto;
      $('pronti').hidden = io.conduttore;
    } else if (modo === 'prenota') {
      [0, 1].forEach(function (i) {
        var b = $('p' + i);
        b.hidden = !(io.entrambe || io.squadra === i);
        b.style.background = S.squadre[i].colore;
        b.querySelector('span').textContent = io.entrambe ? S.squadre[i].nome : 'Il primo che preme risponde';
      });
    } else if (modo === 'scrivi') {
      $('toccaA').textContent = io.entrambe ? 'Tocca a ' + mia.nome : 'Tocca a voi';
      $('aiuto').textContent = S.aiuto || '';
      $('lascia').hidden = !(T.seconda || S.manche === 4);
    } else if (modo === 'intesa') intesa();
    else if (modo === 'giusta') messaggio('giusta', 'Risposta giusta', '+' + euro(m.euro));
    else if (modo === 'sbagliata') messaggio('sbagliata', m.tipo === 'tempo' ? 'Tempo scaduto' : m.tipo === 'lascia' ? 'Passate la mano' : 'Risposta sbagliata', '');
    else if (modo === 'finale') {
      var v = S.finale.vincitrice, vinto = v !== null && (io.entrambe || io.conduttore || io.squadra === v);
      messaggio(v === null || vinto ? 'finale' : 'attendi', v === null ? 'Parità' : io.squadra === v ? 'Avete vinto!' : 'Vince ' + S.squadre[v].nome, S.finale.conta[0] + ' a ' + S.finale.conta[1]);
    } else messaggio('attendi', 'Attendi', T.fase === 'risposta' ? (T.seconda ? 'Ora prova ' : 'Risponde ') + S.squadre[T.squadra].nome : m && m.tipo === 'giusta' ? S.squadre[m.squadra].nome + ' vince ' + euro(m.euro) : 'Guarda la TV');

    var k = modo + S.n;
    if (k !== chiave) {
      if (modo === 'scrivi') { campo.value = ''; campo.focus(); }
      else if (modo !== 'lobby' && document.activeElement === campo) campo.blur();
      chiave = k;
    }
    // Miccia
    var t = S.timer, b = $('resta');
    b.style.transition = 'none';
    b.style.transform = 'scaleX(' + (t ? t.restante / t.durata : 0) + ')';
    if (t && !t.fermo) { void b.offsetWidth; b.style.transition = 'transform ' + t.restante + 'ms linear'; b.style.transform = 'scaleX(0)'; }

    var p = S.pausa;
    if (p && S.modo !== 'scegli') {
      var mio = p.motivo === 'telefono' && !io.entrambe && !io.conduttore && io.squadra !== p.squadra;
      velo('Pausa', p.motivo === 'telefono' ? 'Si è scollegato il telefono della squadra ' + S.squadre[p.squadra].nome + '. Riaprite la pagina su quel telefono.' : p.motivo === 'tv' ? 'La TV si è scollegata.' : 'Si riprende dalla TV.',
        mio ? 'Usa questo telefono per tutti' : io.conduttore ? 'Riprendi' : '', function () { manda(mio ? { t: 'squadra', squadra: 'entrambe' } : { t: 'comando', cosa: 'riprendi' }); });
    } else velo();
  }

  function velo(titolo, testo, pulsante, f) {
    var v = $('velo');
    v.hidden = !titolo;
    if (!titolo) return;
    v.children[0].textContent = titolo;
    v.children[1].textContent = testo;
    v.children[2].textContent = pulsante || '';
    v.children[2].hidden = !pulsante;
    v.children[2].onclick = f || null;
  }

  function fx(m) {
    if (!S) return;
    var mio = S.io.entrambe || S.io.squadra === m.squadra;
    if (m.nome === 'giusta' && mio) vibra([60, 50, 60, 50, 160]);
    else if (m.nome === 'sbagliata' && mio) vibra(350);
    else if (m.nome === 'tocca' && mio) vibra([80, 60, 80]);
    else if (m.nome === 'stop') vibra(120);
    else if (m.nome === 'parolaGiusta' || m.nome === 'finale') vibra([60, 50, 160]);
    else if (m.nome === 'parolaSbagliata') vibra(300);
  }

  // ───────────── collegamento ─────────────
  function collega() {
    var p = presa = new WebSocket('ws://' + location.host + '/ws');
    p.onopen = function () { ultimo = Date.now(); tentativi = 0; manda({ t: 'entra', id: memoria.leggi() }); };
    p.onmessage = function (e) {
      ultimo = Date.now();
      var m = JSON.parse(e.data);
      if (m.t === 'benvenuto') memoria.scrivi(m.id);
      else if (m.t === 'stato') { S = m; disegna(); } else if (m.t === 'fx') fx(m);
    };
    p.onclose = function () {
      if (p !== presa) return;
      tentativi++;
      velo('Mi ricollego…', tentativi > 5 ? 'Controlla che il telefono sia sul Wi-Fi di casa e che il gioco sia aperto sulla TV.' : 'Non chiudere questa pagina.');
      setTimeout(collega, Math.min(3000, 400 * tentativi));
    };
  }
  setInterval(function () { manda({ t: 'eco' }); if (presa.readyState === 1 && Date.now() - ultimo > 9000) presa.close(); }, 3000);
  // Al ritorno dallo schermo spento la connessione può essere morta senza saperlo.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !presa) return;
    var prima = ultimo;
    manda({ t: 'eco' });
    setTimeout(function () { if (ultimo === prima && presa.readyState === 1) presa.close(); }, 1200);
  });
  collega();
})();
