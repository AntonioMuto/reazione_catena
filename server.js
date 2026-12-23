'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const ws = require('./lib/ws');
const qr = require('./lib/qr');
const { carica } = require('./lib/config');
const { Contenuti } = require('./lib/contenuti');
const { Musica, FILE } = require('./lib/musica');
const { Gioco } = require('./lib/gioco');

const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
};
const PAGINE = { '/': 'telefono.html', '/tv': 'tv.html', '/musica': 'musica.html' };
const MASSIMO_FILE = 15 * 1024 * 1024;

// Indirizzo da far aprire ai telefoni: prima le reti di casa, per ultime le schede virtuali.
function indirizzi() {
  let reti = {};
  try { reti = os.networkInterfaces(); } catch (e) { /* alcune TV non lo permettono */ }
  const lista = [];
  for (const nome of Object.keys(reti)) {
    for (const r of reti[nome]) {
      if (r.internal || (r.family !== 'IPv4' && r.family !== 4) || r.address.startsWith('169.254.')) continue;
      const finta = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|tailscale|zerotier|^tun|^tap|^utun|vpn|^br-|rmnet/i.test(nome);
      lista.push({ ip: r.address, peso: (finta ? 10 : 0) + (r.address.startsWith('192.168.') ? 0 : /^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(r.address) ? 1 : 5) });
    }
  }
  lista.sort((a, b) => a.peso - b.peso);
  const ip = lista.map((x) => x.ip);
  return ip.length ? ip : [process.env.REAZIONE_IP || 'localhost'];
}

