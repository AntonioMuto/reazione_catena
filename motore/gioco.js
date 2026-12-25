'use strict';
// Motore dell'Intesa. Lo stesso file gira sul computer (Node) e dentro l'app per
// Android TV (WebView): per questo non usa moduli, file né funzioni di sistema.

const CONFIG_BASE = {
  porta: 3000, massimoSquadre: 8, secondi: 60, secondiRispostaVoce: 3, secondiUltimaRisposta: 10, passo: 3, secondiRegole: 20, secondiPreparazione: 60,
  secondiAttesaGiudice: 30, secondiSpareggio: 20, passoSpareggio: 1, massimoSpareggi: 5, secondiPrimaDiPausaPerScollegamento: 4,
};
const COLORI = ['#FF7A6B', '#35D9C6', '#FFCB47', '#B9A0FF', '#A9E25C', '#FF8FCB', '#62BEFF', '#FF9F45'];
const NOMI = ['Scintille', 'Comete', 'Lanterne', 'Aquiloni', 'Lucciole', 'Fulmini', 'Faville', 'Bussole'];
const LETTERE = 'A-Za-z0-9\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u017e';

function completaConfig(dato, avvisi) {
  const r = {};
  Object.keys(CONFIG_BASE).forEach((k) => {
    const d = dato ? dato[k] : undefined;
    const ok = typeof d === 'number' && isFinite(d) && d >= 0;
    if (d !== undefined && !ok) avvisi.push(`config.json, ${k}: serve un numero, uso ${CONFIG_BASE[k]}`);
    r[k] = ok ? d : CONFIG_BASE[k];
  });
  r.massimoSquadre = Math.max(2, Math.min(COLORI.length, Math.floor(r.massimoSquadre)));
  return r;
}

function leggiParole(dato, avvisi) {
  const viste = new Set();
  ((dato && dato.parole) || []).forEach((x) => {
    if (typeof x !== 'string' || !/^\S+$/.test(x)) return avvisi.push(`parole.json, "${x}": serve una parola sola`);
    const p = x.toUpperCase();
    if (viste.has(p)) avvisi.push(`parole.json, "${x}" è ripetuta`);
    return viste.add(p);
  });
  if (!viste.size) throw new Error('In parole.json non ci sono parole.');
  return [...viste];
}

function mescola(a, casuale) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const k = Math.floor(casuale() * (i + 1));
    [r[i], r[k]] = [r[k], r[i]];
  }
  return r;
}

// Orologio di gioco: si può fermare, e con lui tutti i conti alla rovescia.
class Orologio {
  constructor(velocita) {
    this.velocita = velocita || 1; // solo i test la cambiano
    this.accumulato = 0;
    this.partenza = Date.now();
    this.fermo = false;
    this.sveglie = new Set();
  }

  ora() { return this.accumulato + (this.fermo ? 0 : (Date.now() - this.partenza) * this.velocita); }

  _arma(s) {
    s.t = setTimeout(() => {
      if (this.ora() < s.fine - 0.5) return this._arma(s);
      this.sveglie.delete(s);
      return s.fatto();
    }, Math.max(0, (s.fine - this.ora()) / this.velocita));
  }

  sveglia(ms, fatto) {
    const s = { fine: this.ora() + ms, fatto, t: null };
    this.sveglie.add(s);
    if (!this.fermo) this._arma(s);
    return s;
  }

  annulla(s) {
    if (!s) return;
    clearTimeout(s.t);
    this.sveglie.delete(s);
  }

  pausa() {
    if (this.fermo) return;
    this.accumulato = this.ora();
    this.fermo = true;
    this.sveglie.forEach((s) => clearTimeout(s.t));
  }

  riprendi() {
    if (!this.fermo) return;
    this.partenza = Date.now();
    this.fermo = false;
    this.sveglie.forEach((s) => this._arma(s));
  }
}

// Ferma il turno o la partita in corso, ovunque si trovi.
class Interruzione extends Error {
  constructor(cosa) {
    super('interruzione: ' + cosa);
    Object.setPrototypeOf(this, Interruzione.prototype); // serve alla versione tradotta per le TV Samsung
    this.cosa = cosa;
  }
}

