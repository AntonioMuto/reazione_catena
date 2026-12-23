'use strict';
const fs = require('fs');
const path = require('path');
const { normalizza } = require('./testo');

const TIPI = {
  1: { file: 'manche1-parola-nascosta.json', campo: 'parole', id: (x) => x.parola },
  2: { file: 'manche2-filo-musicale.json', campo: 'catene', id: (x) => x.id },
  3: { file: 'manche3-indizi-a-scalare.json', campo: 'misteri', id: (x) => x.risposta },
  4: { file: 'manche4-parola-che-lega.json', campo: 'catene', id: (x) => x.id },
  5: { file: 'manche5-cinque-indizi.json', campo: 'giochi', id: (x) => x.risposta },
  6: { file: 'manche6-intesa.json', campo: 'parole', id: (x) => x },
};

function leggiJson(file) {
  let testo;
  try { testo = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
    throw new Error(`Non trovo il file ${file}`);
  }
  try { return JSON.parse(testo); } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    const riga = m ? ` vicino alla riga ${testo.slice(0, +m[1]).split('\n').length}` : '';
    throw new Error(`Il file ${path.basename(file)} ha un errore di scrittura${riga}: controlla virgole e virgolette.`);
  }
}

// Una catena può essere scritta con oggetti completi o con semplici parole.
const anello = (x) => (typeof x === 'string'
  ? { parola: x.trim(), sinonimi: [], spiegazione: '' }
  : { parola: String((x && x.parola) || '').trim(), sinonimi: (x && x.sinonimi) || [], spiegazione: String((x && x.spiegazione) || '') });

function controllaCatena(c, lunghezza, conSpiegazione) {
  if (!Array.isArray(c)) return ['manca la catena'];
  const err = [];
  const a = c.map(anello);
  if (a.length !== lunghezza) err.push(`la catena ha ${a.length} parole invece di ${lunghezza}`);
  const viste = new Set();
  a.forEach((x, i) => {
    const n = normalizza(x.parola);
    if (!n) return err.push(`la parola ${i + 1} è vuota`);
    if (viste.has(n)) err.push(`"${x.parola}" è ripetuta`);
    viste.add(n);
    if (i && conSpiegazione && !x.spiegazione) err.push(`manca la spiegazione di "${x.parola}"`);
    (Array.isArray(x.sinonimi) ? x.sinonimi : []).forEach((s) => {
      if (normalizza(s)[0] !== n[0]) err.push(`il sinonimo "${s}" non comincia come "${x.parola}"`);
    });
  });
  return err;
}

const CONTROLLI = {
  1: (x) => [
    !x.parola && 'manca la parola', !x.definizione && 'manca la definizione',
    x.parola && x.parola.length > 13 && 'la parola supera 13 lettere',
    x.parola && x.definizione && normalizza(x.definizione).split(' ').includes(normalizza(x.parola)) && 'la definizione contiene la parola',
  ],
  2: (x) => controllaCatena(x.catena, 7, true).concat(!x.id && 'manca id'),
  3: (x) => [
    !x.risposta && 'manca la risposta', !['cosa', 'luogo', 'azione'].includes(x.tipo) && 'tipo deve essere cosa, luogo o azione',
    ...['quando', 'dove', 'come', 'perche'].map((k) => !x[k] && `manca "${k}"`),
    x.risposta && ['quando', 'dove', 'come', 'perche'].some((k) => normalizza(x[k]).includes(normalizza(x.risposta))) && 'un indizio contiene la risposta',
  ],
  4: (x) => controllaCatena(x.catena, 8, true).concat(!x.id && 'manca id'),
  5: (x) => [
    !x.risposta && 'manca la risposta', !x.spiegazione && 'manca la spiegazione',
    (!Array.isArray(x.indizi) || x.indizi.length !== 5) && 'servono 5 indizi',
    (x.indizi || []).some((i) => normalizza(i) === normalizza(x.risposta)) && 'un indizio è uguale alla risposta',
  ],
  6: (x) => [(typeof x !== 'string' || !/^\S+$/.test(x)) && 'serve una parola sola'],
};

