'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app'), presa = null, S = null, ultimo = 0, tentativi = 0;
  var memoria = { leggi: function () { try { return localStorage.getItem('reazione-id'); } catch (e) { return null; } }, scrivi: function (v) { try { localStorage.setItem('reazione-id', v); } catch (e) { /* navigazione privata */ } } };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function vibra(x) { if (navigator.vibrate) navigator.vibrate(x); }
  function manda(m) { if (presa && presa.readyState === 1) presa.send(JSON.stringify(m)); }
  function ogni(sel, f, dove) { [].forEach.call((dove || document).querySelectorAll(sel), f); }

  // Con la tastiera aperta la pagina si accorcia, così niente finisce nascosto.
  function altezza() { var v = window.visualViewport; app.style.height = (v ? v.height : window.innerHeight) + 'px'; app.style.top = (v ? v.offsetTop : 0) + 'px'; window.scrollTo(0, 0); }
  if (window.visualViewport) { visualViewport.addEventListener('resize', altezza); visualViewport.addEventListener('scroll', altezza); }
  window.addEventListener('resize', altezza);
  altezza();

  // "pointerdown" e non "click": sullo STOP conta ogni millesimo.
  function premi(el, f) {
    el.addEventListener(window.PointerEvent ? 'pointerdown' : 'touchstart', function (e) { el._ora = Date.now(); f(e); });
    el.addEventListener('click', function (e) { if (Date.now() - (el._ora || 0) > 700) f(e); });
  }
  $('pronti').onclick = function () { manda({ t: 'pronto' }); vibra(30); };
  $('inizia').onclick = function () { manda({ t: 'avvia' }); };
  $('cambia').onclick = function () { manda({ t: 'squadra', squadra: null }); };
  $('nuova').onclick = $('altra').onclick = function () { manda({ t: 'nuova' }); };
  $('tutte').onclick = function () { manda({ t: 'squadra', squadra: 'tutte' }); };
  $('conduttore').onclick = function () { manda({ t: 'squadra', squadra: 'conduttore' }); };
  $('ancora').onclick = function () { manda({ t: 'lobby' }); };
  ogni('#regia button', function (b) { b.onclick = function () { manda({ t: 'comando', cosa: b.getAttribute('data-c') }); }; });

  // ───────────── disegno ─────────────
  function scegli() {
    var el = $('scelte'), h = S.squadre.map(function (q) { return '<button data-id="' + q.id + '" style="background:' + q.colore + '">' + esc(q.nome) + '<small>' + (q.telefoni ? q.telefoni + (q.telefoni === 1 ? ' telefono' : ' telefoni') : 'libera') + '</small></button>'; }).join('');
    if (el._h !== h) {
      el._h = h; el.innerHTML = h;
      el.className = 'riempi' + (S.squadre.length > 3 ? ' tante' : '');
      ogni('button', function (b) { b.onclick = function () { manda({ t: 'squadra', squadra: +b.getAttribute('data-id') }); }; }, el);
    }
    var lobby = S.scena === 'lobby';
    $('nuova').hidden = !lobby || !S.altre;
    $('tutte').hidden = !lobby;
    $('conduttore').hidden = S.conduttore;
  }

  function campoNome(el, q) {
    el.value = q.nome;
    el.oninput = function () { if (el.value.trim()) manda({ t: 'nome', id: q.id, nome: el.value }); };
    el.onkeydown = function (e) { if (e.key === 'Enter') el.blur(); };
  }

  function lobby() {
    var io = S.io, el = $('schede'), k = io.tutte ? 'tutte' + S.squadre.map(function (q) { return q.id; }).join() : io.conduttore ? 'c' : 's' + S.squadre[io.squadra].id;
    var ATTR = ' maxlength="16" autocomplete="off" spellcheck="false" enterkeyhint="done"';
    if (el._k !== k) {
      el._k = k;
      if (io.conduttore) el.innerHTML = '<h1>Sei il conduttore</h1><p>Dai il via, puoi mettere in pausa e fai da giudice.</p>';
      else if (io.tutte) {
        el.innerHTML = S.squadre.map(function (q) { return '<div class="voce" data-id="' + q.id + '"><button class="tinta" aria-label="Cambia colore"></button><input aria-label="Nome della squadra"' + ATTR + '>' + (S.squadre.length > 2 ? '<button class="via" aria-label="Togli squadra">✕</button>' : '') + '</div>'; }).join('');
        ogni('.voce', function (v, i) {
          var id = S.squadre[i].id;
          campoNome(v.querySelector('input'), S.squadre[i]);
          // Ogni tocco passa al prossimo colore libero.
          v.querySelector('.tinta').onclick = function () {
            var mio = S.squadre.filter(function (q) { return q.id === id; })[0].colore, n = S.colori.length, da = S.colori.indexOf(mio);
            for (var x = 1; x < n; x++) { var c = S.colori[(da + x) % n]; if (!S.squadre.some(function (q) { return q.colore === c; })) { manda({ t: 'colore', id: id, colore: c }); return; } }
          };
          if (v.querySelector('.via')) v.querySelector('.via').onclick = function () { manda({ t: 'togli', id: id }); };
        }, el);
      } else {
        el.innerHTML = '<div class="scheda"><label>Nome della squadra<input' + ATTR + '></label><div class="colori">' + S.colori.map(function (c) { return '<button data-c="' + c + '" style="background:' + c + '" aria-label="Scegli questo colore"></button>'; }).join('') + '</div></div>';
        campoNome(el.querySelector('input'), S.squadre[io.squadra]);
        ogni('.colori button', function (b) { b.onclick = function () { manda({ t: 'colore', colore: b.getAttribute('data-c') }); }; }, el);
      }
    }
    ogni('.voce, .scheda', function (v, i) {
      var q = S.squadre[io.tutte ? i : io.squadra], c = v.querySelector('input');
      v.style.setProperty('--k', q.colore);
      if (document.activeElement !== c) c.value = q.nome;
      ogni('.colori button', function (b) {
        var x = b.getAttribute('data-c');
        b.className = x === q.colore ? 'mio' : '';
        b.disabled = x !== q.colore && S.squadre.some(function (y) { return y.colore === x; });
      }, v);
    }, el);
    $('altra').hidden = !io.tutte || !S.altre;
    $('inizia').disabled = !S.puoAvviare;
    var senza = S.squadre.filter(function (q) { return !q.telefoni; }).map(function (q) { return q.nome; });
    $('lobbyTesto').textContent = !S.puoAvviare ? 'Serve almeno un\'altra squadra collegata. Avete un telefono solo? Premi Cambia squadra e scegli "Un solo telefono per tutti".' :
      senza.length ? 'Senza telefono non ' + (senza.length === 1 ? 'gioca ' : 'giocano ') + senza.join(', ') + '.' : 'Siete tutti collegati.';
  }

  function intesa() {
    var I = S.intesa, q = S.squadre[I.squadra].nome, mia = I.mia, h = '';
    var parola = function (sotto) { return '<div class="parola">' + esc(I.parola || '') + '<small>' + sotto + '</small></div>'; };
    var frase = function (t, s) { return '<div class="centro riempi"><div><h1>' + esc(t) + '</h1><p>' + esc(s || '') + '</p></div></div>'; };
    var passo = I.passi > 0 && I.inGioco ? '<button class="linea" data-a="passo">Passo (' + I.passi + ')</button>' : '';
    var infrazione = I.giudica ? '<button class="linea" data-g="infrazione">Infrazione</button>' : '';
    if (I.fase === 'preparazione') {
      if (!mia) h = frase(I.giudica ? 'Sei il giudice' : 'Tocca a ' + q, I.giudica ? 'Vedrai la parola segreta: non farla vedere a chi indovina. Dopo lo STOP decidi se la risposta è giusta.' : 'Vedrete anche voi la parola segreta: non fatela vedere né sentire a chi indovina.');
      else {
        h = frase('Tocca a ' + (S.io.tutte ? q : 'voi'), S.io.tutte ? 'Tiene il telefono chi suggerisce. Dopo lo STOP passatelo a un\'altra squadra, che giudica.' :
          I.indovina ? (I.telefoni > 1 ? 'Questo è il telefono di chi indovina: avrà il pulsante STOP.' : 'Il telefono lo tiene chi indovina. I suggeritori leggono la parola sul telefono del giudice.') :
          'Questo telefono mostrerà la parola: lo tiene chi suggerisce.' + (I.haIndovino ? '' : ' Quando chi indovina dice stop, premi STOP per lui.'));
        if (!S.io.tutte) h += '<div class="fila"><button class="linea' + (I.indovina ? ' scelto' : '') + '" data-r="indovino">Chi indovina</button><button class="linea' + (I.indovina ? '' : ' scelto') + '" data-r="suggeritore">Chi suggerisce</button></div>';
        h += '<button class="gigante" data-a="pronto">Via</button>';
      }
    } else if (I.fase === 'via') h = frase('Pronti…', I.indovina ? 'Guarda i tuoi compagni, non i loro telefoni.' : '');
    else if (I.fase === 'corre') {
      if (I.indovina) h = '<button class="stop" data-a="stop">STOP</button>' + passo;
      else if (I.suggerisce) h = parola('Una parola a testa, per fare una domanda.') + (I.stopQui ? '<button class="stop basso" data-a="stop">STOP</button>' : '') + (passo || infrazione ? '<div class="fila">' + passo + infrazione + '</div>' : '');
      else if (I.giudica) h = parola('Vietato dirla, dirne una parte o un derivato.') + '<button class="no" style="flex:none;padding:30px" data-g="infrazione">Infrazione</button>';
      else if (I.scegli) h = frase('Suggerisci anche tu?', 'Se indovini, non premere: vedresti la parola.') + '<button class="pieno" data-r="suggeritore">Suggerisco io</button>';
      else h = parola('Gioca ' + q + '. Non ditela e non fatela vedere!');
    } else if (I.fase === 'ultima') {
      var scelta = '<button class="si" data-a="stop">Rispondo</button><button class="linea" style="padding:22px" data-a="lascia">Lascio</button>';
      if (I.indovina) h = frase('Tempo scaduto!', 'Vuoi provare a rispondere? Giusta +1, sbagliata −1.') + scelta;
      else if (I.suggerisce && I.stopQui) h = parola('Tempo scaduto! Chi indovina vuole provare a rispondere?') + scelta;
      else if (I.giudica) h = parola('Tempo scaduto! Se chi indovina risponde, decidi tu.') + '<button class="si" data-g="giusta">Giusta</button><button class="no" data-g="sbagliata">Sbagliata</button>';
      else if (I.parola) h = parola('Tempo scaduto! Chi indovina sceglie se rispondere.');
      else h = frase('Tempo scaduto!', 'Chi indovina sceglie se rispondere.');
    } else if (I.fase === 'stop' || I.fase === 'giudizio') {
      if (I.giudica) h = parola(I.fase === 'stop' ? 'La risposta è a voce, in pochi secondi.' : 'Tempo scaduto: decidi tu.') + '<button class="si" data-g="giusta">Giusta</button><button class="no" data-g="sbagliata">Sbagliata</button>' + infrazione;
      else if (I.indovina) h = frase(I.fase === 'stop' ? 'Rispondi!' : 'Decide il giudice', I.fase === 'stop' ? 'A voce, subito.' : '');
      else if (!mia) h = parola('STOP! Ora risponde chi indovina.');
      else h = frase('STOP', 'Ora risponde chi indovina.');
    } else if (I.fase === 'esito') h = frase({ giusta: 'Giusta! +1', sbagliata: 'Sbagliata, −1', infrazione: 'Infrazione, −1', annullata: 'Non conta' }[I.esito], '');
    else if (I.fase === 'fermo') h = frase('Tempo fermo', I.mia || I.giudica ? 'Quando siete pronti, premete Play.' : 'Tra poco si riparte.') + (I.mia || I.giudica ? '<button class="gigante" data-a="play">Play</button>' : '');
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
        manda(a ? { t: a, n: n } : g ? { t: 'giudizio', valore: g, n: n } : { t: 'ruolo', ruolo: r });
      });
    });
    var p = el.querySelector('.parola');
    if (p && I.parola) p.style.fontSize = Math.min(58, Math.floor((Math.min(window.innerWidth, 560) - 44) / (I.parola.length * 0.72))) + 'px';
  }

  function finale() {
    var f = S.finale, q = S.squadre, io = S.io, primo = f.primi.indexOf(io.squadra) >= 0, vinto = primo || io.tutte || io.conduttore, posto = f.classifica.indexOf(io.squadra) + 1;
    if (!$('segno').firstChild) $('segno').innerHTML = '<svg viewBox="0 0 100 100"><path pathLength="1" d=""/></svg>';
    $('segno').querySelector('path').setAttribute('d', vinto ? 'M50 8 L62 38 L94 40 L69 60 L78 92 L50 74 L22 92 L31 60 L6 40 L38 38 Z' : 'M8 50 C 30 20 40 80 62 50 S 84 36 92 50');
    $('grande').textContent = primo ? 'Avete vinto!' : (f.primi.length > 1 ? 'Vincono ' : 'Vince ') + f.primi.map(function (i) { return q[i].nome; }).join(' e ');
    $('sotto').textContent = posto > 0 ? posto + 'º posto, ' + f.conta[io.squadra] + (f.conta[io.squadra] === 1 ? ' parola' : ' parole') : '';
  }

  function disegna() {
    var modo = S.modo, io = S.io, I = S.intesa, i = io.tutte && I ? I.squadra : io.squadra, mia = i >= 0 ? S.squadre[i] : null;
    app.style.setProperty('--c', mia ? mia.colore : 'var(--luce)');
    $('nome').textContent = mia ? mia.nome : io.conduttore ? 'Conduttore' : 'Intesa';
    $('punti').textContent = mia && I && I.conta[i] !== null ? I.conta[i] : '';
    app.setAttribute('data-modo', modo);
    app.className = (io.conduttore && (modo === 'regole' || modo === 'intesa') ? 'regia ' : '') + (I && I.fase === 'esito' ? I.esito === 'giusta' ? 'si' : 'no' : '');
    ogni('[data-per]', function (s) { s.classList.toggle('vista', s.getAttribute('data-per') === modo); });
    if (modo === 'scegli') scegli();
    else if (modo === 'lobby') lobby();
    else if (modo === 'regole') {
      var pronta = io.tutte ? S.squadre.every(function (q) { return q.pronta; }) : !!mia && mia.pronta;
      $('pronti').textContent = pronta ? 'Aspettiamo gli altri' : 'Pronti';
      $('pronti').style.fontSize = pronta ? '26px' : '';
      $('pronti').disabled = pronta;
      $('pronti').hidden = io.conduttore;
    } else if (modo === 'intesa' && I) intesa();
    else if (modo === 'finale') finale();
    if (modo !== 'lobby' && document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();

    var t = S.timer, b = $('resta');
    b.style.transition = 'none';
    b.style.transform = 'scaleX(' + (t ? t.restante / t.durata : 0) + ')';
    if (t && !t.fermo) { void b.offsetWidth; b.style.transition = 'transform ' + t.restante + 'ms linear'; b.style.transform = 'scaleX(0)'; }

    var p = S.pausa;
    if (p && modo !== 'scegli') {
      var aiuto = p.motivo === 'telefono' && !io.tutte && !io.conduttore && io.squadra !== p.squadra;
      velo('Pausa', p.motivo === 'telefono' ? 'Si è scollegato il telefono della squadra ' + S.squadre[p.squadra].nome + '. Riaprite la pagina su quel telefono.' : p.motivo === 'tv' ? 'La TV si è scollegata.' : 'Si riprende dalla TV.',
        aiuto ? 'Usa questo telefono per tutti' : io.conduttore ? 'Riprendi' : '', function () { manda(aiuto ? { t: 'squadra', squadra: 'tutte' } : { t: 'comando', cosa: 'riprendi' }); });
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
    if (m.nome === 'stop' || m.nome === 'ultima') vibra(120);
    else if (m.nome === 'parolaGiusta' || m.nome === 'finale') vibra([60, 50, 160]);
    else if (m.nome === 'parolaSbagliata') vibra(300);
    else if (m.nome === 'preparazione' && S && (S.io.tutte || S.io.squadra === m.squadra)) vibra([80, 60, 80]);
  }

  // ───────────── collegamento ─────────────
  // Se il gioco è stato aggiornato mentre la pagina era aperta, al ricollegamento la si ricarica:
  // una pagina vecchia non conosce le schermate nuove.
  var pagina = null;
  function controllaPagina() {
    if (!window.fetch || !window.Promise) return;
    Promise.all(['telefono.html', 'telefono.css', 'telefono.js'].map(function (f) {
      return fetch(f, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(f); return r.text(); });
    })).then(function (t) {
      t = t.join('');
      if (pagina !== null && pagina !== t) location.reload();
      pagina = t;
    }).catch(function () { /* si riprova al prossimo collegamento */ });
  }
  function collega() {
    var p = presa = new WebSocket('ws://' + location.host + '/ws');
    p.onopen = function () { ultimo = Date.now(); tentativi = 0; manda({ t: 'entra', id: memoria.leggi() }); controllaPagina(); };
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