class Gioco {
  // memoria: { leggi(), scrivi(elenco) } conserva le parole già uscite.
  constructor({ config, parole, memoria, alCambio, alFx, velocita, casuale, nuovoId }) {
    this.cfg = config;
    this.parole = parole;
    this.memoria = memoria;
    this.usate = new Set(memoria.leggi() || []);
    this.alCambio = alCambio;
    this.alFx = alFx;
    this.nuovoId = nuovoId;
    this.casuale = casuale || Math.random;
    this.orologio = new Orologio(velocita);
    this.giocatori = new Map();
    this.squadre = []; // { id, nome, colore }: i telefoni ricordano l'id, il gioco usa la posizione
    this.prossimaSquadra = 1;
    this.n = 0; // numero della fase: scarta le pressioni arrivate in ritardo
    this.attesa = null;
    this.tv = 0;
    this._aggiungiSquadra();
    this._aggiungiSquadra();
    this._lobby();
  }

  _lobby() {
    this.scena = 'lobby';
    this.intesa = null;
    this.finale = null;
    this.timer = null;
    this.pausa = null;
    this.pronte = new Set();
    this.spareggi = 0;
    this.conta = null;
    this.orologio.riprendi();
  }

  cambia() {
    if (this._programmato) return;
    this._programmato = true;
    setTimeout(() => { this._programmato = false; this.alCambio(); }, 0);
  }

  fx(nome, dati) { this.alFx(Object.assign({ t: 'fx', nome }, dati)); }

  // ───────────── squadre e telefoni ─────────────

  _aggiungiSquadra() {
    if (this.squadre.length >= this.cfg.massimoSquadre) return null;
    const libero = (elenco, campo) => elenco.find((x) => !this.squadre.some((s) => s[campo] === x)) || elenco[0];
    const s = { id: this.prossimaSquadra++, nome: libero(NOMI, 'nome'), colore: libero(COLORI, 'colore') };
    this.squadre.push(s);
    return s;
  }

  posto(g) { return this.squadre.findIndex((s) => s.id === g.squadra); }
  mia(g, i) { return g.squadra === 'tutte' || (i >= 0 && this.posto(g) === i); }
  connessi() { return [...this.giocatori.values()].filter((g) => g.connesso); }
  telefoni(i) { return this.connessi().filter((g) => this.mia(g, i)); }
  conduttore() { return this.connessi().find((g) => g.squadra === 'conduttore') || null; }

  entra(id) {
    let g = id && this.giocatori.get(id);
    if (!g) {
      g = { id: this.nuovoId(), squadra: null, connesso: true };
      this.giocatori.set(g.id, g);
    }
    g.connesso = true;
    this._ricontrolla();
    this.cambia();
    return g;
  }

  scollega(g) {
    g.connesso = false;
    if (g.squadra === null) this.giocatori.delete(g.id);
    this._sorveglia();
    this.cambia();
  }

  tvEntra() { this.tv++; this._avevaTv = true; this._ricontrolla(); this.cambia(); }
  tvEsce() { this.tv--; this._sorveglia(); this.cambia(); }

  // Ci si ferma solo se manca chi serve adesso: la TV o la squadra di turno.
  _mancante() {
    if (this._avevaTv && !this.tv) return { motivo: 'tv' };
    const I = this.intesa;
    return I && !this.telefoni(I.squadra).length ? { motivo: 'telefono', squadra: I.squadra } : null;
  }

  _inPartita() { return this.scena === 'regole' || this.scena === 'gioco'; }

  _sorveglia() {
    clearTimeout(this._guardia);
    this._guardia = setTimeout(() => {
      const m = this._mancante();
      if (this._inPartita() && !this.pausa && m) this._pausa(m);
    }, this.cfg.secondiPrimaDiPausaPerScollegamento * 1000 / this.orologio.velocita);
    if (this._guardia.unref) this._guardia.unref();
  }

  _ricontrolla() {
    if (!this.pausa || this.pausa.motivo === 'comando') return;
    const m = this._mancante();
    if (m) { this.pausa = m; this.cambia(); } else this._riprendi();
  }

