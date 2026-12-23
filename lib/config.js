'use strict';
const fs = require('fs');

const BASE = {
  porta: 3000, secondiRisposta: 10, lunghezzaMinimaPerErrore: 6, secondiRegole: 20, secondiRiepilogo: 6,
  secondiSoluzione: 4, secondiPrimaDiPausaPerScollegamento: 4,
  manche1: { parole: 5, euro: 10000, secondiPerLettera: 2, lettereCoperteAllaFine: 1, secondiFinali: 6 },
  manche2: { euroParola: 5000, euroTitolo: 20000, secondiPerLettera: 12, secondiTitolo: 45, tentativiTitolo: 3, secondiMassimiBrano: 45, tolleranzaDurata: 0.15 },
  manche3: { misteri: 4, euro: [40000, 30000, 20000, 10000], secondiPerIndizio: 12 },
  manche4: { catene: 2, euro: 10000, secondiRisposta: 15 },
  manche5: { giochi: 3, euro: 50000, menoPerIndizio: 10000, secondiPerIndizio: 10, secondiFinali: 15, secondiExtraIntesa: 5 },
  manche6: {
    secondi: 60, euroPerSecondoExtra: 20000, massimoSecondiExtra: 15, secondiRispostaVoce: 3, passo: 3, secondiPreparazione: 60,
    secondiAttesaGiudice: 30, secondiSpareggio: 20, passoSpareggio: 1, massimoSpareggi: 5,
  },
};

// Tiene i valori scritti bene; per quelli mancanti o sbagliati usa l'originale.
function unisci(base, dato, dove, avvisi) {
  const r = {};
  for (const k of Object.keys(base)) {
    const b = base[k];
    const d = dato ? dato[k] : undefined;
    if (d === undefined) r[k] = b;
    else if (Array.isArray(b)) {
      const ok = Array.isArray(d) && d.length === b.length && d.every((x) => Number.isFinite(x) && x >= 0);
      if (!ok) avvisi.push(`${dove}${k}: servono ${b.length} numeri`);
      r[k] = ok ? d : b;
    } else if (typeof b === 'object') r[k] = unisci(b, d, `${dove}${k}.`, avvisi);
    else {
      const ok = Number.isFinite(d) && d >= 0;
      if (!ok) avvisi.push(`${dove}${k}: serve un numero, uso ${b}`);
      r[k] = ok ? d : b;
    }
  }
  return r;
}

function carica(file) {
  const avvisi = [];
  let dato = {};
  try { dato = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) {
    avvisi.push(`config.json non si legge (${e.message}): uso i valori originali`);
  }
  const config = unisci(BASE, dato, '', avvisi);
  config.manche2.secondiMassimiBrano = Math.min(45, config.manche2.secondiMassimiBrano);
  if (!config.manche6.euroPerSecondoExtra) config.manche6.euroPerSecondoExtra = BASE.manche6.euroPerSecondoExtra;
  return { config, avvisi };
}

module.exports = { carica, BASE, unisci };
