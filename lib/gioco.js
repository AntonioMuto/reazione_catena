'use strict';
const crypto = require('crypto');
const { Orologio } = require('./orologio');
const { accetta, eLettera } = require('./testo');
const { mescola, anello } = require('./contenuti');

const COLORI = ['#FF7A6B', '#35D9C6', '#FFCB47', '#B9A0FF', '#A9E25C', '#FF8FCB', '#62BEFF', '#FF9F45'];
const NOMI = ['Scintille', 'Comete'];
const NOMI_MANCHE = ['', 'Parola nascosta', 'Filo musicale', 'Indizi a scalare', 'Parola che lega', 'Cinque indizi, una parola', 'Intesa'];
const TIPO_INDIZIO = ['quando', 'dove', 'come', 'perche'];
const ETICHETTA = { quando: 'Quando', dove: 'Dove', come: 'Come', perche: 'Perché' };

const euro = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';

// Ferma la manche o la partita in corso, ovunque si trovi.
class Interruzione extends Error {
  constructor(cosa) { super('interruzione: ' + cosa); this.cosa = cosa; }
}

class Gioco {
  constructor({ config, contenuti, musica, alCambio, alFx, velocita, casuale }) {
    this.cfg = config;
    this.contenuti = contenuti;
    this.musica = musica;
    this.alCambio = alCambio || (() => {});
    this.alFx = alFx || (() => {});
    this.casuale = casuale || Math.random;
    this.orologio = new Orologio(velocita);
    this.giocatori = new Map();
    this.squadre = NOMI.map((nome, i) => ({ nome, colore: COLORI[i], euro: 0 }));
    this.n = 0; // numero della domanda: scarta le pressioni arrivate in ritardo
    this.attesa = null;
    this.pausa = null;
    this.tv = 0;
    this._lobby();
  }

  _lobby() {
    this.scena = 'lobby';
    this.manche = 0;
    this.tavolo = null;
    this.turno = { fase: 'ferma', squadra: null };
    this.messaggio = null;
    this.timer = null;
    this.intesa = null;
    this.pronte = [false, false];
    this.squadraExtra = null;
    this.finale = null;
    this.pausa = null;
    this.orologio.riprendi();
  }

  cambia() {
    if (this._programmato) return;
    this._programmato = true;
    setImmediate(() => { this._programmato = false; this.alCambio(); });
  }

  fx(nome, dati) { this.alFx(Object.assign({ t: 'fx', nome }, dati)); }

  // ───────────── telefoni ─────────────

  entra(id) {
    let p = id && this.giocatori.get(id);
    if (!p) {
      p = { id: crypto.randomBytes(12).toString('hex'), squadra: null, connesso: true };
      this.giocatori.set(p.id, p);
    }
    p.connesso = true;
    this._ricontrolla();
    this.cambia();
    return p;
  }

  scollega(p) {
    p.connesso = false;
    if (this.scena === 'lobby' && p.squadra === null) this.giocatori.delete(p.id);
    this._sorveglia();
    this.cambia();
  }

  tvEntra() { this.tv++; this._ricontrolla(); this.cambia(); }
  tvEsce() { this.tv--; this._sorveglia(); this.cambia(); }

  telefoni(sq) {
    return [...this.giocatori.values()].filter((p) => p.connesso && (p.squadra === sq || p.squadra === 'entrambe'));
  }

  conduttore() { return [...this.giocatori.values()].find((p) => p.connesso && p.squadra === 'conduttore') || null; }

  _mancante() {
    if (this._avevaTv && !this.tv) return { motivo: 'tv' };
    const s = [0, 1].find((x) => !this.telefoni(x).length);
    return s === undefined ? null : { motivo: 'telefono', squadra: s };
  }

  _inPartita() { return this.scena !== 'lobby' && this.scena !== 'finale'; }

  // Se una squadra resta senza telefoni (o la TV sparisce) il gioco si ferma da solo.
  _sorveglia() {
    clearTimeout(this._guardia);
    this._avevaTv = this._avevaTv || this.tv > 0;
    this._guardia = setTimeout(() => {
      const m = this._mancante();
      if (this._inPartita() && !this.pausa && m) this._pausa(m);
    }, this.cfg.secondiPrimaDiPausaPerScollegamento * 1000 / this.orologio.velocita);
    if (this._guardia.unref) this._guardia.unref();
  }

  _ricontrolla() {
    if (this.tv) this._avevaTv = true;
    if (!this.pausa || this.pausa.motivo === 'comando') return;
    const m = this._mancante();
    if (m) { this.pausa = m; this.cambia(); } else this._riprendi();
  }

  _pausa(p) { this.pausa = p; this.orologio.pausa(); this.fx('pausa'); this.cambia(); }
  _riprendi() { this.pausa = null; this.orologio.riprendi(); this.fx('riprendi'); this.cambia(); }