  _pausa(p) { this.pausa = p; this.orologio.pausa(); this.fx('pausa'); this.cambia(); }
  _riprendi() { this.pausa = null; this.orologio.riprendi(); this.fx('riprendi'); this.cambia(); }

  // ───────────── messaggi in arrivo ─────────────

  ricevi(g, m) {
    const lobby = this.scena === 'lobby';
    // Il telefono unico può sistemare ogni squadra, gli altri solo la propria.
    const s = this.squadre.find((x) => x.id === (g.squadra === 'tutte' ? m.id : g.squadra));
    switch (m.t) {
      case 'squadra': return this._scegliSquadra(g, m.squadra);
      case 'nuova': {
        if (!lobby || g.squadra === 'conduttore') return undefined;
        const nuova = this._aggiungiSquadra();
        if (nuova && g.squadra !== 'tutte') g.squadra = nuova.id;
        return this.cambia();
      }
      case 'togli':
        if (lobby && g.squadra === 'tutte' && s && this.squadre.length > 2) this._togli(s);
        return undefined;
      case 'nome':
        if (!lobby || !s) return undefined;
        s.nome = String(m.nome || '').replace(new RegExp(`[^${LETTERE} '!.&-]`, 'g'), '').replace(/\s+/g, ' ').trim().slice(0, 16) || s.nome;
        return this.cambia();
      case 'colore':
        if (lobby && s && COLORI.includes(m.colore) && !this.squadre.some((x) => x !== s && x.colore === m.colore)) { s.colore = m.colore; this.cambia(); }
        return undefined;
      case 'avvia': return g.squadra !== null ? this.avvia() : undefined;
      case 'lobby': return g.squadra !== null ? this.comando('lobby') : undefined;
      case 'comando': return g.squadra === 'conduttore' ? this.comando(m.cosa) : undefined;
      default:
    }
    if (this.pausa) return undefined;
    const I = this.intesa;
    if (m.t === 'giudizio') {
      if (['giusta', 'sbagliata', 'infrazione'].includes(m.valore) && this.giudice() === g) this._evento({ tipo: 'giudizio', valore: m.valore, n: m.n });
    } else if (m.t === 'pronto') this._pronto(g);
    else if (m.t === 'play' && I && (this.mia(g, I.squadra) || this.giudice() === g)) this._evento({ tipo: 'play', n: m.n });
    else if (m.t === 'ruolo') this._ruolo(g, m.ruolo);
    else if (['stop', 'passo', 'lascia'].includes(m.t) && I && this.ruoli(g).inGioco) this._evento({ tipo: m.t, n: m.n });
    return undefined;
  }

  // Comandi dal telecomando della TV o dal conduttore.
  comando(cosa) {
    if (cosa === 'pausa' && this._inPartita() && !this.pausa) this._pausa({ motivo: 'comando' });
    else if (cosa === 'riprendi' && this.pausa) this._riprendi();
    else if (cosa === 'avanti' && !this.pausa) this._evento({ tipo: 'avanti' });
    else if (cosa === 'stop' && !this.pausa && this.intesa) this._evento({ tipo: 'stop', n: this.n });
    else if (cosa === 'salta' && this._inPartita()) this._interrompi('turno');
    else if (cosa === 'ricomincia' && this.scena === 'gioco' && this.intesa) this._interrompi('ricomincia');
    else if (cosa === 'termina' && this._inPartita()) this._interrompi('partita');
    else if (cosa === 'avvia') this.avvia();
    else if (cosa === 'lobby' && this.scena === 'finale') { this._lobby(); this.cambia(); }
  }

  _togli(s) {
    this.squadre.splice(this.squadre.indexOf(s), 1);
    this.giocatori.forEach((g) => { if (g.squadra === s.id) g.squadra = null; });
    this.cambia();
  }

