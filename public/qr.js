'use strict';
// Codice QR (modo byte, correzione L, versioni 1-5): basta per un indirizzo di casa.
var QR = (function () {
const DATI = [0, 19, 34, 55, 80, 108];
const CORR = [0, 7, 10, 15, 20, 26];

const EXP = [];
const LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
const per = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function correzione(dati, n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const h = new Array(g.length + 1).fill(0);
    g.forEach((c, k) => { h[k] ^= c; h[k + 1] ^= per(c, EXP[i]); });
    g = h;
  }
  const r = dati.concat(new Array(n).fill(0));
  for (let i = 0; i < dati.length; i++) {
    const f = r[i];
    if (f) g.forEach((c, k) => { r[i + k] ^= per(c, f); });
  }
  return r.slice(dati.length);
}

const MASCHERE = [
  (r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3,
  (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2,
];

function matrice(testo) {
  const byte = testo.split('').map((c) => c.charCodeAt(0)); // gli indirizzi sono solo ASCII
  let v = 1;
  while (v <= 5 && byte.length + 2 > DATI[v]) v++;
  if (v > 5) throw new Error('Indirizzo troppo lungo per il codice QR');

  let bit = '0100' + byte.length.toString(2).padStart(8, '0') + byte.map((b) => b.toString(2).padStart(8, '0')).join('');
  bit += '0000'.slice(0, DATI[v] * 8 - bit.length);
  bit = bit.padEnd(Math.ceil(bit.length / 8) * 8, '0');
  const dati = bit.match(/.{8}/g).map((x) => parseInt(x, 2));
  for (let i = 0; dati.length < DATI[v]; i++) dati.push(i % 2 ? 17 : 236);
  const flusso = dati.concat(correzione(dati, CORR[v])).map((b) => b.toString(2).padStart(8, '0')).join('');

  const n = 17 + 4 * v;
  const m = Array.from({ length: n }, () => new Array(n).fill(null));
  const occhio = (r0, c0) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      if (r0 + r < 0 || c0 + c < 0 || r0 + r >= n || c0 + c >= n) continue;
      const d = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      m[r0 + r][c0 + c] = d === 3 || d <= 1 ? 1 : 0;
    }
  };
  occhio(0, 0); occhio(0, n - 7); occhio(n - 7, 0);
  if (v > 1) {
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
      m[n - 7 + r][n - 7 + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1 ? 1 : 0;
    }
  }
  for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = i % 2 ? 0 : 1;

  const formato = (k, valore) => {
    // Le 15 posizioni della prima copia e della seconda.
    const a = k < 6 ? [k, 8] : k < 8 ? [k + 1, 8] : k === 8 ? [8, 7] : [8, 14 - k];
    const b = k < 8 ? [8, n - 1 - k] : [n - 15 + k, 8];
    m[a[0]][a[1]] = valore;
    m[b[0]][b[1]] = valore;
  };
  for (let k = 0; k < 15; k++) formato(k, 0);
  m[n - 8][8] = 1;

  const libere = [];
  for (let c = n - 1, su = true; c > 0; c -= 2, su = !su) {
    if (c === 6) c--;
    for (let k = 0; k < n; k++) {
      const r = su ? n - 1 - k : k;
      for (const cc of [c, c - 1]) if (m[r][cc] === null) libere.push([r, cc]);
    }
  }

  let migliore = null;
  MASCHERE.forEach((f, num) => {
    libere.forEach(([r, c], i) => { m[r][c] = (flusso[i] === '1' ? 1 : 0) ^ (f(r, c) === 0 ? 1 : 0); });
    let resto = (1 << 3 | num) << 10; // livello L = 01
    const base = resto;
    for (let i = 14; i >= 10; i--) if (resto >> i & 1) resto ^= 0x537 << (i - 10);
    const fmt = (base | resto) ^ 0x5412;
    for (let k = 0; k < 15; k++) formato(k, fmt >> k & 1);
    let pena = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = m[r][c];
      if (c < n - 4 && [1, 2, 3, 4].every((d) => m[r][c + d] === x)) pena++;
      if (r < n - 4 && [1, 2, 3, 4].every((d) => m[r + d][c] === x)) pena++;
      if (r < n - 1 && c < n - 1 && m[r + 1][c] === x && m[r][c + 1] === x && m[r + 1][c + 1] === x) pena += 3;
    }
    if (!migliore || pena < migliore.pena) migliore = { pena, m: m.map((x) => x.slice()) };
  });
  return migliore.m;
}

return {
  matrice: matrice,
  svg: function (testo) {
    const m = matrice(testo), n = m.length + 8;
    let d = '';
    m.forEach((riga, r) => riga.forEach((x, c) => { if (x) d += `M${c + 4} ${r + 4}h1v1h-1z`; }));
    return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="Codice QR per collegare i telefoni"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#120E26"/></svg>`;
  },
};
})();
if (typeof module !== 'undefined') module.exports = QR;