function mescola(a, casuale) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const k = Math.floor((casuale || Math.random)() * (i + 1));
    [r[i], r[k]] = [r[k], r[i]];
  }
  return r;
}

class Contenuti {
  constructor(cartella, fileUsati, casuale) {
    this.fileUsati = fileUsati;
    this.casuale = casuale || Math.random;
    this.problemi = [];
    this.archivio = {};
    this.vocabolario = new Set();
    for (const t of Object.keys(TIPI)) {
      const { file, campo, id } = TIPI[t];
      const voci = leggiJson(path.join(cartella, file))[campo];
      if (!Array.isArray(voci)) throw new Error(`Nel file ${file} manca l'elenco "${campo}".`);
      const visti = new Set();
      this.archivio[t] = voci.filter((x, i) => {
        const err = (x ? CONTROLLI[t](x) : ['voce vuota']).filter(Boolean);
        const k = !err.length && normalizza(id(x));
        if (k && visti.has(k)) err.push('voce ripetuta');
        visti.add(k);
        if (err.length) this.problemi.push(`${file}, voce ${i + 1} (${(x && id(x)) || '?'}): ${err.join('; ')}`);
        return !err.length;
      });
      this.archivio[t].forEach((x) => {
        const p = x.catena ? x.catena.map((y) => anello(y).parola) : [id(x)].concat(x.indizi || []);
        p.forEach((q) => this.vocabolario.add(normalizza(q)));
      });
    }
    this.usati = {};
    try { this.usati = JSON.parse(fs.readFileSync(fileUsati, 'utf8')) || {}; } catch (e) { /* prima partita */ }
  }

  _salva() {
    if (!this.fileUsati) return;
    try {
      fs.mkdirSync(path.dirname(this.fileUsati), { recursive: true });
      fs.writeFileSync(this.fileUsati, JSON.stringify(this.usati));
    } catch (e) { console.warn('Non riesco a salvare i contenuti usati:', e.message); }
  }

  _pesca(chiave, voci, idDi, n) {
    const usati = new Set(this.usati[chiave] || []);
    let scelte = mescola(voci.filter((x) => !usati.has(idDi(x))), this.casuale).slice(0, n);
    if (scelte.length < n && voci.length) {
      // Finiti: si ricomincia, senza ripetere quelli appena presi.
      usati.clear();
      const altre = mescola(voci.filter((x) => !scelte.includes(x)), this.casuale);
      scelte = scelte.concat(altre.slice(0, n - scelte.length));
    }
    scelte.forEach((x) => usati.add(idDi(x)));
    this.usati[chiave] = [...usati];
    this._salva();
    return scelte;
  }

  prendi(tipo, n) { return this._pesca(tipo, this.archivio[tipo], TIPI[tipo].id, n); }

  // Manche 2: prima le canzoni mai usate, poi le catene; finito tutto si ricomincia.
  prendiFilo(canzoni) {
    const id = (x) => (x.tracce ? 'canzone:' : 'catena:') + x.id;
    const catene = this.archivio[2];
    let usati = this.usati[2] || [];
    const libere = (voci) => voci.filter((x) => !usati.includes(id(x)));
    if (!libere(canzoni).length && !libere(catene).length) usati = [];
    const gruppo = libere(canzoni).length ? libere(canzoni) : libere(catene);
    const scelta = mescola(gruppo, this.casuale)[0];
    if (scelta) { this.usati[2] = usati.concat(id(scelta)); this._salva(); }
    return scelta;
  }

  azzera() { this.usati = {}; this._salva(); }

  rimasti() {
    const r = {};
    for (const t of Object.keys(TIPI)) {
      const u = new Set((this.usati[t] || []).map((x) => x.replace(/^catena:/, '')));
      r[t] = { liberi: this.archivio[t].filter((x) => !u.has(TIPI[t].id(x))).length, totale: this.archivio[t].length };
    }
    return r;
  }
}

module.exports = { Contenuti, controllaCatena, anello, leggiJson, mescola };