  _scegliSquadra(g, s) {
    if (![null, 'tutte', 'conduttore'].includes(s) && !this.squadre.some((x) => x.id === s)) return;
    // Durante la sfida non si cambia squadra: servirebbe solo a sbirciare la parola.
    const soccorso = this.pausa && this.pausa.motivo === 'telefono' && s === 'tutte' && !(this.intesa && this.intesa.indovino === g.id);
    if (this._inPartita() && g.squadra !== null && !soccorso) return;
    if (s === 'conduttore' && this.conduttore() && this.conduttore() !== g) return;
    const prima = this.squadre.find((x) => x.id === g.squadra);
    g.squadra = s;
    // Una squadra in più rimasta senza nessuno sparisce da sola.
    if (this.scena === 'lobby' && prima && this.squadre.length > 2 && ![...this.giocatori.values()].some((x) => x.squadra === prima.id || x.squadra === 'tutte')) this._togli(prima);
    this._ricontrolla();
    if (!this.pausa) this._sorveglia();
    this.cambia();
  }

  puoAvviare() { return this.scena === 'lobby' && this.squadre.filter((_s, i) => this.telefoni(i).length).length >= 2; }

  avvia() {
    if (!this.puoAvviare()) return;
    // Chi non ha un telefono collegato non gioca.
    this.squadre.filter((_s, i) => !this.telefoni(i).length).forEach((s) => this._togli(s));
    this._partita();
  }

  // ───────────── attese ─────────────
  // La partita è una sequenza di passi: in ogni momento c'è una sola attesa,
  // chiusa dal tempo oppure dal primo evento valido.

  _attendi(ms, filtro) {
    return new Promise((ok, no) => {
      const a = { filtro };
      const chiudi = (f) => (v) => {
        if (this.attesa !== a) return;
        this.orologio.annulla(a.sveglia);
        this.attesa = null;
        f(v);
      };
      a.ok = chiudi(ok);
      a.no = chiudi(no);
      this.attesa = a;
      if (ms !== null) a.sveglia = this.orologio.sveglia(ms, () => a.ok(null));
    });
  }

  _evento(e) { const a = this.attesa; if (a && a.filtro && a.filtro(e)) a.ok(e); }

  _interrompi(cosa) {
    if (this.pausa) this._riprendi();
    if (this.attesa) this.attesa.no(new Interruzione(cosa));
  }

  _conta(ms, durata) { this.timer = ms === null ? null : { fine: this.orologio.ora() + ms, durata: durata || ms }; }

  async _respiro(secondi) { this.timer = null; this.cambia(); await this._attendi(secondi * 1000); }

  // ───────────── partita ─────────────

  async _partita() {
    try {
      this.spareggi = 0;
      this.indovini = {};
      const N = this.squadre.length;
      this.conta = new Array(N).fill(0);
      await this._regole();
      const ordine = mescola(this.squadre.map((_s, i) => i), this.casuale);
      await this._giro(ordine, this.cfg.secondi, this.cfg.passo, this.conta);

      // Spareggio solo tra chi è a pari merito in testa.
      let inGara = this._primi(ordine, this.conta);
      let parziale = null;
      while (inGara.length > 1 && this.spareggi < this.cfg.massimoSpareggi) {
        this.spareggi++;
        parziale = new Array(N).fill(null);
        inGara.forEach((i) => { parziale[i] = 0; });
        this.fx('spareggio');
        await this._giro(inGara, this.cfg.secondiSpareggio, this.cfg.passoSpareggio, parziale);
        inGara = this._primi(inGara, parziale);
      }
      this._fine(inGara, parziale);
    } catch (e) {
      if (!(e instanceof Interruzione)) console.error(e);
      this._lobby();
      this.cambia();
    }
  }

  _primi(ordine, conta) {
    const m = Math.max(...ordine.map((i) => conta[i]));
    return ordine.filter((i) => conta[i] === m);
  }

  async _giro(ordine, secondi, passi, conta) {
    for (const i of ordine) {
      const prima = conta[i];
      for (let ancora = true; ancora;) {
        ancora = false;
        try { await this._turno(i, secondi, passi, conta); } catch (e) {
          if (!(e instanceof Interruzione) || !['turno', 'ricomincia'].includes(e.cosa)) throw e;
          // Il turno si rigioca da zero: tornano anche i punti di prima.
          if (e.cosa === 'ricomincia') { conta[i] = prima; ancora = true; }
        }
      }
    }
  }

