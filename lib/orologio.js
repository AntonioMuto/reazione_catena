'use strict';
// Orologio di gioco: si può fermare e tutti i conti alla rovescia si fermano con lui.
class Orologio {
  constructor(velocita) {
    this.velocita = velocita || 1; // solo i test la cambiano
    this.accumulato = 0;
    this.partenza = Date.now();
    this.fermo = false;
    this.sveglie = new Set();
  }

  ora() {
    return this.accumulato + (this.fermo ? 0 : (Date.now() - this.partenza) * this.velocita);
  }

  _arma(s) {
    s.t = setTimeout(() => {
      if (this.ora() < s.fine - 0.5) return this._arma(s);
      this.sveglie.delete(s);
      s.fatto();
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

module.exports = { Orologio };