  mia(p, sq) { return p.squadra === sq || p.squadra === 'entrambe'; }

  // ───────────── messaggi in arrivo ─────────────

  ricevi(p, m) {
    const g = this.giocatori.get(p.id) || p;
    const sq = g.squadra === 'entrambe' ? (m.squadra === 1 ? 1 : 0) : g.squadra;
    const inSquadra = sq === 0 || sq === 1;
    switch (m.t) {
      case 'squadra': return this._scegliSquadra(g, m.squadra);
      case 'nome':
        if (!inSquadra || this.scena !== 'lobby') return undefined;
        this.squadre[sq].nome = String(m.nome || '').replace(/[^A-Za-z0-9\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017e '!.&-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) || NOMI[sq];
        return this.cambia();
      case 'colore':
        if (inSquadra && this.scena === 'lobby' && COLORI.includes(m.colore) && this.squadre[1 - sq].colore !== m.colore) {
          this.squadre[sq].colore = m.colore;
          this.cambia();
        }
        return undefined;
      case 'avvia': return g.squadra !== null ? this.avvia() : undefined;
      case 'lobby': if (this.scena === 'finale' && g.squadra !== null) { this._lobby(); this.cambia(); } return undefined;
      case 'comando': return g.squadra === 'conduttore' ? this.comando(m.cosa) : undefined;
      default:
    }
    if (this.pausa) return undefined;
    if (m.t === 'giudizio') {
      if (['giusta', 'sbagliata', 'infrazione'].includes(m.valore) && this.giudice() === g) this._evento({ tipo: 'giudizio', valore: m.valore, n: m.n });
      return undefined;
    }
    if (!inSquadra) return undefined;
    if (m.t === 'pronto') return this._pronto(g, sq);
    if (m.t === 'ruolo') return this._ruolo(g, sq, m.ruolo);
    if (m.t === 'prenota') return this._evento({ tipo: 'prenota', squadra: sq, n: m.n });
    if (m.t === 'risposta' || m.t === 'lascia') {
      const s = g.squadra === 'entrambe' ? this.turno.squadra : sq;
      return this._evento({ tipo: m.t, squadra: s, testo: String(m.testo || '').slice(0, 60), n: m.n });
    }
    if (m.t === 'stop' || m.t === 'passo') {
      const I = this.intesa;
      if (I && this.mia(g, I.squadra) && this.ruoli(g).inGioco) this._evento({ tipo: m.t, n: m.n });
    }
    return undefined;
  }

  // Comandi dal telecomando della TV o dal conduttore.
  comando(cosa) {
    if (cosa === 'pausa' && this._inPartita() && !this.pausa) this._pausa({ motivo: 'comando' });
    else if (cosa === 'riprendi' && this.pausa) this._riprendi();
    else if (cosa === 'avanti' && !this.pausa) this._evento({ tipo: 'avanti' });
    else if (cosa === 'stop' && !this.pausa && this.intesa) this._evento({ tipo: 'stop', n: this.n });
    else if (cosa === 'salta' && this._inPartita()) this._interrompi('manche');
    else if (cosa === 'termina' && this._inPartita()) this._interrompi('partita');
    else if (cosa === 'avvia') this.avvia();
    else if (cosa === 'lobby' && this.scena === 'finale') { this._lobby(); this.cambia(); }
  }

  _scegliSquadra(g, s) {
    if (![0, 1, 'entrambe', 'conduttore', null].includes(s)) return;
    // Nell'Intesa non si cambia squadra: servirebbe solo a sbirciare la parola.
    if (this.manche === 6 && this._inPartita() && g.squadra !== null && !(this.pausa && this.pausa.motivo === 'telefono' && s === 'entrambe' && !this._indovino(g))) return;
    if (s === 'conduttore' && this.conduttore() && this.conduttore() !== g) return;
    g.squadra = s;
    this._ricontrolla();
    if (!this.pausa) this._sorveglia();
    this.cambia();
  }

  puoAvviare() { return this.scena === 'lobby' && this.telefoni(0).length > 0 && this.telefoni(1).length > 0; }

  avvia() {
    if (!this.puoAvviare()) return;
    this.squadre.forEach((s) => { s.euro = 0; });
    this.partitaInCorso = this._partita();
  }

  // ───────────── attese ─────────────
  // Il gioco è una sequenza di passi: in ogni momento c'è una sola attesa,
  // chiusa dal tempo oppure dal primo evento valido.

  _attendi(ms, filtro) {
    return new Promise((ok, no) => {
      const chiudi = (f) => (v) => {
        if (this.attesa !== a) return;
        this.orologio.annulla(a.sveglia);
        this.attesa = null;
        f(v);
      };
      const a = { filtro, ok: chiudi(ok), no: chiudi(no) };
      this.attesa = a;
      if (ms !== null) a.sveglia = this.orologio.sveglia(ms, () => a.ok(null));
    });
  }

  _evento(e) {
    const a = this.attesa;
    if (a && a.filtro && a.filtro(e)) a.ok(e);
  }

  _interrompi(cosa) {
    if (this.pausa) this._riprendi();
    if (this.attesa) this.attesa.no(new Interruzione(cosa));
  }

  _conta(ms) { this.timer = ms === null ? null : { fine: this.orologio.ora() + ms, durata: ms }; }

  async _respiro(secondi) { this.timer = null; this.cambia(); await this._attendi(secondi * 1000); }

  // ───────────── partita ─────────────

  async _partita() {
    try {
      this._sorveglia();
      for (let n = 1; n <= 6; n++) {
        this.manche = n;
        try {
          await this._regole(n);
          this.scena = 'gioco';
          await this['_manche' + n]();
          if (n < 6) await this._riepilogo();
        } catch (e) {
          if (e instanceof Interruzione && e.cosa === 'partita') throw e;
          if (!(e instanceof Interruzione)) console.error(`Errore nella manche ${n}, passo oltre:`, e);
        }
      }
      this._fine();
    } catch (e) {
      if (!(e instanceof Interruzione)) console.error(e);
      this._lobby();
      this.cambia();
    }
  }

  testoRegole(n) {
    const c = this.cfg;
    const r = c.secondiRisposta;
    return [null,
      { righe: [`Leggete la definizione: ogni ${c.manche1.secondiPerLettera} secondi appare una lettera.`, `Chi prenota per primo ha ${r} secondi per scrivere.`, `Ogni parola vale ${euro(c.manche1.euro)}.`], esempio: '«Ha i denti ma non morde» = PETTINE' },
      { righe: ['Sette parole legate a due a due: vedete solo le iniziali.', `Prenotate e completate il filo: ${euro(c.manche2.euroParola)} a parola.`, this.musica && this.musica.canzoni.length ? `Ogni parola accende un pezzo di canzone: il titolo vale ${euro(c.manche2.euroTitolo)}.` : 'Se nessuno la trova, appare una lettera in più.'], esempio: 'LETTO, C… = CUSCINO, P… = PIUME' },
      { righe: ['Quattro indizi, dal più vago al più chiaro.', `Prima indovinate, più vale: da ${euro(c.manche3.euro[0])} a ${euro(c.manche3.euro[3])}.`, `Prenotate, poi avete ${r} secondi per scrivere.`], esempio: '«Di notte», «A letto», «A occhi chiusi» = DORMIRE' },
      { righe: ['Un filo di otto parole, una squadra alla volta.', `Chi indovina prende ${euro(c.manche4.euro)} e continua.`, 'Chi sbaglia cede il turno e svela una lettera in più.'], esempio: 'PORTA, C… = CAMPANELLO' },
      { righe: ['Cinque parole, una alla volta, portano alla stessa risposta.', `Si parte da ${euro(c.manche5.euro)}: ogni nuovo indizio toglie ${euro(c.manche5.menoPerIndizio)}.`, `Chi vince l'ultimo gioco ha ${c.manche5.secondiExtraIntesa} secondi in più nell'Intesa.`], esempio: 'MARINA, POLARE, FILANTE = STELLA' },
      { righe: ['Uno indovina, gli altri fanno una domanda: una parola a testa.', `Chi indovina preme STOP e ha ${c.manche6.secondiRispostaVoce} secondi per rispondere.`, 'Giusta +1, sbagliata o infrazione −1. Vince chi indovina più parole.'], esempio: '«Dove… si… dorme?» STOP! LETTO' },
    ][n];
  }

  async _regole(n) {
    this.scena = 'regole';
    this.tavolo = null;
    this.intesa = null;
    this.messaggio = null;
    this.turno = { fase: 'ferma', squadra: null };
    this.pronte = [false, false];
    this.fx('regole', { manche: n });
    // Con il conduttore collegato decide lui quando partire.
    const ms = this.conduttore() ? null : this.cfg.secondiRegole * 1000;
    this._conta(ms);
    this.cambia();
    await this._attendi(ms, (e) => e.tipo === 'avanti');
    this.timer = null;
  }

  _pronto(g, sq) {
    if (this.scena === 'regole') {
      if (g.squadra === 'entrambe') this.pronte = [true, true];
      else this.pronte[sq] = true;
      this.cambia();
      if (this.pronte[0] && this.pronte[1]) this._evento({ tipo: 'avanti' });
    } else if (this.intesa && this.mia(g, this.intesa.squadra)) this._evento({ tipo: 'pronto' });
  }

  async _riepilogo() {
    this.scena = 'riepilogo';
    this.tavolo = null;
    this.messaggio = null;
    this.turno = { fase: 'ferma', squadra: null };
    this.fx('riepilogo');
    await this._attesaBreve(this.cfg.secondiRiepilogo);
  }

  async _attesaBreve(secondi) {
    this._conta(null);
    this.cambia();
    await this._attendi(secondi * 1000, (e) => e.tipo === 'avanti');
  }

  // ───────────── prenotazione e risposta ─────────────

  // Apre la prenotazione: vale il primo segnale arrivato al server.
  async _aperta(ms) {
    this.n++;
    this.messaggio = null;
    this.turno = { fase: 'aperta', squadra: null };
    this._conta(ms);
    this.cambia();
    const n = this.n;
    const e = await this._attendi(ms, (x) => x.tipo === 'prenota' && x.n === n);
    if (!e) return null;
    this.fx('prenota', { squadra: e.squadra });
    return e.squadra;
  }

  // Una squadra scrive. Restituisce true se la risposta è giusta.
  async _tentativo(sq, valide, secondi, seconda) {
    this.n++;
    this.messaggio = null;
    this.turno = { fase: 'risposta', squadra: sq, seconda: !!seconda };
    this._conta(secondi * 1000);
    this.cambia();
    if (seconda) this.fx('tocca', { squadra: sq });
    const n = this.n;
    const e = await this._attendi(secondi * 1000, (x) => (x.tipo === 'lascia' || (x.tipo === 'risposta' && x.testo.trim())) && x.n === n && x.squadra === sq);
    this.timer = null;
    if (e && e.tipo === 'risposta' && accetta(e.testo, valide, this.cfg.lunghezzaMinimaPerErrore, this.contenuti.vocabolario)) return true;
    this.turno = { fase: 'esito', squadra: sq };
    this.messaggio = { tipo: !e ? 'tempo' : e.tipo === 'lascia' ? 'lascia' : 'sbagliata', squadra: sq, testo: e && e.tipo === 'risposta' ? e.testo.trim() : '' };
    this.fx('sbagliata', { squadra: sq });
    await this._respiro(1.4);
    return false;
  }

  // Prenotazione, risposta ed eventuale seconda possibilità per gli avversari.
  async _domanda(ms, valide) {
    const sq = await this._aperta(ms);
    if (sq === null) return { esito: 'tempo' };
    const s = this.cfg.secondiRisposta;
    if (await this._tentativo(sq, valide, s)) return { esito: 'giusta', squadra: sq };
    if (await this._tentativo(1 - sq, valide, s, true)) return { esito: 'giusta', squadra: 1 - sq };
    return { esito: 'errate' };
  }

  _premia(sq, importo, testo) {
    this.squadre[sq].euro += importo;
    this.turno = { fase: 'esito', squadra: sq };
    this.messaggio = { tipo: 'giusta', squadra: sq, euro: importo, testo: testo || '' };
    this.fx('giusta', { squadra: sq, euro: importo });
  }

  _nessuno(testo) {
    this.turno = { fase: 'esito', squadra: null };
    this.messaggio = { tipo: 'nessuno', squadra: null, testo: testo || '' };
    this.fx('nessuno');
  }

  // ───────────── manche 1 ─────────────

  async _manche1() {
    const c = this.cfg.manche1;
    const voci = this.contenuti.prendi(1, c.parole);
    for (let k = 0; k < voci.length; k++) {
      const v = voci[k];
      const lettere = [...v.parola.toUpperCase()];
      const scoperte = lettere.map((l) => !eLettera(l));
      const ordine = mescola(lettere.map((_, i) => i).filter((i) => !scoperte[i]), this.casuale);
      const t = this.tavolo = { tipo: 'nascosta', numero: k + 1, totale: voci.length, euro: c.euro, definizione: v.definizione, caselle: null };
      const mostra = () => { t.caselle = lettere.map((l, i) => (scoperte[i] ? l : null)); };
      mostra();
      const valide = [v.parola].concat(v.sinonimi || []);
      let vincente = null;
      for (;;) {
        const ultima = ordine.length <= c.lettereCoperteAllaFine;
        const r = await this._domanda((ultima ? c.secondiFinali : c.secondiPerLettera) * 1000, valide);
        if (r.esito === 'giusta') { vincente = r.squadra; break; }
        if (ultima) break;
        if (r.esito === 'tempo') {
          scoperte[ordine.shift()] = true;
          mostra();
          this.fx('lettera');
        }
      }
      scoperte.fill(true);
      mostra();
      if (vincente !== null) this._premia(vincente, c.euro, v.parola); else this._nessuno(v.parola);
      await this._respiro(this.cfg.secondiSoluzione);
    }
  }

  // ───────────── catene (manche 2 e 4) ─────────────

  _preparaFilo(catena, note) {
    const filo = catena.map((x, i) => Object.assign(anello(x), { lettere: 1, stato: note.includes(i) ? 'nota' : 'coperta', squadra: null }));
    const mostra = () => {
      this.tavolo.parole = filo.map((x) => {
        const visibile = x.stato !== 'coperta' && x.stato !== 'corrente';
        const parola = x.parola.toUpperCase();
        return { testo: visibile ? parola : [...parola].slice(0, x.lettere).join(''), intera: visibile, stato: x.stato, squadra: x.squadra };
      });
    };
    return { filo, mostra };
  }

  _spiega(filo, i) {
    const s = [filo[i].spiegazione];
    if (filo[i + 1] && filo[i + 1].stato === 'nota') s.push(filo[i + 1].spiegazione);
    return s.filter(Boolean).join(' ');
  }

  async _manche2() {
    const c = this.cfg.manche2;
    const voce = this.contenuti.prendiFilo(this.musica ? this.musica.canzoni : []);
    if (!voce) return;
    const canzone = voce.tracce ? voce : null;
    const t = this.tavolo = { tipo: 'filo', euro: c.euroParola, spiegazione: '', musica: null };
    const { filo, mostra } = this._preparaFilo(voce.catena, [0, 6]);
    if (canzone) t.musica = { id: canzone.id, modalita: canzone.modalita, accese: [1, 7] };
    for (let i = 1; i <= 5; i++) {
      const x = filo[i];
      x.stato = 'corrente';
      t.spiegazione = '';
      mostra();
      const valide = [x.parola].concat(x.sinonimi);
      let r;
      for (;;) {
        r = await this._domanda(c.secondiPerLettera * 1000, valide);
        if (r.esito === 'giusta' || x.lettere >= x.parola.length - 1) break;
        x.lettere++;
        mostra();
        this.fx('lettera');
      }
      if (r.esito === 'giusta') {
        x.stato = 'trovata';
        x.squadra = r.squadra;
        this._premia(r.squadra, c.euroParola, x.parola);
      } else {
        x.stato = 'svelata';
        this._nessuno(x.parola);
      }
      if (canzone) t.musica = Object.assign({}, t.musica, { accese: t.musica.accese.concat(i + 1).sort() });
      t.spiegazione = this._spiega(filo, i);
      mostra();
      await this._respiro(this.cfg.secondiSoluzione);
    }
    if (canzone) await this._titolo(canzone);
  }

  async _titolo(canzone) {
    const c = this.cfg.manche2;
    const t = this.tavolo = { tipo: 'titolo', euro: c.euroTitolo, titolo: null, artista: null, musica: Object.assign({}, this.tavolo.musica, { titolo: true }) };
    let r = null;
    for (let k = 0; k < c.tentativiTitolo; k++) {
      r = await this._domanda(c.secondiTitolo * 1000, canzone.risposte);
      if (r.esito !== 'errate') break;
    }
    t.titolo = canzone.titolo;
    t.artista = canzone.artista;
    if (r && r.esito === 'giusta') this._premia(r.squadra, c.euroTitolo, canzone.titolo); else this._nessuno(canzone.titolo);
    await this._respiro(this.cfg.secondiSoluzione + 2);
  }

  async _manche4() {
    const c = this.cfg.manche4;
    const catene = this.contenuti.prendi(4, c.catene);
    const prima = this._chiHaMeno();
    for (let k = 0; k < catene.length; k++) {
      let sq = k % 2 ? 1 - prima : prima;
      const t = this.tavolo = { tipo: 'filo', numero: k + 1, totale: catene.length, euro: c.euro, spiegazione: '' };
      const { filo, mostra } = this._preparaFilo(catene[k].catena, [0]);
      for (let i = 1; i < filo.length; i++) {
        const x = filo[i];
        x.stato = 'corrente';
        t.spiegazione = '';
        mostra();
        const valide = [x.parola].concat(x.sinonimi);
        for (;;) {
          if (await this._tentativo(sq, valide, c.secondiRisposta)) {
            x.stato = 'trovata';
            x.squadra = sq;
            this._premia(sq, c.euro, x.parola);
            break;
          }
          sq = 1 - sq;
          if (x.lettere >= x.parola.length - 1) {
            x.stato = 'svelata';
            this._nessuno(x.parola);
            break;
          }
          x.lettere++;
          mostra();
          this.fx('lettera');
        }
        t.spiegazione = x.spiegazione;
        mostra();
        await this._respiro(this.cfg.secondiSoluzione - 1);
      }
    }
  }

  // ───────────── manche 3 e 5 ─────────────

  async _manche3() {
    const c = this.cfg.manche3;
    const voci = this.contenuti.prendi(3, c.misteri);
    for (let k = 0; k < voci.length; k++) {
      const v = voci[k];
      const t = this.tavolo = { tipo: 'indizi', numero: k + 1, totale: voci.length, categoria: v.tipo, scala: c.euro, euro: 0, indizi: TIPO_INDIZIO.map((x) => ({ nome: ETICHETTA[x], testo: null })), soluzione: null };
      const valide = [v.risposta].concat(v.sinonimi || []);
      let r = null;
      for (let i = 0; i < 4 && !(r && r.esito === 'giusta'); i++) {
        t.indizi[i] = { nome: ETICHETTA[TIPO_INDIZIO[i]], testo: v[TIPO_INDIZIO[i]] };
        t.euro = c.euro[i];
        this.fx('indizio');
        r = await this._domanda(c.secondiPerIndizio * 1000, valide);
      }
      t.indizi = TIPO_INDIZIO.map((x) => ({ nome: ETICHETTA[x], testo: v[x] }));
      t.soluzione = v.risposta;
      if (r.esito === 'giusta') this._premia(r.squadra, t.euro, v.risposta); else this._nessuno(v.risposta);
      await this._respiro(this.cfg.secondiSoluzione);
    }
  }

  async _manche5() {
    const c = this.cfg.manche5;
    const voci = this.contenuti.prendi(5, c.giochi);
    for (let k = 0; k < voci.length; k++) {
      const v = voci[k];
      const ultimo = k === voci.length - 1;
      const t = this.tavolo = { tipo: 'cinque', numero: k + 1, totale: voci.length, euro: 0, indizi: [null, null, null, null, null], soluzione: null, spiegazione: '', extra: ultimo ? c.secondiExtraIntesa : 0 };
      const valide = [v.risposta].concat(v.sinonimi || []);
      let r = null;
      for (let i = 0; i < 5 && !(r && r.esito === 'giusta'); i++) {
        t.indizi[i] = v.indizi[i];
        t.euro = Math.max(0, c.euro - i * c.menoPerIndizio);
        this.fx('indizio');
        r = await this._domanda((i === 4 ? c.secondiFinali : c.secondiPerIndizio) * 1000, valide);
      }
      t.indizi = v.indizi.slice();
      t.soluzione = v.risposta;
      t.spiegazione = v.spiegazione;
      if (r.esito === 'giusta') {
        this._premia(r.squadra, t.euro, v.risposta);
        if (ultimo) this.squadraExtra = r.squadra;
      } else this._nessuno(v.risposta);
      await this._respiro(this.cfg.secondiSoluzione + 3);
    }
  }

  _chiHaMeno() {
    const [a, b] = this.squadre.map((s) => s.euro);
    return a === b ? (this.casuale() < 0.5 ? 0 : 1) : a < b ? 0 : 1;
  }

  // ───────────── manche 6: Intesa ─────────────

  secondiIntesa(sq) {
    const c = this.cfg.manche6;
    const guadagno = Math.min(c.massimoSecondiExtra, Math.floor(this.squadre[sq].euro / c.euroPerSecondoExtra));
    return { base: c.secondi, guadagno, bonus: this.squadraExtra === sq ? this.cfg.manche5.secondiExtraIntesa : 0 };
  }

  async _manche6() {
    const c = this.cfg.manche6;
    const prima = this._chiHaMeno();
    const conta = [0, 0];
    this.finale = { conta, spareggi: 0 };
    for (const sq of [prima, 1 - prima]) {
      const s = this.secondiIntesa(sq);
      await this._turnoIntesa(sq, s.base + s.guadagno + s.bonus, c.passo, conta, s);
    }
    let parziale = conta;
    while (parziale[0] === parziale[1] && this.finale.spareggi < c.massimoSpareggi) {
      this.finale.spareggi++;
      parziale = [0, 0];
      this.fx('spareggio');
      for (const sq of [prima, 1 - prima]) await this._turnoIntesa(sq, c.secondiSpareggio, c.passoSpareggio, parziale, null);
      this.finale.parziale = parziale;
    }
  }

  async _turnoIntesa(sq, secondi, passi, conta, dettaglio) {
    const c = this.cfg.manche6;
    const telefoni = this.telefoni(sq);
    const I = this.intesa = {
      squadra: sq, fase: 'preparazione', conta, passi, secondi, dettaglio, spareggio: !dettaglio, restante: secondi * 1000,
      parola: null, esito: null, suggeritori: new Set(),
      // Con più telefoni uno va a chi indovina; con uno solo lo tiene chi suggerisce.
      indovino: this._ultimoIndovino(sq, telefoni),
    };
    this.tavolo = { tipo: 'intesa' };
    this.messaggio = null;
    this.turno = { fase: 'intesa', squadra: sq };
    this.n++;
    this._conta(c.secondiPreparazione * 1000);
    this.fx('preparazione', { squadra: sq });
    this.cambia();
    await this._attendi(c.secondiPreparazione * 1000, (e) => e.tipo === 'pronto' || e.tipo === 'avanti');

    // Da qui vede la parola solo chi era già suggeritore, o chi dichiara di esserlo.
    this.telefoni(sq).forEach((p) => { if (p.id !== I.indovino) I.suggeritori.add(p.id); });
    I.fase = 'via';
    this._conta(3000);
    this.fx('via');
    this.cambia();
    await this._attendi(3000);

    while (I.restante > 0) {
      if (!I.parola) I.parola = this.contenuti.prendi(6, 1)[0].toUpperCase();
      I.fase = 'corre';
      I.esito = null;
      const n = ++this.n;
      this._conta(I.restante);
      this.timer.durata = secondi * 1000;
      this.cambia();
      const via = this.orologio.ora();
      const e = await this._attendi(I.restante, (x) => x.n === n && (x.tipo === 'stop' || (x.tipo === 'passo' && I.passi > 0) || (x.tipo === 'giudizio' && x.valore === 'infrazione')));
      I.restante = e ? Math.max(0, I.restante - (this.orologio.ora() - via)) : 0;
      if (!e) break;
      if (e.tipo === 'passo') {
        I.passi--;
        I.parola = null;
        this.fx('passo', { squadra: sq });
        continue;
      }
      let valore = e.valore;
      if (e.tipo === 'stop') {
        I.fase = 'stop';
        const m = ++this.n;
        this._conta(c.secondiRispostaVoce * 1000);
        this.fx('stop', { squadra: sq });
        this.cambia();
        const giudizio = (x) => x.tipo === 'giudizio' && x.n === m;
        let g = await this._attendi(c.secondiRispostaVoce * 1000, giudizio);
        if (!g) {
          I.fase = 'giudizio';
          this.timer = null;
          this.fx('scaduto');
          this.cambia();
          g = await this._attendi(c.secondiAttesaGiudice * 1000, giudizio);
        }
        valore = g ? g.valore : 'annullata';
      }
      if (valore === 'giusta') conta[sq]++;
      else if (valore !== 'annullata') conta[sq] = Math.max(0, conta[sq] - 1);
      I.parola = null;
      I.fase = 'esito';
      I.esito = valore;
      this.fx(valore === 'giusta' ? 'parolaGiusta' : 'parolaSbagliata', { squadra: sq });
      await this._respiro(1.2);
    }
    I.parola = null;
    I.fase = 'fine';
    this.n++;
    this.fx('fineTurno', { squadra: sq });
    await this._respiro(3.5);
  }

  _ultimoIndovino(sq, telefoni) {
    this.indovini = this.scena === 'gioco' && this.indovini ? this.indovini : [];
    const prima = this.indovini[sq];
    if (prima && telefoni.some((p) => p.id === prima)) return prima;
    const soli = telefoni.filter((p) => p.squadra === sq);
    return telefoni.length > 1 && soli.length ? soli[0].id : null;
  }

  _indovino(g) { return !!this.intesa && this.intesa.indovino === g.id; }

  _ruolo(g, sq, ruolo) {
    const I = this.intesa;
    if (!I || I.squadra !== sq) return;
    if (I.fase === 'preparazione') {
      // Il telefono unico fa anche da giudice, quindi non può stare in mano a chi indovina.
      if (ruolo === 'indovino' && g.squadra === sq) I.indovino = g.id;
      if (ruolo === 'suggeritore' && I.indovino === g.id) I.indovino = null;
      this.indovini[sq] = I.indovino;
    } else if (ruolo === 'suggeritore' && I.indovino !== g.id) I.suggeritori.add(g.id);
    this.cambia();
  }

  // Giudica il conduttore, se c'è; altrimenti un solo telefono della squadra avversaria.
  giudice() {
    const I = this.intesa;
    if (!I) return null;
    const adatto = (p) => p.id !== I.indovino;
    return this.conduttore() || this.telefoni(1 - I.squadra).find(adatto) ||
      this.telefoni(I.squadra).find((p) => I.suggeritori.has(p.id)) || null;
  }

  ruoli(g) {
    const I = this.intesa;
    const suo = this.mia(g, I.squadra);
    const indovina = I.indovino === g.id;
    const suggerisce = !indovina && suo && (I.fase === 'preparazione' || I.suggeritori.has(g.id));
    return { indovina, suggerisce, giudica: this.giudice() === g, inGioco: indovina || suggerisce, scegli: suo && !indovina && !suggerisce };
  }

  _fine() {
    const f = this.finale || { conta: [0, 0], spareggi: 0 };
    const decisivo = f.conta[0] !== f.conta[1] ? f.conta : f.parziale || f.conta;
    f.vincitrice = decisivo[0] === decisivo[1] ? null : decisivo[0] > decisivo[1] ? 0 : 1;
    this.finale = f;
    this.scena = 'finale';
    this.manche = 0;
    this.tavolo = null;
    this.intesa = null;
    this.indovini = null;
    this.messaggio = null;
    this.timer = null;
    this.turno = { fase: 'ferma', squadra: f.vincitrice };
    this.fx('finale', { squadra: f.vincitrice });
    this.cambia();
  }

  // ───────────── che cosa vede ciascuno ─────────────

  _comune() {
    const t = this.timer;
    return {
      t: 'stato', scena: this.scena, manche: this.manche, nomeManche: NOMI_MANCHE[this.manche], n: this.n,
      squadre: this.squadre.map((s, i) => ({ nome: s.nome, colore: s.colore, euro: s.euro, telefoni: this.telefoni(i).length })),
      turno: this.turno, messaggio: this.messaggio, pausa: this.pausa,
      timer: t ? { restante: Math.max(0, t.fine - this.orologio.ora()), durata: t.durata, fermo: this.orologio.fermo } : null,
      finale: this.scena === 'finale' ? this.finale : null,
    };
  }

  // La parola segreta dell'Intesa non entra mai in questa vista.
  _intesaPubblica() {
    const I = this.intesa;
    return {
      squadra: I.squadra, fase: I.fase, conta: I.conta, passi: I.passi, secondi: I.secondi, dettaglio: I.dettaglio,
      spareggio: I.spareggio, restante: I.restante, esito: I.esito,
    };
  }

  vistaTV() {
    const v = this._comune();
    v.tavolo = this.tavolo;
    v.regole = this.scena === 'regole' ? Object.assign({ pronte: this.pronte }, this.testoRegole(this.manche)) : null;
    v.conduttore = !!this.conduttore();
    v.puoAvviare = this.puoAvviare();
    if (this.intesa) v.intesa = this._intesaPubblica();
    return v;
  }

  vistaTelefono(g) {
    const v = this._comune();
    const T = this.turno;
    const mio = T.squadra !== null && this.mia(g, T.squadra);
    v.io = { squadra: g.squadra, entrambe: g.squadra === 'entrambe', conduttore: g.squadra === 'conduttore' };
    if (g.squadra === null) v.modo = 'scegli';
    else if (this.scena === 'lobby') v.modo = 'lobby';
    else if (this.scena === 'finale') v.modo = 'finale';
    else if (this.scena === 'regole') { v.modo = 'regole'; v.pronto = v.io.entrambe ? this.pronte[0] : !!this.pronte[g.squadra]; }
    else if (this.intesa) v.modo = 'intesa';
    else if (T.fase === 'aperta' && !v.io.conduttore) v.modo = 'prenota';
    else if (T.fase === 'risposta' && mio) v.modo = 'scrivi';
    else if (T.fase === 'esito' && mio) v.modo = this.messaggio.tipo === 'giusta' ? 'giusta' : 'sbagliata';
    else v.modo = 'attendi';
    if (v.modo === 'lobby' || v.modo === 'scegli') {
      v.colori = COLORI;
      v.puoAvviare = this.puoAvviare();
      v.conduttoreOccupato = !!this.conduttore();
    }
    if (v.modo === 'scrivi') v.aiuto = this._aiuto();
    if (v.modo === 'intesa') {
      const I = this.intesa;
      const r = this.ruoli(g);
      v.intesa = Object.assign(this._intesaPubblica(), r, {
        parola: r.suggerisce || r.giudica ? I.parola : null,
        stopQui: r.indovina || (r.suggerisce && !this.telefoni(I.squadra).some((p) => p.id === I.indovino)),
        telefoni: this.telefoni(I.squadra).length,
        haIndovino: !!I.indovino,
      });
    }
    return v;
  }

  // Ciò che la TV mostra già, ripetuto sul telefono di chi scrive.
  _aiuto() {
    const t = this.tavolo;
    if (!t) return '';
    if (t.tipo === 'nascosta') return t.caselle.map((x) => x || '_').join(' ');
    if (t.tipo === 'titolo') return 'Titolo della canzone';
    if (t.tipo === 'filo') { const x = t.parole.find((p) => p.stato === 'corrente'); return x ? x.testo + '…' : ''; }
    if (t.tipo === 'indizi') return { cosa: 'Una cosa', luogo: 'Un luogo', azione: "Un'azione" }[t.categoria];
    return t.indizi.filter(Boolean).join(', ');
  }
}

module.exports = { Gioco, COLORI, euro };
