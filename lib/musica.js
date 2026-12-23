'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { analizza } = require('./mp3');
const { senzaAccenti } = require('./testo');
const { controllaCatena, anello, leggiJson } = require('./contenuti');

const FILE = [1, 2, 3, 4, 5, 6, 7].map((n) => `0${n}.mp3`);
const MODALITA = ['sequenza', 'sovrapposti'];

function controllaInfo(info) {
  const err = [];
  if (!info || typeof info !== 'object') return ['info.json non è valido'];
  if (!String(info.titolo || '').trim()) err.push('manca il titolo');
  if (!String(info.artista || '').trim()) err.push("manca l'artista");
  if (info.risposteAccettate !== undefined && !Array.isArray(info.risposteAccettate)) err.push('risposteAccettate deve essere un elenco');
  if (!MODALITA.includes(info.modalita)) err.push('modalita deve essere "sequenza" o "sovrapposti"');
  return err.concat(controllaCatena(info.catena, 7, false));
}

class Musica {
  constructor(cartelle, cfg) {
    this.cartelle = cartelle; // [{ percorso, eliminabile }]
    this.cfg = cfg;
    this.canzoni = [];
    this.problemi = [];
    this.scansiona();
  }

  esamina(dir) {
    const err = [];
    let info = null;
    try { info = leggiJson(path.join(dir, 'info.json')); err.push(...controllaInfo(info)); } catch (e) { err.push(e.message); }
    const durate = [];
    FILE.forEach((f) => {
      const p = path.join(dir, f);
      if (!fs.existsSync(p)) return err.push(`manca ${f}`);
      const d = analizza(fs.readFileSync(p)).durata;
      if (!d) err.push(`${f} non è un MP3 valido`);
      durate.push(d);
    });
    if (info && info.modalita === 'sovrapposti' && durate.length === 7 && durate.every(Boolean)) {
      const scarto = Math.max(...durate) - Math.min(...durate);
      if (scarto > this.cfg.tolleranzaDurata) {
        err.push(`i file sovrapposti devono durare uguale: ${FILE.map((f, i) => `${f} ${durate[i].toFixed(2)}s`).join(', ')}`);
      }
    }
    const avvisi = durate.some((d) => d > this.cfg.secondiMassimiBrano + 0.05)
      ? [`si sentiranno solo i primi ${this.cfg.secondiMassimiBrano} secondi di ogni file`] : [];
    return { info, durate, errori: err, avvisi };
  }

  scansiona() {
    this.canzoni = [];
    this.problemi = [];
    for (const { percorso, eliminabile } of this.cartelle) {
      let nomi = [];
      try { nomi = fs.readdirSync(percorso, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^[._]/.test(d.name)).map((d) => d.name).sort(); } catch (e) { /* cartella assente */ }
      for (const nome of nomi) {
        const dir = path.join(percorso, nome);
        const r = this.esamina(dir);
        if (r.errori.length) { this.problemi.push({ nome, errori: r.errori }); continue; }
        // L'identificativo non rivela il titolo a chi guarda gli indirizzi.
        const id = crypto.createHash('sha1').update((eliminabile ? 'c:' : 'a:') + nome).digest('hex').slice(0, 12);
        this.canzoni.push({
          id, dir, eliminabile, tracce: 7, avvisi: r.avvisi,
          titolo: String(r.info.titolo), artista: String(r.info.artista), modalita: r.info.modalita,
          risposte: [String(r.info.titolo)].concat((r.info.risposteAccettate || []).map(String)),
          catena: r.info.catena.map(anello),
        });
      }
    }
  }

  brano(id, n) {
    const c = this.canzoni.find((x) => x.id === id);
    if (!c || !(n >= 1 && n <= 7)) return null;
    try { return analizza(fs.readFileSync(path.join(c.dir, FILE[n - 1])), this.cfg.secondiMassimiBrano).estratto; } catch (e) { return null; }
  }

  // file: { 'info.json': Buffer, '01.mp3': Buffer, ... }. Scrive solo se tutto è a posto.
  aggiungi(file) {
    const base = this.cartelle.find((c) => c.eliminabile).percorso;
    const prova = path.join(base, '_in-arrivo-' + crypto.randomBytes(4).toString('hex'));
    fs.mkdirSync(prova, { recursive: true });
    try {
      for (const f of FILE.concat('info.json')) if (file[f]) fs.writeFileSync(path.join(prova, f), file[f]);
      const r = this.esamina(prova);
      if (r.errori.length) return r;
      const nome = senzaAccenti(String(r.info.titolo)).replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'brano';
      let dir = path.join(base, nome);
      for (let k = 2; fs.existsSync(dir); k++) dir = path.join(base, `${nome}-${k}`);
      fs.renameSync(prova, dir);
      this.scansiona();
      return r;
    } finally {
      fs.rmSync(prova, { recursive: true, force: true });
    }
  }

  elimina(id) {
    const c = this.canzoni.find((x) => x.id === id && x.eliminabile);
    if (!c) return false;
    fs.rmSync(c.dir, { recursive: true, force: true });
    this.scansiona();
    return true;
  }
}

module.exports = { Musica, FILE };