  testoRegole() {
    const c = this.cfg;
    return {
      righe: ['Uno indovina, gli altri fanno una domanda: una parola a testa.', `Chi indovina preme STOP e ha ${c.secondiRispostaVoce} secondi per rispondere.`, 'Giusta +1, sbagliata o infrazione −1. Vince chi indovina più parole.', 'Dopo ogni risposta il tempo si ferma: premete Play per ripartire.', ...(c.secondiUltimaRisposta ? ['A tempo scaduto, chi indovina può tentare un\'ultima risposta.'] : [])],
      esempio: '«Dove… si… dorme?» STOP! LETTO',
    };
  }

  async _regole() {
    this.scena = 'regole';
    this.pronte = new Set();
    this.fx('regole');
    // Con il conduttore collegato decide lui quando partire.
    const ms = this.conduttore() ? null : this.cfg.secondiRegole * 1000;
    this._conta(ms);
    this.cambia();
    try { await this._attendi(ms, (e) => e.tipo === 'avanti'); } catch (e) { if (e.cosa !== 'turno') throw e; }
    this.scena = 'gioco';
  }

  _pronto(g) {
    if (this.scena === 'regole') {
      this.squadre.forEach((s, i) => { if (this.mia(g, i)) this.pronte.add(s.id); });
      this.cambia();
      if (this.squadre.every((s, i) => this.pronte.has(s.id) || !this.telefoni(i).length)) this._evento({ tipo: 'avanti' });
    } else if (this.intesa && this.mia(g, this.intesa.squadra)) this._evento({ tipo: 'pronto' });
  }

  _nuovaParola() {
    let libere = this.parole.filter((p) => !this.usate.has(p));
    if (!libere.length) { this.usate.clear(); libere = this.parole; }
    const p = libere[Math.floor(this.casuale() * libere.length)];
    this.usate.add(p);
    this.memoria.scrivi([...this.usate]);
    return p;
  }

  azzeraParole() { this.usate.clear(); this.memoria.scrivi([]); }
  parolePronte() { return this.parole.filter((p) => !this.usate.has(p)).length; }

  async _turno(sq, secondi, passi, conta) {
    const c = this.cfg;
    const I = this.intesa = {
      squadra: sq, fase: 'preparazione', conta, passi, secondi, spareggio: this.spareggi > 0, restante: secondi * 1000,
      parola: null, esito: null, suggeritori: new Set(),
      // Con più telefoni uno va a chi indovina; con uno solo lo tiene chi suggerisce.
      indovino: this._ultimoIndovino(sq),
    };
    this.n++;
    this._conta(c.secondiPreparazione * 1000);
    this.fx('preparazione', { squadra: sq });
    this.cambia();
    this._sorveglia();
    await this._attendi(c.secondiPreparazione * 1000, (e) => e.tipo === 'pronto' || e.tipo === 'avanti');

    // Da qui vede la parola solo chi era già suggeritore, o chi dichiara di esserlo.
    this.telefoni(sq).forEach((g) => { if (g.id !== I.indovino) I.suggeritori.add(g.id); });
    I.fase = 'via';
    this._conta(3000);
    this.fx('via');
    this.cambia();
    await this._attendi(3000);

    while (I.restante > 0) {
      if (!I.parola) I.parola = this._nuovaParola();
      I.fase = 'corre';
      I.esito = null;
      const n = ++this.n;
      this._conta(I.restante, secondi * 1000);
      this.cambia();
      const via = this.orologio.ora();
      let e = await this._attendi(I.restante, (x) => x.n === n && (x.tipo === 'stop' || (x.tipo === 'passo' && I.passi > 0) || (x.tipo === 'giudizio' && x.valore === 'infrazione')));
      I.restante = e ? Math.max(0, I.restante - (this.orologio.ora() - via)) : 0;
      if (!e) {
        if (!c.secondiUltimaRisposta) break;
        // Tempo scaduto: chi indovina sceglie se rischiare sull'ultima parola. Chi non sceglie lascia.
        // Se risponde a voce senza premere, il giudice può decidere subito.
        I.fase = 'ultima';
        const u = ++this.n;
        this._conta(c.secondiUltimaRisposta * 1000);
        this.fx('ultima', { squadra: sq });
        this.cambia();
        e = await this._attendi(c.secondiUltimaRisposta * 1000, (x) => x.n === u && ['stop', 'lascia', 'giudizio'].includes(x.tipo));
        if (!e || e.tipo === 'lascia') break;
      }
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
      if (!I.restante) break;
      // Il tempo resta fermo finché qualcuno preme Play. La parola nuova esce solo dopo.
      I.fase = 'fermo';
      const f = ++this.n;
      this.cambia();
      await this._attendi(null, (x) => x.tipo === 'avanti' || (x.tipo === 'play' && x.n === f));
    }
    I.parola = null;
    I.fase = 'fine';
    this.n++;
    this.fx('fineTurno', { squadra: sq });
    await this._respiro(3.5);
  }