function avvia(opzioni) {
  const o = opzioni || {};
  const radice = o.radice || __dirname;
  const dati = o.dati || process.env.REAZIONE_DATI || path.join(radice, 'dati');
  const letta = carica(path.join(radice, 'config.json'));
  const config = o.config || letta.config;
  const contenuti = new Contenuti(path.join(radice, 'contenuti'), path.join(dati, 'usati.json'), o.casuale);
  const musica = new Musica([
    { percorso: o.musicaAssets || path.join(radice, 'assets', 'musica'), eliminabile: false },
    { percorso: path.join(dati, 'musica'), eliminabile: true },
  ], config.manche2);
  const codice = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const avvisi = letta.avvisi.concat(contenuti.problemi);
  avvisi.forEach((a) => console.warn('Attenzione:', a));

  const tv = new Set();
  const telefoni = new Map(); // presa -> giocatore
  let porta = 0;

  const gioco = new Gioco({
    config, contenuti, musica, velocita: o.velocita, casuale: o.casuale,
    alCambio() {
      if (tv.size) {
        const v = gioco.vistaTV();
        if (v.scena === 'lobby') v.indirizzo = `http://${indirizzi()[0]}:${porta}`;
        tv.forEach((p) => p.invia(v));
      }
      telefoni.forEach((g, p) => p.invia(gioco.vistaTelefono(g)));
    },
    alFx(m) {
      tv.forEach((p) => p.invia(m));
      telefoni.forEach((_g, p) => p.invia(m));
    },
  });

  const impostazioni = () => ({
    t: 'impostazioni', codice, indirizzi: indirizzi().map((ip) => `http://${ip}:${porta}`),
    canzoni: musica.canzoni.length, problemi: musica.problemi.map((p) => `${p.nome}: ${p.errori[0]}`),
    avvisi, rimasti: contenuti.rimasti(),
  });

  // ───────────── WebSocket ─────────────

  function nuovaPresa(p) {
    let ruolo = null;
    p.on('messaggio', (testo) => {
      let m;
      try { m = JSON.parse(testo); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      if (!ruolo) {
        if (m.t === 'tv') { ruolo = 'tv'; tv.add(p); gioco.tvEntra(); } else if (m.t === 'entra') {
          ruolo = 'telefono';
          const g = gioco.entra(typeof m.id === 'string' ? m.id : null);
          // Lo stesso telefono riapparso su una nuova connessione: la vecchia si chiude.
          telefoni.forEach((altro, q) => { if (altro === g) { telefoni.delete(q); q.chiudi(); } });
          telefoni.set(p, g);
          p.invia({ t: 'benvenuto', id: g.id });
        }
        return;
      }
      if (m.t === 'eco') return p.invia({ t: 'eco' });
      if (ruolo === 'tv') {
        if (m.t === 'impostazioni') p.invia(impostazioni());
        else if (m.t === 'azzera') { contenuti.azzera(); p.invia(impostazioni()); } else if (m.t === 'comando') gioco.comando(m.cosa);
      } else if (telefoni.has(p)) gioco.ricevi(telefoni.get(p), m);
      return undefined;
    });
    p.on('chiusa', () => {
      if (tv.delete(p)) gioco.tvEsce();
      const g = telefoni.get(p);
      if (g) { telefoni.delete(p); gioco.scollega(g); }
    });
  }

  const battito = setInterval(() => {
    [...tv, ...telefoni.keys()].forEach((p) => {
      if (!p.vivo) return p.socket.destroy();
      p.vivo = false;
      return p.ping();
    });
  }, 5000);

  // ───────────── HTTP ─────────────

  const json = (res, stato, dato) => {
    res.writeHead(stato, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(dato));
  };

  const tentativi = { errori: 0, fino: 0 };
  function autorizzato(req, res) {
    if (Date.now() < tentativi.fino) { json(res, 429, { errore: 'Troppi tentativi: riprova fra un minuto.' }); return false; }
    if (req.headers['x-codice'] === codice) { tentativi.errori = 0; return true; }
    if (++tentativi.errori >= 5) { tentativi.errori = 0; tentativi.fino = Date.now() + 60000; }
    json(res, 401, { errore: 'Codice sbagliato. Lo trovi sulla TV, in Impostazioni.' });
    return false;
  }

  function corpo(req, massimo) {
    return new Promise((ok, no) => {
      const parti = [];
      let n = 0;
      req.on('data', (d) => {
        n += d.length;
        if (n > massimo) { no(new Error('File troppo grande (massimo 15 MB).')); req.destroy(); } else parti.push(d);
      });
      req.on('end', () => ok(Buffer.concat(parti)));
      req.on('error', no);
    });
  }

  let invio = null; // un caricamento alla volta: { id, file }
  async function api(req, res, url) {
    if (!autorizzato(req, res)) { req.resume(); return; }
    const azione = url.pathname.slice('/api/musica/'.length);
    if (req.method === 'GET' && azione === 'elenco') {
      musica.scansiona();
      json(res, 200, {
        canzoni: musica.canzoni.map((c) => ({ id: c.id, titolo: c.titolo, artista: c.artista, modalita: c.modalita, eliminabile: c.eliminabile, avvisi: c.avvisi })),
        problemi: musica.problemi,
      });
    } else if (req.method === 'POST' && azione === 'inizia') {
      invio = { id: crypto.randomBytes(8).toString('hex'), file: {} };
      json(res, 200, { id: invio.id });
    } else if (req.method === 'POST' && azione === 'file') {
      const nome = url.searchParams.get('nome');
      const questo = invio;
      if (!questo || url.searchParams.get('id') !== questo.id) return json(res, 409, { errore: 'Caricamento scaduto: ricomincia.' });
      if (!FILE.concat('info.json').includes(nome)) return json(res, 400, { errore: `Nome di file non previsto: ${nome}` });
      questo.file[nome] = await corpo(req, MASSIMO_FILE);
      json(res, 200, { ok: true });
    } else if (req.method === 'POST' && azione === 'fine') {
      if (!invio || url.searchParams.get('id') !== invio.id) return json(res, 409, { errore: 'Caricamento scaduto: ricomincia.' });
      const r = musica.aggiungi(invio.file);
      invio = null;
      json(res, r.errori.length ? 422 : 200, { errori: r.errori, avvisi: r.avvisi, durate: r.durate });
    } else if (req.method === 'POST' && azione === 'elimina') {
      json(res, musica.elimina(url.searchParams.get('id')) ? 200 : 404, {});
    } else json(res, 404, { errore: 'Richiesta sconosciuta' });
    return undefined;
  }

  function invia(req, res, dato, tipo, cache) {
    const testa = { 'Content-Type': tipo, 'Cache-Control': cache || 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Length': dato.length };
    res.writeHead(200, testa);
    res.end(req.method === 'HEAD' ? undefined : dato);
  }

  const server = http.createServer((req, res) => {
    let url;
    try { url = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }
    if (url.pathname.startsWith('/api/musica/')) {
      return api(req, res, url).catch((e) => { if (!res.headersSent) json(res, 400, { errore: e.message }); });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (url.pathname === '/qr.svg') return invia(req, res, Buffer.from(qr.svg(`http://${indirizzi()[0]}:${porta}`)), TIPI['.svg'], 'no-store');
    const brano = /^\/brani\/([0-9a-f]{12})\/([1-7])\.mp3$/.exec(url.pathname);
    if (brano) {
      const b = musica.brano(brano[1], +brano[2]);
      if (b) return invia(req, res, b, 'audio/mpeg', 'no-store');
    } else {
      const nome = PAGINE[url.pathname] || url.pathname.slice(1);
      // Solo nomi semplici dentro public/: niente ".." e niente percorsi nascosti.
      if (/^(font\/)?[\w-]+\.(html|js|css|svg|woff2|txt)$/.test(nome)) {
        try {
          return invia(req, res, fs.readFileSync(path.join(radice, 'public', nome)), TIPI[path.extname(nome)], nome.endsWith('.woff2') ? 'max-age=86400' : null);
        } catch (e) { /* 404 */ }
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Pagina non trovata');
  });
  server.on('upgrade', (req, socket, testa) => {
    // Accetta solo pagine servite da questo stesso indirizzo.
    const origine = req.headers.origin;
    if (!/^\/ws$/.test(req.url) || (origine && origine.replace(/^https?:\/\//, '') !== req.headers.host)) return socket.destroy();
    const p = ws.accetta(req, socket, testa);
    if (p) nuovaPresa(p);
    return undefined;
  });

  return new Promise((ok, no) => {
    let prova = o.porta !== undefined ? o.porta : config.porta;
    let giri = 0;
    server.on('error', (e) => {
      if (e.code === 'EADDRINUSE' && giri++ < 10) server.listen(++prova);
      else no(e);
    });
    server.on('listening', () => {
      porta = server.address().port;
      try {
        fs.mkdirSync(dati, { recursive: true });
        fs.writeFileSync(path.join(dati, 'porta.txt'), String(porta));
      } catch (e) { /* cartella in sola lettura: si gioca lo stesso */ }
      ok({
        porta, codice, gioco, musica, contenuti, config, server,
        ferma() { clearInterval(battito); [...tv, ...telefoni.keys()].forEach((p) => p.chiudi()); server.close(); },
      });
    });
    server.listen(prova);
  });
}

if (require.main === module) {
  avvia().then(({ porta, musica }) => {
    const ip = indirizzi();
    console.log(`\n  REAZIONE è pronto.\n\n  TV        http://${ip[0]}:${porta}/tv\n  Telefoni  http://${ip[0]}:${porta}\n`);
    if (ip.length > 1) console.log(`  Se non si apre, prova: ${ip.slice(1).map((x) => `http://${x}:${porta}`).join('  ')}\n`);
    console.log(`  TV collegata a questo computer: http://localhost:${porta}/tv`);
    console.log(`  Canzoni caricate: ${musica.canzoni.length}\n\n  Per chiudere premi Ctrl+C.\n`);
  }).catch((e) => {
    console.error('\n  Il gioco non parte:', e.message, '\n');
    // L'app per Android TV legge questo file e mostra il motivo sullo schermo.
    if (process.env.REAZIONE_DATI) try { fs.writeFileSync(path.join(process.env.REAZIONE_DATI, 'errore.txt'), e.message); } catch (x) { /* niente da fare */ }
    process.exitCode = 1;
  });
}

module.exports = { avvia, indirizzi };
