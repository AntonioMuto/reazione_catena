'use strict';
// WebSocket minimo (RFC 6455), senza dipendenze: messaggi di testo brevi.
const crypto = require('crypto');
const http = require('http');
const { EventEmitter } = require('events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MASSIMO = 1024 * 1024;

class Presa extends EventEmitter {
  // cliente=true: i messaggi inviati vanno mascherati, come vuole il protocollo.
  constructor(socket, cliente, massimo) {
    super();
    this.socket = socket;
    this.cliente = !!cliente;
    this.massimo = massimo || MASSIMO;
    this.aperta = true;
    this.vivo = true;
    this.buf = Buffer.alloc(0);
    this.parti = [];
    socket.setNoDelay(true);
    socket.on('data', (d) => this._dati(d));
    // Le prese HTTP restano mezze aperte: senza 'end' la caduta si noterebbe tardi.
    socket.on('end', () => this._fine());
    socket.on('close', () => this._fine());
    socket.on('error', () => this._fine());
  }

  _fine() {
    if (!this.aperta) return;
    this.aperta = false;
    this.socket.destroy();
    this.emit('chiusa');
  }

  _dati(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.aperta && this._messaggio());
  }

  _messaggio() {
    const b = this.buf;
    if (b.length < 2) return false;
    const fin = b[0] & 0x80;
    const op = b[0] & 0x0f;
    const mascherato = b[1] & 0x80;
    let n = b[1] & 0x7f;
    let i = 2;
    if (n === 126) {
      if (b.length < 4) return false;
      n = b.readUInt16BE(2);
      i = 4;
    } else if (n === 127) {
      if (b.length < 10) return false;
      n = b.readUInt32BE(2) * 4294967296 + b.readUInt32BE(6);
      i = 10;
    }
    if (n > this.massimo) { this._fine(); return false; }
    const inizio = i + (mascherato ? 4 : 0);
    if (b.length < inizio + n) return false;
    const corpo = Buffer.from(b.slice(inizio, inizio + n));
    if (mascherato) for (let k = 0; k < n; k++) corpo[k] ^= b[i + (k & 3)];
    this.buf = b.slice(inizio + n); // non subarray: il Node delle TV più vecchie perderebbe i metodi di Buffer
    this.vivo = true;

    if (op === 8) { this._invia(8, Buffer.alloc(0)); this._fine(); return false; }
    if (op === 9) { this._invia(10, corpo); return true; }
    if (op === 10) return true;
    this.parti.push(corpo);
    if (this.parti.reduce((s, p) => s + p.length, 0) > this.massimo) { this._fine(); return false; }
    if (fin) {
      const testo = Buffer.concat(this.parti).toString('utf8');
      this.parti = [];
      this.emit('messaggio', testo);
    }
    return true;
  }

  _invia(op, corpo) {
    if (!this.aperta) return;
    const n = corpo.length;
    let testa;
    if (n < 126) testa = Buffer.from([0x80 | op, n]);
    else if (n < 65536) { testa = Buffer.alloc(4); testa[1] = 126; testa.writeUInt16BE(n, 2); }
    else { testa = Buffer.alloc(10); testa[1] = 127; testa.writeUInt32BE(0, 2); testa.writeUInt32BE(n, 6); }
    testa[0] = 0x80 | op;
    if (this.cliente) {
      testa[1] |= 0x80;
      const m = crypto.randomBytes(4);
      corpo = Buffer.from(corpo);
      for (let k = 0; k < n; k++) corpo[k] ^= m[k & 3];
      testa = Buffer.concat([testa, m]);
    }
    this.socket.write(Buffer.concat([testa, corpo]));
  }

  invia(oggetto) { this._invia(1, Buffer.from(JSON.stringify(oggetto))); }
  ping() { this._invia(9, Buffer.alloc(0)); }
  chiudi() { this._invia(8, Buffer.alloc(0)); this._fine(); }
}

function accetta(req, socket, testa) {
  const chiave = req.headers['sec-websocket-key'];
  if (!chiave) { socket.destroy(); return null; }
  const firma = crypto.createHash('sha1').update(chiave + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + firma + '\r\n\r\n');
  const p = new Presa(socket, false, 8192);
  if (testa && testa.length) setImmediate(() => p._dati(testa));
  return p;
}

// Usato soltanto dai test, per simulare i telefoni.
function collega(porta, percorso) {
  return new Promise((ok, no) => {
    const r = http.request({
      host: '127.0.0.1', port: porta, path: percorso || '/ws',
      headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64') },
    });
    r.on('upgrade', (_res, socket, testa) => {
      const p = new Presa(socket, true);
      ok(p);
      if (testa.length) setImmediate(() => p._dati(testa));
    });
    r.on('error', no);
    r.end();
  });
}

module.exports = { accetta, collega };
