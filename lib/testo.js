'use strict';
// Confronto delle risposte: tollerante su forma e battitura, non sul significato.
const ARTICOLI = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'l', 'un', 'uno', 'una']);

// Node per Android è compilato senza tabelle Unicode: lì normalize('NFD') e \p{L}
// non funzionano. Per questo le lettere accentate sono elencate qui.
const ACCENTI = { a: 'àáâãäåā', c: 'çćč', e: 'èéêëēė', i: 'ìíîïī', n: 'ñń', o: 'òóôõöøō', s: 'šś', u: 'ùúûüū', y: 'ýÿ', z: 'žźż' };
const PIANA = new Map(Object.keys(ACCENTI).flatMap((k) => [...ACCENTI[k]].map((c) => [c, k])));
const senzaAccenti = (s) => s.toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[\u00c0-\u017e]/g, (c) => PIANA.get(c) || c);
const eLettera = (c) => /[A-Za-z0-9\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017e]/.test(c);

function normalizza(s) {
  const parole = senzaAccenti(String(s == null ? '' : s))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim().split(' ').filter(Boolean);
  const senza = parole.filter((p) => !ARTICOLI.has(p));
  return (senza.length ? senza : parole).join(' ');
}

// Vero se a e b differiscono al massimo per un errore di battitura:
// una lettera in più, in meno, sbagliata, oppure due vicine scambiate.
function unErrore(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const ra = a.slice(i, a.length - j);
  const rb = b.slice(i, b.length - j);
  if (ra.length <= 1 && rb.length <= 1) return true;
  return ra.length === 2 && rb.length === 2 && ra[0] === rb[1] && ra[1] === rb[0];
}

// vocabolario: parole vere del gioco. Chi scrive "torrente" al posto di
// "corrente" non ha fatto un errore di battitura: ha detto un'altra parola.
function accetta(scritta, valide, lunghezzaMinima, vocabolario) {
  const s = normalizza(scritta);
  if (!s) return false;
  const attaccata = s.replace(/ /g, '');
  const giuste = valide.map(normalizza).filter(Boolean);
  if (giuste.some((g) => g === s || g.replace(/ /g, '') === attaccata)) return true;
  if (vocabolario && vocabolario.has(s)) return false;
  return giuste.some((g) => {
    const u = g.replace(/ /g, '');
    return u.length >= lunghezzaMinima && unErrore(u, attaccata);
  });
}

module.exports = { senzaAccenti, eLettera, normalizza, unErrore, accetta };
