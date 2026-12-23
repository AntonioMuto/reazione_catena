'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const ws = require('./lib/ws');
const { Sala, completaConfig, leggiParole } = require('./motore/gioco');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const PAGINE = { '/': 'telefono.html', '/tv': 'tv.html' };

// Indirizzo da far aprire ai telefoni: prima le reti di casa, per ultime le schede virtuali.
function indirizzi() {
  const lista = [];
  const reti = os.networkInterfaces();
  for (const nome of Object.keys(reti)) {
    for (const r of reti[nome]) {
      if (r.internal || (r.family !== 'IPv4' && r.family !== 4) || r.address.startsWith('169.254.')) continue;
      const finta = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|tailscale|zerotier|^tun|^tap|^utun|vpn|^br-/i.test(nome);
      lista.push({ ip: r.address, peso: (finta ? 10 : 0) + (r.address.startsWith('192.168.') ? 0 : /^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(r.address) ? 1 : 5) });
    }
  }
  const ip = lista.sort((a, b) => a.peso - b.peso).map((x) => x.ip);
  return ip.length ? ip : ['localhost'];
}

function leggiJson(file) {
  const testo = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  try { return JSON.parse(testo); } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    throw new Error(`${path.basename(file)} ha un errore di scrittura${m ? ' vicino alla riga ' + testo.slice(0, +m[1]).split('\n').length : ''}: controlla virgole e virgolette.`);
  }
}

function carica(radice) {
  const avvisi = [];
  const config = completaConfig(leggiJson(path.join(radice, 'config.json')), avvisi);
  return { config, parole: leggiParole(leggiJson(path.join(radice, 'parole.json')), avvisi), avvisi };
}

function avvia(opzioni) {
  const o = opzioni || {};
  const usate = path.join(o.dati || path.join(__dirname, 'dati'), 'usate.json');
  let porta = 0;
  const sala = new Sala(Object.assign(carica(__dirname), {
    velocita: o.velocita, casuale: o.casuale,
    nuovoId: () => crypto.randomBytes(12).toString('hex'),
    indirizzi: () => indirizzi().map((ip) => `http://${ip}:${porta}`),
    memoria: {
      leggi() { try { return JSON.parse(fs.readFileSync(usate, 'utf8')); } catch (e) { return []; } },
      scrivi(x) { try { fs.mkdirSync(path.dirname(usate), { recursive: true }); fs.writeFileSync(usate, JSON.stringify(x)); } catch (e) { console.warn('Non riesco a salvare le parole usate:', e.message); } },
    },
  }, o.config ? { config: o.config } : {}));
  sala.o.avvisi.forEach((a) => console.warn('Attenzione:', a));

  const prese = new Set();
  const battito = setInterval(() => prese.forEach((p) => {
    if (!p.vivo) return p.socket.destroy();
    p.vivo = false;
    return p.ping();
  }), 5000);

  const server = http.createServer((req, res) => {
    const strada = req.url.split('?')[0];
    const nome = PAGINE[strada] || strada.slice(1);
    // Solo nomi semplici dentro public/: niente ".." e niente percorsi nascosti.
    if (req.method === 'GET' && /^(font\/)?[\w-]+\.(html|js|css|woff2|txt)$/.test(nome)) {
      try {
        const dato = fs.readFileSync(path.join(__dirname, 'public', nome));
        res.writeHead(200, { 'Content-Type': TIPI[path.extname(nome)], 'Cache-Control': nome.endsWith('.woff2') ? 'max-age=86400' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        return res.end(dato);
      } catch (e) { /* 404 */ }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Pagina non trovata');
  });
  server.on('upgrade', (req, socket, testa) => {
    // Accetta solo pagine servite da questo stesso indirizzo.
    const origine = req.headers.origin;
    if (req.url !== '/ws' || (origine && origine.replace(/^https?:\/\//, '') !== req.headers.host)) return socket.destroy();
    const p = ws.accetta(req, socket, testa);
    if (!p) return undefined;
    prese.add(p);
    p.on('messaggio', (t) => sala.messaggio(p, t));
    p.on('chiusa', () => { prese.delete(p); sala.chiusa(p); });
    return undefined;
  });

  return new Promise((ok, no) => {
    let prova = o.porta !== undefined ? o.porta : sala.o.config.porta;
    let giri = 0;
    server.on('error', (e) => { if (e.code === 'EADDRINUSE' && giri++ < 10) server.listen(++prova); else no(e); });
    server.on('listening', () => {
      porta = server.address().port;
      ok({ porta, sala, gioco: sala.gioco, ferma() { clearInterval(battito); prese.forEach((p) => p.chiudi()); server.close(); } });
    });
    server.listen(prova);
  });
}

if (require.main === module) {
  Promise.resolve().then(() => avvia()).then(({ porta }) => {
    const ip = indirizzi();
    console.log(`\n  INTESA è pronto.\n\n  TV        http://${ip[0]}:${porta}/tv\n  Telefoni  http://${ip[0]}:${porta}\n`);
    if (ip.length > 1) console.log(`  Se non si apre, prova: ${ip.slice(1).map((x) => `http://${x}:${porta}`).join('  ')}\n`);
    console.log(`  TV collegata a questo computer: http://localhost:${porta}/tv\n\n  Per chiudere premi Ctrl+C.\n`);
  }).catch((e) => { console.error('\n  Il gioco non parte:', e.message, '\n'); process.exitCode = 1; });
}

module.exports = { avvia, carica };
