'use strict';
// Tabellone. Sintassi volutamente semplice: molte TV hanno browser vecchi.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var palco = $('palco'), scena = $('scena'), fili = $('fili');
  var S = null, scala = 1, chiaveScena = '', fine = 0, euroMostrati = [0, 0], presa = null, ultimoMessaggio = 0, dettagli = null, menuAperto = false, ultimoTic = 0;

  function euro(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €'; }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function testo(el, t) { if (el.textContent !== t) el.textContent = t; }
  function html(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } }
  function rianima(el, classe) { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); }

  function misura() {
    // innerWidth nelle WebView si allarga insieme al contenuto: serve la larghezza vera.
    var r = document.documentElement;
    scala = Math.min(r.clientWidth / 1920, r.clientHeight / 1080);
    palco.style.transform = 'scale(' + scala + ') translate(-50%, -50%)';
  }
  window.addEventListener('resize', misura);
  window.addEventListener('load', misura);
  misura();

  // Riduce il carattere finché il testo entra nella larghezza data.
  function stringi(el, larghezza, dimensione, minimo) {
    el.style.fontSize = dimensione + 'px';
    while (el.scrollWidth > larghezza && dimensione > minimo) { dimensione -= 4; el.style.fontSize = dimensione + 'px'; }
  }

  // ───────────── fili luminosi ─────────────
  function tracciaFilo(id, d, acceso, colore, subito) {
    var g = $(id);
    if (!g) {
      g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.id = id;
      ['traccia', 'alone', 'anima'].forEach(function (c) {
        var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('class', c); p.setAttribute('pathLength', '1');
        g.appendChild(p);
      });
      fili.appendChild(g);
      void g.getBoundingClientRect();
    }
    if (g._d !== d) { g._d = d; for (var i = 0; i < 3; i++) g.childNodes[i].setAttribute('d', d); }
    if (colore) g.style.setProperty('--f', colore); else g.style.removeProperty('--f');
    g.setAttribute('class', (acceso ? 'acceso' : '') + (subito ? ' via' : ''));
  }
  function togliFili() { while (fili.firstChild) fili.removeChild(fili.firstChild); }

  // ───────────── scene ─────────────
  var colore = function (sq) { return sq === null || sq === undefined ? '' : S.squadre[sq].colore; };

  var SCENE = {
    lobby: {
      chiave: function () { return 'lobby'; },
      crea: function () {
        return '<div class="lobby-sx"><div class="logo">Reazione</div><p id="invito"></p><div class="pulsanti"><button id="bInizia">Inizia</button><button id="bImp">Impostazioni</button></div></div>' +
          '<div class="lobby-dx"><img id="qr" alt="Codice QR per collegare i telefoni"><div class="ind" id="ind"></div></div>';
      },
      dopo: function () {
        $('bInizia').onclick = function () { comando('avvia'); };
        $('bImp').onclick = apriMenu;
        // Il filo sottolinea il nome, fa un cappio e corre fino al codice QR.
        tracciaFilo('f-logo', 'M-20 575 C 260 500 420 600 700 560 S 1060 490 1060 555 S 960 610 985 540 S 1160 470 1290 520', false);
        setTimeout(function () { if ($('f-logo')) $('f-logo').setAttribute('class', 'acceso'); }, 120);
      },
      aggiorna: function () {
        if (S.indirizzo && $('ind').textContent !== S.indirizzo.replace('http://', '')) {
          testo($('ind'), S.indirizzo.replace('http://', ''));
          $('qr').src = 'qr.svg?' + Date.now();
        }
        var senza = S.squadre.filter(function (s) { return !s.telefoni; });
        testo($('invito'), S.puoAvviare ? 'Tutto pronto. Premete Inizia, dal telefono o da qui.' :
          senza.length === 2 ? 'Collegate i telefoni al Wi-Fi di casa e inquadrate il codice. Ne basta uno per squadra.' : 'Manca il telefono della squadra ' + senza[0].nome + '.');
        var b = $('bInizia');
        b.disabled = !S.puoAvviare;
        if (!menuAperto && (document.activeElement === document.body || (S.puoAvviare && !b._messo))) { (S.puoAvviare ? b : $('bImp')).focus(); b._messo = S.puoAvviare; }
      }
    },
    regole: {
      chiave: function () { return 'regole' + S.manche; },
      crea: function () {
        return '<div class="regole"><h1>' + esc(S.nomeManche) + '</h1><ul>' + S.regole.righe.map(function (r) { return '<li>' + cifreGrandi(esc(r)) + '</li>'; }).join('') +
          '</ul><div class="esempio"><span>Esempio:</span>' + esc(S.regole.esempio) + '</div></div>';
      },
      aggiorna: function () {}
    },
    riepilogo: {
      chiave: function () { return 'riepilogo' + S.manche; },
      crea: function () { return '<div class="grande" id="rTitolo" style="margin-top:210px"></div><div class="sotto" id="rSotto"></div>'; },
      dopo: function () { tracciaFilo('f-r', 'M-20 760 C 400 620 620 900 960 760 S 1560 640 1940 760', false); setTimeout(function () { if ($('f-r')) $('f-r').setAttribute('class', 'acceso'); }, 60); },
      aggiorna: function () {
        var a = S.squadre[0], b = S.squadre[1], d = Math.abs(a.euro - b.euro);
        testo($('rTitolo'), d ? (a.euro > b.euro ? a : b).nome + ' in testa' : 'Siete pari');
        testo($('rSotto'), d ? 'con ' + euro(d) + ' di vantaggio' : 'con ' + euro(a.euro) + ' a testa');
      }
    },
    nascosta: {
      chiave: function () { return 'nascosta' + S.manche + '.' + S.tavolo.numero; },
      crea: function () {
        var n = S.tavolo.caselle.length, l = Math.min(134, Math.floor(1700 / n) - 12);
        return '<div class="contesto"></div><div class="definizione">' + esc(S.tavolo.definizione) + '</div><div class="caselle">' +
          S.tavolo.caselle.map(function () { return '<div class="casella" style="width:' + l + 'px"></div>'; }).join('') + '</div>';
      },
      dopo: function () { tracciaFilo('f-n', 'M-20 760 C 500 730 700 790 960 760 S 1500 730 1940 760', false); },
      aggiorna: function () {
        contesto('Parola ' + S.tavolo.numero + ' di ' + S.tavolo.totale, S.tavolo.euro);
        var c = scena.querySelectorAll('.casella');
        S.tavolo.caselle.forEach(function (l, i) { if (l && c[i].textContent !== l) { c[i].textContent = l; c[i].classList.add(/[A-ZÀ-Ú0-9]/i.test(l) ? 'su' : 'vuota'); } });
        var m = S.messaggio;
        if (m && (m.tipo === 'giusta' || m.tipo === 'nessuno')) tracciaFilo('f-n', $('f-n')._d, m.tipo === 'giusta', colore(m.squadra));
      }
    },
    filo: {
      chiave: function () { return 'filo' + S.manche + '.' + S.tavolo.numero; },
      crea: function () { return '<div class="contesto"></div>' + S.tavolo.parole.map(function (_p, i) { return '<div class="anello" id="a' + i + '"></div>'; }).join(''); },
      aggiorna: function (nuova) {
        var P = S.tavolo.parole;
        contesto((S.tavolo.totale ? 'Filo ' + S.tavolo.numero + ' di ' + S.tavolo.totale + ', ogni parola' : 'Ogni parola'), S.tavolo.euro);
        P.forEach(function (p, i) {
          var el = $('a' + i), h = esc(p.testo) + (p.intera ? '' : '<span class="coda"></span>');
          el.className = 'anello ' + p.stato;
          el.style.setProperty('--c', colore(p.squadra) || 'inherit');
          if (el._h !== h) { html(el, h); stringi(el, 720, 88, 52); }
          // Percorso a serpentina: due parole per riga, avanti e poi indietro.
          var riga = Math.floor(i / 2), destra = riga % 2 ? i % 2 === 0 : i % 2 === 1;
          el.style.top = (66 + riga * 146) + 'px';
          el.style.left = destra ? 'auto' : '110px';
          el.style.right = destra ? '110px' : 'auto';
        });
        for (var i = 0; i < P.length - 1; i++) {
          var a = $('a' + i), b = $('a' + (i + 1)), ya = a.offsetTop + 310, yb = b.offsetTop + 310, d;
          var ax = a.offsetLeft + 96, bx = b.offsetLeft + 96;
          if (Math.floor(i / 2) === Math.floor((i + 1) / 2)) {
            var da = ax < bx ? ax + a.offsetWidth + 24 : ax - 24, aa = ax < bx ? bx - 24 : bx + b.offsetWidth + 24, m = (da + aa) / 2;
            d = 'M' + da + ' ' + ya + ' C' + m + ' ' + (ya + 36) + ' ' + m + ' ' + (yb - 36) + ' ' + aa + ' ' + yb;
          } else {
            var des = ax + a.offsetWidth > 1500, x = des ? 1738 : 182, f = des ? 1850 : 70;
            d = 'M' + x + ' ' + ya + ' C' + f + ' ' + ya + ' ' + f + ' ' + yb + ' ' + x + ' ' + yb;
          }
          tracciaFilo('f-' + i, d, P[i].intera && P[i + 1].intera, colore(P[i + 1].squadra) || (P[i + 1].stato === 'svelata' ? '#cfc6f5' : ''), nuova);
        }
      }
    },
    titolo: {
      chiave: function () { return 'titolo'; },
      crea: function () { return '<div class="contesto"></div><div class="onde"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="grande" id="tT" style="margin-top:40px"></div><div class="sotto" id="tA"></div>'; },
      aggiorna: function () {
        contesto('Il titolo', S.tavolo.euro);
        testo($('tT'), S.tavolo.titolo || 'Che canzone è?');
        testo($('tA'), S.tavolo.artista || '');
        scena.querySelector('.onde').className = 'onde' + (S.turno.fase === 'aperta' || S.tavolo.titolo ? ' suona' : '');
      }
    },
    indizi: {
      chiave: function () { return 'indizi' + S.tavolo.numero; },
      crea: function () {
        return '<div class="contesto"></div>' + S.tavolo.indizi.map(function (x, i) { return '<div class="indizio"><div class="pallino"></div><div class="che">' + esc(x.nome) + '</div><div class="cosa"></div><div class="vale">' + euro(S.tavolo.scala[i]) + '</div></div>'; }).join('') + '<div class="soluzione"></div>';
      },
      aggiorna: function () {
        var T = S.tavolo, r = scena.querySelectorAll('.indizio'), ultimo = -1;
        contesto('Mistero ' + T.numero + ' di ' + T.totale + ': ' + { cosa: 'una cosa', luogo: 'un luogo', azione: "un'azione" }[T.categoria]);
        T.indizi.forEach(function (x, i) { if (x.testo) { testo(r[i].querySelector('.cosa'), x.testo); r[i].classList.add('su'); ultimo = i; } });
        for (var i = 0; i < 4; i++) {
          r[i].classList.toggle('ora', T.soluzione ? T.scala[i] === T.euro : i === ultimo);
          if (i < 3) tracciaFilo('f-i' + i, 'M121 ' + (365 + i * 122) + ' V' + (487 + i * 122), ultimo > i);
        }
        rivela(scena.querySelector('.soluzione'), T.soluzione);
      }
    },
    cinque: {
      chiave: function () { return 'cinque' + S.tavolo.numero; },
      crea: function () { return '<div class="contesto"></div>' + POSTI.map(function (p) { return '<div class="raggio" style="left:' + p[0] + 'px;top:' + p[1] + 'px"></div>'; }).join('') + '<div class="centro">?</div>'; },
      aggiorna: function () {
        var T = S.tavolo, r = scena.querySelectorAll('.raggio');
        contesto('Gioco ' + T.numero + ' di ' + T.totale + (T.extra ? ', con ' + T.extra + ' secondi extra per l\'Intesa' : ''), T.euro);
        T.indizi.forEach(function (x, i) {
          if (x && !r[i].textContent) { r[i].textContent = x; r[i].classList.add('su'); stringi(r[i], 522, i < 3 ? 72 : 56, 40); }
          var p = POSTI[i];
          tracciaFilo('f-c' + i, 'M' + (p[0] + 96) + ' ' + (p[1] + 352) + ' Q' + (p[0] + 96) + ' ' + (p[1] + 352 + (750 - p[1] - 352) * 0.75) + ' ' + (960 + ARRIVI[i]) + ' 752', !!x, T.soluzione ? colore(S.messaggio && S.messaggio.squadra) : '');
        });
        if (T.soluzione) rivela(scena.querySelector('.centro'), T.soluzione);
      }
    },
    intesa: {
      chiave: function () { return 'intesa' + S.intesa.squadra + S.intesa.spareggio + (S.intesa.fase === 'preparazione'); },
      crea: function () {
        var I = S.intesa;
        if (I.fase === 'preparazione') {
          var d = I.dettaglio, extra = [];
          if (d && d.guadagno) extra.push('+' + d.guadagno + ' per gli euro vinti');
          if (d && d.bonus) extra.push('+' + d.bonus + ' per l\'ultimo gioco');
          return '<div class="istruzioni"><h1>' + (I.spareggio ? 'Spareggio: ' : 'Tocca a ') + esc(S.squadre[I.squadra].nome) + '</h1><p>Avete <b>' + I.secondi + ' secondi</b>' + (extra.length ? ' (' + d.base + ' ' + extra.join(', ') + ')' : '') +
            '.</p><p>Chi indovina guarda la TV, <b>mai gli altri telefoni</b>. Chi suggerisce si mette accanto a chi indovina.</p><p>Quando ci siete, premete Via sul telefono.</p></div>';
        }
        return '<div class="intesa"><div class="conto c0"><b></b><span></span></div><div class="tondo"></div><div class="conto c1"><b></b><span></span></div></div>';
      },
      dopo: function () {
        scena.querySelector('.intesa,.istruzioni').style.setProperty('--c', colore(S.intesa.squadra));
        if (S.intesa.fase !== 'preparazione') tracciaFilo('f-t', 'M960 342 A250 250 0 1 1 959.9 342', true, colore(S.intesa.squadra));
      },
      aggiorna: function () {
        var I = S.intesa;
        if (I.fase === 'preparazione') return;
        [0, 1].forEach(function (i) {
          var c = scena.querySelector('.c' + i);
          c.style.setProperty('--c', colore(i));
          c.classList.toggle('attesa', i !== I.squadra);
          var b = c.querySelector('b');
          if (b.textContent !== String(I.conta[i])) { b.textContent = I.conta[i]; rianima(b, 'scossa'); }
          testo(c.querySelector('span'), I.conta[i] === 1 ? 'parola' : 'parole');
        });
        cerchio();
      }
    },
    finale: {
      chiave: function () { return 'finale'; },
      crea: function () {
        var f = S.finale, v = f.vincitrice, q = S.squadre;
        return '<div class="finale" style="--c:' + (colore(v) || 'var(--luce)') + '"><p>' + (v === null ? 'Finisce in parità' : 'Vince la squadra') + '</p><h1>' + esc(v === null ? 'Pari e patta' : q[v].nome) + '</h1><div class="conto2">' +
          f.conta[0] + ' a ' + f.conta[1] + ' nell\'Intesa' + (f.spareggi && f.parziale ? ', spareggio ' + f.parziale[0] + ' a ' + f.parziale[1] : '') + '</div><p>' + (v === null ? '' : 'e si porta a casa ' + cifreGrandi(euro(q[v].euro))) + '</p></div>';
      },
      dopo: function () {
        var h = scena.querySelector('h1'); h.style.whiteSpace = 'nowrap'; stringi(h, 1730, 210, 90);
        tracciaFilo('f-v', 'M-20 900 C 300 800 420 940 700 895 S 1060 850 1060 895 S 960 935 990 880 S 1500 840 1940 900', false, colore(S.finale.vincitrice));
        setTimeout(function () { if ($('f-v')) $('f-v').setAttribute('class', 'acceso'); }, 100);
        festa();
      },
      aggiorna: function () {}
    }
  };
  var POSTI = [[260, 80], [864, 80], [1468, 80], [560, 250], [1168, 250]], ARRIVI = [-150, 0, 150, -75, 75];

  function cifreGrandi(h) { return h.replace(/[\d.]+ €/g, '<b class="soldi">$&</b>'); }
  function contesto(t, valore) { html(scena.querySelector('.contesto'), esc(t) + (valore ? ': <b>' + euro(valore) + '</b>' : '')); }
  function rivela(el, t) {
    if (!t || el._svelato) return;
    el._svelato = true;
    el.textContent = t;
    var c = colore(S.messaggio && S.messaggio.squadra);
    if (c) el.style.setProperty('--c', c);
    el.classList.add('su');
  }

  // ───────────── disegno dello stato ─────────────
  function disegna() {
    var nome = S.scena === 'gioco' ? (S.tavolo ? S.tavolo.tipo : null) : S.scena, sc = SCENE[nome];
    // Testata
    S.squadre.forEach(function (q, i) {
      var el = $('sq' + i), e = el.querySelector('.euro');
      el.style.setProperty('--c', q.colore);
      testo(el.querySelector('.nome'), q.nome);
      var attiva = S.turno.squadra;
      el.classList.toggle('tocca', attiva === i && S.scena === 'gioco');
      el.classList.toggle('attesa', attiva !== null && attiva !== i && S.scena === 'gioco');
      e.classList.toggle('piccolo', S.scena === 'lobby');
      if (S.scena === 'lobby') { euroMostrati[i] = 0; testo(e, q.telefoni ? (q.telefoni === 1 ? '1 telefono collegato' : q.telefoni + ' telefoni collegati') : 'in attesa di un telefono'); }
      else contaEuro(i, q.euro, e);
    });
    if (sc) {
      var k = sc.chiave(), nuova = k !== chiaveScena;
      if (nuova) {
        chiaveScena = k;
        togliFili();
        $('festa').hidden = true;
        scena._h = null;
        html(scena, sc.crea());
        rianima(scena, 'entra');
        if (sc.dopo) sc.dopo();
      }
      sc.aggiorna(nuova);
    }
    tempo();
    avviso();
    velo();
    musica();
  }

  function contaEuro(i, n, el) {
    if (euroMostrati[i] === n) { testo(el, euro(n)); return; }
    var da = euroMostrati[i], t0 = Date.now();
    euroMostrati[i] = n;
    if (n > da) rianima(el, 'sale');
    clearInterval(el._giro);
    el._giro = setInterval(function () {
      var x = Math.min(1, (Date.now() - t0) / 700);
      el.textContent = euro(Math.round((da + (n - da) * x) / 1000) * 1000);
      if (x === 1) { clearInterval(el._giro); el.textContent = euro(n); el.classList.remove('sale'); }
    }, 50);
  }

  function avviso() {
    var m = S.messaggio, T = S.turno, t = '', c = '', q = function (i) { return S.squadre[i].nome; };
    if (S.scena === 'regole') t = S.conduttore ? 'Il conduttore dà il via' : S.regole.pronte[0] || S.regole.pronte[1] ? 'Aspettiamo ' + q(S.regole.pronte[0] ? 1 : 0) : 'Capito? Premete Pronti sul telefono';
    else if (S.scena === 'finale') t = 'Premete OK per una nuova partita';
    else if (S.scena !== 'gioco') t = '';
    else if (S.intesa) {
      var I = S.intesa;
      if (I.fase !== 'preparazione') {
        c = colore(I.squadra);
        t = { via: 'Pronti…', corre: q(I.squadra) + ', passo rimasti: ' + I.passi, stop: 'STOP! La risposta?', giudizio: 'Tempo! Decide il giudice', fine: 'Fine del turno', esito: { giusta: 'Giusta! +1', sbagliata: 'Sbagliata, −1', infrazione: 'Infrazione, −1', annullata: 'Nessun giudizio: non conta' }[I.esito] }[I.fase] || '';
      }
    } else if (m) {
      c = m.tipo === 'giusta' ? colore(m.squadra) : m.tipo === 'nessuno' ? '' : 'var(--sbagliata)';
      t = { giusta: '+' + euro(m.euro) + ' a ' + (m.squadra === null ? '' : q(m.squadra)), nessuno: 'Nessuno l\'ha trovata', sbagliata: '«' + m.testo + '» non è giusta', tempo: 'Tempo scaduto', lascia: m.squadra === null ? '' : q(m.squadra) + ' lascia' }[m.tipo];
    } else if (T.fase === 'aperta') t = 'Prenotatevi!';
    else if (T.fase === 'risposta') { c = colore(T.squadra); t = (T.seconda ? 'Ora prova ' : S.manche === 4 ? 'Tocca a ' : 'Risponde ') + q(T.squadra); }
    var el = $('avvisoTesto');
    el.style.color = c;
    if (el.textContent !== t) { el.textContent = t; stringi(el, 1730, 64, 38); if (m && m.tipo === 'sbagliata') rianima(el, 'scossa'); }
    testo($('spiega'), S.scena === 'gioco' && S.tavolo && S.tavolo.spiegazione || '');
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

  function musica() {
    var m = S.scena === 'gioco' && S.tavolo ? S.tavolo.musica : null;
    Suoni.canzone(m || null, S.turno.fase === 'risposta' ? 0.12 : 1);
  }

  // ───────────── tempo ─────────────
  function tempo() {
    var t = S.timer, b = $('brucia');
    fine = t ? performance.now() + t.restante : 0;
    b.style.transition = 'none';
    var x = t ? t.restante / t.durata : 0;
    b.style.transform = 'scaleX(' + x + ')';
    if (t && !t.fermo) {
      void b.offsetWidth;
      b.style.transition = 'transform ' + t.restante + 'ms linear';
      b.style.transform = 'scaleX(0)';
    }
    cifre();
  }
  function secondi() { return Math.max(0, S.timer.fermo ? S.timer.restante : fine - performance.now()); }
  function cifre() {
    if (!S) return;
    var el = $('tempo'), t = S.timer, I = S.intesa;
    var s = t ? Math.ceil(secondi() / 1000 - 0.02) : null;
    // Con le attese lunghe (regole, preparazione) basta la miccia.
    var mostra = t && S.scena === 'gioco' && !(I && (I.fase === 'corre' || I.fase === 'via'));
    testo(el, mostra ? String(s) : '');
    var fretta = mostra && s <= 3 && S.turno.fase !== 'aperta' && !(I && I.fase === 'via');
    el.classList.toggle('fretta', !!fretta);
    if (fretta && s > 0 && s !== ultimoTic && !t.fermo && (S.turno.fase === 'risposta' || I)) Suoni.suona('tic');
    ultimoTic = s;
    if (I && scena.querySelector('.tondo')) cerchio();
  }
  function cerchio() {
    var I = S.intesa, el = scena.querySelector('.tondo');
    var ms = I.fase === 'corre' && S.timer ? secondi() : I.restante;
    testo(el, I.fase === 'via' && S.timer ? String(Math.ceil(secondi() / 1000)) : String(Math.ceil(ms / 1000)));
    el.classList.toggle('voce', I.fase !== 'corre');
    var g = $('f-t');
    if (g) for (var i = 1; i < 3; i++) { g.childNodes[i].style.transition = 'none'; g.childNodes[i].style.strokeDashoffset = 1 - ms / (I.secondi * 1000); }
  }
  setInterval(cifre, 100);

  // ───────────── animazioni ─────────────
  function vola(sq, importo) {
    var el = document.createElement('div');
    el.className = 'volo';
    el.style.color = colore(sq);
    el.textContent = '+' + euro(importo);
    palco.appendChild(el);
    void el.offsetWidth;
    el.style.transform = 'translate(' + (sq ? 300 : -900) + 'px, -760px) scale(.6)';
    el.style.opacity = '0';
    setTimeout(function () { el.remove(); }, 900);
  }

  function festa() {
    var c = $('festa'), x = c.getContext('2d'), pezzi = [], fineFesta = Date.now() + 9000;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    c.hidden = false;
    var colori = S.finale.vincitrice === null ? [S.squadre[0].colore, S.squadre[1].colore] : [colore(S.finale.vincitrice), '#ffe3b0', '#fffaf0'];
    // Coriandoli di filo: piccoli tratti luminosi che cadono ondeggiando.
    for (var i = 0; i < 90; i++) pezzi.push({ x: Math.random() * 960, y: -Math.random() * 540, v: 1.4 + Math.random() * 2, f: Math.random() * 6, l: 12 + Math.random() * 22, c: colori[i % colori.length] });
    (function giro() {
      if (c.hidden) return;
      x.clearRect(0, 0, 960, 540);
      x.lineWidth = 3; x.lineCap = 'round';
      var resta = Date.now() < fineFesta;
      pezzi.forEach(function (p) {
        p.y += p.v; p.f += 0.05;
        if (p.y > 560 && resta) p.y = -20;
        var a = Math.sin(p.f) * 14;
        x.strokeStyle = p.c;
        x.beginPath(); x.moveTo(p.x + a, p.y); x.quadraticCurveTo(p.x - a, p.y + p.l / 2, p.x + a / 2, p.y + p.l); x.stroke();
      });
      if (resta || pezzi.some(function (p) { return p.y < 560; })) requestAnimationFrame(giro); else c.hidden = true;
    })();
  }

  function fx(m) {
    Suoni.suona(m.nome, m);
    if (m.nome === 'giusta' && m.euro) vola(m.squadra, m.euro);
    if (m.nome === 'prenota') { var el = $('sq' + m.squadra); rianima(el.querySelector('.nome'), 'scossa'); }
  }

  // ───────────── menu e telecomando ─────────────
  function apriMenu() { menuAperto = true; manda({ t: 'impostazioni' }); if (S && inPartita() && !S.pausa) comando('pausa'); disegnaMenu(); }
  function chiudiMenu(riprendi) { menuAperto = false; $('menu').hidden = true; if (riprendi && S && S.pausa) comando('riprendi'); var b = $('bImp'); if (b) b.focus(); }
  function inPartita() { return S.scena !== 'lobby' && S.scena !== 'finale'; }
  function disegnaMenu() {
    var d = dettagli, g = S && inPartita(), voci = [];
    voci.push(['Torna al gioco', function () { chiudiMenu(true); }]);
    if (g) {
      voci.push(['Salta questa manche', function () { chiudiMenu(false); comando('salta'); }]);
      voci.push(['Termina la partita', function () { chiudiMenu(false); comando('termina'); }]);
    }
    voci.push(['Suoni: ' + (Suoni.volume() === 1 ? 'normali' : Suoni.volume() ? 'bassi' : 'spenti'), function () { Suoni.volume(Suoni.volume() === 1 ? 0.4 : Suoni.volume() ? 0 : 1); disegnaMenu(); Suoni.suona('lettera'); }]);
    voci.push(['Azzera contenuti usati', function () { manda({ t: 'azzera' }); }]);
    var prima = [].indexOf.call($('menu').querySelectorAll('button'), document.activeElement);
    var h = '<h1>Impostazioni</h1><div class="voci">' + voci.map(function (v) { return '<button>' + esc(v[0]) + '</button>'; }).join('') + '</div><div class="info">';
    if (d) {
      h += '<p>Per aggiungere canzoni apri da un browser:<br><b>' + esc(d.indirizzi[0].replace('http://', '')) + '/musica</b></p><p>Codice</p><div class="codice">' + d.codice + '</div><p>' +
        (d.canzoni === 1 ? '1 canzone pronta' : d.canzoni + ' canzoni pronte') + (d.problemi.length ? '. Da correggere: ' + esc(d.problemi.slice(0, 2).join('; ')) : '') + '</p><p>Contenuti ancora da vedere: ' +
        Object.keys(d.rimasti).map(function (k) { return 'manche ' + k + ' <b>' + d.rimasti[k].liberi + '</b>'; }).join(', ') + '</p>' +
        (d.indirizzi.length > 1 ? '<p>Altri indirizzi: ' + esc(d.indirizzi.slice(1, 3).join(', ').replace(/http:\/\//g, '')) + '</p>' : '') + (d.avvisi.length ? '<p>Attenzione: ' + esc(d.avvisi[0]) + '</p>' : '');
    }
    var m = $('menu');
    m.innerHTML = h + '</div>';
    m.hidden = false;
    var b = m.querySelectorAll('button');
    voci.forEach(function (v, i) { b[i].onclick = v[1]; });
    b[Math.max(0, Math.min(prima, b.length - 1))].focus();
  }

  function ok() {
    if (!S) return;
    if (S.pausa) comando('riprendi');
    else if (S.scena === 'regole' || S.scena === 'riepilogo') comando('avanti');
    else if (S.scena === 'finale') comando('lobby');
    else if (S.intesa) comando(S.intesa.fase === 'preparazione' ? 'avanti' : 'stop');
  }
  function indietro() { if (menuAperto) chiudiMenu(true); else apriMenu(); }
  window.reazioneIndietro = indietro; // tasto Indietro del telecomando, nell'app per Android TV

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    Suoni.avvia();
    if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'm' || k === 'M') { e.preventDefault(); indietro(); return; }
    var bottoni = [].slice.call((menuAperto ? $('menu') : scena).querySelectorAll('button:not([disabled])'));
    if (/^Arrow/.test(k)) {
      e.preventDefault();
      if (!bottoni.length) return;
      var i = bottoni.indexOf(document.activeElement);
      bottoni[(i + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1) + bottoni.length) % bottoni.length].focus();
    } else if ((k === 'Enter' || k === ' ') && bottoni.indexOf(document.activeElement) < 0) { e.preventDefault(); if (!e.repeat) ok(); }
  });
  document.addEventListener('mousemove', function () { document.body.classList.add('mouse'); });
  document.addEventListener('click', function (e) {
    Suoni.avvia();
    if (menuAperto || e.target.tagName === 'BUTTON') return;
    ok();
  });

  // ───────────── collegamento ─────────────
  function manda(m) { if (presa && presa.readyState === 1) presa.send(JSON.stringify(m)); }
  function comando(c) { manda({ t: 'comando', cosa: c }); }
  function collega() {
    presa = new WebSocket('ws://' + location.host + '/ws');
    presa.onopen = function () { ultimoMessaggio = Date.now(); manda({ t: 'tv' }); };
    presa.onmessage = function (e) {
      ultimoMessaggio = Date.now();
      var m = JSON.parse(e.data);
      if (m.t === 'stato') { S = m; disegna(); } else if (m.t === 'fx') { if (S) fx(m); } else if (m.t === 'impostazioni') { dettagli = m; if (menuAperto) disegnaMenu(); }
    };
    presa.onclose = function () {
      $('velo').hidden = false;
      testo($('veloTitolo'), 'Un attimo');
      testo($('veloTesto'), 'La TV si sta ricollegando al gioco…');
      setTimeout(collega, 1000);
    };
  }
  setInterval(function () { manda({ t: 'eco' }); if (presa && presa.readyState === 1 && Date.now() - ultimoMessaggio > 12000) presa.close(); }, 4000);
  setInterval(function () { $('audio').hidden = Suoni.attivo() || !!(S && S.pausa); }, 500);
  (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('800 80px Bricolage'), document.fonts.load('400 40px Atkinson')]) : Promise.resolve()).then(collega, collega);
  Suoni.avvia(); // parte subito dove è permesso, altrimenti al primo tasto
})();