  _ultimoIndovino(sq) {
    const telefoni = this.telefoni(sq);
    const prima = this.indovini[sq];
    if (prima !== undefined && (prima === null || telefoni.some((g) => g.id === prima))) return prima;
    const suoi = telefoni.filter((g) => g.squadra !== 'tutte');
    return telefoni.length > 1 && suoi.length ? suoi[0].id : null;
  }

  _ruolo(g, ruolo) {
    const I = this.intesa;
    if (!I || !this.mia(g, I.squadra)) return;
    if (I.fase === 'preparazione') {
      // Il telefono unico fa anche da giudice, quindi non può stare in mano a chi indovina.
      if (ruolo === 'indovino' && g.squadra !== 'tutte') I.indovino = g.id;
      if (ruolo === 'suggeritore' && I.indovino === g.id) I.indovino = null;
      this.indovini[I.squadra] = I.indovino;
    } else if (ruolo === 'suggeritore' && I.indovino !== g.id) I.suggeritori.add(g.id);
    this.cambia();
  }

  // Giudica il conduttore, se c'è; altrimenti un solo telefono: quello della squadra
  // seguente, o della prima dopo di lei che sia collegata.
  giudice() {
    const I = this.intesa;
    if (!I) return null;
    if (this.conduttore()) return this.conduttore();
    const N = this.squadre.length;
    for (let k = 1; k < N; k++) {
      const g = this.telefoni((I.squadra + k) % N).find((x) => x.id !== I.indovino);
      if (g) return g;
    }
    return this.telefoni(I.squadra).find((g) => I.suggeritori.has(g.id)) || null;
  }

  ruoli(g) {
    const I = this.intesa;
    const suo = this.mia(g, I.squadra);
    const indovina = I.indovino === g.id;
    const suggerisce = !indovina && suo && (I.fase === 'preparazione' || I.suggeritori.has(g.id));
    return { indovina, suggerisce, giudica: this.giudice() === g, inGioco: indovina || suggerisce, scegli: suo && !indovina && !suggerisce, mia: suo };
  }

  _fine(primi, parziale) {
    const classifica = this.squadre.map((_s, i) => i).sort((a, b) => (primi.includes(b) - primi.includes(a)) || this.conta[b] - this.conta[a]);
    this.finale = { primi, classifica, conta: this.conta, spareggi: this.spareggi, parziale };
    this.scena = 'finale';
    this.intesa = null;
    this.timer = null;
    this.fx('finale');
    this.cambia();
  }

  // ───────────── che cosa vede ciascuno ─────────────

  // La parola segreta non entra mai in questa vista.
  vistaTV() {
    const t = this.timer;
    const I = this.intesa;
    return {
      t: 'stato', scena: this.scena, n: this.n,
      squadre: this.squadre.map((s, i) => ({ id: s.id, nome: s.nome, colore: s.colore, telefoni: this.telefoni(i).length, pronta: this.pronte.has(s.id) })),
      pausa: this.pausa, puoAvviare: this.puoAvviare(), conduttore: !!this.conduttore(),
      timer: t ? { restante: Math.max(0, t.fine - this.orologio.ora()), durata: t.durata, fermo: this.orologio.fermo } : null,
      regole: this.scena === 'regole' ? this.testoRegole() : null,
      finale: this.finale,
      intesa: I ? { squadra: I.squadra, fase: I.fase, conta: I.conta, passi: I.passi, secondi: I.secondi, spareggio: I.spareggio, restante: I.restante, esito: I.esito } : null,
    };
  }

  vistaTelefono(g) {
    const v = this.vistaTV();
    v.io = { squadra: this.posto(g), tutte: g.squadra === 'tutte', conduttore: g.squadra === 'conduttore' };
    v.modo = g.squadra === null ? 'scegli' : this.scena === 'gioco' ? 'intesa' : this.scena;
    if (this.scena === 'lobby') {
      v.colori = COLORI;
      v.altre = this.squadre.length < this.cfg.massimoSquadre;
    }
    if (v.modo === 'intesa' && this.intesa) {
      const I = this.intesa;
      const r = this.ruoli(g);
      Object.assign(v.intesa, r, {
        // Chi non è in gioco segue la sfida sapendo la parola; un compagno senza ruolo no, potrebbe indovinare.
        parola: r.suggerisce || r.giudica || !r.mia ? I.parola : null,
        stopQui: r.indovina || (r.suggerisce && !this.telefoni(I.squadra).some((x) => x.id === I.indovino)),
        telefoni: this.telefoni(I.squadra).length,
        haIndovino: !!I.indovino,
      });
    }
    return v;
  }
}

// La sala tiene insieme TV, telefoni e partita. Una presa è { invia(oggetto), chiudi() }:
// WebSocket di Node sul computer, ponte verso Java nell'app.
class Sala {
  constructor(opzioni) {
    this.o = opzioni; // { config, parole, avvisi, memoria, nuovoId, indirizzi() }
    this.codaTv = new Set();
    this.telefoni = new Map(); // presa -> giocatore
    this.gioco = new Gioco(Object.assign({
      alCambio: () => this._diffondi(),
      alFx: (m) => { this.codaTv.forEach((p) => p.invia(m)); this.telefoni.forEach((_g, p) => p.invia(m)); },
    }, opzioni));
  }

  _diffondi() {
    if (this.codaTv.size) {
      const v = this.gioco.vistaTV();
      if (v.scena === 'lobby') v.indirizzo = this.o.indirizzi()[0];
      this.codaTv.forEach((p) => p.invia(v));
    }
    this.telefoni.forEach((g, p) => p.invia(this.gioco.vistaTelefono(g)));
  }

  messaggio(p, testo) {
    let m;
    try { m = JSON.parse(testo); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'eco') p.invia({ t: 'eco' });
    else if (this.codaTv.has(p)) {
      if (m.t === 'azzera') this.gioco.azzeraParole();
      if (m.t === 'azzera' || m.t === 'impostazioni') {
        p.invia({ t: 'impostazioni', indirizzi: this.o.indirizzi(), libere: this.gioco.parolePronte(), totale: this.gioco.parole.length, avvisi: this.o.avvisi });
      } else if (m.t === 'comando') this.gioco.comando(m.cosa);
    } else if (this.telefoni.has(p)) this.gioco.ricevi(this.telefoni.get(p), m);
    else if (m.t === 'tv') { this.codaTv.add(p); this.gioco.tvEntra(); } else if (m.t === 'entra') {
      const g = this.gioco.entra(typeof m.id === 'string' ? m.id : null);
      // Lo stesso telefono riapparso su una nuova connessione: la vecchia si chiude.
      this.telefoni.forEach((altro, q) => { if (altro === g) { this.telefoni.delete(q); q.chiudi(); } });
      this.telefoni.set(p, g);
      p.invia({ t: 'benvenuto', id: g.id });
    }
  }

  chiusa(p) {
    if (this.codaTv.delete(p)) this.gioco.tvEsce();
    const g = this.telefoni.get(p);
    if (g) { this.telefoni.delete(p); this.gioco.scollega(g); }
  }
}

if (typeof module !== 'undefined') module.exports = { Sala, Gioco, completaConfig, leggiParole, COLORI };
